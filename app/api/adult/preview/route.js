import { NextResponse } from 'next/server';
import { callAdultRapidApi } from '../../../lib/adult/rapidApiClient';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const PREVIEW_CACHE = new Map();
const PREVIEW_TTL_MS = 15 * 60 * 1000;

export async function POST(request) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true });
  if (__authErr) return __authErr;

  try {
    const body = await request.json().catch(() => ({}));
    const videoLink = String(body.video_link || '').trim();

    if (!videoLink || !/^https?:\/\//i.test(videoLink)) {
      return NextResponse.json({ success: false, error: 'Valid video_link is required.' }, { status: 400 });
    }

    const cached = PREVIEW_CACHE.get(videoLink);
    if (cached && Date.now() - cached.cachedAt < PREVIEW_TTL_MS) {
      return NextResponse.json({
        success: true,
        video_low: cached.video_low,
        video_high: cached.video_high,
      });
    }

    const data = await callAdultRapidApi('/download', { video_link: videoLink });
    const videoLow = String(data?.video_low || data?.video_high || '').trim();
    const videoHigh = String(data?.video_high || data?.video_low || '').trim();

    if (!videoLow) {
      return NextResponse.json(
        { success: false, error: 'Preview stream unavailable.' },
        { status: 404 }
      );
    }

    if (PREVIEW_CACHE.size > 200) {
      const oldestKey = PREVIEW_CACHE.keys().next().value;
      if (oldestKey) PREVIEW_CACHE.delete(oldestKey);
    }
    PREVIEW_CACHE.set(videoLink, {
      video_low: videoLow,
      video_high: videoHigh,
      cachedAt: Date.now(),
    });

    return NextResponse.json({
      success: true,
      video_low: videoLow,
      video_high: videoHigh,
    });
  } catch (err) {
    console.error('[/api/adult/preview] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to resolve preview stream' },
      { status: 500 }
    );
  }
}
