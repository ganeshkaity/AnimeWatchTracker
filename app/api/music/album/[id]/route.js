import { NextResponse } from 'next/server';
import { getAlbumDetails } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const id = decodeURIComponent(params?.id || '');
    const { searchParams } = new URL(request.url);
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const album = await getAlbumDetails(id, { artworkSource });
    if (!album) {
      return NextResponse.json({ success: false, error: 'Album not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, album });
  } catch (err) {
    console.error('[/api/music/album] error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Album lookup failed' }, { status: 500 });
  }
}
