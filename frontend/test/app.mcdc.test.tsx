import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';
import { api } from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ api: {parseGenie:jest.fn(),convert:jest.fn(),getUserByEmail:jest.fn()} }));
jest.mock('../src/components/LoginButton',()=>({LoginButton:({onLoginSuccess}:any)=><button onClick={()=>onLoginSuccess('test-token')}>테스트 Google 연결</button>}));
const mock=api as jest.Mocked<typeof api>;
const songs=[{title:'첫 번째 노래',artist:'가수 A'},{title:'두 번째 노래',artist:'가수 B'}];
async function load() {
  fireEvent.change(screen.getByLabelText('지니뮤직 플레이리스트 URL'),{target:{value:'https://www.genie.co.kr/playlist'}});
  fireEvent.click(screen.getByRole('button',{name:'곡 불러오기'}));
  await screen.findByText('첫 번째 노래');
}
beforeEach(()=>{
  jest.clearAllMocks();
  mock.parseGenie.mockResolvedValue({songs,totalCount:2,title:'나의 음악'});
  mock.getUserByEmail.mockResolvedValue(null);
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({name:'연습 계정',email:'demo@example.com'})});
});
test('위장 도메인은 거부하고 이전에 불러온 목록은 보존한다',async()=>{
  render(<App/>);await load();
  fireEvent.change(screen.getByLabelText('지니뮤직 플레이리스트 URL'),{target:{value:'https://genie.co.kr.attacker.test/playlist'}});
  fireEvent.click(screen.getByRole('button',{name:'다시 불러오기'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('전체 링크');
  expect(screen.getByText('첫 번째 노래')).toBeInTheDocument();
  expect(mock.parseGenie).toHaveBeenCalledTimes(1);
});
test('선택을 해제한 곡은 변환 요청에서 제외하고 직접 지정한 영상을 전달한다',async()=>{
  mock.convert.mockResolvedValue({logId:1,playlistId:'abc',playlistUrl:'https://www.youtube.com/playlist?list=abc',successCount:1,failCount:0,totalCount:1,processingTimeMs:100,
    items:[{songIndex:0,title:'첫 번째 노래',artist:'가수 A',success:true,videoId:'abcdefghijk'}]});
  render(<App/>);await load();
  fireEvent.click(screen.getByLabelText('두 번째 노래 선택'));
  fireEvent.change(screen.getByLabelText('“첫 번째 노래”에 연결할 YouTube 영상 URL'),{target:{value:'https://youtu.be/abcdefghijk'}});
  fireEvent.click(screen.getAllByRole('button',{name:'테스트 Google 연결'})[0]);
  await screen.findAllByText('연습 계정');
  await waitFor(()=>expect(screen.getByRole('button',{name:'1곡 옮기기'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'1곡 옮기기'}));
  await screen.findByText('1곡을 옮겼어요');
  expect(mock.convert).toHaveBeenCalledWith('https://www.genie.co.kr/playlist','나의 음악','test-token',expect.anything(),
    [{...songs[0],youtubeUrl:'https://www.youtube.com/watch?v=abcdefghijk'}]);
  expect(screen.getByRole('link',{name:/YouTube에서 열기/})).toHaveAttribute('href','https://www.youtube.com/playlist?list=abc');
  expect(screen.queryByRole('button',{name:'1곡 옮기기'})).not.toBeInTheDocument();
});
test('검색은 목록을 숨겨도 선택 상태를 바꾸지 않고 잘못된 수동 링크는 변환을 막는다',async()=>{
  render(<App/>);await load();
  fireEvent.change(screen.getByLabelText('곡명 또는 아티스트 검색'),{target:{value:'가수 A'}});
  expect(screen.queryByText('두 번째 노래')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('“첫 번째 노래”에 연결할 YouTube 영상 URL'),{target:{value:'https://youtube.com.evil.test/watch?v=abcdefghijk'}});
  fireEvent.click(screen.getAllByRole('button',{name:'테스트 Google 연결'})[0]);
  await screen.findAllByText('연습 계정');
  expect(screen.getByRole('button',{name:'2곡 옮기기'})).toBeDisabled();
});
test('일부 실패를 성공으로 표시하지 않고 실패 이유와 목록을 제공한다',async()=>{
  mock.convert.mockResolvedValue({logId:2,playlistId:'abc',playlistUrl:'https://www.youtube.com/playlist?list=abc',successCount:1,failCount:1,totalCount:2,processingTimeMs:100,
    items:[{songIndex:0,title:songs[0].title,artist:songs[0].artist,success:true,videoId:'abcdefghijk'},
    {songIndex:1,title:songs[1].title,artist:songs[1].artist,success:false,error:'영상이 삭제되었습니다.'}]});
  render(<App/>);await load();
  fireEvent.click(screen.getAllByRole('button',{name:'테스트 Google 연결'})[0]);
  await screen.findAllByText('연습 계정');
  fireEvent.click(screen.getByRole('button',{name:'2곡 옮기기'}));
  await screen.findByText('1곡을 옮겼어요');
  expect(screen.getByText('영상이 삭제되었습니다.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'실패한 곡만'}));
  expect(screen.queryByText('첫 번째 노래')).not.toBeInTheDocument();
  expect(screen.getByText('두 번째 노래')).toBeInTheDocument();
});
test('진행 중 재요청을 막고 확인할 수 없는 백분율을 보여주지 않는다',async()=>{
  mock.convert.mockReturnValue(new Promise(()=>{}));
  render(<App/>);await load();
  fireEvent.click(screen.getAllByRole('button',{name:'테스트 Google 연결'})[0]);
  await screen.findAllByText('연습 계정');
  fireEvent.click(screen.getByRole('button',{name:'2곡 옮기기'}));
  expect(screen.getByText('음악을 옮기는 중')).toBeDisabled();
  expect(screen.queryByText('0%')).not.toBeInTheDocument();
  expect(screen.getByLabelText('지니뮤직 플레이리스트 URL')).toBeDisabled();
  expect(mock.convert).toHaveBeenCalledTimes(1);
});

