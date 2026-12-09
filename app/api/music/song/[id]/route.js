import { NextResponse } from 'next/server';
import { getSongDetails } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const id = decodeURIComponent(params?.id || '');
    const { searchParams } = new URL(request.url);
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const result = await getSongDetails(id, { artworkSource });
    if (!result || !result.song) {
      return NextResponse.json({ success: false, error: 'Song not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error('[/api/music/song] error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Song lookup failed' }, { status: 500 });
  }
}
