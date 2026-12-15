const DB_NAME = 'gs_eporner_db';
const DB_VERSION = 1;
const STORES = {
  SAVED: 'saved_videos',
  HISTORY: 'watch_history',
  SEARCHES: 'search_history',
};

const DEFAULT_UID = 'myjsqwvDn5bugIr8W8oRiAtjpRJ3';
const USER_ID_KEY = 'watchanime_user_id';
const SAVED_LS_KEY = 'gs_eporner_saved_videos_v1';
const SEARCHES_LS_KEY = 'gs_eporner_recent_searches_v1';
const HISTORY_LS_KEY = 'gs_eporner_watch_history_v1';

let dbPromise = null;
let syncTimer = null;
let lastSyncAt = 0;

function getUid() {
  if (typeof window === 'undefined') return DEFAULT_UID;
  try {
    const raw = window.localStorage.getItem(USER_ID_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();
    }
  } catch {}
  return DEFAULT_UID;
}

function openEpornerDB() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORES.SAVED)) {
          db.createObjectStore(STORES.SAVED, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.HISTORY)) {
          db.createObjectStore(STORES.HISTORY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.SEARCHES)) {
          db.createObjectStore(STORES.SEARCHES, { keyPath: 'queryKey' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbGetAll(storeName) {
  const db = await openEpornerDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbReplaceAll(storeName, items) {
  const db = await openEpornerDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      (items || []).forEach((item) => {
        if (item) store.put(item);
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function readLs(key) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLs(key, list) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

function dispatchSyncEvent(name) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name));
  }
}

async function pushBucketToFirestore(bucket, items) {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/eporner/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: getUid(),
        bucket,
        items,
      }),
    });
  } catch {}
}

function mergeByKey(localItems, remoteItems, keyField, timeField, limit) {
  const map = new Map();
  [...(remoteItems || []), ...(localItems || [])].forEach((item) => {
    if (!item || !item[keyField]) return;
    const prev = map.get(item[keyField]);
    const itemTs = Date.parse(item[timeField] || 0) || Number(item[timeField] || 0) || 0;
    const prevTs = prev ? Date.parse(prev[timeField] || 0) || Number(prev[timeField] || 0) || 0 : -1;
    if (!prev || itemTs >= prevTs) {
      map.set(item[keyField], item);
    }
  });

  return Array.from(map.values())
    .sort((a, b) => {
      const ta = Date.parse(a[timeField] || 0) || Number(a[timeField] || 0) || 0;
      const tb = Date.parse(b[timeField] || 0) || Number(b[timeField] || 0) || 0;
      return tb - ta;
    })
    .slice(0, limit);
}

// ── Saved Videos ───────────────────────────────────────────────────────────────

export function getSavedVideosLocal() {
  return readLs(SAVED_LS_KEY);
}

export function getSavedVideoIds() {
  return new Set(getSavedVideosLocal().map((v) => v?.id).filter(Boolean));
}

export async function loadSavedVideos() {
  const idbList = await idbGetAll(STORES.SAVED);
  const lsList = readLs(SAVED_LS_KEY);
  const merged = mergeByKey(lsList, idbList || [], 'id', 'savedAt', 250);
  if (merged.length > 0 || lsList.length === 0) {
    writeLs(SAVED_LS_KEY, merged);
  }
  return merged;
}

export async function toggleSavedVideo(video) {
  if (!video?.id) return getSavedVideosLocal();
  const current = await loadSavedVideos();
  const exists = current.some((v) => v.id === video.id);

  let next;
  if (exists) {
    next = current.filter((v) => v.id !== video.id);
  } else {
    const clean = {
      id: String(video.id),
      title: String(video.title || 'Untitled Video'),
      thumb: String(video.thumb || ''),
      thumbs: Array.isArray(video.thumbs) ? video.thumbs.slice(0, 8) : [],
      length_min: String(video.length_min || ''),
      length_sec: Number(video.length_sec || 0),
      views: Number(video.views || 0),
      rate: String(video.rate || ''),
      added: String(video.added || ''),
      keywords: Array.isArray(video.keywords) ? video.keywords.slice(0, 10) : [],
      tags: Array.isArray(video.tags) ? video.tags.slice(0, 8) : [],
      pornstars: Array.isArray(video.pornstars) ? video.pornstars.slice(0, 8) : [],
      savedAt: new Date().toISOString(),
    };
    next = [clean, ...current].slice(0, 250);
  }

  writeLs(SAVED_LS_KEY, next);
  dispatchSyncEvent('gs_eporner_saved_updated');
  await idbReplaceAll(STORES.SAVED, next);
  void pushBucketToFirestore('saved', next);
  return next;
}

export async function clearAllSavedVideos() {
  writeLs(SAVED_LS_KEY, []);
  dispatchSyncEvent('gs_eporner_saved_updated');
  await idbReplaceAll(STORES.SAVED, []);
  void pushBucketToFirestore('saved', []);
  return [];
}

// ── Watch History (Recent 20 synced to Firestore + up to 200 in IndexedDB) ─────

export async function syncWatchHistoryToStores(historyList) {
  const safe = Array.isArray(historyList) ? historyList : [];
  await idbReplaceAll(STORES.HISTORY, safe.slice(0, 200));
  void pushBucketToFirestore('history', safe.slice(0, 20));
}

// ── Recent Searches (IndexedDB + Firestore periodic sync) ──────────────────────

export function getRecentSearchesLocal() {
  return readLs(SEARCHES_LS_KEY);
}

export async function loadRecentSearches() {
  const idbList = await idbGetAll(STORES.SEARCHES);
  const lsList = readLs(SEARCHES_LS_KEY);
  const merged = mergeByKey(lsList, idbList || [], 'queryKey', 'searchedAt', 30);
  if (merged.length > 0 || lsList.length === 0) {
    writeLs(SEARCHES_LS_KEY, merged);
  }
  return merged;
}

export async function recordRecentSearch(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) return getRecentSearchesLocal();
  const queryKey = query.toLowerCase();

  const current = await loadRecentSearches();
  const entry = {
    queryKey,
    query,
    searchedAt: Date.now(),
  };
  const next = [entry, ...current.filter((item) => item.queryKey !== queryKey)].slice(0, 30);
  writeLs(SEARCHES_LS_KEY, next);
  dispatchSyncEvent('gs_eporner_searches_updated');
  await idbReplaceAll(STORES.SEARCHES, next);
  void pushBucketToFirestore('searches', next);
  return next;
}

export async function removeRecentSearch(queryKey) {
  const current = await loadRecentSearches();
  const next = current.filter((item) => item.queryKey !== queryKey);
  writeLs(SEARCHES_LS_KEY, next);
  dispatchSyncEvent('gs_eporner_searches_updated');
  await idbReplaceAll(STORES.SEARCHES, next);
  void pushBucketToFirestore('searches', next);
  return next;
}

export async function clearAllRecentSearches() {
  writeLs(SEARCHES_LS_KEY, []);
  dispatchSyncEvent('gs_eporner_searches_updated');
  await idbReplaceAll(STORES.SEARCHES, []);
  void pushBucketToFirestore('searches', []);
  return [];
}

// ── Bidirectional Sync (IndexedDB <-> Firestore) ───────────────────────────────

export async function syncAllEpornerDataFromFirestore(force = false) {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (!force && now - lastSyncAt < 25000) return;
  lastSyncAt = now;

  try {
    const res = await fetch(`/api/eporner/sync?uid=${encodeURIComponent(getUid())}`);
    if (!res.ok) return;
    const remote = await res.json();
    if (!remote?.success) return;

    // 1. Saved Videos
    const localSaved = await loadSavedVideos();
    const remoteSaved = Array.isArray(remote.saved) ? remote.saved : [];
    const mergedSaved = mergeByKey(localSaved, remoteSaved, 'id', 'savedAt', 250);
    if (mergedSaved.length > 0 || remoteSaved.length > 0) {
      writeLs(SAVED_LS_KEY, mergedSaved);
      await idbReplaceAll(STORES.SAVED, mergedSaved);
      dispatchSyncEvent('gs_eporner_saved_updated');
      if (mergedSaved.length > remoteSaved.length) {
        void pushBucketToFirestore('saved', mergedSaved);
      }
    }

    // 2. Watch History (Recent 20 synced)
    const idbHist = (await idbGetAll(STORES.HISTORY)) || [];
    const lsHist = readLs(HISTORY_LS_KEY);
    const localHist = mergeByKey(lsHist, idbHist, 'id', 'watchedAt', 200);
    const remoteHist = Array.isArray(remote.history) ? remote.history : [];
    const mergedHist = mergeByKey(localHist, remoteHist, 'id', 'watchedAt', 200);
    if (mergedHist.length > 0) {
      writeLs(HISTORY_LS_KEY, mergedHist);
      await idbReplaceAll(STORES.HISTORY, mergedHist);
      dispatchSyncEvent('gs_eporner_history_updated');
      if (localHist.length > 0 && remoteHist.length === 0) {
        void pushBucketToFirestore('history', mergedHist.slice(0, 20));
      }
    }

    // 3. Recent Searches
    const localSearches = await loadRecentSearches();
    const remoteSearches = Array.isArray(remote.searches) ? remote.searches : [];
    const mergedSearches = mergeByKey(localSearches, remoteSearches, 'queryKey', 'searchedAt', 30);
    if (mergedSearches.length > 0 || remoteSearches.length > 0) {
      writeLs(SEARCHES_LS_KEY, mergedSearches);
      await idbReplaceAll(STORES.SEARCHES, mergedSearches);
      dispatchSyncEvent('gs_eporner_searches_updated');
      if (mergedSearches.length > remoteSearches.length) {
        void pushBucketToFirestore('searches', mergedSearches);
      }
    }
  } catch {}
}

export function startPeriodicEpornerSync() {
  if (typeof window === 'undefined') return () => {};
  void syncAllEpornerDataFromFirestore(true);

  if (!syncTimer) {
    syncTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAllEpornerDataFromFirestore(false);
      }
    }, 60000);
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      void syncAllEpornerDataFromFirestore(false);
    }
  };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    document.removeEventListener('visibilitychange', onVisible);
  };
}
