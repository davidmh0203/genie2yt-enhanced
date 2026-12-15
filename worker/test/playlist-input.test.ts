import app from '../src/index';
import { normalizeGenieUrl, validateSelectedSongs } from '../src/utils/playlistInput';
test.each(['https://genie.co.kr.evil.test/','https://evil.test/?genie.co.kr','https://name:pass@genie.co.kr/','file:///genie.co.kr'])('잘못된 지니 URL 거부: %s',url=>expect(normalizeGenieUrl(url)).toBeNull());
test('선택된 곡과 직접 지정한 영상을 정규화한다',()=>{
  expect(validateSelectedSongs([{title:' 노래 ',artist:' 가수 ',youtubeUrl:'https://youtu.be/abcdefghijk'}])).toEqual([{title:'노래',artist:'가수',youtubeVideoId:'abcdefghijk'}]);
});
test.each([{value:[]},{value:[{}]},{value:[{title:'노래',artist:'가수',youtubeUrl:'https://youtube.com.evil.test/watch?v=abcdefghijk'}]}])('잘못된 선택 정보 거부',({value})=>expect(()=>validateSelectedSongs(value)).toThrow());
test('제외한 곡 목록이 비어 있으면 외부 API와 DB를 부르기 전에 거부한다',async()=>{
  const response=await app.request('/api/convert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.genie.co.kr/a',accessToken:'fake',songs:[]})});
  expect(response.status).toBe(400);
});
test('위장 도메인의 파싱 요청을 외부 요청 전에 거부한다',async()=>{
  const fetchSpy=jest.spyOn(global,'fetch');
  const response=await app.request('/api/parse-genie',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://evil.test/?genie.co.kr'})});
  expect(response.status).toBe(400);expect(fetchSpy).not.toHaveBeenCalled();fetchSpy.mockRestore();
});

