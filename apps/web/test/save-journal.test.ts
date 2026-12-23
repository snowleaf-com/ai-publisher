import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { beginSave, clearSave, readSaveRecord, updateSave, withSaveLock } from '../src/save-journal';

globalThis.indexedDB = indexedDB;

beforeEach(async () => {
  const current = await readSaveRecord();
  if (current) await clearSave(current.id);
});
afterEach(() => vi.unstubAllGlobals());

describe('save journal', () => {
  it('permits only one of two concurrent tabs to start', async () => {
    const results = await Promise.allSettled([
      beginSave({id:'first',phase:'images'}),
      beginSave({id:'second',phase:'images'}),
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
    expect((await readSaveRecord())?.phase).toBe('images');
  });
  it('persists the operation and prevents stale updates or removal', async () => {
    await beginSave({id:'first',phase:'images'});
    expect(await updateSave('other','draft')).toBe(false);
    expect(await clearSave('other')).toBe(false);
    expect(await updateSave('first','draft')).toBe(true);
    expect(await readSaveRecord()).toEqual({id:'first',phase:'draft'});
    expect(await clearSave('first')).toBe(true);
    expect(await readSaveRecord()).toBeNull();
  });
  it('never starts work when locking is unavailable or held by another tab', async () => {
    const work = vi.fn();
    vi.stubGlobal('navigator', {});
    await expect(withSaveLock(work)).rejects.toThrow('locks_unavailable');
    vi.stubGlobal('navigator', {locks:{request:(_name:string,_options:unknown,callback:(lock:null)=>unknown)=>callback(null)}});
    await expect(withSaveLock(work)).rejects.toThrow('save_in_progress');
    expect(work).not.toHaveBeenCalled();
  });
});
