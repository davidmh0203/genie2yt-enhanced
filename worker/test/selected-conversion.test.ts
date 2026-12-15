import { PlaylistConverter } from '../src/services/converter/PlaylistConverter';
function setup() {
  const youtube={search:jest.fn().mockResolvedValue([]),createPlaylist:jest.fn().mockResolvedValue('new-list'),addToPlaylist:jest.fn().mockResolvedValue('item')};
  const matcher={match:jest.fn((song)=>({song,confidence:0,matchStrategy:'none'}))};
  const cache={get:jest.fn(),set:jest.fn(),getSearchCache:jest.fn(),setSearchCache:jest.fn()};
  const logs={create:jest.fn().mockResolvedValue({log_id:1}),update:jest.fn().mockResolvedValue({})};
  const items={createBatch:jest.fn().mockResolvedValue({})};
  const converter=new PlaylistConverter(youtube as any,matcher as any,cache as any,logs as any,items as any,{} as any,1);
  return {youtube,cache,logs,items,converter};
}
test('선택한 스냅샷만 처리하고 직접 지정한 영상은 검색 없이 추가한다',async()=>{
  const {youtube,cache,converter}=setup();
  const result=await converter.convert('https://www.genie.co.kr/a','내 음악',true,[{title:'선택한 곡',artist:'가수',youtubeVideoId:'abcdefghijk'}]);
  expect(cache.get).not.toHaveBeenCalled();expect(youtube.search).not.toHaveBeenCalled();
  expect(youtube.addToPlaylist).toHaveBeenCalledWith('new-list','abcdefghijk');
  expect(result.totalCount).toBe(1);expect(result.items?.[0].success).toBe(true);
});
test('매칭된 곡이 없으면 빈 YouTube 재생목록을 만들지 않는다',async()=>{
  const {youtube,converter}=setup();
  await expect(converter.convert('https://www.genie.co.kr/a','음악',true,[{title:'미매칭 곡',artist:'가수'}])).rejects.toThrow('영상을 찾지 못했어요');
  expect(youtube.createPlaylist).not.toHaveBeenCalled();
});
test('YouTube 추가 후 이력 저장이 실패해도 결과 링크를 반환해 중복 생성을 유도하지 않는다',async()=>{
  const {youtube,items,converter}=setup();items.createBatch.mockRejectedValue(new Error('database offline'));
  const result=await converter.convert('https://www.genie.co.kr/a','음악',true,[{title:'노래',artist:'가수',youtubeVideoId:'abcdefghijk'}]);
  expect(result.successCount).toBe(1);expect(result.playlistUrl).toContain('new-list');expect(result.warning).toContain('이력을 저장하지 못했어요');
  expect(youtube.createPlaylist).toHaveBeenCalledTimes(1);
});
test('일부 곡 추가 실패를 곡별 결과와 전체 실패 수에 반영한다',async()=>{
  const {youtube,converter}=setup();youtube.addToPlaylist.mockRejectedValueOnce(new Error('영상이 삭제되었습니다.')).mockResolvedValue('item');
  const result=await converter.convert('https://www.genie.co.kr/a','음악',true,[{title:'실패',artist:'가수',youtubeVideoId:'abcdefghijk'},{title:'성공',artist:'가수',youtubeVideoId:'lmnopqrstuv'}]);
  expect(result.successCount).toBe(1);expect(result.failCount).toBe(1);
  expect(result.items?.map(i=>i.success)).toEqual([false,true]);
  expect(result.items?.[0].error).toBe('영상이 삭제되었습니다.');
});

