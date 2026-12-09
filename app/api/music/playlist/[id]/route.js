import { NextResponse } from 'next/server';
import { getPlaylistDetails } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const id = decodeURIComponent(params?.id || '');
    const { searchParams } = new URL(request.url);
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const playlist = await getPlaylistDetails(id, { artworkSource });
    if (!playlist) {
      return NextResponse.json({ success: false, error: 'Playlist not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, playlist });
  } catch (err) {
    console.error('[/api/music/playlist] error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Playlist lookup failed' }, { status: 500 });
  }
}
