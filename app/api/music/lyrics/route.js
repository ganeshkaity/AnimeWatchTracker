import { NextResponse } from 'next/server';
import { resolveLyrics } from '../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    const title = searchParams.get('title') || '';
    const artist = searchParams.get('artist') || '';
    const album = searchParams.get('album') || '';
    const durationSec = Number(searchParams.get('duration') || 0);
    const forceRefresh = searchParams.get('refresh') === 'true';

    if (!title && !id) {
      return NextResponse.json({ success: false, error: 'Song id or title is required' }, { status: 400 });
    }

    const lyrics = await resolveLyrics({ id, title, artist, album, durationSec, forceRefresh });
    return NextResponse.json({
      success: true,
      lyrics,
    });
  } catch (err) {
    console.error('[/api/music/lyrics] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Lyrics fetch failed' },
      { status: 500 }
    );
  }
}
