import { NextResponse } from 'next/server';
import { getArtistDetails } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const id = decodeURIComponent(params?.id || '');
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const profile = await getArtistDetails(id, { page, artworkSource });
    if (!profile) {
      return NextResponse.json({ success: false, error: 'Artist not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, ...profile });
  } catch (err) {
    console.error('[/api/music/artist] error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Artist lookup failed' }, { status: 500 });
  }
}
