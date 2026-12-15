import { useState } from 'react';
import { CheckCircle2, ChevronDown, Copy, Music2, Search, Youtube } from 'lucide-react';
import { getYouTubeVideoId } from '../lib/playlistInput';
import type { Song, ConversionItem } from '../utils/api';

interface Props {
  songs: Song[];
  selected: Set<number>;
  onToggle: (index: number) => void;
  onSelectAll: (selected: boolean) => void;
  overrides: Record<number, string>;
  onOverride: (index: number, value: string) => void;
  outcomes: Record<number, ConversionItem>;
  disabled?: boolean;
}
export function SongList({songs,selected,onToggle,onSelectAll,overrides,onOverride,outcomes,disabled}: Props) {
  const [query,setQuery] = useState('');
  const [copyStatus,setCopyStatus] = useState('');
  const [failedOnly,setFailedOnly] = useState(false);
  const hasResults = Object.keys(outcomes).length>0;
  const failures = Object.values(outcomes).filter(x=>!x.success);
  const filtered = songs.map((song,index)=>({song,index})).filter(({song,index}) =>
    `${song.title} ${song.artist}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    (!failedOnly || outcomes[index]?.success === false));

  async function copyList(onlyFailed=false) {
    const indices = onlyFailed ? songs.map((_,i)=>i).filter(i=>outcomes[i]?.success === false) : [...selected].sort((a,b)=>a-b);
    const text=indices.map(i=>`${songs[i].title} - ${songs[i].artist}${onlyFailed ? ` · ${outcomes[i].error || '추가 실패'}` : ''}`).join('\n');
    try { await navigator.clipboard.writeText(text); setCopyStatus(onlyFailed?'실패 목록을 복사했어요.':'선택한 곡을 복사했어요.'); }
    catch { setCopyStatus('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해주세요.'); }
  }

  return <div>
    <div className="song-list-heading"><div><h2>나의 곡 목록 <span>{songs.length}</span></h2><p className="muted">옮길 곡을 고르고 연결할 영상을 확인하세요.</p></div>
      <button className="icon-button" type="button" onClick={()=>copyList()} disabled={!selected.size} aria-label="선택한 곡 목록 복사"><Copy size={17}/></button>
    </div>
    <div className="list-toolbar">
      <label className="song-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="곡명 또는 아티스트 검색" aria-label="곡명 또는 아티스트 검색"/></label>
      {hasResults ? <button type="button" className="text-button" aria-pressed={failedOnly} onClick={()=>setFailedOnly(!failedOnly)}>{failedOnly?'전체 결과':'실패한 곡만'}</button> :
        <label className="select-all"><input type="checkbox" checked={selected.size===songs.length} disabled={disabled} onChange={e=>onSelectAll(e.target.checked)}/>전체 선택</label>}
    </div>
    {copyStatus && <p role="status" className="field-help">{copyStatus}</p>}
    {failures.length>0 && <div className="failure-summary"><span>{failures.length}곡을 옮기지 못했어요.</span><button type="button" className="text-button" onClick={()=>copyList(true)}>실패 목록 복사</button></div>}
    <div className="song-rows">
      {!filtered.length && <p className="no-results">해당하는 곡이 없어요. 검색어나 필터를 바꿔보세요.</p>}
      {filtered.map(({song,index})=>{
        const outcome=outcomes[index];
        const manual=overrides[index] || '';
        const invalid=!!manual.trim() && !getYouTubeVideoId(manual);
        return <article key={index} className={`song-row ${selected.has(index)?'selected':''}`}>
          <div className="song-row-main">
            <label className="song-check"><input id={`song-check-${index}`} type="checkbox" checked={selected.has(index)} disabled={disabled} onChange={()=>onToggle(index)} aria-label={`${song.title} 선택`}/><span>{String(index+1).padStart(2,'0')}</span></label>
            <div className="album-art">{song.albumImage ? <img src={song.albumImage} alt="" loading="lazy" referrerPolicy="no-referrer"/> : <Music2 size={19}/>}</div>
            <label htmlFor={`song-check-${index}`} className="song-info"><h3>{song.title}</h3><p>{song.artist}{song.album ? ` · ${song.album}` : ''}</p></label>
            <span className={`song-status ${outcome ? outcome.success?'success':'failed' : ''}`}>
              {outcome ? outcome.success?<><CheckCircle2 size={14}/>옮김</>:'확인 필요' : manual && !invalid?'직접 지정':'자동 매칭'}
            </span>
          </div>
          {outcome && <div className="song-outcome">
            {outcome.success && outcome.videoId ? <a href={`https://www.youtube.com/watch?v=${outcome.videoId}`} target="_blank" rel="noopener noreferrer"><Youtube size={14}/>{outcome.videoTitle || '연결된 영상 확인'}</a> : <p>{outcome.error || '연결할 영상을 찾지 못했어요.'}</p>}
          </div>}
          {!hasResults && <details className="manual-match"><summary>영상 직접 지정 <ChevronDown size={13}/></summary>
            <label htmlFor={`video-${index}`}>“{song.title}”에 연결할 YouTube 영상 URL</label>
            <input id={`video-${index}`} type="text" inputMode="url" value={manual} onChange={e=>onOverride(index,e.target.value)} disabled={disabled} placeholder="https://www.youtube.com/watch?v=…" aria-invalid={invalid} aria-describedby={`video-help-${index}`}/>
            <p id={`video-help-${index}`} className={invalid?'error-text':'field-help'}>{invalid?'유효한 YouTube 영상 링크를 입력해주세요.':'비워두면 자동으로 찾아요. 직접 지정한 영상은 검색 없이 사용합니다.'}</p>
          </details>}
        </article>;
      })}
    </div>
  </div>;
}

