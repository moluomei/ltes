/* ==========================================================================
   LTES M0 — fs-sync.js
   File System Access API: mirror state into a JSON file inside a
   user-authorized local directory. Pure front-end; no network, no backend.
   ========================================================================== */
(function (global) {
  'use strict';

  const LTES = global.LTES = global.LTES || {};
  const util = LTES.util;
  const Store = LTES.Store;
  const FS = (LTES.fsSync = {});

  const FILE_NAME = 'lras-data.json';
  const DB_NAME = 'ltes-fs-sync';
  const STORE_NAME = 'handles';
  const HANDLE_KEY = 'directory';
  const PICKER_ID = 'ltes-prototype';
  const PERM = { mode: 'readwrite' };

  const state = {
    supported: !!(global.showDirectoryPicker && global.indexedDB),
    status: 'unsupported', // unsupported | unbound | needs-permission | ready | error
    dirName: '',
    lastSync: null,
    error: ''
  };

  let dirHandle = null;
  let writeTimer = null;
  let serialize = Promise.resolve();

  function emit() {
    if (typeof FS.onStateChange === 'function') {
      try { FS.onStateChange(); } catch (error) { /* ignore */ }
    }
  }
  function setState(patch) { Object.assign(state, patch); emit(); }

  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
      const req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('打开 IndexedDB 失败')); };
    });
  }
  function idbPut(handle) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('保存目录句柄失败')); };
      });
    });
  }
  function idbGet() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error('读取目录句柄失败')); };
      });
    });
  }
  function idbDelete() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('清除目录句柄失败')); };
      });
    });
  }

  function queryPermission(handle) {
    if (!handle || typeof handle.queryPermission !== 'function') return Promise.resolve('denied');
    try { return Promise.resolve(handle.queryPermission(PERM)); } catch (e) { return Promise.resolve('denied'); }
  }
  function ensurePermission() {
    if (!dirHandle) return Promise.resolve(false);
    return queryPermission(dirHandle).then(function (r) { return r === 'granted'; }).catch(function () { return false; });
  }

  function buildPayload() {
    const st = (LTES.core && LTES.core.store && LTES.core.store.getState) ? LTES.core.store.getState() : Store.defaultState();
    const payload = Store.exportState(st);
    payload._syncAt = util.nowISO ? util.nowISO() : new Date().toISOString();
    return payload;
  }

  function performWrite() {
    if (!dirHandle) return Promise.resolve(false);
    return ensurePermission().then(function (ok) {
      if (!ok) {
        setState({ status: 'needs-permission', error: '目录写入权限已失效，请重新授权。' });
        return false;
      }
      const text = JSON.stringify(buildPayload(), null, 2);
      return dirHandle.getFileHandle(FILE_NAME, { create: true })
        .then(function (fh) { return fh.createWritable(); })
        .then(function (w) { return w.write(text).then(function () { return w.close(); }); })
        .then(function () {
          setState({ status: 'ready', lastSync: new Date().toISOString(), error: '' });
          return true;
        })
        .catch(function (error) {
          setState({ status: 'error', error: error && error.message ? error.message : String(error) });
          return false;
        });
    });
  }

  function enqueueWrite() {
    serialize = serialize.then(performWrite, performWrite);
    return serialize;
  }

  FS.supported = state.supported;
  FS.getState = function () {
    return { supported: state.supported, status: state.status, dirName: state.dirName, lastSync: state.lastSync, error: state.error };
  };

  FS.scheduleSync = function () {
    if (!dirHandle || state.status === 'unsupported') return;
    clearTimeout(writeTimer);
    writeTimer = setTimeout(function () { writeTimer = null; enqueueWrite(); }, 700);
  };
  FS.syncNow = function () { clearTimeout(writeTimer); writeTimer = null; return enqueueWrite(); };

  FS.restore = function () {
    if (!state.supported) { setState({ status: 'unsupported' }); return Promise.resolve(false); }
    return idbGet().then(function (handle) {
      if (!handle) { setState({ status: 'unbound' }); return false; }
      dirHandle = handle;
      state.dirName = handle.name || '本地目录';
      return queryPermission(handle).then(function (permission) {
        if (permission === 'granted') { setState({ status: 'ready', error: '' }); return true; }
        setState({ status: 'needs-permission', error: '' });
        return false;
      });
    }).catch(function (error) {
      setState({ status: 'error', error: error && error.message ? error.message : String(error) });
      return false;
    });
  };

  FS.connect = function () {
    if (!state.supported) {
      if (LTES.Bindings && LTES.Bindings.toast) LTES.Bindings.toast('当前浏览器不支持本地目录实时保存，请使用 Chrome 或 Edge');
      return Promise.resolve(false);
    }
    return global.showDirectoryPicker({ id: PICKER_ID, mode: 'readwrite', startIn: 'documents' })
      .then(function (handle) {
        dirHandle = handle;
        state.dirName = handle.name || '本地目录';
        return idbPut(handle).then(function () {
          setState({ status: 'ready', error: '' });
          return enqueueWrite().then(function () { return true; });
        });
      })
      .catch(function (error) {
        if (error && error.name === 'AbortError') return false;
        setState({ status: 'error', error: error && error.message ? error.message : String(error) });
        return false;
      });
  };

  FS.grant = function () {
    if (!dirHandle) return Promise.resolve(false);
    if (typeof dirHandle.requestPermission !== 'function') {
      setState({ status: 'error', error: '当前浏览器不支持重新授权目录。' });
      return Promise.resolve(false);
    }
    return Promise.resolve(dirHandle.requestPermission(PERM)).then(function (result) {
      if (result === 'granted') { setState({ status: 'ready', error: '' }); return enqueueWrite().then(function () { return true; }); }
      setState({ status: 'needs-permission', error: '未获得写入权限，数据仍只保存在浏览器内。' });
      return false;
    }).catch(function (error) {
      setState({ status: 'error', error: error && error.message ? error.message : String(error) });
      return false;
    });
  };

  FS.disconnect = function () {
    clearTimeout(writeTimer); writeTimer = null; dirHandle = null;
    return idbDelete().catch(function () {}).then(function () {
      setState({ status: 'unbound', dirName: '', lastSync: null, error: '' });
    });
  };

  if (typeof Store.setChangeHook === 'function') {
    Store.setChangeHook(function () { FS.scheduleSync(); });
  }
  setState({ status: state.supported ? 'unbound' : 'unsupported' });
})(window);
