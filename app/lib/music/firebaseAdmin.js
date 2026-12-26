/**
 * @file app/lib/music/firebaseAdmin.js
 * Server-only Firestore REST API helper signed with Firebase Service Account JWT.
 * Uses the exact same zero-dependency OAuth2 pattern proven in `app/api/notifications/broadcast/route.js`
 * so music play events, daily/weekly listening stats, and metadata caching are written
 * strictly from trusted backend routes rather than arbitrary client increments.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

let cachedTokensByScope = new Map();

export async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function isNetworkOrTimeoutError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  if (name === 'AbortError' || name === 'TimeoutError') return true;
  const code = String(err.code || err?.cause?.code || '');
  const networkCodes = new Set([
    'ECONNREFUSED',
    'ENOTFOUND',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'EAI_AGAIN',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'ERR_NETWORK',
  ]);
  if (networkCodes.has(code)) return true;
  const msg = String(err.message || '').toLowerCase();
  if (name === 'TypeError' && (msg.includes('fetch failed') || msg.includes('network'))) return true;
  if (msg.includes('aborted') || msg.includes('timed out') || msg.includes('timeout')) return true;
  return false;
}

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function getServiceAccountConfig() {
  const localFilePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
    ? path.resolve(process.cwd(), process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
    : path.resolve(process.cwd(), 'firebase-service-account.json');

  if (fs.existsSync(localFilePath)) {
    try {
      return JSON.parse(fs.readFileSync(localFilePath, 'utf8'));
    } catch {
      // Fall through to env vars
    }
  }

  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
      if (raw.startsWith('{')) return JSON.parse(raw);
      return JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    } catch {
      // Fall through
    }
  }

  if (
    process.env.FIREBASE_CLIENT_EMAIL &&
    (process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_ADMIN_PRIVATE_KEY)
  ) {
    const key = (process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_ADMIN_PRIVATE_KEY || '').replace(/\\n/g, '\n');
    return {
      project_id: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: key,
    };
  }

  return null;
}

export async function getScopedAccessToken(scope = 'https://www.googleapis.com/auth/datastore') {
  const now = Math.floor(Date.now() / 1000);
  const serviceAccount = getServiceAccountConfig();
  if (!serviceAccount?.client_email || !serviceAccount?.private_key || !serviceAccount?.project_id) {
    return null;
  }

  const cached = cachedTokensByScope.get(scope);
  if (cached && now < cached.exp - 120) {
    return { token: cached.token, projectId: serviceAccount.project_id };
  }

  const header = { alg: 'RS256', typ: 'JWT' };
  const claimSet = {
    iss: serviceAccount.client_email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedClaim = base64UrlEncode(JSON.stringify(claimSet));
  const signatureInput = `${encodedHeader}.${encodedClaim}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signatureInput);
  const signature = signer
    .sign(serviceAccount.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const res = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signatureInput}.${signature}`,
    }),
  }, 3000);

  if (!res.ok) return null;
  const data = await res.json();
  const token = data.access_token;
  const exp = now + Number(data.expires_in || 3600);
  cachedTokensByScope.set(scope, { token, exp });
  return { token, projectId: serviceAccount.project_id };
}

export async function getFirestoreAccessToken() {
  return getScopedAccessToken('https://www.googleapis.com/auth/datastore');
}

export async function getAdminAuthAccessToken() {
  return getScopedAccessToken('https://www.googleapis.com/auth/cloud-platform');
}

export function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    Object.entries(val).forEach(([k, v]) => {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    });
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    const out = {};
    Object.entries(val.mapValue.fields || {}).forEach(([k, v]) => {
      out[k] = fromFirestoreValue(v);
    });
    return out;
  }
  return null;
}

export function fromFirestoreDoc(docJson) {
  if (!docJson?.fields) return null;
  const id = docJson.name ? docJson.name.split('/').pop() : '';
  const out = { id };
  Object.entries(docJson.fields).forEach(([k, v]) => {
    out[k] = fromFirestoreValue(v);
  });
  return out;
}

export async function firestoreGetDoc(docPath) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${docPath}`;
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: `Bearer ${auth.token}` },
    cache: 'no-store',
  }, 2500);
  if (!res.ok) return null;
  return fromFirestoreDoc(await res.json());
}

export async function firestorePatchDoc(docPath, dataObj) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return false;
  const fields = {};
  Object.entries(dataObj).forEach(([k, v]) => {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  });
  const maskParams = Object.keys(fields)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${docPath}?${maskParams}`;
  const res = await fetchWithTimeout(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${auth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  }, 3000);
  return res.ok;
}

export async function firestoreAddDoc(collectionPath, dataObj) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return false;
  const fields = {};
  Object.entries(dataObj).forEach(([k, v]) => {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  });
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${collectionPath}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  }, 3000);
  return res.ok;
}

export async function firestoreQueryCollection(collectionId, { orderByField, direction = 'DESCENDING', limit = 20 } = {}) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents:runQuery`;
  const structuredQuery = {
    from: [{ collectionId }],
    limit,
  };
  if (orderByField) {
    structuredQuery.orderBy = [{ field: { fieldPath: orderByField }, direction }];
  }
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
    cache: 'no-store',
  }, 5000);
  if (!res.ok) return [];
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : [])
    .map((r) => fromFirestoreDoc(r.document))
    .filter(Boolean);
}

export async function firestoreDeleteDoc(docPath) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${docPath}`;
  const res = await fetchWithTimeout(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${auth.token}` },
  }, 3000);
  return res.ok;
}

export async function firestoreListCollectionRaw(
  collectionPath,
  { pageSize = 300, maxDocs = 10000, maskFieldPaths = null, timeoutMs = 5000 } = {}
) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return [];
  const results = [];
  let pageToken = '';

  while (results.length < maxDocs) {
    const params = new URLSearchParams({ pageSize: String(Math.min(pageSize, maxDocs - results.length)) });
    if (pageToken) params.set('pageToken', pageToken);
    if (Array.isArray(maskFieldPaths)) {
      for (const fp of maskFieldPaths) {
        if (fp) params.append('mask.fieldPaths', fp);
      }
    }
    const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${collectionPath}?${params.toString()}`;
    const res = await fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${auth.token}` },
      cache: 'no-store',
    }, timeoutMs);
    if (!res.ok) break;
    const data = await res.json();
    const docs = Array.isArray(data?.documents) ? data.documents : [];
    for (const docJson of docs) {
      if (docJson?.name) results.push(docJson);
    }
    if (!data?.nextPageToken || docs.length === 0) break;
    pageToken = data.nextPageToken;
  }

  return results;
}

export async function firestoreListCollection(collectionPath, { pageSize = 200, maxDocs = 1000, maskFieldPaths = null } = {}) {
  const docs = await firestoreListCollectionRaw(collectionPath, { pageSize, maxDocs, maskFieldPaths });
  return docs.map((d) => fromFirestoreDoc(d)).filter(Boolean);
}

export async function firestoreRunSubcollectionQueryRaw(
  parentDocPath,
  collectionId,
  { selectFieldPaths = null, pageSize = 500, maxDocs = 20000, timeoutMs = 7000 } = {}
) {
  const auth = await getFirestoreAccessToken();
  if (!auth) return { docs: [], ok: false };
  const url = `https://firestore.googleapis.com/v1/projects/${auth.projectId}/databases/(default)/documents/${parentDocPath}:runQuery`;
  const results = [];
  let lastDocName = '';

  while (results.length < maxDocs) {
    const remaining = maxDocs - results.length;
    const batchLimit = Math.min(pageSize, remaining);
    const structuredQuery = {
      from: [{ collectionId, allDescendants: true }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: batchLimit,
    };
    if (Array.isArray(selectFieldPaths) && selectFieldPaths.length > 0) {
      structuredQuery.select = {
        fields: selectFieldPaths.map((fieldPath) => ({ fieldPath })),
      };
    }
    if (lastDocName) {
      structuredQuery.startAt = {
        values: [{ referenceValue: lastDocName }],
        before: false,
      };
    }

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ structuredQuery }),
      cache: 'no-store',
    }, timeoutMs);

    if (!res.ok) {
      return { docs: results, ok: false };
    }

    const rows = await res.json();
    const docs = (Array.isArray(rows) ? rows : []).map((r) => r?.document).filter((d) => d?.name);
    if (docs.length === 0) break;
    results.push(...docs);
    if (docs.length < batchLimit) break;
    lastDocName = docs[docs.length - 1].name;
  }

  return { docs: results, ok: true };
}

async function callIdentityToolkit(endpoint, payload, method = 'POST') {
  const auth = await getAdminAuthAccessToken();
  if (!auth) {
    throw new Error('Firebase Service Account is not configured.');
  }
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${auth.projectId}/${endpoint}`;
  const res = await fetchWithTimeout(url, {
    method,
    headers: {
      Authorization: `Bearer ${auth.token}`,
      ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(method !== 'GET' ? { body: JSON.stringify(payload || {}) } : {}),
    cache: 'no-store',
  }, 3500);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Identity Toolkit error (${res.status})`);
  }
  return data;
}

export async function verifyFirebaseIdToken(idToken) {
  if (!idToken) return null;
  const data = await callIdentityToolkit('accounts:lookup', { idToken });
  return Array.isArray(data?.users) && data.users[0] ? data.users[0] : null;
}

export async function listAllFirebaseAuthUsers(limit = 500) {
  const users = [];
  let nextPageToken = '';
  while (users.length < limit) {
    const batchSize = Math.min(500, limit - users.length);
    const qs = `maxResults=${batchSize}${nextPageToken ? `&nextPageToken=${encodeURIComponent(nextPageToken)}` : ''}`;
    const data = await callIdentityToolkit(`accounts:batchGet?${qs}`, null, 'GET');
    const batch = Array.isArray(data?.users) ? data.users : [];
    users.push(...batch);
    if (!data?.nextPageToken || batch.length === 0) break;
    nextPageToken = data.nextPageToken;
  }
  return users;
}

/**
 * ISO Week key e.g. '2026-W50' and Date key '2026-12-09'
 */
export function getTimeBucketKeys(date = new Date()) {
  const dailyKey = date.toISOString().slice(0, 10);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  const weeklyKey = `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { dailyKey, weeklyKey };
}
