import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import {
  firestoreAddDoc,
  firestoreGetDoc,
  firestoreListCollection,
  firestorePatchDoc,
  getServiceAccountConfig,
  isNetworkOrTimeoutError,
  verifyFirebaseIdToken,
} from '../music/firebaseAdmin';

export const OWNER_UID = 'myjsqwvDn5bugIr8W8oRiAtjpRJ3';
export const PERMISSIONS_COLLECTION = 'watchanimePermissions';
export const AUDIT_LOGS_COLLECTION = 'watchanimeAuditLogs';
export const SESSION_COOKIE_NAME = 'gs_wa_session';
export const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 days
const MEMORY_CACHE_TTL_MS = 60_000; // 60s
const OFFLINE_CIRCUIT_BREAKER_MS = 30_000; // 30s

const DISK_CACHE_DIR = path.resolve(process.cwd(), '.data');
const DISK_CACHE_PATH = path.join(DISK_CACHE_DIR, 'auth-permissions-cache.json');

// Process-scoped caches (survive across requests in the same Next.js server process)
const globalCache = globalThis.__gsWatchAnimeAuthCache || (globalThis.__gsWatchAnimeAuthCache = {
  memoryPermissionCache: new Map(), // uid -> { record, fetchedAtMs }
  firestoreBackoffUntilMs: 0,
});

function toEpochMs(val) {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? ms : 0;
}

function base64UrlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function getSessionSecret() {
  if (process.env.WATCHANIME_SESSION_SECRET) {
    return process.env.WATCHANIME_SESSION_SECRET;
  }
  const sa = getServiceAccountConfig();
  if (sa?.private_key && sa?.project_id) {
    return crypto
      .createHash('sha256')
      .update(`gs-watchanime-session:${sa.project_id}:${sa.private_key}`)
      .digest('hex');
  }
  return '';
}

export function readDiskCache() {
  try {
    if (!fs.existsSync(DISK_CACHE_PATH)) return {};
    const raw = fs.readFileSync(DISK_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeDiskCache(mapObj) {
  try {
    if (!fs.existsSync(DISK_CACHE_DIR)) {
      fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
    }
    const tmpPath = `${DISK_CACHE_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(mapObj, null, 2), 'utf8');
    fs.renameSync(tmpPath, DISK_CACHE_PATH);
    return true;
  } catch {
    // Safe no-op on read-only serverless filesystems (e.g. Vercel)
    return false;
  }
}

function normalizeCacheEntry(uid, record) {
  if (!uid || !record) return null;
  const eff = computeEffectivePermissions(uid, record);
  return {
    uid: String(uid),
    status: eff.status,
    canWatch: eff.canWatch,
    canWrite: eff.canWrite,
    isAdmin: eff.isAdmin,
    isOwner: eff.isOwner,
    displayName: String(record.displayName || ''),
    email: String(record.email || ''),
    photoURL: String(record.photoURL || ''),
    providers: Array.isArray(record.providers) ? record.providers : [],
    note: String(record.note || ''),
    requestedAt: record.requestedAt || record.createdAt || null,
    updatedAt: record.updatedAt || null,
    cachedAtMs: Date.now(),
  };
}

export function upsertDiskCacheEntry(uid, record) {
  if (!uid || !record) return null;
  const entry = normalizeCacheEntry(uid, record);
  if (!entry) return null;
  const cache = readDiskCache();
  cache[String(uid)] = entry;
  writeDiskCache(cache);
  return entry;
}

export function invalidatePermissionCache(uid, updatedRecord = null) {
  if (!uid) return;
  const key = String(uid);
  if (updatedRecord) {
    globalCache.memoryPermissionCache.set(key, {
      record: updatedRecord,
      fetchedAtMs: Date.now(),
    });
    upsertDiskCacheEntry(key, updatedRecord);
  } else {
    globalCache.memoryPermissionCache.delete(key);
  }
}

export function createSessionToken(user, access = null, record = null) {
  const secret = getSessionSecret();
  if (!secret || !user?.uid) return null;
  const now = Math.floor(Date.now() / 1000);
  const eff = access || computeEffectivePermissions(user.uid, record);
  const payload = {
    v: 2,
    uid: String(user.uid),
    email: String(user.email || ''),
    displayName: String(user.displayName || ''),
    photoURL: String(user.photoURL || ''),
    providers: Array.isArray(user.providers) ? user.providers : [],
    status: eff.status,
    canWatch: Boolean(eff.canWatch),
    canWrite: Boolean(eff.canWrite),
    isAdmin: Boolean(eff.isAdmin),
    isOwner: Boolean(eff.isOwner),
    permUpdatedAt: record?.updatedAt || null,
    iat: now,
    exp: now + SESSION_TTL_SEC,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  const secret = getSessionSecret();
  if (!secret || !token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    const now = Math.floor(Date.now() / 1000);
    if (!payload?.uid || !payload?.exp || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookieHeader(headerVal = '') {
  const map = {};
  String(headerVal || '')
    .split(';')
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) return;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          map[key] = decodeURIComponent(val);
        } catch {
          map[key] = val;
        }
      }
    });
  return map;
}

function isHttpsRequest(request) {
  const proto = request?.headers?.get?.('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim().toLowerCase() === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function setSessionCookie(response, request, token) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSessionCookie(response, request) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: 0,
  });
}

export function computeEffectivePermissions(uid, record = null) {
  const isOwner = uid === OWNER_UID;
  if (isOwner) {
    return {
      isOwner: true,
      status: 'approved',
      isApproved: true,
      isAdmin: true,
      canWatch: true,
      canWrite: true,
    };
  }

  const rawStatus = String(record?.status || 'pending').toLowerCase();
  const status = rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  const isApproved = status === 'approved';
  const isAdmin = isApproved && Boolean(record?.isAdmin);
  const canWrite = isAdmin || (isApproved && Boolean(record?.canWrite));
  const canWatch = isAdmin || canWrite || (isApproved && Boolean(record?.canWatch));

  return {
    isOwner: false,
    status,
    isApproved,
    isAdmin,
    canWatch,
    canWrite,
  };
}

export function normalizeFirebaseAuthUser(fbUser) {
  if (!fbUser?.localId) return null;
  const providers = Array.isArray(fbUser.providerUserInfo)
    ? Array.from(new Set(fbUser.providerUserInfo.map((p) => p?.providerId).filter(Boolean)))
    : [];
  return {
    uid: String(fbUser.localId),
    email: String(fbUser.email || ''),
    displayName: String(fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'User')),
    photoURL: String(fbUser.photoUrl || ''),
    providers,
    emailVerified: Boolean(fbUser.emailVerified),
    createdAtMs: fbUser.createdAt ? Number(fbUser.createdAt) : null,
    lastLoginAtMs: fbUser.lastLoginAt ? Number(fbUser.lastLoginAt) : null,
  };
}

export async function getAccessRecord(uid, { throwOnNetworkError = false } = {}) {
  if (!uid) return null;
  try {
    return await firestoreGetDoc(`${PERMISSIONS_COLLECTION}/${encodeURIComponent(uid)}`);
  } catch (err) {
    if (throwOnNetworkError && isNetworkOrTimeoutError(err)) {
      throw err;
    }
    return null;
  }
}

export async function ensurePermissionRecord(user, { displayNameOverride = '' } = {}) {
  if (!user?.uid) return null;
  const nowIso = new Date().toISOString();
  const existing = await getAccessRecord(user.uid, { throwOnNetworkError: true });
  const isOwner = user.uid === OWNER_UID;
  const safeName = String(displayNameOverride || user.displayName || existing?.displayName || '').trim();
  const safeEmail = String(user.email || existing?.email || '').trim().toLowerCase();
  const safePhoto = String(user.photoURL || existing?.photoURL || '').trim();
  const providers = Array.isArray(user.providers) && user.providers.length > 0
    ? user.providers
    : Array.isArray(existing?.providers)
      ? existing.providers
      : [];

  if (!existing) {
    const newDoc = {
      uid: user.uid,
      email: safeEmail,
      displayName: safeName || (safeEmail ? safeEmail.split('@')[0] : 'User'),
      photoURL: safePhoto,
      providers,
      status: isOwner ? 'approved' : 'pending',
      canWatch: isOwner,
      canWrite: isOwner,
      isAdmin: isOwner,
      note: isOwner ? 'Primary Library Owner' : '',
      requestedAt: nowIso,
      createdAt: nowIso,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
      updatedBy: isOwner ? 'system' : user.uid,
    };
    await firestorePatchDoc(`${PERMISSIONS_COLLECTION}/${encodeURIComponent(user.uid)}`, newDoc);
    invalidatePermissionCache(user.uid, newDoc);
    return newDoc;
  }

  const updateFields = {
    uid: user.uid,
    email: safeEmail,
    displayName: safeName || existing.displayName || (safeEmail ? safeEmail.split('@')[0] : 'User'),
    photoURL: safePhoto,
    providers,
    lastLoginAt: nowIso,
  };

  if (isOwner) {
    updateFields.status = 'approved';
    updateFields.canWatch = true;
    updateFields.canWrite = true;
    updateFields.isAdmin = true;
  }

  await firestorePatchDoc(`${PERMISSIONS_COLLECTION}/${encodeURIComponent(user.uid)}`, updateFields);
  const merged = { ...existing, ...updateFields };
  invalidatePermissionCache(user.uid, merged);
  return merged;
}

function resolveCookieRefreshNeeded(payload, liveAccess) {
  if (!payload || payload.v !== 2) return true;
  return (
    payload.status !== liveAccess.status ||
    Boolean(payload.canWatch) !== Boolean(liveAccess.canWatch) ||
    Boolean(payload.canWrite) !== Boolean(liveAccess.canWrite) ||
    Boolean(payload.isAdmin) !== Boolean(liveAccess.isAdmin) ||
    Boolean(payload.isOwner) !== Boolean(liveAccess.isOwner)
  );
}

function resolveOfflineSessionFromPayload(payload, sessionExpiresAt) {
  const uid = String(payload.uid);
  const memEntry = globalCache.memoryPermissionCache.get(uid)?.record || null;
  const diskCache = readDiskCache();
  const diskEntry = diskCache[uid] || null;

  let cachedRecord = null;
  if (memEntry && diskEntry) {
    cachedRecord = toEpochMs(diskEntry.updatedAt) >= toEpochMs(memEntry.updatedAt) ? diskEntry : memEntry;
  } else {
    cachedRecord = diskEntry || memEntry || null;
  }

  const buildUser = (rec) => ({
    uid,
    email: payload.email || rec?.email || '',
    displayName: rec?.displayName || payload.displayName || '',
    photoURL: payload.photoURL || rec?.photoURL || '',
    providers: Array.isArray(rec?.providers) && rec.providers.length > 0
      ? rec.providers
      : Array.isArray(payload.providers)
        ? payload.providers
        : [],
  });

  // Freshness precedence rule: newer (or equal) disk/memory record wins over stale cookie claims
  const cookieUpdatedMs = toEpochMs(payload.permUpdatedAt);
  const cachedUpdatedMs = toEpochMs(cachedRecord?.updatedAt);
  const shouldUseCachedRecord = Boolean(
    cachedRecord &&
      (payload.v !== 2 ||
        !payload.permUpdatedAt ||
        (cachedRecord.updatedAt && cachedUpdatedMs >= cookieUpdatedMs))
  );

  if (shouldUseCachedRecord) {
    const access = computeEffectivePermissions(uid, cachedRecord);
    return {
      user: buildUser(cachedRecord),
      record: cachedRecord,
      access,
      sessionSource: 'offline-disk',
      offlineVerified: true,
      needsCookieRefresh: false,
      sessionExpiresAt,
    };
  }

  // Primary owner always allowed with a valid non-expired HMAC cookie (including legacy v1)
  if (uid === OWNER_UID) {
    const access = computeEffectivePermissions(uid, null);
    return {
      user: buildUser(null),
      record: {
        uid,
        status: 'approved',
        canWatch: true,
        canWrite: true,
        isAdmin: true,
        isOwner: true,
        updatedAt: payload.permUpdatedAt || null,
      },
      access,
      sessionSource: 'offline-cookie',
      offlineVerified: true,
      needsCookieRefresh: false,
      sessionExpiresAt,
    };
  }

  // Signed v2 cookie claims fallback
  if (payload.v === 2 && payload.status) {
    const cookieRecord = {
      uid,
      status: payload.status,
      canWatch: Boolean(payload.canWatch),
      canWrite: Boolean(payload.canWrite),
      isAdmin: Boolean(payload.isAdmin),
      isOwner: Boolean(payload.isOwner),
      updatedAt: payload.permUpdatedAt || null,
    };
    const access = computeEffectivePermissions(uid, cookieRecord);
    return {
      user: buildUser(cookieRecord),
      record: cookieRecord,
      access,
      sessionSource: 'offline-cookie',
      offlineVerified: true,
      needsCookieRefresh: false,
      sessionExpiresAt,
    };
  }

  // Legacy v1 non-owner cookie with no disk record -> fail closed
  const access = computeEffectivePermissions(uid, { status: 'pending', canWatch: false, canWrite: false, isAdmin: false });
  return {
    user: buildUser(null),
    record: null,
    access,
    sessionSource: 'offline-unverified',
    offlineVerified: false,
    needsCookieRefresh: false,
    sessionExpiresAt,
  };
}

export async function verifyRequestSession(
  request,
  { offlineMode = false, preferLive = false, throwOnNetworkError = false } = {}
) {
  if (!request) return null;

  const headerOffline = request.headers?.get?.('x-gs-offline-mode') === '1';
  const effectiveOffline = Boolean(offlineMode || headerOffline);

  // 1. Check Authorization: Bearer <idToken>
  const authHeader = request.headers?.get?.('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      if (effectiveOffline && throwOnNetworkError) {
        const err = new Error('Offline mode active');
        err.code = 'ERR_NETWORK';
        throw err;
      }
      let fbUser = null;
      try {
        fbUser = await verifyFirebaseIdToken(idToken);
      } catch (err) {
        if (throwOnNetworkError && isNetworkOrTimeoutError(err)) {
          globalCache.firestoreBackoffUntilMs = Date.now() + OFFLINE_CIRCUIT_BREAKER_MS;
          throw err;
        }
        fbUser = null;
      }
      const norm = normalizeFirebaseAuthUser(fbUser);
      if (norm?.uid) {
        let record = null;
        try {
          record = await getAccessRecord(norm.uid, { throwOnNetworkError: true });
          if (record) invalidatePermissionCache(norm.uid, record);
        } catch (err) {
          if (isNetworkOrTimeoutError(err)) {
            globalCache.firestoreBackoffUntilMs = Date.now() + OFFLINE_CIRCUIT_BREAKER_MS;
            if (throwOnNetworkError) throw err;
          }
          record = globalCache.memoryPermissionCache.get(norm.uid)?.record || readDiskCache()[norm.uid] || null;
        }
        return {
          user: {
            uid: norm.uid,
            email: norm.email || record?.email || '',
            displayName: record?.displayName || norm.displayName || '',
            photoURL: norm.photoURL || record?.photoURL || '',
            providers: norm.providers,
          },
          record,
          access: computeEffectivePermissions(norm.uid, record),
          sessionSource: 'live',
          offlineVerified: false,
          needsCookieRefresh: false,
          sessionExpiresAt: null,
        };
      }
    }
  }

  // 2. Check signed HttpOnly session cookie (sent automatically by browser, <video>, <iframe>, downloads)
  const cookies = parseCookieHeader(request.headers?.get?.('cookie') || '');
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (!cookieToken) return null;

  const payload = verifySessionToken(cookieToken);
  if (!payload?.uid) return null;

  const sessionExpiresAt = payload.exp ? new Date(payload.exp * 1000).toISOString() : null;
  const nowMs = Date.now();

  if (effectiveOffline && throwOnNetworkError) {
    const err = new Error('Offline mode active');
    err.code = 'ERR_NETWORK';
    throw err;
  }

  if (!effectiveOffline && (preferLive || nowMs >= globalCache.firestoreBackoffUntilMs)) {
    const cachedMem = globalCache.memoryPermissionCache.get(payload.uid);
    if (!preferLive && cachedMem && nowMs - cachedMem.fetchedAtMs < MEMORY_CACHE_TTL_MS) {
      const access = computeEffectivePermissions(payload.uid, cachedMem.record);
      return {
        user: {
          uid: payload.uid,
          email: payload.email || cachedMem.record?.email || '',
          displayName: cachedMem.record?.displayName || payload.displayName || '',
          photoURL: payload.photoURL || cachedMem.record?.photoURL || '',
          providers: Array.isArray(cachedMem.record?.providers) ? cachedMem.record.providers : (payload.providers || []),
        },
        record: cachedMem.record,
        access,
        sessionSource: 'cache',
        offlineVerified: false,
        needsCookieRefresh: resolveCookieRefreshNeeded(payload, access),
        sessionExpiresAt,
      };
    }

    try {
      const record = await getAccessRecord(payload.uid, { throwOnNetworkError: true });
      globalCache.firestoreBackoffUntilMs = 0;
      const cacheTarget = record || (payload.uid === OWNER_UID ? {
        uid: payload.uid,
        email: payload.email || '',
        displayName: payload.displayName || '',
        photoURL: payload.photoURL || '',
        providers: payload.providers || [],
        status: 'approved',
        canWatch: true,
        canWrite: true,
        isAdmin: true,
        isOwner: true,
        updatedAt: new Date().toISOString(),
      } : {
        uid: payload.uid,
        email: payload.email || '',
        displayName: payload.displayName || '',
        photoURL: payload.photoURL || '',
        providers: payload.providers || [],
        status: 'pending',
        canWatch: false,
        canWrite: false,
        isAdmin: false,
        isOwner: false,
        updatedAt: null,
      });
      globalCache.memoryPermissionCache.set(payload.uid, {
        record: cacheTarget,
        fetchedAtMs: nowMs,
      });
      upsertDiskCacheEntry(payload.uid, cacheTarget);
      const access = computeEffectivePermissions(payload.uid, record);
      return {
        user: {
          uid: payload.uid,
          email: payload.email || record?.email || '',
          displayName: record?.displayName || payload.displayName || '',
          photoURL: payload.photoURL || record?.photoURL || '',
          providers: Array.isArray(record?.providers) ? record.providers : (payload.providers || []),
        },
        record,
        access,
        sessionSource: 'live',
        offlineVerified: false,
        needsCookieRefresh: resolveCookieRefreshNeeded(payload, access),
        sessionExpiresAt,
      };
    } catch (err) {
      if (isNetworkOrTimeoutError(err)) {
        globalCache.firestoreBackoffUntilMs = Date.now() + OFFLINE_CIRCUIT_BREAKER_MS;
        if (throwOnNetworkError) throw err;
        return resolveOfflineSessionFromPayload(payload, sessionExpiresAt);
      }
      if (throwOnNetworkError) throw err;
      return resolveOfflineSessionFromPayload(payload, sessionExpiresAt);
    }
  }

  return resolveOfflineSessionFromPayload(payload, sessionExpiresAt);
}

export async function requireAccess(
  request,
  { approved = false, watch = false, write = false, admin = false, requireOnline = false, headers = {} } = {}
) {
  let session = null;
  try {
    session = await verifyRequestSession(request, {
      preferLive: Boolean(requireOnline),
      throwOnNetworkError: Boolean(requireOnline),
    });
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          {
            success: false,
            code: 'SERVICE_OFFLINE',
            error: 'Administrator endpoints require a live online connection.',
          },
          { status: 503, headers }
        ),
      };
    }
    throw err;
  }

  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: 'AUTH_REQUIRED',
          error: 'Authentication required. Please sign in to continue.',
        },
        { status: 401, headers }
      ),
    };
  }

  if (requireOnline && (session.offlineVerified || session.sessionSource !== 'live')) {
    return {
      session,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: 'SERVICE_OFFLINE',
          error: 'Administrator endpoints require a live online connection.',
        },
        { status: 503, headers }
      ),
    };
  }

  const { access } = session;

  if (admin && !access.isAdmin) {
    return {
      session,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: 'ADMIN_REQUIRED',
          error: 'Administrator access is required for this action.',
        },
        { status: 403, headers }
      ),
    };
  }

  if (write && !access.canWrite) {
    return {
      session,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: access.status === 'pending' ? 'ACCESS_PENDING' : 'WRITE_FORBIDDEN',
          error:
            access.status === 'pending'
              ? 'Your account is pending administrator approval.'
              : access.status === 'rejected'
                ? 'Your account access has been revoked by an administrator.'
                : 'Write permission is required for this action. Request access from an administrator.',
        },
        { status: 403, headers }
      ),
    };
  }

  if (watch && !access.canWatch) {
    return {
      session,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: access.status === 'pending' ? 'ACCESS_PENDING' : 'WATCH_FORBIDDEN',
          error:
            access.status === 'pending'
              ? 'Your account is pending administrator approval before watching media.'
              : access.status === 'rejected'
                ? 'Your account access has been revoked by an administrator.'
                : 'Watch permission is required to stream or open media.',
        },
        { status: 403, headers }
      ),
    };
  }

  if (approved && !access.isApproved) {
    return {
      session,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: access.status === 'rejected' ? 'ACCESS_REJECTED' : 'ACCESS_PENDING',
          error:
            access.status === 'rejected'
              ? 'Your account access has been revoked by an administrator.'
              : 'Your account is pending administrator approval.',
        },
        { status: 403, headers }
      ),
    };
  }

  return { session, errorResponse: null };
}

export async function appendAuditLog({
  actorUid,
  actorEmail,
  targetUid,
  targetEmail,
  action,
  summary,
  before = null,
  after = null,
}) {
  try {
    await firestoreAddDoc(AUDIT_LOGS_COLLECTION, {
      actorUid: String(actorUid || ''),
      actorEmail: String(actorEmail || ''),
      targetUid: String(targetUid || ''),
      targetEmail: String(targetEmail || ''),
      action: String(action || 'permission_update'),
      summary: String(summary || ''),
      before: before || null,
      after: after || null,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function listPermissionRecords() {
  return firestoreListCollection(PERMISSIONS_COLLECTION, { pageSize: 200, maxDocs: 1000 });
}

export async function listAuditLogs(limit = 100) {
  const logs = await firestoreListCollection(AUDIT_LOGS_COLLECTION, { pageSize: 200, maxDocs: 500 });
  return logs
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, limit);
}
