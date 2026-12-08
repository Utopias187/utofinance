const DB_NAME = "utofinance";
const DB_VERSION = 1;
const STORE = "plan";
const KEY = "current";

export interface StoredRecord {
  version: number;
  savedAt: string;
  data: unknown;
}

let opening: Promise<IDBDatabase> | null = null;
let connection: IDBDatabase | null = null;

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      // Another tab upgrading the schema closes this connection; reopen lazily next time.
      db.onversionchange = () => {
        db.close();
        opening = null;
        connection = null;
      };
      connection = db;
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB is blocked by another open tab"));
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

export async function readRecord(): Promise<StoredRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  return promisify(tx.objectStore(STORE).get(KEY) as IDBRequest<StoredRecord | undefined>);
}

/**
 * With a connection already open the write is queued synchronously, which is
 * what lets a save started from a pagehide handler finish before unload.
 */
export async function writeRecord(record: StoredRecord): Promise<void> {
  const db = connection ?? (await openDb());
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put(record, KEY);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save to IndexedDB"));
    tx.onabort = () => reject(tx.error ?? new Error("Saving to IndexedDB was aborted"));
  });
}
