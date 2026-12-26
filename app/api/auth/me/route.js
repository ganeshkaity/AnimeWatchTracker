import { NextResponse } from 'next/server';
import {
  createSessionToken,
  setSessionCookie,
  verifyRequestSession,
} from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const GUEST_ACCESS = {
  isOwner: false,
  status: 'guest',
  isApproved: false,
  isAdmin: false,
  canWatch: false,
  canWrite: false,
};

export async function GET(request) {
  try {
    const offlineMode = request.headers?.get?.('x-gs-offline-mode') === '1';
    let preferLive = false;
    try {
      const { searchParams } = new URL(request.url);
      preferLive = searchParams.get('refresh') === '1';
    } catch {}

    const session = await verifyRequestSession(request, { offlineMode, preferLive });
    if (!session) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
          access: GUEST_ACCESS,
          record: null,
          sessionSource: 'guest',
          offlineVerified: false,
          sessionExpiresAt: null,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const res = NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: session.user,
        access: session.access,
        sessionSource: session.sessionSource || 'live',
        offlineVerified: Boolean(session.offlineVerified),
        sessionExpiresAt: session.sessionExpiresAt || null,
        record: {
          status: session.access.status,
          canWatch: session.access.canWatch,
          canWrite: session.access.canWrite,
          isAdmin: session.access.isAdmin,
          isOwner: session.access.isOwner,
          note: session.record?.note || '',
          requestedAt: session.record?.requestedAt || session.record?.createdAt || null,
          updatedAt: session.record?.updatedAt || null,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );

    if (session.needsCookieRefresh) {
      const refreshedToken = createSessionToken(session.user, session.access, session.record);
      if (refreshedToken) {
        setSessionCookie(res, request, refreshedToken);
      }
    }

    return res;
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to check session.' },
      { status: 500 }
    );
  }
}
