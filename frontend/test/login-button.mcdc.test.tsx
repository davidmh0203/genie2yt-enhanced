import { render, screen, fireEvent, act } from '@testing-library/react';
import { LoginButton } from '../src/components/LoginButton';
test('올바른 팝업·origin·메시지만 로그인으로 수락하고 팝업을 정리한다',()=>{
  const popup={closed:false,close:jest.fn()};
  window.open=jest.fn().mockReturnValue(popup);
  const onLogin=jest.fn();
  render(<LoginButton onLoginSuccess={onLogin}/>);
  fireEvent.click(screen.getByRole('button',{name:'Google 계정으로 로그인'}));
  const data={source:'playlist-converter-auth',type:'success',accessToken:'test-token'};
  act(()=>window.dispatchEvent(new MessageEvent('message',{origin:window.location.origin,source:null,data})));
  expect(onLogin).not.toHaveBeenCalled();
  act(()=>window.dispatchEvent(new MessageEvent('message',{origin:'https://example.com',source:popup as any,data})));
  expect(onLogin).not.toHaveBeenCalled();
  act(()=>window.dispatchEvent(new MessageEvent('message',{origin:window.location.origin,source:popup as any,data})));
  expect(onLogin).toHaveBeenCalledWith('test-token');
  expect(popup.close).toHaveBeenCalledTimes(1);
});
test('컴포넌트를 벗어나면 진행 중인 로그인 팝업과 리스너를 정리한다',()=>{
  const popup={closed:false,close:jest.fn()};
  window.open=jest.fn().mockReturnValue(popup);
  const onLogin=jest.fn();
  const {unmount}=render(<LoginButton onLoginSuccess={onLogin}/>);
  fireEvent.click(screen.getByRole('button'));
  unmount();
  expect(popup.close).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new MessageEvent('message',{origin:window.location.origin,source:popup as any,data:{source:'playlist-converter-auth',type:'success',accessToken:'test-token'}}));
  expect(onLogin).not.toHaveBeenCalled();
});

