'use client';

const DB_NAME = 'studio_media_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'media_assets';

interface StoredMediaRecord {
  key: string;
  kind: 'dataUrl' | 'blob';
  value: string | Blob;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function saveMediaDataUrl(key: string, dataUrl: string): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredMediaRecord = {
        key,
        kind: 'dataUrl',
        value: dataUrl,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveMediaBlobFromUrl(key: string, blobUrl: string): Promise<boolean> {
  if (!blobUrl.startsWith('blob:')) return false;
  const db = await openMediaDb();
  if (!db) return false;
  try {
    const res = await fetch(blobUrl);
    if (!res.ok) return false;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const record: StoredMediaRecord = {
          key,
          kind: 'blob',
          value: blob,
          updatedAt: Date.now(),
        };
        store.put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

export async function loadMediaAsset(key: string): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const record = req.result as StoredMediaRecord | undefined;
        if (!record) return resolve(null);
        if (record.kind === 'dataUrl' && typeof record.value === 'string') {
          return resolve(record.value);
        }
        if (record.kind === 'blob' && record.value instanceof Blob) {
          return resolve(URL.createObjectURL(record.value));
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteMediaAsset(key: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteMediaByPrefix(prefix: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const record = cursor.value as StoredMediaRecord;
        if (record?.key && record.key.startsWith(prefix)) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function copyMediaByPrefix(fromPrefix: string, toPrefix: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  const entries: StoredMediaRecord[] = [];
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const record = cursor.value as StoredMediaRecord;
        if (record?.key && record.key.startsWith(fromPrefix)) {
          entries.push({
            ...record,
            key: `${toPrefix}${record.key.slice(fromPrefix.length)}`,
            updatedAt: Date.now(),
          });
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  if (entries.length === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of entries) {
        store.put(entry);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function buildSceneMediaKey(
  projectId: string,
  sceneId: string,
  slot: 'keyframe' | 'endKeyframe' | 'audio' | 'video'
): string {
  return `director:${projectId}:${sceneId}:${slot}`;
}
