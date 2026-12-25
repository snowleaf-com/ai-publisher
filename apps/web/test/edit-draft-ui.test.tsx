// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { clearEditDraft, readEditDraft, writeEditDraft, type EditDraft } from '../src/edit-draft';
import * as editDraftStore from '../src/edit-draft';

vi.mock('../src/save-journal',()=>({
  readSaveRecord:vi.fn(async()=>null), beginSave:vi.fn(), updateSave:vi.fn(), clearSave:vi.fn(), withSaveLock:vi.fn(),
}));
import { App } from '../src/App';
import { clearSave, readSaveRecord, withSaveLock } from '../src/save-journal';

globalThis.indexedDB=indexedDB;
const initial:EditDraft={title:'保存した題名',content:'保存した本文',note:'保存したメモ',tags:['tag1'],photos:[{id:'image1',blob:new Blob(['photo'],{type:'image/jpeg'})}],photosMissing:false};
let root:Root;
let container:HTMLDivElement;
async function waitFor(predicate:()=>boolean) {
  for(let i=0;i<80;i++){
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10));});
    if(predicate())return;
  }
  throw new Error('Timed out waiting for UI');
}
beforeEach(async()=>{
  const previous=await readEditDraft();if(previous)await clearEditDraft(previous.revision);
  vi.mocked(readSaveRecord).mockResolvedValue(null);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({tags:[{id:'tag1',label:'タグ'}],required:true})})));
  URL.createObjectURL=vi.fn(()=> 'blob:test');URL.revokeObjectURL=vi.fn();
  container=document.createElement('div');document.body.append(container);root=createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('editing draft restoration',()=>{
  it('restores a saved draft including selected tag and photo without wiping it during startup',async()=>{
    await writeEditDraft(null,initial);
    await act(async()=>root.render(<StrictMode><App/></StrictMode>));
    await waitFor(()=>container.querySelector('input[placeholder="記事のタイトル"]')?.getAttribute('disabled')===null && container.textContent?.includes('途中保存済み')===true);
    const title=container.querySelector<HTMLInputElement>('input[placeholder="記事のタイトル"]');
    const body=container.querySelector<HTMLTextAreaElement>('textarea[placeholder^="今日のこと"]');
    const note=container.querySelector<HTMLTextAreaElement>('textarea[placeholder^="例："]');
    expect(title?.value).toBe(initial.title);expect(body?.value).toBe(initial.content);expect(note?.value).toBe(initial.note);
    expect(container.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(true);
    expect(container.querySelector('img[alt="写真 1"]')).not.toBeNull();
    expect((await readEditDraft())?.draft.title).toBe(initial.title);
  });
  it('stores edited text so a later page load can restore it',async()=>{
    await act(async()=>root.render(<StrictMode><App/></StrictMode>));
    await waitFor(()=>container.textContent?.includes('途中保存済み')===true);
    const title=container.querySelector<HTMLInputElement>('input[placeholder="記事のタイトル"]')!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(title,'途中の記事');
      title.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await waitFor(()=>container.textContent?.includes('途中保存済み')===true);
    expect((await readEditDraft())?.draft.title).toBe('途中の記事');
  });
  it('clears the persisted edit after acknowledging a completed CMS save',async()=>{
    await writeEditDraft(null,initial);
    vi.mocked(readSaveRecord).mockResolvedValue({id:'p123456789012',phase:'saved'});
    vi.mocked(clearSave).mockResolvedValue(true);
    vi.mocked(withSaveLock).mockImplementation(async work=>work());
    vi.stubGlobal('confirm',vi.fn(()=>true));
    await act(async()=>root.render(<StrictMode><App/></StrictMode>));
    await waitFor(()=>container.textContent?.includes('保存が完了しました')===true && container.textContent.includes('途中保存済み'));
    const button=Array.from(container.querySelectorAll('button')).find(element=>element.textContent==='新しい記事を作成');
    expect(button).toBeDefined();
    await act(async()=>button!.click());
    await waitFor(()=>!container.textContent?.includes('保存が完了しました') && (container.querySelector<HTMLInputElement>('input[placeholder="記事のタイトル"]')?.value===''));
    await waitFor(()=>container.textContent?.includes('途中保存済み')===true);
    expect((await readEditDraft())?.draft.title ?? '').toBe('');
    expect((await readEditDraft())?.draft.photos ?? []).toHaveLength(0);
  });
  it('keeps the text and warns when storing photos fails',async()=>{
    await writeEditDraft(null,initial);
    vi.spyOn(editDraftStore,'writeEditDraft').mockRejectedValueOnce(new DOMException('full','QuotaExceededError'));
    await act(async()=>root.render(<App/>));
    await waitFor(()=>container.textContent?.includes('写真は端末の容量不足などで保存できません')===true);
    const restored=await readEditDraft();
    expect(restored?.draft.title).toBe(initial.title);
    expect(restored?.draft.photos).toHaveLength(0);
    expect(restored?.draft.photosMissing).toBe(true);
  });
});
