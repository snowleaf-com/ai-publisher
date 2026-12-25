export type StoredPhoto = { id: string; blob: Blob; uploaded?: string };
export type EditDraft = { title: string; content: string; note: string; tags: string[]; photos: StoredPhoto[]; photosMissing: boolean };
type Entry = { revision: string; draft: EditDraft };
const DB_NAME = 'publisher-edit-draft';
const STORE = 'drafts';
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

async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value:T)=>void, fail:(error:Error)=>void)=>void): Promise<T> {
  const db=await openDatabase();
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction(STORE,mode); let result:T; let reason:Error|undefined;
      work(tx.objectStore(STORE),value=>{result=value;},error=>{reason=error;tx.abort();});
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(reason ?? tx.error ?? new Error('storage_failed'));
      tx.onerror=()=>{};
    });
  } finally {db.close();}
}

export function readEditDraft(): Promise<Entry|null> {
  return transact('readonly',(store,done)=>{const request=store.get(KEY);request.onsuccess=()=>done((request.result as Entry|undefined)??null);});
}

export function writeEditDraft(expected:string|null, draft:EditDraft): Promise<string> {
  return transact('readwrite',(store,done,fail)=>{
    const request=store.get(KEY);
    request.onsuccess=()=>{
      const current=request.result as Entry|undefined;
      if((current?.revision??null)!==expected){fail(new Error('draft_conflict'));return;}
      const revision=crypto.randomUUID();
      store.put({revision,draft} satisfies Entry,KEY);done(revision);
    };
  });
}

export function clearEditDraft(expected:string|null): Promise<void> {
  return transact('readwrite',(store,_done,fail)=>{
    const request=store.get(KEY);
    request.onsuccess=()=>{
      const current=request.result as Entry|undefined;
      if((current?.revision??null)!==expected){fail(new Error('draft_conflict'));return;}
      store.delete(KEY);
    };
  });
}
