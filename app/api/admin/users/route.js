import { NextResponse } from 'next/server';
import { isNetworkOrTimeoutError, listAllFirebaseAuthUsers } from '../../../lib/music/firebaseAdmin';
import {
  computeEffectivePermissions,
  listPermissionRecords,
  normalizeFirebaseAuthUser,
  requireAccess,
} from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  try {
    const [fbUsers, permRecords] = await Promise.all([
      listAllFirebaseAuthUsers(500).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return [];
      }),
      listPermissionRecords().catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return [];
      }),
    ]);

    const permMap = new Map();
    for (const r of permRecords) {
      const uid = r?.uid || r?.id;
      if (uid) permMap.set(uid, r);
    }

    const merged = new Map();
    for (const fb of fbUsers) {
      const norm = normalizeFirebaseAuthUser(fb);
      if (!norm) continue;
      const rec = permMap.get(norm.uid) || null;
      const eff = computeEffectivePermissions(norm.uid, rec);
      merged.set(norm.uid, {
        uid: norm.uid,
        email: norm.email || rec?.email || '',
        displayName: rec?.displayName || norm.displayName || '',
        photoURL: norm.photoURL || rec?.photoURL || '',
        providers: norm.providers,
        note: rec?.note || '',
        hasVisitedWatchAnime: Boolean(rec),
        requestedAt: rec?.requestedAt || rec?.createdAt || (norm.createdAtMs ? new Date(norm.createdAtMs).toISOString() : null),
        lastLoginAt: rec?.lastLoginAt || (norm.lastLoginAtMs ? new Date(norm.lastLoginAtMs).toISOString() : null),
        updatedAt: rec?.updatedAt || null,
        updatedBy: rec?.updatedBy || '',
        ...eff,
      });
    }

    for (const rec of permRecords) {
      const uid = rec?.uid || rec?.id;
      if (!uid || merged.has(uid)) continue;
      const eff = computeEffectivePermissions(uid, rec);
      merged.set(uid, {
        uid,
        email: rec.email || '',
        displayName: rec.displayName || '',
        photoURL: rec.photoURL || '',
        providers: Array.isArray(rec.providers) ? rec.providers : [],
        note: rec.note || '',
        hasVisitedWatchAnime: true,
        requestedAt: rec.requestedAt || rec.createdAt || null,
        lastLoginAt: rec.lastLoginAt || null,
        updatedAt: rec.updatedAt || null,
        updatedBy: rec.updatedBy || '',
        ...eff,
      });
    }

    const statusRank = { pending: 0, approved: 1, rejected: 2 };
    const users = Array.from(merged.values()).sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      if (a.hasVisitedWatchAnime !== b.hasVisitedWatchAnime) {
        return a.hasVisitedWatchAnime ? -1 : 1;
      }
      const sr = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
      if (sr !== 0) return sr;
      return new Date(b.lastLoginAt || b.requestedAt || 0).getTime() - new Date(a.lastLoginAt || a.requestedAt || 0).getTime();
    });

    return NextResponse.json(
      { success: true, users },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return NextResponse.json(
        { success: false, code: 'SERVICE_OFFLINE', error: 'Administrator endpoints require a live online connection.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load users.' },
      { status: 500 }
    );
  }
}
