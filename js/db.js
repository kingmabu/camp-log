// IndexedDB ラッパー
const DB_NAME = 'camp-log';
const DB_VERSION = 1;
const STORES = ['campgrounds', 'waterspots', 'trips', 'gear', 'shopping'];

let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function txRequest(storeName, mode, fn) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  }));
}

export const uuid = () => crypto.randomUUID();

export function getAll(store) {
  return txRequest(store, 'readonly', s => s.getAll());
}

export function get(store, id) {
  return txRequest(store, 'readonly', s => s.get(id));
}

export function put(store, value) {
  return txRequest(store, 'readwrite', s => s.put(value));
}

export function remove(store, id) {
  return txRequest(store, 'readwrite', s => s.delete(id));
}

export async function exportAll() {
  const data = { app: 'camp-log', version: DB_VERSION, exportedAt: new Date().toISOString() };
  for (const name of STORES) {
    data[name] = await getAll(name);
  }
  return data;
}

export async function importAll(data) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const name of STORES) {
      const store = tx.objectStore(name);
      store.clear();
      for (const item of (data[name] || [])) store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
