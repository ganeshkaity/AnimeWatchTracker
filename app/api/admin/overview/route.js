import { NextResponse } from 'next/server';
import { isNetworkOrTimeoutError, listAllFirebaseAuthUsers } from '../../../lib/music/firebaseAdmin';
import {
  OWNER_UID,
  computeEffectivePermissions,
  listAuditLogs,
  listPermissionRecords,
  normalizeFirebaseAuthUser,
  requireAccess,
} from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  try {
    const [fbUsers, permRecords, logs] = await Promise.all([
      listAllFirebaseAuthUsers(500).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return [];
      }),
      listPermissionRecords().catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return [];
      }),
      listAuditLogs(20).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return [];
      }),
    ]);

    const permMap = new Map();
    for (const r of permRecords) {
      if (r?.id) permMap.set(r.id, r);
      else if (r?.uid) permMap.set(r.uid, r);
    }

    const mergedMap = new Map();
    for (const fb of fbUsers) {
      const norm = normalizeFirebaseAuthUser(fb);
      if (!norm) continue;
      const rec = permMap.get(norm.uid) || null;
      const eff = computeEffectivePermissions(norm.uid, rec);
      mergedMap.set(norm.uid, {
        uid: norm.uid,
        email: norm.email || rec?.email || '',
        displayName: rec?.displayName || norm.displayName || '',
        photoURL: norm.photoURL || rec?.photoURL || '',
        providers: norm.providers,
        requestedAt: rec?.requestedAt || rec?.createdAt || (norm.createdAtMs ? new Date(norm.createdAtMs).toISOString() : null),
        lastLoginAt: rec?.lastLoginAt || (norm.lastLoginAtMs ? new Date(norm.lastLoginAtMs).toISOString() : null),
        updatedAt: rec?.updatedAt || null,
        hasVisitedWatchAnime: Boolean(rec),
        ...eff,
      });
    }

    for (const rec of permRecords) {
      const uid = rec.uid || rec.id;
      if (!uid || mergedMap.has(uid)) continue;
      const eff = computeEffectivePermissions(uid, rec);
      mergedMap.set(uid, {
        uid,
        email: rec.email || '',
        displayName: rec.displayName || '',
        photoURL: rec.photoURL || '',
        providers: Array.isArray(rec.providers) ? rec.providers : [],
        requestedAt: rec.requestedAt || rec.createdAt || null,
        lastLoginAt: rec.lastLoginAt || null,
        updatedAt: rec.updatedAt || null,
        hasVisitedWatchAnime: true,
        ...eff,
      });
    }

    const users = Array.from(mergedMap.values());
    const stats = {
      totalUsers: users.length,
      pending: users.filter((u) => u.status === 'pending').length,
      approved: users.filter((u) => u.status === 'approved').length,
      rejected: users.filter((u) => u.status === 'rejected').length,
      watchEnabled: users.filter((u) => u.canWatch).length,
      writeEnabled: users.filter((u) => u.canWrite).length,
      admins: users.filter((u) => u.isAdmin).length,
      ownerUid: OWNER_UID,
    };

    const pendingUsers = users
      .filter((u) => u.status === 'pending')
      .sort((a, b) => {
        if (a.hasVisitedWatchAnime !== b.hasVisitedWatchAnime) {
          return a.hasVisitedWatchAnime ? -1 : 1;
        }
        return new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime();
      })
      .slice(0, 12);

    return NextResponse.json(
      {
        success: true,
        stats,
        pendingUsers,
        recentLogs: logs.slice(0, 12),
      },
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
      { success: false, error: err?.message || 'Failed to load admin overview.' },
      { status: 500 }
    );
  }
}
