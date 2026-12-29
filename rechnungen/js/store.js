'use strict';
/*
 * Lokale Datenhaltung: IndexedDB (bevorzugt), sonst localStorage, sonst nur Arbeitsspeicher.
 * Alle Daten bleiben auf dem Gerät – es gibt keinen Server.
 */
(function (RA) {
  const DB_NAME = 'rechnungen-app';
  const DB_VERSION = 2;
  const STORES = ['settings', 'customers', 'docs', 'articles', 'log', 'meta'];

  const req2promise = (req) => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  function openIDB() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) { reject(new Error('IndexedDB nicht verfügbar')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
        // Version 1 speicherte Rechnungen im Store "invoices" -> nach "docs" übernehmen
        if (db.objectStoreNames.contains('invoices')) {
          const tx = req.transaction;
          tx.objectStore('invoices').getAll().onsuccess = (e) => {
            const docs = tx.objectStore('docs');
            for (const d of e.target.result || []) docs.put(Object.assign({ docType: 'invoice' }, d));
            db.deleteObjectStore('invoices');
          };
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB-Fehler'));
      req.onblocked = () => reject(new Error('Datenbank ist blockiert (App in anderem Tab geöffnet?)'));
    });
  }

  class IDBBackend {
    constructor(db) { this.db = db; this.kind = 'indexeddb'; }
    getAll(store) { return req2promise(this.db.transaction(store, 'readonly').objectStore(store).getAll()); }
    write(store, fn) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(store, 'readwrite');
        const os = tx.objectStore(store);
        fn(os);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Speichern abgebrochen (Speicher voll?)'));
      });
    }
    put(store, obj) { return this.write(store, (os) => os.put(obj)); }
    putMany(store, objs) { return this.write(store, (os) => objs.forEach((o) => os.put(o))); }
    delete(store, id) { return this.write(store, (os) => os.delete(id)); }
    clear(store) { return this.write(store, (os) => os.clear()); }
  }

  class LocalStorageBackend {
    constructor() { this.kind = 'localstorage'; }
    key(store) { return 'rechnungen-app:' + store; }
    migrate() {
      const old = localStorage.getItem(this.key('invoices'));
      if (old && !localStorage.getItem(this.key('docs'))) { localStorage.setItem(this.key('docs'), old); localStorage.removeItem(this.key('invoices')); }
    }
    read(store) { try { return JSON.parse(localStorage.getItem(this.key(store)) || '{}'); } catch (e) { return {}; } }
    save(store, map) {
      try {
        localStorage.setItem(this.key(store), JSON.stringify(map));
      } catch (e) {
        if (e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014)) {
          throw new Error('Der Speicher dieses Browsers ist voll – die Änderung wurde nicht gespeichert. Bitte unter „Daten“ eine Datensicherung erstellen und die App über ihre Web-Adresse nutzen (dort ist viel mehr Platz).');
        }
        throw e;
      }
    }
    /** Ungefähr belegter Platz in Byte (localStorage zählt UTF-16, also 2 Byte je Zeichen). */
    usage() {
      let n = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('rechnungen-app:')) n += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
      return n;
    }
    async getAll(store) { return Object.values(this.read(store)); }
    async put(store, obj) { const m = this.read(store); m[obj.id] = obj; this.save(store, m); }
    async putMany(store, objs) { const m = this.read(store); objs.forEach((o) => { m[o.id] = o; }); this.save(store, m); }
    async delete(store, id) { const m = this.read(store); delete m[id]; this.save(store, m); }
    async clear(store) { localStorage.removeItem(this.key(store)); }
  }

  class MemoryBackend {
    constructor() { this.kind = 'memory'; this.data = {}; }
    map(store) { return (this.data[store] = this.data[store] || {}); }
    async getAll(store) { return Object.values(this.map(store)).map((o) => JSON.parse(JSON.stringify(o))); }
    async put(store, obj) { this.map(store)[obj.id] = JSON.parse(JSON.stringify(obj)); }
    async putMany(store, objs) { for (const o of objs) await this.put(store, o); }
    async delete(store, id) { delete this.map(store)[id]; }
    async clear(store) { this.data[store] = {}; }
  }

  async function open() {
    try {
      return new IDBBackend(await openIDB());
    } catch (e) {
      try {
        localStorage.setItem('rechnungen-app:test', '1');
        localStorage.removeItem('rechnungen-app:test');
        const ls = new LocalStorageBackend();
        ls.migrate();
        return ls;
      } catch (e2) {
        return new MemoryBackend();
      }
    }
  }

  RA.store = { open, STORES, MemoryBackend };
})(globalThis.RA = globalThis.RA || {});
