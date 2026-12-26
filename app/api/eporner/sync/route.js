import { NextResponse } from 'next/server';
import { firestoreGetDoc, firestorePatchDoc } from '../../../lib/music/firebaseAdmin';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const DEFAULT_UID = 'myjsqwvDn5bugIr8W8oRiAtjpRJ3';
const ALLOWED_BUCKETS = new Set(['saved', 'history', 'searches']);

function sanitizeUid(raw) {
  const clean = String(raw || DEFAULT_UID).replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || DEFAULT_UID;
}

export async function GET(request) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true });
  if (__authErr) return __authErr;

  try {
    const { searchParams } = new URL(request.url);
    const uid = sanitizeUid(searchParams.get('uid'));
    const bucket = searchParams.get('bucket') || '';

    if (bucket && !ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ success: false, error: 'Invalid sync bucket' }, { status: 400 });
    }

    if (bucket) {
      const doc = await firestoreGetDoc(`users/${uid}/eporner/${bucket}`);
      return NextResponse.json({
        success: true,
        items: Array.isArray(doc?.items) ? doc.items : [],
        updatedAt: Number(doc?.updatedAt || 0),
      });
    }

    const [savedDoc, historyDoc, searchesDoc] = await Promise.all([
      firestoreGetDoc(`users/${uid}/eporner/saved`),
      firestoreGetDoc(`users/${uid}/eporner/history`),
      firestoreGetDoc(`users/${uid}/eporner/searches`),
    ]);

    return NextResponse.json({
      success: true,
      saved: Array.isArray(savedDoc?.items) ? savedDoc.items : [],
      history: Array.isArray(historyDoc?.items) ? historyDoc.items : [],
      searches: Array.isArray(searchesDoc?.items) ? searchesDoc.items : [],
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Sync read failed' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const { errorResponse: __authErr } = await requireAccess(request, { write: true });
  if (__authErr) return __authErr;

  try {
    const body = await request.json().catch(() => ({}));
    const uid = sanitizeUid(body.uid);
    const bucket = String(body.bucket || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ success: false, error: 'Invalid sync bucket' }, { status: 400 });
    }

    const trimmed =
      bucket === 'history'
        ? items.slice(0, 20)
        : bucket === 'searches'
          ? items.slice(0, 30)
          : items.slice(0, 250);

    const ok = await firestorePatchDoc(`users/${uid}/eporner/${bucket}`, {
      items: trimmed,
      updatedAt: Date.now(),
    });

    return NextResponse.json({
      success: ok,
      count: trimmed.length,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Sync write failed' },
      { status: 500 }
    );
  }
}
