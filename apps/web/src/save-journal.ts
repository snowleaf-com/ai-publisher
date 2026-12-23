export type SaveRecord = { id: string; phase: 'images' | 'draft' | 'saved' };
const DB_NAME = 'publisher-save-journal';
const STORE = 'operations';
const KEY = 'current';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('storage_blocked'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, resolve: (value: T) => void) => void): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result: T;
      work(tx.objectStore(STORE), value => { result = value; });
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('storage_failed'));
      tx.onerror = () => { /* The transaction abort handler reports the error. */ };
    });
  } finally { db.close(); }
}

export function readSaveRecord(): Promise<SaveRecord | null> {
  return transaction('readonly', (store, done) => {
    const request = store.get(KEY);
    request.onsuccess = () => done((request.result as SaveRecord | undefined) ?? null);
  });
}

// add() atomically refuses another tab's unfinished or unacknowledged operation.
export function beginSave(record: SaveRecord): Promise<void> {
  return transaction('readwrite', store => { store.add(record, KEY); });
}

export function updateSave(id: string, phase: SaveRecord['phase']): Promise<boolean> {
  return transaction('readwrite', (store, done) => {
    const request = store.get(KEY);
    request.onsuccess = () => {
      const current = request.result as SaveRecord | undefined;
      if (current?.id !== id) { done(false); return; }
      store.put({id, phase}, KEY);
      done(true);
    };
  });
}

export function clearSave(id: string): Promise<boolean> {
  return transaction('readwrite', (store, done) => {
    const request = store.get(KEY);
    request.onsuccess = () => {
      const current = request.result as SaveRecord | undefined;
      if (current?.id !== id) { done(false); return; }
      store.delete(KEY);
      done(true);
    };
  });
}

// Lock is also held while acknowledging an old operation, never only during writes.
export async function withSaveLock<T>(work: () => Promise<T>): Promise<T> {
  if (!navigator.locks) throw new Error('locks_unavailable');
  return navigator.locks.request('publisher-save', {ifAvailable:true}, async lock => {
    if (!lock) throw new Error('save_in_progress');
    return work();
  });
}
