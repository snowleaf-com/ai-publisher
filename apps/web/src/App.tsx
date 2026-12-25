import { useEffect, useRef, useState } from 'react';
import type { Tag } from '@publisher/core';
import './style.css';
import { beginSave, clearSave, readSaveRecord, updateSave, withSaveLock, type SaveRecord } from './save-journal';
import { clearEditDraft, readEditDraft, writeEditDraft, type EditDraft } from './edit-draft';

type Photo = { id: string; blob: Blob; url: string; uploaded?: string };
type Theme = 'light' | 'dark';
function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('publisher-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* Storage may be unavailable in private browsing. */ }
  return 'dark';
}
async function convert(file: File): Promise<Blob> {
  const url=URL.createObjectURL(file);
  try { const image=new Image(); image.src=url; await image.decode(); const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)); const canvas=document.createElement('canvas'); canvas.width=Math.round(image.naturalWidth*scale); canvas.height=Math.round(image.naturalHeight*scale); const ctx=canvas.getContext('2d'); if(!ctx) throw new Error(); ctx.drawImage(image,0,0,canvas.width,canvas.height); const blob=await new Promise<Blob | null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82)); if(!blob || blob.size>4_500_000) throw new Error(); return blob; } finally { URL.revokeObjectURL(url); }
}
type Suggestion = { title: string; body: string; summary: string };
function SuggestionPanel({disabled,onApply,note,setNote}: {disabled:boolean;onApply:(value:Suggestion)=>void;note:string;setNote:(value:string)=>void}) {
  const [proposal,setProposal]=useState<Suggestion|null>(null); const [loading,setLoading]=useState(false); const [message,setMessage]=useState(''); const inFlight=useRef(false);
  async function generate() {
    if (inFlight.current || !note.trim()) { if (!note.trim()) setMessage('メモを入力してください。'); return; }
    inFlight.current=true;setLoading(true);setMessage('');
    try {
      const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note})});
      const result=await response.json() as Suggestion & {error?:string};
      if (!response.ok) throw new Error(result.error || '記事案を生成できませんでした。');
      setProposal(result);
    } catch(error) {setMessage(error instanceof Error?error.message:'記事案を生成できませんでした。');}
    finally {inFlight.current=false;setLoading(false);}
  }
  return <div className="ai-box"><div className="section-heading"><span>AI</span><div><h2>AIで記事案をつくる</h2><p>入力したメモだけをCloudflareのAIに送信します。写真は送信しません。</p></div></div><label className="field">メモ<textarea rows={5} maxLength={8000} value={note} disabled={disabled||loading} onChange={e=>setNote(e.target.value)} placeholder="例：海辺のカフェに行った。コーヒーがおいしかった。" /></label><button className="ai-button" disabled={disabled||loading} onClick={()=>void generate()}>{loading?'生成中…':'記事案を生成'}</button><p className="ai-hint">Cloudflare Workers AIの無料枠を利用します。有料プランでは無料枠を超えると課金されます。</p>{message&&<p className="error" role="alert">{message}</p>}{proposal&&<div className="suggestion"><p className="suggestion-label">記事案 · 内容を確認してください</p><h3>{proposal.title}</h3><p className="preview-text">{proposal.body}</p><p className="summary-label">概要（参考）</p><p className="preview-text">{proposal.summary}</p><p className="ai-hint">概要は参考表示です。下書きには保存されません。</p><button className="apply-button" disabled={disabled||loading} onClick={()=>onApply(proposal)}>タイトルと本文に反映</button></div>}</div>;
}
export function App() {
  const [theme,setTheme]=useState<Theme>(initialTheme);
  useEffect(()=>{document.documentElement.dataset.theme=theme; try {localStorage.setItem('publisher-theme',theme);} catch { /* The theme still works for this session. */ }},[theme]);
  const [title,setTitle]=useState(''); const [content,setContent]=useState(''); const [photos,setPhotos]=useState<Photo[]>([]); const [tags,setTags]=useState<Tag[]>([]); const [selected,setSelected]=useState<string[]>([]); const [required,setRequired]=useState(false); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [success,setSuccess]=useState(''); const [locked,setLocked]=useState(false); const [tagError,setTagError]=useState(''); const saving=useRef(false);
  const [note,setNote]=useState(''); const [editorEpoch,setEditorEpoch]=useState(0); const [draftReady,setDraftReady]=useState(false); const [photosMissing,setPhotosMissing]=useState(false); const [draftStatus,setDraftStatus]=useState('編集中の内容を読み込み中…');
  const draftRevision=useRef<string|null>(null); const draftQueue=useRef<Promise<void>>(Promise.resolve()); const draftBlocked=useRef(false); const draftSequence=useRef(0);
  const [record,setRecord]=useState<SaveRecord|null>(null); const [journalReady,setJournalReady]=useState(false); const [recoveryMessage,setRecoveryMessage]=useState('');
  useEffect(()=>{
    let active=true;
    readEditDraft().then(entry=>{
      if(!active)return;
      if(entry){
        draftRevision.current=entry.revision;
        setTitle(entry.draft.title);setContent(entry.draft.content);setNote(entry.draft.note);setSelected(entry.draft.tags);setPhotosMissing(entry.draft.photosMissing);
        setPhotos(entry.draft.photos.map(p=>({...p,url:URL.createObjectURL(p.blob)})));
        setDraftStatus(entry.draft.photosMissing?'文章を復元しました。一部の写真は保存できていません。':'前回の編集内容を復元しました。');
      } else setDraftStatus('編集内容はこの端末に保存されます。');
      setDraftReady(true);
    }).catch(()=>{if(active){draftBlocked.current=true;setDraftStatus('途中保存を利用できません。画面を閉じると編集内容が消えます。');setDraftReady(true);}});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!draftReady || draftBlocked.current)return;
    const draft:EditDraft={title,content,note,tags:selected,photos:photos.map(({id,blob,uploaded})=>({id,blob,uploaded})),photosMissing};
    const sequence=++draftSequence.current;
    const report=(message:string)=>{if(sequence===draftSequence.current)setDraftStatus(message);};
    setDraftStatus('この端末に保存中…');
    draftQueue.current=draftQueue.current.then(async()=>{
      if(draftBlocked.current || sequence!==draftSequence.current)return;
      try {draftRevision.current=await writeEditDraft(draftRevision.current,draft);report(draft.photosMissing?'文章は途中保存済み。前回保存できなかった写真を選び直してください。':'この端末に途中保存済み');}
      catch(error){
        if(error instanceof Error && error.message==='draft_conflict'){draftBlocked.current=true;setDraftStatus('別の画面で編集内容が変更されました。この画面は途中保存できません。');return;}
        if(draft.photos.length){
          try {draftRevision.current=await writeEditDraft(draftRevision.current,{...draft,photos:[],photosMissing:true});report('文章は途中保存済み。写真は端末の容量不足などで保存できません。');return;} catch (fallbackError) { if(fallbackError instanceof Error && fallbackError.message==='draft_conflict'){draftBlocked.current=true;setDraftStatus('別の画面で編集内容が変更されました。この画面は途中保存できません。');return;} }
        }
        report('途中保存できません。端末の空き容量やブラウザの設定を確認してください。');
      }
    });
  },[draftReady,title,content,note,selected,photos,photosMissing]);
  useEffect(()=>{readSaveRecord().then(value=>{setRecord(value);if(value)setLocked(true);setJournalReady(true);}).catch(()=>{setLocked(true);setError('保存状態を確認できません。このブラウザのストレージ設定を確認してください。');});},[]);
  useEffect(()=>{fetch('/api/tags').then(async r=>{if(!r.ok) throw new Error(); return r.json() as Promise<{tags:Tag[];required:boolean}>}).then(d=>{setTags(d.tags);setRequired(d.required)}).catch(()=>setTagError('タグ情報を取得できません。再読み込みしてください。'));},[]);
  async function addPhotos(files: FileList | null) { if(!files) return; if(photos.length+files.length>10){setError('写真は10枚まで選べます。');return;} setBusy(true);setError('');try{const added:Photo[]=[]; for(const f of Array.from(files)){ const blob=await convert(f);added.push({id:crypto.randomUUID(),blob,url:URL.createObjectURL(blob)}); } setPhotos(p=>[...p,...added]);setPhotosMissing(false);}catch{setError('写真を変換できませんでした。別の画像をお試しください。');}finally{setBusy(false);} }
  function move(index:number,dir:number){setPhotos(current=>{const copy=[...current];const to=index+dir;if(to<0||to>=copy.length)return current;[copy[index],copy[to]]=[copy[to],copy[index]];return copy;});}
  async function checkSave() {
    if (!record || record.phase === 'images') return;
    setBusy(true); setRecoveryMessage('');
    try {
      const response=await fetch(`/api/drafts/${record.id}`,{cache:'no-store'});
      if (!response.ok) throw new Error();
      const result=await response.json() as {status?:string};
      setRecoveryMessage(result.status==='found' ? '同じ記事IDがCMSで見つかりました。内容と公開状態はCMSで確認してください。' : '保存を確認できませんでした。反映待ちや権限不足の可能性もあるため、CMSで確認してください。');
    } catch { setRecoveryMessage('保存状態を取得できませんでした。CMSで確認してください。'); }
    finally { setBusy(false); }
  }
  async function acknowledgeSave() {
    if (!record) return;
    const prompt=record.phase==='saved' ? '新しい記事の作成を始めますか？現在の入力内容は消去されます。' : 'CMSで記事と画像の登録状況を確認しましたか？未完了の処理がないことを確認してから、新しい記事を作成してください。';
    if (!window.confirm(prompt)) return;
    setBusy(true); setError('');
    try {
      await withSaveLock(async()=>{
        if(record.phase==='saved'){
          await draftQueue.current;
          if(draftBlocked.current)throw new Error('draft_conflict');
          await clearEditDraft(draftRevision.current);draftRevision.current=null;
        }
        if(!await clearSave(record.id)) throw new Error('record_changed');
      });
      setRecord(null);setLocked(false);setRecoveryMessage('');setSuccess('');
      if(record.phase==='saved'){setTitle('');setContent('');setNote('');setEditorEpoch(current=>current+1);setSelected([]);setPhotosMissing(false);setPhotos(current=>{current.forEach(p=>URL.revokeObjectURL(p.url));return [];});}
    } catch { setError('別のタブで保存中か、保存記録を確認できません。少し待ってから確認してください。'); }
    finally { setBusy(false); }
  }
  async function save() {
    if(saving.current || locked || !journalReady || !draftReady)return;
    if(!title.trim()||!content.trim()||(required&&!selected.length)){setError('タイトル、本文、必須のタグを入力してください。');return;}
    if(tagError){setError(tagError);return;}
    saving.current=true;setBusy(true);setError('');setSuccess('');
    let started=false; const id='p'+crypto.randomUUID().replaceAll('-',''); let phase:SaveRecord['phase']='images';
    try {
      await withSaveLock(async()=>{
        await beginSave({id,phase}); started=true;setRecord({id,phase});setLocked(true);
        const urls:string[]=[];
        for(const p of photos){
          if(p.uploaded){urls.push(p.uploaded);continue;}
          const r=await fetch('/api/images',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:p.blob});
          const result=await r.json() as {url?:string;error?:string};
          if(!r.ok||!result.url)throw new Error(result.error || '画像の登録に失敗しました。');
          urls.push(result.url);setPhotos(current=>current.map(x=>x.id===p.id?{...x,uploaded:result.url}:x));
        }
        phase='draft'; if(!await updateSave(id,phase))throw new Error('保存記録を確認できません。');setRecord({id,phase});
        const r=await fetch('/api/drafts',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,title,content,tags:selected,images:urls})});
        const result=await r.json() as {error?:string};if(!r.ok)throw new Error(result.error || '保存結果を確認できません。');
        phase='saved';if(!await updateSave(id,phase))throw new Error('保存記録を確認できません。');setRecord({id,phase});
        setSuccess(`下書きを保存しました。記事ID: ${id}`);
      });
    } catch(e) {
      if(started){setError(e instanceof Error?e.message:'通信結果を確認できません。');setLocked(true);setRecord({id,phase});}
      else {
        try { const existing=await readSaveRecord();if(existing){setRecord(existing);setLocked(true);setError('別の保存処理が残っています。状態を確認してください。');}else setError('保存を開始できません。別のタブでの保存やブラウザのストレージ設定を確認してください。'); }
        catch {setLocked(true);setError('保存記録を利用できないため、保存を開始できません。');}
      }
    } finally {saving.current=false;setBusy(false);}
  }
  return <main><header><div><p className="eyebrow"><span className="wordmark">P</span> AI PUBLISHER <span className="workspace-label">/ &nbsp; WORKSPACE</span></p><h1>記事をつくる</h1><p className="sub">写真とことばを、ひとつの記事に。</p></div><div className="header-actions"><span className="badge"><span aria-hidden="true">●</span> 下書き作成</span><button className="theme-toggle" type="button" aria-label={theme==='dark'?'ライトモードに切り替え':'ダークモードに切り替え'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}><span aria-hidden="true">{theme==='dark'?'☀':'☾'}</span><span className="theme-label">{theme==='dark'?'ライト':'ダーク'}</span></button></div></header><div className="layout"><section className="panel"><div className="section-heading"><span>01</span><div><h2>写真</h2><p>最初の写真がアイキャッチになります</p></div></div><label className="upload"><span className="upload-icon" aria-hidden="true">＋</span><span className="upload-title">写真を選ぶ</span><span className="upload-caption">最大10枚まで追加できます</span><input type="file" accept="image/*" multiple disabled={busy||locked||!draftReady} onChange={e=>{void addPhotos(e.target.files);e.target.value='';}} /></label><div className="photos">{photos.map((p,i)=><div className="photo" key={p.id}><img src={p.url} alt={`写真 ${i+1}`}/><div><button disabled={busy||locked||i===0} onClick={()=>move(i,-1)} aria-label="前へ">←</button><button disabled={busy||locked||i===photos.length-1} onClick={()=>move(i,1)} aria-label="後へ">→</button><button disabled={busy||locked} onClick={()=>{URL.revokeObjectURL(p.url);setPhotos(x=>x.filter(a=>a.id!==p.id));}} aria-label="削除">×</button></div></div>)}</div><div className="divider"/><SuggestionPanel key={editorEpoch} disabled={busy||locked||!draftReady} note={note} setNote={setNote} onApply={proposal=>{if((title.trim()||content.trim())&&!window.confirm('入力済みのタイトルと本文を生成案に置き換えますか？'))return;setTitle(proposal.title);setContent(proposal.body);}}/><div className="divider"/><div className="section-heading"><span>02</span><div><h2>記事</h2><p>メモを整理して、本文を書きましょう</p></div></div><label className="field">タイトル <b>必須</b><input value={title} disabled={busy||locked||!draftReady} maxLength={200} onChange={e=>setTitle(e.target.value)} placeholder="記事のタイトル" /></label><label className="field">本文 <b>必須</b><textarea value={content} disabled={busy||locked||!draftReady} onChange={e=>setContent(e.target.value)} placeholder="今日のこと、伝えたいことを入力..." rows={12}/></label>{tagError && <p className="error">{tagError}</p>}{(tags.length>0||required)&&<fieldset disabled={busy||locked||!draftReady}><legend>タグ {required&&<b>必須</b>}</legend><div className="tags">{tags.map(tag=><label key={tag.id}><input type="checkbox" checked={selected.includes(tag.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,tag.id]:s.filter(x=>x!==tag.id))}/>{tag.label}</label>)}</div>{required&&!tags.length&&<p>選択できるタグがありません。投稿先の設定を確認してください。</p>}</fieldset>}<div className="actions"><p className="draft-status" role="status">{draftStatus}</p>{record&&<div className="recovery" role="status"><strong>{record.phase==='saved'?'保存が完了しました':'前回の保存状況を確認してください'}</strong><p>記事ID: {record.id}</p>{record.phase==='images'?<p>画像登録の途中で中断した可能性があります。新しい記事を作る前に、CMSのメディアを確認してください。</p>:record.phase==='draft'?<p>記事の保存結果が不明です。再送せず、CMSで記事と画像を確認してください。</p>:<p>次の記事を作成できます。</p>}{record.phase==='draft'&&<button className="apply-button" disabled={busy} onClick={()=>void checkSave()}>保存状況を確認</button>}{recoveryMessage&&<p>{recoveryMessage}</p>}<button className="apply-button" disabled={busy} onClick={()=>void acknowledgeSave()}>{record.phase==='saved'?'新しい記事を作成':'CMSで確認して続ける'}</button></div>}{error&&<p className="error" role="alert">{error}</p>}{success&&<p className="notice" role="status">{success}</p>}<button className="primary" disabled={busy||locked||!journalReady||!draftReady||!!tagError} onClick={()=>void save()}>{busy?'処理中…':'下書きを保存'}</button><p>保存先はmicroCMSの下書きです。</p></div></section><aside className="panel preview"><div className="preview-topline"><span>ARTICLE PREVIEW</span><span>● &nbsp; LIVE</span></div><div className="section-heading"><span>03</span><div><h2>プレビュー</h2><p>投稿前に仕上がりを確認</p></div></div>{photos[0]&&<img className="cover" src={photos[0].url} alt="アイキャッチ"/>}<h3>{title||'タイトルがここに入ります'}</h3><p className="preview-text">{content||'本文がここに表示されます。'}</p>{photos.slice(1).map(p=><img className="cover" key={p.id} src={p.url} alt="記事の写真" />)}</aside></div><footer>AI Publisher · Draft workspace</footer></main>
}
