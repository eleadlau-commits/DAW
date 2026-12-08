// Recordings and pictures, kept as files in the browser's IndexedDB (they are too big for the
// app's ordinary storage). Each has an id that an item keeps as `media`.
// When IndexedDB isn't there (a private window in some browsers), files are kept in memory for
// this visit only, and `lasting` says so.

const DB = 'briktion-media';
const STORE = 'files';

export class Media {
  constructor() {
    this.memory = new Map();
    this.urls = new Map();
    this.lasting = typeof indexedDB !== 'undefined';
    this.db = null;
  }

  open() {
    if (!this.lasting) return Promise.resolve(null);
    if (this.db) return this.db;
    this.db = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { this.lasting = false; resolve(null); };
      } catch {
        this.lasting = false;
        resolve(null);
      }
    });
    return this.db;
  }

  async run(mode, fn) {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result ?? null);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async put(id, blob) {
    this.memory.set(id, blob);
    try {
      await this.run('readwrite', (s) => s.put(blob, id));
    } catch {
      // Kept in memory for this visit; the caller can warn.
      return false;
    }
    return true;
  }

  async get(id) {
    if (!id) return null;
    if (this.memory.has(id)) return this.memory.get(id);
    try {
      const blob = await this.run('readonly', (s) => s.get(id));
      if (blob) this.memory.set(id, blob);
      return blob || null;
    } catch {
      return null;
    }
  }

  // A blob: URL to show or play the file, made once per file.
  async url(id) {
    if (this.urls.has(id)) return this.urls.get(id);
    const blob = await this.get(id);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.urls.set(id, url);
    return url;
  }

  async keys() {
    try { return await this.run('readonly', (s) => s.getAllKeys()); } catch { return null; }
  }

  async remove(id) {
    if (!id) return;
    this.memory.delete(id);
    const url = this.urls.get(id);
    if (url) { URL.revokeObjectURL(url); this.urls.delete(id); }
    try { await this.run('readwrite', (s) => s.delete(id)); } catch { /* already gone */ }
  }
}
