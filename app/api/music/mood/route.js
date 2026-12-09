import { NextResponse } from 'next/server';
import { getMoodDiscoveryFeed } from '../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mood = (searchParams.get('mood') || 'romantic').toLowerCase();
    const language = (searchParams.get('language') || 'hindi').toLowerCase();
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const data = await getMoodDiscoveryFeed(mood, { language, artworkSource });
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    console.error('[/api/music/mood] error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Mood discovery failed' }, { status: 500 });
  }
}
