import { NextResponse } from 'next/server';
import { getMusicHomeFeed } from '../../../lib/music/musicService';
import { firestoreGetDoc, getTimeBucketKeys } from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const language = (searchParams.get('language') || 'hindi').toLowerCase();
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const [{ weeklyKey }, homeData] = await Promise.all([
      Promise.resolve(getTimeBucketKeys()),
      getMusicHomeFeed({ language, artworkSource }),
    ]);

    // Fetch real Firestore weekly most-played tracks (server-aggregated, zero fabrication)
    let mostPlayedWeekly = [];
    try {
      const weeklyDoc = await firestoreGetDoc(`musicWeeklyStats/${weeklyKey}`);
      if (weeklyDoc && weeklyDoc.songs && typeof weeklyDoc.songs === 'object') {
        mostPlayedWeekly = Object.values(weeklyDoc.songs)
          .filter((item) => item && item.id && Number(item.playCount || 0) > 0)
          .sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0))
          .slice(0, 20);
      }
    } catch {
      mostPlayedWeekly = [];
    }

    return NextResponse.json({
      success: true,
      ...homeData,
      weeklyKey,
      mostPlayedWeekly,
    });
  } catch (err) {
    console.error('[/api/music/home] error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Unable to load music feed right now.',
        trendingSongs: [],
        newReleases: [],
        recommendedPlaylists: [],
        popularArtists: [],
        mostPlayedWeekly: [],
      },
      { status: 500 }
    );
  }
}
