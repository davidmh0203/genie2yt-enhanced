import type { ParsedSong } from '../types';

export function normalizeGenieUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url=new URL(value.trim());
    if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (url.hostname !== 'genie.co.kr' && !url.hostname.endsWith('.genie.co.kr')) return null;
    url.protocol='https:'; url.hash=''; return url.toString();
  } catch { return null; }
}

function videoId(value: unknown): string | null {
  if (typeof value!=='string') return null;
  try {
    const url=new URL(value.trim());
    if (url.protocol!=='https:' || url.username || url.password || url.port) return null;
    let id: string | null=null;
    if(url.hostname==='youtu.be') id=url.pathname.slice(1);
    else if(['youtube.com','www.youtube.com','music.youtube.com','m.youtube.com'].includes(url.hostname)) {
      id=url.pathname==='/watch'?url.searchParams.get('v'):/^\/(shorts|embed)\//.test(url.pathname)?url.pathname.split('/')[2]:null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  } catch { return null; }
}

export function validateSelectedSongs(value: unknown): ParsedSong[] | undefined {
  if(value===undefined) return undefined;
  if(!Array.isArray(value) || value.length===0 || value.length>200) throw new Error('옮길 곡을 1~200개 선택해주세요.');
  return value.map((item: unknown) => {
    if(!item || typeof item!=='object') throw new Error('곡 정보를 확인해주세요.');
    const song=item as Record<string,unknown>;
    if(typeof song.title!=='string' || !song.title.trim() || song.title.length>500 ||
       typeof song.artist!=='string' || !song.artist.trim() || song.artist.length>500) throw new Error('곡명과 아티스트를 확인해주세요.');
    const manual=song.youtubeUrl ? videoId(song.youtubeUrl) : undefined;
    if(song.youtubeUrl && !manual) throw new Error('직접 지정한 YouTube 영상 링크를 확인해주세요.');
    return {title:song.title.trim(),artist:song.artist.trim(),
      ...(typeof song.album==='string'?{album:song.album.slice(0,500)}:{}),
      ...(manual?{youtubeVideoId:manual}:{})};
  });
}

