import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../lib/auth/serverAuth';
import { getVttKey, getVttMetaByKey } from '../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { errorResponse } = await requireAccess(request, { write: true });
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body?.items) ? body.items : [];
    const statuses = {};

    for (const item of items) {
      const id = String(item?.id || '');
      const filePath = String(item?.filePath || '');
      if (!id || !filePath) continue;
      const key = getVttKey(filePath);
      const meta = getVttMetaByKey(key);
      statuses[id] = {
        key,
        exists: Boolean(meta),
        meta: meta || null,
      };
    }

    return NextResponse.json(
      { success: true, statuses },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to check VTT status.' },
      { status: 500 }
    );
  }
}
