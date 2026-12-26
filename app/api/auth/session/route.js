import { NextResponse } from 'next/server';
import { isNetworkOrTimeoutError, verifyFirebaseIdToken } from '../../../lib/music/firebaseAdmin';
import {
  clearSessionCookie,
  computeEffectivePermissions,
  createSessionToken,
  ensurePermissionRecord,
  normalizeFirebaseAuthUser,
  setSessionCookie,
  upsertDiskCacheEntry,
} from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const idToken = String(body?.idToken || '').trim();
    const displayNameOverride = String(body?.displayName || '').trim().slice(0, 80);

    if (!idToken) {
      return NextResponse.json(
        { success: false, error: 'Missing Firebase ID token.' },
        { status: 400 }
      );
    }

    let fbUser = null;
    try {
      fbUser = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      if (isNetworkOrTimeoutError(err)) {
        return NextResponse.json(
          { success: false, code: 'OFFLINE', error: 'Unable to reach authentication service while offline.' },
          { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }
      return NextResponse.json(
        { success: false, error: 'Invalid or expired authentication token.' },
        { status: 401, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const norm = normalizeFirebaseAuthUser(fbUser);
    if (!norm?.uid) {
      return NextResponse.json(
        { success: false, error: 'Invalid or expired authentication token.' },
        { status: 401, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    let record = null;
    try {
      record = await ensurePermissionRecord(norm, { displayNameOverride });
    } catch (err) {
      if (isNetworkOrTimeoutError(err)) {
        return NextResponse.json(
          { success: false, code: 'OFFLINE', error: 'Unable to verify permissions while offline.' },
          { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }
      throw err;
    }

    const access = computeEffectivePermissions(norm.uid, record);

    const sessionUser = {
      uid: norm.uid,
      email: norm.email || record?.email || '',
      displayName: record?.displayName || norm.displayName || '',
      photoURL: norm.photoURL || record?.photoURL || '',
      providers: norm.providers,
    };

    const token = createSessionToken(sessionUser, access, record);
    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Server session signing is not configured.' },
        { status: 500 }
      );
    }

    upsertDiskCacheEntry(norm.uid, {
      ...record,
      uid: norm.uid,
      email: sessionUser.email,
      displayName: sessionUser.displayName,
      photoURL: sessionUser.photoURL,
      providers: sessionUser.providers,
      status: access.status,
      canWatch: access.canWatch,
      canWrite: access.canWrite,
      isAdmin: access.isAdmin,
      isOwner: access.isOwner,
    });

    const res = NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: sessionUser,
        access,
        sessionSource: 'live',
        offlineVerified: false,
        record: {
          status: access.status,
          canWatch: access.canWatch,
          canWrite: access.canWrite,
          isAdmin: access.isAdmin,
          isOwner: access.isOwner,
          note: record?.note || '',
          requestedAt: record?.requestedAt || record?.createdAt || null,
          updatedAt: record?.updatedAt || null,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );

    setSessionCookie(res, request, token);
    return res;
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return NextResponse.json(
        { success: false, code: 'OFFLINE', error: 'Unable to reach authentication service while offline.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to establish session.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const res = NextResponse.json(
    { success: true, authenticated: false },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
  clearSessionCookie(res, request);
  return res;
}
