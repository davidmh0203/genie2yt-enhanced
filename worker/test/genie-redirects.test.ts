import { fetchGenieHtml } from '../src/utils/fetchGenieHtml';
import app from '../src/index';
afterEach(()=>jest.restoreAllMocks());
test('지니 안에서의 상대 주소 이동은 따라간다',async()=>{
  const spy=jest.spyOn(global,'fetch').mockResolvedValueOnce(new Response(null,{status:302,headers:{Location:'/playlist'}})).mockResolvedValueOnce(new Response('<html>목록</html>'));
  await expect(fetchGenieHtml('https://www.genie.co.kr/share')).resolves.toContain('목록');
  expect(spy.mock.calls[1][0]).toBe('https://www.genie.co.kr/playlist');
});
test('외부 도메인으로 이동할 때 두 번째 요청을 보내지 않는다',async()=>{
  const spy=jest.spyOn(global,'fetch').mockResolvedValue(new Response(null,{status:302,headers:{Location:'http://127.0.0.1/private'}}));
  await expect(fetchGenieHtml('https://www.genie.co.kr/share')).rejects.toThrow('외부');
  expect(spy).toHaveBeenCalledTimes(1);
});
test('계속 순환하는 이동은 제한한다',async()=>{
  const spy=jest.spyOn(global,'fetch').mockResolvedValue(new Response(null,{status:302,headers:{Location:'/again'}}));
  await expect(fetchGenieHtml('https://www.genie.co.kr/share')).rejects.toThrow('여러 번');
  expect(spy).toHaveBeenCalledTimes(4);
});
test('유효하지 않은 Google 토큰은 사용자 DB를 건드리기 전에 거부한다',async()=>{
  jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:401}));
  const prepare=jest.fn();
  const response=await app.request('/api/convert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.genie.co.kr/list',accessToken:'invalid-token',email:'spoofed@example.com',songs:[{title:'노래',artist:'가수'}]})},{DB:{prepare}} as any);
  expect(response.status).toBe(401);expect(prepare).not.toHaveBeenCalled();
});
