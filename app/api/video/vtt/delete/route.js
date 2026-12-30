import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../lib/auth/serverAuth';
import { deleteVttByKey, getVttKey } from '../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { errorResponse } = await requireAccess(request, { write: true });
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body?.items) ? body.items : [];
    let deleted = 0;

    for (const item of items) {
      const key = item?.key || (item?.filePath ? getVttKey(item.filePath) : '');
      if (key && deleteVttByKey(key)) deleted++;
    }

    return NextResponse.json({ success: true, deleted });
  } catch (err) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
