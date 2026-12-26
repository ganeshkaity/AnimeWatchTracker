import { NextResponse } from 'next/server';
import { firestorePatchDoc, isNetworkOrTimeoutError } from '../../../../lib/music/firebaseAdmin';
import {
  OWNER_UID,
  PERMISSIONS_COLLECTION,
  appendAuditLog,
  computeEffectivePermissions,
  getAccessRecord,
  invalidatePermissionCache,
  requireAccess,
} from '../../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['pending', 'approved', 'rejected']);

export async function PATCH(request, { params }) {
  const { session, errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  try {
    const targetUid = decodeURIComponent(String(params?.uid || '')).trim();
    if (!targetUid || targetUid.includes('/')) {
      return NextResponse.json(
        { success: false, error: 'Invalid user ID.' },
        { status: 400 }
      );
    }

    if (targetUid === OWNER_UID) {
      return NextResponse.json(
        { success: false, error: 'Primary owner permissions are permanently locked to full admin access.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    let existing = null;
    try {
      existing = await getAccessRecord(targetUid, { throwOnNetworkError: true });
    } catch (err) {
      if (isNetworkOrTimeoutError(err)) {
        return NextResponse.json(
          { success: false, code: 'SERVICE_OFFLINE', error: 'Administrator endpoints require a live online connection.' },
          { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }
      throw err;
    }
    const beforeEff = computeEffectivePermissions(targetUid, existing);

    const requestedStatus = body.status !== undefined
      ? String(body.status).toLowerCase().trim()
      : beforeEff.status;
    if (!VALID_STATUSES.has(requestedStatus)) {
      return NextResponse.json(
        { success: false, error: 'Status must be pending, approved, or rejected.' },
        { status: 400 }
      );
    }

    let nextIsAdmin = body.isAdmin !== undefined ? Boolean(body.isAdmin) : beforeEff.isAdmin;
    let nextCanWrite = body.canWrite !== undefined ? Boolean(body.canWrite) : beforeEff.canWrite;
    let nextCanWatch = body.canWatch !== undefined ? Boolean(body.canWatch) : beforeEff.canWatch;

    // Prevent non-owner admin from accidentally revoking their own admin access
    if (targetUid === session.user.uid && (requestedStatus !== 'approved' || !nextIsAdmin)) {
      return NextResponse.json(
        { success: false, error: 'You cannot revoke your own administrator access.' },
        { status: 400 }
      );
    }

    // Consistency rules: pending/rejected users hold no active watch/write/admin access
    if (requestedStatus !== 'approved') {
      nextIsAdmin = false;
      nextCanWrite = false;
      nextCanWatch = false;
    } else if (nextIsAdmin) {
      nextCanWrite = true;
      nextCanWatch = true;
    } else if (nextCanWrite && body.canWatch === undefined) {
      nextCanWatch = true;
    }

    const nowIso = new Date().toISOString();
    const targetEmail = String(body.email || existing?.email || '').trim().toLowerCase();
    const targetName = String(body.displayName || existing?.displayName || '').trim();
    const note = body.note !== undefined ? String(body.note).trim().slice(0, 300) : String(existing?.note || '');

    const patchData = {
      uid: targetUid,
      email: targetEmail,
      displayName: targetName || (targetEmail ? targetEmail.split('@')[0] : 'User'),
      photoURL: String(body.photoURL || existing?.photoURL || ''),
      providers: Array.isArray(body.providers)
        ? body.providers
        : Array.isArray(existing?.providers)
          ? existing.providers
          : [],
      status: requestedStatus,
      canWatch: nextCanWatch,
      canWrite: nextCanWrite,
      isAdmin: nextIsAdmin,
      note,
      requestedAt: existing?.requestedAt || existing?.createdAt || nowIso,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      updatedBy: session.user.email || session.user.uid,
    };

    const ok = await firestorePatchDoc(`${PERMISSIONS_COLLECTION}/${encodeURIComponent(targetUid)}`, patchData);
    if (!ok) {
      return NextResponse.json(
        { success: false, error: 'Failed to save permission update to Firestore.' },
        { status: 500 }
      );
    }

    invalidatePermissionCache(targetUid, patchData);

    const afterEff = computeEffectivePermissions(targetUid, patchData);
    const changes = [];
    if (beforeEff.status !== afterEff.status) changes.push(`status: ${beforeEff.status} -> ${afterEff.status}`);
    if (beforeEff.canWatch !== afterEff.canWatch) changes.push(`watch: ${afterEff.canWatch ? 'on' : 'off'}`);
    if (beforeEff.canWrite !== afterEff.canWrite) changes.push(`write: ${afterEff.canWrite ? 'on' : 'off'}`);
    if (beforeEff.isAdmin !== afterEff.isAdmin) changes.push(`admin: ${afterEff.isAdmin ? 'on' : 'off'}`);

    const action =
      requestedStatus === 'rejected'
        ? 'revoke_access'
        : beforeEff.status !== 'approved' && requestedStatus === 'approved'
          ? 'approve_user'
          : afterEff.isAdmin && !beforeEff.isAdmin
            ? 'grant_admin'
            : 'update_permissions';

    await appendAuditLog({
      actorUid: session.user.uid,
      actorEmail: session.user.email || session.user.uid,
      targetUid,
      targetEmail: targetEmail || targetUid,
      action,
      summary: changes.length ? changes.join(', ') : 'Updated account note/metadata',
      before: {
        status: beforeEff.status,
        canWatch: beforeEff.canWatch,
        canWrite: beforeEff.canWrite,
        isAdmin: beforeEff.isAdmin,
      },
      after: {
        status: afterEff.status,
        canWatch: afterEff.canWatch,
        canWrite: afterEff.canWrite,
        isAdmin: afterEff.isAdmin,
      },
    });

    return NextResponse.json(
      {
        success: true,
        user: {
          ...patchData,
          ...afterEff,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update permissions.' },
      { status: 500 }
    );
  }
}
