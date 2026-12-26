import { NextResponse } from 'next/server';
import { isNetworkOrTimeoutError } from '../../../lib/music/firebaseAdmin';
import { listAuditLogs, requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  try {
    const logs = await listAuditLogs(100);
    return NextResponse.json(
      { success: true, logs },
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
      { success: false, error: err?.message || 'Failed to load audit logs.' },
      { status: 500 }
    );
  }
}
