import { NextResponse } from 'next/server';
import { withCache } from '../../../lib/music/cache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get('q') || '').trim();
    if (!query) {
      return NextResponse.json({ success: false, error: 'Query required' }, { status: 400 });
    }

    const result = await withCache(`music:yt:${query.toLowerCase()}`, 12 * 60 * 60 * 1000, async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
          {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
            cache: 'no-store',
          }
        );
        if (!res.ok) return null;
        const html = await res.text();
        const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
        return match?.[1] ? { videoId: match[1] } : null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    });

    if (!result?.videoId) {
      return NextResponse.json({ success: false, error: 'No matching video found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      videoId: result.videoId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${result.videoId}?autoplay=1`,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'YouTube lookup failed' },
      { status: 500 }
    );
  }
}
