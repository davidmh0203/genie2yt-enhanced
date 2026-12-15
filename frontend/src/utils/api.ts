import { env } from './env';
const API_BASE_URL = env.apiBaseUrl.replace(/\/$/, '');

export interface Song { title: string; artist: string; album?: string; albumImage?: string; youtubeUrl?: string; }
export interface ConversionItem { songIndex: number; title: string; artist: string; success: boolean; videoId?: string; videoTitle?: string; error?: string; }
export interface ConversionResult {
  logId: number; playlistId: string; playlistUrl: string; successCount: number; failCount: number;
  totalCount: number; processingTimeMs: number; userId?: number; items?: ConversionItem[]; warning?: string;
}
export interface ConvertLog {
  log_id: number; user_id: number; src_playlist: string; dest_playlist?: string; playlist_title?: string;
  success_count: number; fail_count: number; total_count: number; error_msg?: string; processing_time_ms?: number; created_at: string;
}
export interface ConvertLogItem {
  item_id: number; log_id: number; song_title: string; song_artist: string; matched_video_id?: string; matched_video_title?: string;
  confidence?: number; match_strategy?: string; is_success: number; error_msg?: string; created_at: string;
}
async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response=await fetch(`${API_BASE_URL}${path}`, body===undefined?undefined:{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    });
  } catch { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해주세요.'); }
  let data: any;
  try { data=await response.json(); }
  catch { throw new Error('서버 응답을 읽지 못했어요. 잠시 후 다시 시도해주세요.'); }
  if(!response.ok) {
    if(response.status===401) throw new Error('Google 연결이 만료됐어요. 다시 로그인해주세요.');
    if(response.status===429) throw new Error('요청이 많아 잠시 쉬어야 해요. 잠시 후 다시 시도해주세요.');
    throw new Error(data.details || data.error || '요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.');
  }
  return data;
}
export const api = {
  parseGenie: (url:string) => request<{songs:Song[];totalCount:number;title?:string}>('/api/parse-genie',{url}),
  searchYouTube: (query:string,accessToken:string) => request<{videoId:string;title:string}>('/api/search-youtube',{query,accessToken}),
  convert: (url:string,playlistTitle:string|undefined,accessToken:string,email?:string,songs?:Song[]) =>
    request<ConversionResult>('/api/convert',{url,playlistTitle,accessToken,email,...(songs?{songs}:{})}),
  getHistory: (userId:number,limit=50,offset=0) =>
    request<{logs:ConvertLog[];total:number}>(`/api/history?userId=${userId}&limit=${limit}&offset=${offset}`),
  getErrors: (userId?:number,limit=50) =>
    request<{logs:ConvertLog[];total:number}>(`/api/errors?${userId?`userId=${userId}&`:''}limit=${limit}`),
  async getUserByEmail(email:string):Promise<{userId:number}|null> {
    try { return await request<{userId:number}>(`/api/user?email=${encodeURIComponent(email)}`); }
    catch (error) { if(error instanceof Error && error.message==='User not found') return null; throw error; }
  },
  getConvertLogItems: (logId:number) => request<{items:ConvertLogItem[];total:number}>(`/api/convert-log/${logId}/items`),
};

