import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { clearEditDraft, readEditDraft, writeEditDraft, type EditDraft } from '../src/edit-draft';

globalThis.indexedDB = indexedDB;
const draft:EditDraft={title:'題名',content:'本文',note:'メモ',tags:['tag'],photos:[{id:'photo',blob:new Blob(['image'],{type:'image/jpeg'})}],photosMissing:false};
beforeEach(async()=>{const entry=await readEditDraft();if(entry)await clearEditDraft(entry.revision);});
describe('local edit drafts',()=>{
  it('restores text, tags, notes and photos across database openings',async()=>{
    const revision=await writeEditDraft(null,draft);
    const entry=await readEditDraft();
    expect(entry?.revision).toBe(revision);
    expect(entry?.draft.title).toBe('題名');expect(entry?.draft.note).toBe('メモ');
    expect(entry?.draft.tags).toEqual(['tag']);expect(entry?.draft.photos[0].blob.size).toBe(5);
    await clearEditDraft(revision);expect(await readEditDraft()).toBeNull();
  });
  it('rejects a stale tab rather than overwriting or deleting another draft',async()=>{
    const original=await writeEditDraft(null,draft);
    const updated=await writeEditDraft(original,{...draft,title:'更新'});
    await expect(writeEditDraft(original,draft)).rejects.toThrow('draft_conflict');
    await expect(clearEditDraft(original)).rejects.toThrow('draft_conflict');
    expect((await readEditDraft())?.draft.title).toBe('更新');
    await clearEditDraft(updated);
    await expect(writeEditDraft(original,draft)).rejects.toThrow('draft_conflict');
  });
  it('preserves a warning when photos could not be stored',async()=>{
    await writeEditDraft(null,{...draft,photos:[],photosMissing:true});
    expect((await readEditDraft())?.draft.photosMissing).toBe(true);
  });
});
