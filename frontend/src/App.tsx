import { useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, AlertCircle, ExternalLink, History, ListMusic, Loader2, Music2, ShieldCheck, Youtube } from 'lucide-react';
import { LoginButton } from './components/LoginButton';
import { UserProfile } from './components/UserProfile';
import { SongList } from './components/SongList';
import { HistoryView } from './components/HistoryView';
import { ErrorLogView } from './components/ErrorLogView';
import { api, type Song, type ConversionResult, type ConversionItem } from './utils/api';
import { getYouTubeVideoId, normalizeGenieUrl } from './lib/playlistInput';

interface Profile { name: string; email?: string; picture?: string; userId?: number; }
const defaultTitle = () => `지니에서 가져온 음악 · ${new Date().toLocaleDateString('ko-KR')}`;

export default function App() {
  const [url, setUrl] = useState('');
  const [parsedUrl, setParsedUrl] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [converting, setConverting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [accessToken, setAccessToken] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, ConversionItem>>({});
  const [tab, setTab] = useState('convert');
  const [copied, setCopied] = useState(false);
  const requestLock = useRef(false);
  const authVersion = useRef(0);
  const busy = loading || converting || connecting;
  const dirty = songs.length > 0 && normalizeGenieUrl(url) !== parsedUrl;
  const selectedIndices = [...selected].sort((a, b) => a - b);
  const invalidOverrides = selectedIndices.filter(i => overrides[i]?.trim() && !getYouTubeVideoId(overrides[i]));
  const step = result ? 3 : songs.length ? 2 : 1;

  async function handleParse(event: React.FormEvent) {
    event.preventDefault();
    if (requestLock.current) return;
    const normalized = normalizeGenieUrl(url);
    if (!normalized) { setError('지니뮤직에서 복사한 전체 링크를 입력해주세요.'); return; }
    requestLock.current = true;
    setLoading(true); setError('');
    try {
      const parsed = await api.parseGenie(normalized);
      if (!parsed.songs?.length) throw new Error('곡을 찾지 못했어요. 공개된 플레이리스트 링크인지 확인해주세요.');
      setSongs(parsed.songs); setSelected(new Set(parsed.songs.map((_, i) => i)));
      setParsedUrl(normalized); setUrl(normalized); setTitle(parsed.title || defaultTitle());
      setOverrides({}); setOutcomes({}); setResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.');
    } finally { setLoading(false); requestLock.current = false; }
  }

  async function handleConvert() {
    if (requestLock.current || result) return;
    if (!accessToken) { setError('Google 계정을 연결하면 선택한 곡을 옮길 수 있어요.'); return; }
    if (dirty || !selectedIndices.length || selectedIndices.length>200 || invalidOverrides.length) return;
    requestLock.current = true; setConverting(true); setError('');
    const chosen = selectedIndices.map(i => ({
      ...songs[i],
      ...(overrides[i]?.trim() ? { youtubeUrl: `https://www.youtube.com/watch?v=${getYouTubeVideoId(overrides[i])}` } : {}),
    }));
    try {
      const converted = await api.convert(parsedUrl, title.trim() || defaultTitle(), accessToken, profile?.email, chosen);
      setResult(converted);
      const byIndex: Record<number, ConversionItem> = {};
      converted.items?.forEach(item => { byIndex[selectedIndices[item.songIndex]] = item; });
      setOutcomes(byIndex);
      if (converted.userId) setProfile(p => p ? { ...p, userId: converted.userId } : p);
    } catch (err) {
      setError(err instanceof Error ? err.message : '옮기기에 실패했어요. 다시 시도하기 전에 YouTube 계정을 확인해주세요.');
    } finally { setConverting(false); requestLock.current = false; }
  }

  async function handleLogin(token: string) {
    const version = ++authVersion.current;
    setConnecting(true); setError('');
    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Google 계정 정보를 확인하지 못했어요. 다시 연결해주세요.');
      const data = await response.json();
      if (!data.email) throw new Error('Google 이메일 접근을 허용한 뒤 다시 연결해주세요.');
      let userId: number | undefined;
      try { if (data.email) userId = (await api.getUserByEmail(data.email))?.userId; } catch { /* First-time account. */ }
      if (authVersion.current === version) {
        setProfile({ name: data.name || 'Google 사용자', email: data.email, picture: data.picture, userId });
        setAccessToken(token);
      }
    } catch (error) {
      if (authVersion.current === version) setError(error instanceof Error ? error.message : 'Google 연결에 실패했어요. 다시 시도해주세요.');
    } finally { if (authVersion.current === version) setConnecting(false); }
  }

  function reset() {
    if (busy) return;
    setSongs([]); setSelected(new Set()); setOverrides({}); setResult(null); setOutcomes({});
    setUrl(''); setParsedUrl(''); setTitle(''); setError(''); setCopied(false);
  }

  async function copyResult() {
    if (!result) return;
    try { await navigator.clipboard.writeText(result.playlistUrl); setCopied(true); }
    catch { setError('링크를 복사하지 못했어요. YouTube에서 열기를 이용해주세요.'); }
  }

  const toggle = (index: number) => setSelected(current => {
    const next = new Set(current); next.has(index) ? next.delete(index) : next.add(index); return next;
  });

  return (
    <div className="app-shell">
      <header className="site-header">
        <a href="/" className="brand"><span className="brand-icon"><Music2 size={22}/></span><span>Genie2YT<small>나의 음악, 그대로 이어서</small></span></a>
        <fieldset disabled={busy} aria-busy={connecting}>
          {accessToken ? <UserProfile name={profile?.name || 'Google 계정 연결됨'} picture={profile?.picture} onLogout={() => {
            if (busy) return;
            authVersion.current++; setAccessToken(''); setProfile(null); setTab('convert');
          }}/> : <LoginButton onLoginSuccess={handleLogin}/>}
        </fieldset>
      </header>

      <main className="page-container">
        <section className="intro">
          <div className="eyebrow"><span/> GENIE MUSIC → YOUTUBE</div>
          <h1>좋아하던 노래,<br/><span>새 재생목록에서도.</span></h1>
          <p>지니 링크 하나로 곡을 불러오고,<br className="mobile-break"/> 원하는 음악만 YouTube로 옮겨보세요.</p>
        </section>

        <nav className="workspace-tabs" aria-label="작업 공간">
          {[['convert','음악 옮기기'],['history','변환 이력'],['errors','실패 기록']].map(([id,label]) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} disabled={busy} onClick={() => setTab(id)}>
              {id === 'convert' ? <ListMusic size={17}/> : <History size={17}/>} {label}
            </button>
          ))}
        </nav>

        {tab === 'convert' && <>
          <ol className="steps" aria-label="옮기기 단계">
            {['링크 불러오기','곡 확인·선택','YouTube로 옮기기'].map((label,i) => <li key={label} className={step >= i+1 ? 'active' : ''} aria-current={step === i+1 ? 'step' : undefined}>
              <span>{step > i+1 ? <Check size={14}/> : `0${i+1}`}</span>{label}
            </li>)}
          </ol>

          <section className="surface source-panel" aria-labelledby="source-heading">
            <div className="section-heading"><span className="section-icon"><ListMusic size={20}/></span><div><h2 id="source-heading">어떤 플레이리스트를 옮길까요?</h2><p>지니뮤직의 공유 링크를 붙여넣어주세요. 로그인 없이 목록을 먼저 볼 수 있어요.</p></div></div>
            <form onSubmit={handleParse}>
              <label htmlFor="genie-url">지니뮤직 플레이리스트 URL</label>
              <div className="url-row">
                <input id="genie-url" type="text" inputMode="url" autoComplete="url" placeholder="https://www.genie.co.kr/…" value={url} onChange={e=>{setUrl(e.target.value);setError('');}} disabled={busy} aria-describedby="url-help" aria-invalid={!!error && !normalizeGenieUrl(url)}/>
                <button className="primary-button" disabled={busy} type="submit">{loading ? <Loader2 className="spin" size={18}/> : <ArrowRight size={18}/>} {loading ? '목록 불러오는 중' : songs.length ? '다시 불러오기' : '곡 불러오기'}</button>
              </div>
              <p id="url-help" className="field-help">지니뮤직 → 내 플레이리스트 → 공유 → 링크 복사</p>
            </form>
            {dirty && <p className="notice">링크가 바뀌었어요. 새 목록을 불러온 뒤 옮겨주세요.</p>}
          </section>

          {error && <div className="error-notice" role="alert">{error}</div>}

          {songs.length === 0 && !loading && <div className="empty-guide">
            <span className="empty-icon"><Music2 size={30}/></span><h2>모아둔 취향을, 다시 찾을 필요 없이</h2>
            <p>링크를 불러오면 곡 목록이 여기에 나타나요.<br/>옮길 곡을 고르고, 잘못 연결될 영상은 직접 지정할 수 있어요.</p>
          </div>}

          {songs.length > 0 && <div className="conversion-layout">
            <section className="surface songs-panel">
              <SongList key={parsedUrl} songs={songs} selected={selected} onToggle={toggle} onSelectAll={all=>setSelected(all ? new Set(songs.map((_,i)=>i)) : new Set())} overrides={overrides} onOverride={(i,value)=>setOverrides(prev=>({...prev,[i]:value}))} outcomes={outcomes} disabled={busy || !!result}/>
            </section>
            <aside className="surface destination-panel" aria-labelledby="destination-heading">
              <div className="destination-icon"><Youtube size={26}/></div>
              <h2 id="destination-heading">새 재생목록</h2><p className="muted">YouTube 계정에 비공개로 만들어요.</p>
              <div className="selection-count"><strong>{selected.size}</strong><span> / {songs.length}곡 선택</span></div>
              <label htmlFor="playlist-title">재생목록 이름</label>
              <input id="playlist-title" value={title} maxLength={150} onChange={e=>setTitle(e.target.value)} disabled={busy || !!result} placeholder="나의 새로운 플레이리스트"/>
              {!accessToken && <div className="connect-hint"><p>곡을 확인했다면 Google 계정을 연결해주세요.</p><LoginButton onLoginSuccess={handleLogin}/></div>}
              {invalidOverrides.length > 0 && <p className="error-text" role="alert">직접 지정한 영상 링크 {invalidOverrides.length}개를 확인해주세요.</p>}
              {!selected.size && <p className="notice">옮길 곡을 하나 이상 선택해주세요.</p>}
              {selected.size>200 && <p className="notice">한 번에 최대 200곡까지 선택해주세요.</p>}
              {!result && <button type="button" className="primary-button convert-button" onClick={handleConvert} disabled={busy || !accessToken || !selected.size || selected.size>200 || dirty || invalidOverrides.length>0}>
                {converting ? <Loader2 className="spin" size={18}/> : <Youtube size={18}/>} {converting ? '음악을 옮기는 중' : `${selected.size}곡 옮기기`}
              </button>}
              {converting && <div className="conversion-status" role="status"><span className="pulse-dot"/>선택한 곡을 검색하고 추가하고 있어요.<br/><small>완료되면 곡별 결과를 보여드릴게요. 창을 닫지 말아주세요.</small></div>}
              {result && <div className="result-panel" role="status">
                {result.successCount ? <CheckCircle2 size={22}/> : <AlertCircle size={22}/>}<h3>{result.successCount ? `${result.successCount}곡을 옮겼어요` : '곡을 옮기지 못했어요'}</h3>
                <p>{result.failCount ? `${result.failCount}곡은 확인이 필요해요. 목록에서 실패 이유를 확인해주세요.` : '선택한 음악이 새 재생목록에 담겼어요.'}</p>
                {result.warning && <p className="notice">{result.warning}</p>}
                <a href={result.playlistUrl} target="_blank" rel="noopener noreferrer" className="primary-button">YouTube에서 열기 <ExternalLink size={16}/></a>
                <button type="button" className="text-button" onClick={copyResult}>{copied ? '링크를 복사했어요' : '재생목록 링크 복사'}</button>
                <button type="button" className="text-button" onClick={reset}>다른 목록 옮기기</button>
              </div>}
              <p className="privacy-note"><ShieldCheck size={15}/>원본 지니 플레이리스트는 바뀌지 않아요.</p>
            </aside>
          </div>}
        </>}
        {tab === 'history' && <HistoryView userId={profile?.userId}/>}
        {tab === 'errors' && <ErrorLogView userId={profile?.userId}/>}
        <footer className="site-footer">GENIE2YT <span>취향은 그대로, 듣는 곳만 새롭게.</span></footer>
      </main>
    </div>
  );
}

