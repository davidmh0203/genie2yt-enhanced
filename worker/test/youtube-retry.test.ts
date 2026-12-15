import { YouTubeAdapter } from '../src/services/youtube/YouTubeAdapter';
afterEach(()=>jest.restoreAllMocks());
test('401 검색 오류는 반복 요청하지 않는다',async()=>{
  const fetchSpy=jest.spyOn(global,'fetch').mockResolvedValue(new Response('expired',{status:401}));
  await expect(new YouTubeAdapter('test-token').search('노래')).rejects.toThrow('401');
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});
test('생성 요청의 응답이 유실돼도 자동으로 재생목록을 중복 생성하지 않는다',async()=>{
  const fetchSpy=jest.spyOn(global,'fetch').mockRejectedValue(new TypeError('network disconnected'));
  await expect(new YouTubeAdapter('test-token').createPlaylist('음악')).rejects.toThrow('network disconnected');
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});
test('추가 요청도 응답 유실 시 자동으로 중복 추가하지 않는다',async()=>{
  const fetchSpy=jest.spyOn(global,'fetch').mockRejectedValue(new TypeError('network disconnected'));
  await expect(new YouTubeAdapter('test-token').addToPlaylist('list','abcdefghijk')).rejects.toThrow();
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});
