import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../lib/auth/serverAuth';
import { resolveMedia } from '../../../../lib/mediaRegistry';
import { getVttMetaForPath } from '../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { watch: true });
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const mediaId = searchParams.get('mediaId');
    if (!mediaId) {
      return NextResponse.json({ success: false, hasVtt: false }, { status: 400 });
    }

    const resolved = resolveMedia(mediaId);
    if (!resolved?.filePath) {
      return NextResponse.json({ success: true, hasVtt: false });
    }

    const found = getVttMetaForPath(resolved.filePath);
    if (!found) {
      return NextResponse.json({ success: true, hasVtt: false });
    }

    return NextResponse.json(
      {
        success: true,
        hasVtt: true,
        key: found.key,
        vttUrl: `/api/video/vtt/file/${found.key}/thumbnails.vtt`,
        meta: found.meta,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json({ success: false, hasVtt: false, error: err?.message }, { status: 500 });
  }
}
