import { fetchGenieHtml } from '../../utils/fetchGenieHtml';
import type { ParsedSong, ConversionResult, MatchResult } from '../../types';
import { GenieParser } from '../parser/GenieParser';
import { YouTubeAdapter } from '../youtube/YouTubeAdapter';
import { MatchingEngine } from '../matcher/MatchingEngine';
import { CacheRepository } from '../../repositories/CacheRepository';
import { ConvertLogRepository } from '../../repositories/ConvertLogRepository';
import { ConvertLogItemsRepository } from '../../repositories/ConvertLogItemsRepository';
import { ApiLogRepository } from '../../repositories/ApiLogRepository';
import { Logger } from '../../utils/logger';

export class PlaylistConverter {
  constructor(
    private youtubeAdapter: YouTubeAdapter,
    private matchingEngine: MatchingEngine,
    private cacheRepository: CacheRepository,
    private convertLogRepository: ConvertLogRepository,
    private convertLogItemsRepository: ConvertLogItemsRepository,
    private apiLogRepository: ApiLogRepository,
    private userId?: number
  ) {}

  /**
   * 전체 변환 프로세스 실행
   */
  async convert(
    genieUrl: string,
    playlistTitle?: string,
    useCache: boolean = true,
    selectedSongs?: ParsedSong[]
  ): Promise<ConversionResult> {
    const startTime = Date.now();

    try {
      // 1. 캐시 확인
      let songs: ParsedSong[] = selectedSongs ? [...selectedSongs] : [];
      if (useCache && !selectedSongs) {
        const cached = await this.cacheRepository.get(genieUrl);
        if (cached) {
          Logger.info('Using cached playlist data', { url: genieUrl });
          songs = cached;
        }
      }

      // 2. 파싱 (캐시가 없으면)
      if (!selectedSongs && songs.length === 0) {
        Logger.info('Fetching and parsing Genie playlist', { url: genieUrl });
        const html = await this.fetchGeniePage(genieUrl);
        const parser = new GenieParser();
        songs = parser.parse(html);
        playlistTitle = playlistTitle || parser.extractTitle(html) || `Genie Playlist (${songs.length}곡)`;

        // 캐시 저장
        if (songs.length > 0) {
          await this.cacheRepository.set(genieUrl, songs);
        }
      }

      if (songs.length === 0) {
        throw new Error('No songs found in the playlist');
      }

      playlistTitle = playlistTitle?.trim() || `Genie Playlist (${songs.length}곡)`;

      // 3. 변환 로그 생성
      const log = await this.convertLogRepository.create({
        user_id: this.userId || 0,
        src_playlist: genieUrl,
        playlist_title: playlistTitle,
        success_count: 0,
        fail_count: 0,
        total_count: songs.length,
      });

      // 4. YouTube 검색 및 매칭
      Logger.info('Searching YouTube videos', { count: songs.length });
      const matchResults = await this.matchSongs(songs);

      if (!matchResults.some(result => result.matchedVideo)) {
        await this.convertLogRepository.update(log.log_id, { fail_count: songs.length, error_msg: '연결할 영상을 찾지 못했습니다.' });
        throw new Error('연결할 영상을 찾지 못했어요. 영상 링크를 직접 지정한 뒤 다시 시도해주세요.');
      }

      // 5. 재생목록 생성
      Logger.info('Creating YouTube playlist', { title: playlistTitle });
      const playlistId = await this.youtubeAdapter.createPlaylist(
        playlistTitle || `Genie Playlist (${songs.length}곡)`,
        `Converted from Genie Music - ${songs.length} songs`
      );

      // 6. 곡 추가 및 개별 결과 저장
      Logger.info('Adding songs to playlist', { playlistId, count: matchResults.length });
      let successCount = 0;
      let failCount = 0;
      const logItems: Array<{
        log_id: number;
        song_title: string;
        song_artist: string;
        matched_video_id?: string;
        matched_video_title?: string;
        confidence?: number;
        match_strategy?: string;
        is_success: number;
        error_msg?: string;
      }> = [];

      for (const result of matchResults) {
        if (result.matchedVideo) {
          try {
            await this.youtubeAdapter.addToPlaylist(playlistId, result.matchedVideo.videoId);
            successCount++;
            logItems.push({
              log_id: log.log_id,
              song_title: result.song.title,
              song_artist: result.song.artist,
              matched_video_id: result.matchedVideo.videoId,
              matched_video_title: result.matchedVideo.title,
              confidence: result.confidence,
              match_strategy: result.matchStrategy,
              is_success: 1,
            });

            // Rate limiting 방지
            await new Promise((resolve) => setTimeout(resolve, 800));
          } catch (error) {
            failCount++;
            const errorMsg = error instanceof Error ? error.message : String(error);
            Logger.error('Failed to add song to playlist', {
              song: result.song.title,
              error: errorMsg,
            });
            logItems.push({
              log_id: log.log_id,
              song_title: result.song.title,
              song_artist: result.song.artist,
              matched_video_id: result.matchedVideo.videoId,
              matched_video_title: result.matchedVideo.title,
              confidence: result.confidence,
              match_strategy: result.matchStrategy,
              is_success: 0,
              error_msg: errorMsg,
            });
          }
        } else {
          failCount++;
          logItems.push({
            log_id: log.log_id,
            song_title: result.song.title,
            song_artist: result.song.artist,
            confidence: result.confidence,
            match_strategy: result.matchStrategy,
            is_success: 0,
            error_msg: '매칭된 비디오를 찾을 수 없습니다.',
          });
        }
      }

      const processingTime = Date.now() - startTime;
      let warning: string | undefined;
      try {
        if (logItems.length > 0) await this.convertLogItemsRepository.createBatch(logItems);
        await this.convertLogRepository.update(log.log_id, {
          dest_playlist: playlistId, success_count: successCount, fail_count: failCount,
          processing_time_ms: processingTime,
        });
      } catch (error) {
        // YouTube에 이미 추가한 곡은 기록 저장 실패 때문에 다시 생성하지 않는다.
        warning = '음악은 옮겼지만 이력을 저장하지 못했어요. 아래 YouTube 링크에서 결과를 확인해주세요.';
        Logger.error('Failed to persist completed conversion', { logId: log.log_id });
      }

      return {
        logId: log.log_id,
        playlistId,
        playlistUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
        successCount,
        failCount,
        totalCount: songs.length,
        processingTimeMs: processingTime,
        items: logItems.map((item, songIndex) => ({
          songIndex, title: item.song_title, artist: item.song_artist,
          success: item.is_success === 1, videoId: item.matched_video_id,
          videoTitle: item.matched_video_title, error: item.error_msg,
        })),
        ...(warning ? { warning } : {}),
      };
    } catch (error) {
      Logger.error('Conversion failed', {
        url: genieUrl,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * 곡 매칭
   */
  private async matchSongs(songs: ParsedSong[]): Promise<MatchResult[]> {
    const results: MatchResult[] = [];
    for (const song of songs) {
      if (song.youtubeVideoId) {
        results.push({ song, matchedVideo: { videoId: song.youtubeVideoId, title: song.title }, confidence: 1, matchStrategy: 'user-selected' });
        continue;
      }
      const candidates = new Map<string, import('../../types').YouTubeVideo>();
      for (const query of this.generateSearchQueries(song)) {
        const cached = await this.cacheRepository.getSearchCache(query);
        if (cached) candidates.set(cached.videoId, { videoId: cached.videoId, title: cached.title });
        if (cached && this.matchingEngine.match(song, [...candidates.values()]).confidence >= 0.95) break;
        try {
          const videos = await this.youtubeAdapter.search(query, 5);
          videos.forEach(video => candidates.set(video.videoId, video));
          if (videos.length) await this.cacheRepository.setSearchCache(query, videos[0].videoId, videos[0].title);
        } catch (error) {
          Logger.warn('YouTube search failed', { song: song.title });
        }
        const best = this.matchingEngine.match(song, [...candidates.values()]);
        if (best.matchedVideo && best.confidence >= 0.95) break;
      }
      results.push(this.matchingEngine.match(song, [...candidates.values()]));
    }
    return results;
  }

  /**
   * 검색 쿼리 변형 생성
   */
  private generateSearchQueries(song: ParsedSong): string[] {
    const queries: string[] = [];

    // 1. 기본: "제목 아티스트"
    queries.push(`${song.title} ${song.artist}`);

    // 2. 아티스트 먼저: "아티스트 제목"
    queries.push(`${song.artist} ${song.title}`);

    // 3. 한글 괄호 제거 (예: "우디 (Woody)" → "우디 Woody")
    const artistWithoutBrackets = song.artist.replace(/\([^)]*\)/g, '').trim();
    if (artistWithoutBrackets !== song.artist) {
      queries.push(`${song.title} ${artistWithoutBrackets}`);
      queries.push(`${artistWithoutBrackets} ${song.title}`);
    }

    // 4. 괄호 안의 영문 추출 (예: "우디 (Woody)" → "Woody")
    const bracketMatch = song.artist.match(/\(([^)]+)\)/);
    if (bracketMatch) {
      const englishName = bracketMatch[1];
      queries.push(`${song.title} ${englishName}`);
      queries.push(`${englishName} ${song.title}`);
    }

    // 5. 제목만 (Inst. 제거)
    const titleWithoutInst = song.title.replace(/\s*\(Inst\.?\)/gi, '').trim();
    if (titleWithoutInst !== song.title) {
      queries.push(`${titleWithoutInst} ${song.artist}`);
    }

    // 중복 제거
    return Array.from(new Set(queries));
  }

  /**
   * Genie 페이지 가져오기
   */
  private async fetchGeniePage(url: string): Promise<string> {
    return fetchGenieHtml(url);
  }
}






