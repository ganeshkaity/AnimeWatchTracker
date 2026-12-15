import { syncWatchHistoryToStores } from './epornerDbSync';

const HISTORY_KEY = 'gs_eporner_watch_history_v1';
const TYPE_PREF_KEY = 'gs_eporner_type_pref_v1';
const EPORNER_DIRECT_BASE = 'https://www.eporner.com/api/v2';

export const EPORNER_TYPES = [
  { id: 'straight', label: 'Straight' },
  { id: 'gay', label: 'Gay' },
  { id: 'lesbian', label: 'Lesbian' },
  { id: 'trans', label: 'Trans' },
];

export function getEpornerTypePref() {
  if (typeof window === 'undefined') return 'straight';
  try {
    const val = window.localStorage.getItem(TYPE_PREF_KEY);
    return EPORNER_TYPES.some((t) => t.id === val) ? val : 'straight';
  } catch {
    return 'straight';
  }
}

export function setEpornerTypePref(typeId) {
  const safe = EPORNER_TYPES.some((t) => t.id === typeId) ? typeId : 'straight';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TYPE_PREF_KEY, safe);
      window.dispatchEvent(new CustomEvent('gs_eporner_type_changed', { detail: safe }));
    } catch {}
  }
  return safe;
}

export function applyTypeToSearchParams(baseQuery = 'all', typeId = 'straight') {
  const q = String(baseQuery || 'all').trim();
  const hasSpecificQuery = q && q.toLowerCase() !== 'all';

  if (typeId === 'gay') {
    return { query: q || 'all', gay: 2 };
  }
  if (typeId === 'lesbian') {
    const merged = hasSpecificQuery
      ? q.toLowerCase().includes('lesbian')
        ? q
        : `${q} lesbian`
      : 'lesbian';
    return { query: merged, gay: 0 };
  }
  if (typeId === 'trans') {
    const merged = hasSpecificQuery
      ? /\b(trans|shemale|ladyboy|ts)\b/i.test(q)
        ? q
        : `${q} trans`
      : 'trans';
    return { query: merged, gay: 1 };
  }
  // straight (default)
  return { query: q || 'all', gay: 0 };
}

const CLIENT_CACHE = new Map();
const CLIENT_CACHE_TTL_MS = 20 * 60 * 1000;
let HOME_MEMORY_STATE = null;
const SESSION_BOOT_SEED = Math.floor(Math.random() * 1000);

let PROXY_UNREACHABLE = false;

export function getSessionBootSeed() {
  return SESSION_BOOT_SEED;
}

export function getCachedFeed(cacheKey) {
  const now = Date.now();
  const mem = CLIENT_CACHE.get(cacheKey);
  if (mem && now - mem.cachedAt < CLIENT_CACHE_TTL_MS) {
    return mem.data;
  }
  return null;
}

export function setCachedFeed(cacheKey, data) {
  if (CLIENT_CACHE.size > 150) {
    const oldest = CLIENT_CACHE.keys().next().value;
    if (oldest) CLIENT_CACHE.delete(oldest);
  }
  CLIENT_CACHE.set(cacheKey, { data, cachedAt: Date.now() });
}

export function getPersistedHomeState() {
  return HOME_MEMORY_STATE;
}

export function savePersistedHomeState(patch) {
  HOME_MEMORY_STATE = { ...(HOME_MEMORY_STATE || {}), ...patch, savedAt: Date.now() };
}

export function normalizeEpornerVideo(raw) {
  if (!raw || !raw.id) return null;

  const keywordsList =
    typeof raw.keywords === 'string'
      ? raw.keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : Array.isArray(raw.keywords)
        ? raw.keywords.map((s) => String(s).trim()).filter(Boolean)
        : [];

  const thumbs = Array.isArray(raw.thumbs)
    ? raw.thumbs.map((t) => (typeof t === 'string' ? t : t?.src)).filter(Boolean)
    : [];

  const thumb =
    (typeof raw.default_thumb === 'string' ? raw.default_thumb : raw.default_thumb?.src) ||
    raw.thumb ||
    thumbs[0] ||
    '';

  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => (typeof t === 'string' ? t : t?.name || t?.title)).filter(Boolean)
    : [];

  const rawPerformers =
    raw.pornstars ||
    raw.performers ||
    raw.models ||
    raw.actors ||
    raw.stars ||
    [];

  const pornstars = Array.isArray(rawPerformers)
    ? rawPerformers
        .map((p) => (typeof p === 'string' ? p : p?.name || p?.title || p?.slug))
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    : typeof rawPerformers === 'string'
      ? rawPerformers
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const titleAndKw = `${raw.title || ''} ${keywordsList.join(' ')}`.toLowerCase();
  const hasLqTextMarker = /\b(144p|240p|360p|3gp|low[\s_-]?quality|mobile[\s_-]?video)\b/i.test(titleAndKw);
  const isLowQuality = Boolean(
    raw.lq === 1 ||
      raw.lq === '1' ||
      raw.lq === true ||
      raw.is_lq === 1 ||
      raw.is_lq === true ||
      raw.hd === 0 ||
      raw.hd === false ||
      hasLqTextMarker
  );

  return {
    id: String(raw.id),
    title: String(raw.title || 'Untitled Video').trim(),
    thumb,
    thumbs,
    length_min: String(raw.length_min || raw.length || '').trim(),
    length_sec: Number(raw.length_sec || 0),
    views: Number(raw.views || 0),
    rate: String(raw.rate || '').trim(),
    added: String(raw.added || '').trim(),
    url: String(raw.url || '').trim(),
    embed: String(raw.embed || `https://www.eporner.com/embed/${raw.id}/`).trim(),
    isLowQuality,
    keywords: keywordsList,
    tags: tags.length > 0 ? tags : keywordsList.slice(0, 8),
    pornstars,
  };
}

export function formatViewsCompact(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export async function fetchEporner(endpoint, params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  if (!qs.has('format')) qs.set('format', 'json');

  const cacheKey = `${endpoint}?${qs.toString()}`;
  const cached = getCachedFeed(cacheKey);
  if (cached) return cached;

  let data = null;
  let rateLimited = false;

  // 1. Try direct browser fetch first with no-store so reloads always pull fresh API data
  try {
    const directRes = await fetch(`${EPORNER_DIRECT_BASE}${endpoint}?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (directRes.ok) {
      data = await directRes.json();
    } else if (directRes.status === 429 || directRes.status === 503) {
      rateLimited = true;
    }
  } catch {
    data = null;
  }

  // 2. Fallback to Next.js API route if direct browser fetch failed and proxy hasn't failed
  if (!data && !rateLimited && !PROXY_UNREACHABLE) {
    try {
      const proxyParams = new URLSearchParams(qs);
      proxyParams.set('endpoint', endpoint);
      const res = await fetch(`/api/eporner?${proxyParams.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (json?._proxyError) {
          PROXY_UNREACHABLE = true;
        } else {
          data = json;
        }
      }
    } catch {
      PROXY_UNREACHABLE = true;
    }
  }

  if (!data) {
    throw new Error(
      rateLimited
        ? 'Eporner rate limit reached temporarily (503). Please wait a moment and retry.'
        : 'Connect VPN in India region'
    );
  }

  setCachedFeed(cacheKey, data);
  return data;
}

export async function fetchMostPopular32() {
  const cacheKey = 'api_xml_popular_32_hd';
  const cached = getCachedFeed(cacheKey);
  if (cached) return cached;

  let videos = [];

  // Note: eporner.com/api_xml/popular/32 lacks browser CORS headers, so only call it via server proxy (/api/eporner)
  if (!PROXY_UNREACHABLE) {
    try {
      const res = await fetch('/api/eporner?endpoint=%2Fapi_xml%2Fpopular%2F32', {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?._proxyError) {
          PROXY_UNREACHABLE = true;
        } else if (Array.isArray(json?.videos)) {
          videos = json.videos.map(normalizeEpornerVideo).filter(Boolean).slice(0, 32);
        }
      }
    } catch {
      PROXY_UNREACHABLE = true;
    }
  }

  // Seamless fallback to v2 most-popular 32 HD videos via CORS-enabled JSON API
  if (videos.length === 0) {
    const fallback = await fetchEporner('/video/search/', {
      query: 'all',
      per_page: 32,
      page: 1,
      thumbsize: 'big',
      order: 'most-popular',
      gay: 0,
      lq: 0,
    });
    videos = Array.isArray(fallback?.videos)
      ? fallback.videos.map(normalizeEpornerVideo).filter(Boolean).slice(0, 32)
      : [];
  }

  const filtered = applyVideoFilters(videos, { afterYear: 2002, noLowQuality: true });
  if (filtered.length > 0) {
    setCachedFeed(cacheKey, filtered);
  }
  return filtered;
}

export function extractVideoYear(addedStr) {
  const m = String(addedStr || '').match(/\b(19\d{2}|20\d{2})\b/);
  return m ? Number(m[1]) : null;
}

export function parseVideoDurationSec(video) {
  if (Number(video?.length_sec) > 0) return Number(video.length_sec);
  const str = String(video?.length_min || '').trim();
  if (!str) return 0;
  const parts = str.split(':').map((n) => Number(n));
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function applyVideoFilters(
  videos,
  { minMin, maxMin, after, before, afterYear = null, noLowQuality = false } = {}
) {
  if (!Array.isArray(videos)) return [];
  const minSec = minMin ? Number(minMin) * 60 : null;
  const maxSec = maxMin ? Number(maxMin) * 60 : null;

  const afterDateMs = after
    ? /^\d{4}$/.test(String(after).trim())
      ? Date.parse(`${after}-01-01T00:00:00Z`)
      : Date.parse(after)
    : null;
  const beforeDateMs = before
    ? /^\d{4}$/.test(String(before).trim())
      ? Date.parse(`${before}-12-31T23:59:59Z`)
      : Date.parse(before)
    : null;

  return videos.filter((v) => {
    if (!v) return false;
    if (noLowQuality && v.isLowQuality) return false;

    const yr = extractVideoYear(v.added);
    if (afterYear && yr !== null && yr <= afterYear) {
      return false;
    }

    if (minSec !== null || maxSec !== null) {
      const sec = parseVideoDurationSec(v);
      if (sec > 0) {
        if (minSec !== null && sec < minSec) return false;
        if (maxSec !== null && sec > maxSec) return false;
      }
    }

    if ((afterDateMs && !Number.isNaN(afterDateMs)) || (beforeDateMs && !Number.isNaN(beforeDateMs))) {
      const addedMs = v.added ? Date.parse(v.added.replace(' ', 'T')) : NaN;
      if (!Number.isNaN(addedMs)) {
        if (afterDateMs && addedMs < afterDateMs) return false;
        if (beforeDateMs && addedMs > beforeDateMs) return false;
      }
    }

    return true;
  });
}

export function getEpornerHistory() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getWatchedVideoIds() {
  const list = getEpornerHistory();
  return new Set(list.map((v) => v?.id).filter(Boolean));
}

export function recordEpornerWatch(video) {
  if (typeof window === 'undefined' || !video?.id) return [];
  const normalized = normalizeEpornerVideo(video) || video;
  const existing = getEpornerHistory();
  const prev = existing.find((item) => item.id === normalized.id);

  const entry = {
    id: normalized.id,
    title: normalized.title || prev?.title || 'Untitled Video',
    thumb: normalized.thumb || prev?.thumb || '',
    thumbs: Array.isArray(normalized.thumbs) && normalized.thumbs.length ? normalized.thumbs : prev?.thumbs || [],
    length_min: normalized.length_min || prev?.length_min || '',
    length_sec: normalized.length_sec || prev?.length_sec || 0,
    views: normalized.views || prev?.views || 0,
    rate: normalized.rate || prev?.rate || '',
    added: normalized.added || prev?.added || '',
    keywords: Array.isArray(normalized.keywords) && normalized.keywords.length ? normalized.keywords : prev?.keywords || [],
    tags: Array.isArray(normalized.tags) && normalized.tags.length ? normalized.tags : prev?.tags || [],
    pornstars: Array.isArray(normalized.pornstars) && normalized.pornstars.length ? normalized.pornstars : prev?.pornstars || [],
    watchedAt: new Date().toISOString(),
    watchCount: (prev?.watchCount || 0) + 1,
  };

  const next = [entry, ...existing.filter((item) => item.id !== normalized.id)].slice(0, 200);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('gs_eporner_history_updated'));
  } catch {}
  void syncWatchHistoryToStores(next);
  return next;
}

export function removeFromEpornerHistory(id) {
  if (typeof window === 'undefined' || !id) return [];
  const next = getEpornerHistory().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('gs_eporner_history_updated'));
  } catch {}
  void syncWatchHistoryToStores(next);
  return next;
}

export function clearEpornerHistory() {
  if (typeof window === 'undefined') return [];
  try {
    window.localStorage.removeItem(HISTORY_KEY);
    window.dispatchEvent(new CustomEvent('gs_eporner_history_updated'));
  } catch {}
  void syncWatchHistoryToStores([]);
  return [];
}

const STOP_TAGS = new Set(['hd', '4k', '1080p', '720p', '60fps', 'video', 'videos', 'porn', 'eporner', 'all']);

export function getTasteProfileQueries() {
  const history = getEpornerHistory();
  if (history.length === 0) {
    return { personalized: false, terms: ['indian', 'homemade', 'asian'] };
  }

  const scores = new Map();
  history.slice(0, 40).forEach((item, idx) => {
    const recencyWeight = Math.max(1, 10 - idx * 0.25);
    const terms = [
      ...(Array.isArray(item.pornstars) ? item.pornstars : []),
      ...(Array.isArray(item.tags) ? item.tags : []),
      ...(Array.isArray(item.keywords) ? item.keywords : []),
    ];
    terms.forEach((rawTerm) => {
      const clean = String(rawTerm || '').trim().toLowerCase();
      if (!clean || clean.length < 3 || STOP_TAGS.has(clean)) return;
      scores.set(clean, (scores.get(clean) || 0) + recencyWeight);
    });
  });

  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([term]) => term);

  if (ranked.length === 0) {
    return { personalized: false, terms: ['indian', 'homemade', 'hd'] };
  }

  return { personalized: true, terms: ranked };
}

const MIXED_PAGE_TASTES = [
  { query: 'all', order: 'latest' },
  { query: 'indian', order: 'top-weekly' },
  { query: 'homemade', order: 'most-popular' },
  { query: 'asian', order: 'top-rated' },
  { query: 'massage', order: 'latest' },
  { query: 'amateur', order: 'top-monthly' },
];

export function getMixedDiscoveryParams(page = 1) {
  const offset = SESSION_BOOT_SEED % MIXED_PAGE_TASTES.length;
  const idx = (Math.max(0, page - 1) + offset) % MIXED_PAGE_TASTES.length;
  const pageShift = Math.floor((SESSION_BOOT_SEED % 18) / MIXED_PAGE_TASTES.length);
  const cyclePage = Math.floor(Math.max(0, page - 1) / MIXED_PAGE_TASTES.length) + 1 + pageShift;
  const preset = MIXED_PAGE_TASTES[idx];
  return {
    query: preset.query,
    order: preset.order,
    page: cyclePage,
  };
}
