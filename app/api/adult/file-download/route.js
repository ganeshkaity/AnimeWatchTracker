import { NextResponse } from 'next/server';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const ALLOWED_HOST_SUFFIXES = ['xnxx-cdn.com', 'xvideos-cdn.com', 'xnxx.com'];

function isAllowedStreamUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_HOST_SUFFIXES.some(
      (suffix) => parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

export async function GET(request) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true });
  if (__authErr) return __authErr;

  try {
    const { searchParams } = new URL(request.url);
    const streamUrl = (searchParams.get('url') || '').trim();
    const title = (searchParams.get('title') || 'video').trim();
    const quality = (searchParams.get('quality') || 'high').trim().toLowerCase();

    if (!streamUrl || !isAllowedStreamUrl(streamUrl)) {
      return NextResponse.json({ success: false, error: 'Invalid video stream URL' }, { status: 400 });
    }

    const upstream = await fetch(streamUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      cache: 'no-store',
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { success: false, error: `Upstream download failed (${upstream.status})` },
        { status: 502 }
      );
    }

    const safeTitle =
      title
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 70) || 'video';
    const fileName = `${safeTitle}_${quality}.mp4`;
    const asciiSafe = fileName.replace(/[^\x20-\x7E]/g, '_');

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    headers.set(
      'Content-Disposition',
      `attachment; filename="${asciiSafe}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );
    const contentLen = upstream.headers.get('content-length');
    if (contentLen) headers.set('Content-Length', contentLen);

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error('[/api/adult/file-download] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Download failed' },
      { status: 500 }
    );
  }
}
