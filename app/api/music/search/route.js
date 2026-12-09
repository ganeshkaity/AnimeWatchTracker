import { NextResponse } from 'next/server';
import { searchMusicCatalog } from '../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || searchParams.get('query') || '';
    const type = searchParams.get('type') || 'all';
    const language = searchParams.get('language') || '';
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(30, Math.max(1, Number(searchParams.get('limit') || 20)));
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const data = await searchMusicCatalog({
      query,
      type,
      language,
      page,
      limit,
      artworkSource,
    });

    return NextResponse.json({
      success: true,
      page,
      limit,
      ...data,
    });
  } catch (err) {
    console.error('[/api/music/search] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Music search failed.' },
      { status: 500 }
    );
  }
}
