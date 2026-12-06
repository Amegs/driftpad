// IndexedDB storage: library tree (nodes), file contents, and binary blobs (PDFs, images).
const DB_NAME = "driftpad", VERSION = 2;
let dbp = null;

function open() {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("nodes")) d.createObjectStore("nodes", { keyPath: "id" });
      if (!d.objectStoreNames.contains("content")) d.createObjectStore("content", { keyPath: "id" });
      if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs", { keyPath: "id" });
      if (!d.objectStoreNames.contains("cards")) d.createObjectStore("cards", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function run(store, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    const r = fn(s);
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Storage transaction aborted"));
  });
}

export const get = (store, id) => run(store, "readonly", s => s.get(id));
export const put = (store, value) => run(store, "readwrite", s => s.put(value));
export const del = (store, id) => run(store, "readwrite", s => s.delete(id));
export const all = (store) => run(store, "readonly", s => s.getAll());
export const keys = (store) => run(store, "readonly", s => s.getAllKeys());

export const uid = (p = "") => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);

// Ask Safari to keep our data (home-screen apps are normally exempt from eviction anyway).
export async function persist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (_) {}
  return false;
}

// Delete blobs that no file references any more.
export async function collectGarbage() {
  try {
    const [contents, blobKeys, cards] = await Promise.all([all("content"), keys("blobs"), all("cards")]);
    const used = new Set();
    for (const c of contents) for (const b of c.blobs || []) used.add(b);
    for (const c of cards) { if (c.front) used.add(c.front); if (c.back) used.add(c.back); }
    for (const k of blobKeys) if (!used.has(k)) await del("blobs", k);
  } catch (_) {}
}
