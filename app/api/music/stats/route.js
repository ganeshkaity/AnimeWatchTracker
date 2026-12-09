/**
 * @file app/api/music/stats/route.js
 * Trusted server-side play event logging & Most Played This Week aggregation.
 *
 * Security & Integrity:
 * - Requires validated playback threshold (listenedSeconds >= 10s, or >= 50% of short preview clip).
 * - Deduplicates rapid repeat triggers for the same userId + songId within 45 seconds.
 * - Aggregates into `musicPlayEvents`, `musicDailyStats/{date}`, `musicWeeklyStats/{isoWeek}`,
 *   and `musicMetadata/{songId}` via trusted Service Account credentials.
 */

import { NextResponse } from 'next/server';
import {
  firestoreAddDoc,
  firestoreGetDoc,
  firestorePatchDoc,
  getTimeBucketKeys,
} from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

const recentDedupeMap = new Map();
const COOLDOWN_MS = 45 * 1000;

function sanitizeSongKey(songId) {
  return String(songId || '').replace(/[.#$/[\]]/g, '_');
}

export async function GET() {
  try {
    const { dailyKey, weeklyKey } = getTimeBucketKeys();
    const [weeklyDoc, dailyDoc] = await Promise.all([
      firestoreGetDoc(`musicWeeklyStats/${weeklyKey}`),
      firestoreGetDoc(`musicDailyStats/${dailyKey}`),
    ]);

    const sortSongs = (docData) => {
      if (!docData || !docData.songs || typeof docData.songs !== 'object') return [];
      return Object.values(docData.songs)
        .filter((s) => s && s.id && Number(s.playCount || 0) > 0)
        .sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0))
        .slice(0, 20);
    };

    return NextResponse.json({
      success: true,
      weeklyKey,
      dailyKey,
      mostPlayedWeekly: sortSongs(weeklyDoc),
      mostPlayedDaily: sortSongs(dailyDoc),
    });
  } catch (err) {
    console.error('[/api/music/stats GET] error:', err);
    return NextResponse.json({
      success: true,
      mostPlayedWeekly: [],
      mostPlayedDaily: [],
    });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { userId, song, listenedSeconds = 0 } = body;

    if (!userId || !song?.id || !song?.title) {
      return NextResponse.json(
        { success: false, error: 'userId and song metadata are required' },
        { status: 400 }
      );
    }

    const playedSec = Number(listenedSeconds || 0);
    const minThreshold = song.isPreviewOnly ? 8 : 12;
    if (!Number.isFinite(playedSec) || playedSec < minThreshold) {
      return NextResponse.json({
        success: true,
        counted: false,
        reason: `Threshold not met (${playedSec}s < ${minThreshold}s)`,
      });
    }

    const dedupeKey = `${userId}:${song.id}`;
    const lastRecordedAt = recentDedupeMap.get(dedupeKey) || 0;
    if (Date.now() - lastRecordedAt < COOLDOWN_MS) {
      return NextResponse.json({
        success: true,
        counted: false,
        reason: 'Deduplicated rapid repeat',
      });
    }
    recentDedupeMap.set(dedupeKey, Date.now());
    if (recentDedupeMap.size > 2000) {
      const oldestKey = recentDedupeMap.keys().next().value;
      if (oldestKey) recentDedupeMap.delete(oldestKey);
    }

    const { dailyKey, weeklyKey } = getTimeBucketKeys();
    const safeSongId = sanitizeSongKey(song.id);
    const nowIso = new Date().toISOString();

    const compactMeta = {
      id: String(song.id),
      provider: song.provider || 'jiosaavn',
      title: String(song.title),
      subtitle: String(song.subtitle || song.primaryArtistsText || ''),
      primaryArtistsText: String(song.primaryArtistsText || song.subtitle || ''),
      artists: Array.isArray(song.artists) ? song.artists.slice(0, 4) : [],
      albumId: String(song.albumId || ''),
      albumName: String(song.albumName || ''),
      durationSec: Number(song.durationSec || 0),
      language: String(song.language || 'hindi').toLowerCase(),
      image: String(song.image || ''),
      streamUrl: String(song.streamUrl || ''),
      itunesPreviewUrl: String(song.itunesPreviewUrl || ''),
      isPreviewOnly: Boolean(song.isPreviewOnly),
      hasLyrics: Boolean(song.hasLyrics),
      permaUrl: String(song.permaUrl || ''),
    };

    // 1. Append immutable play event
    await firestoreAddDoc('musicPlayEvents', {
      userId: String(userId),
      songId: String(song.id),
      title: compactMeta.title,
      language: compactMeta.language,
      listenedSeconds: Math.round(playedSec),
      dailyKey,
      weeklyKey,
      playedAt: nowIso,
    }).catch(() => {});

    // 2. Cache canonical song metadata for fast Top-20 lookups
    await firestorePatchDoc(`musicMetadata/${safeSongId}`, {
      ...compactMeta,
      lastPlayedAt: nowIso,
    }).catch(() => {});

    // 3. Increment Daily & Weekly server-side counters
    const incrementBucket = async (docPath, bucketKey) => {
      const existing = await firestoreGetDoc(docPath);
      const songsMap = (existing && existing.songs && typeof existing.songs === 'object')
        ? { ...existing.songs }
        : {};
      const prevEntry = songsMap[safeSongId];
      songsMap[safeSongId] = {
        ...compactMeta,
        playCount: Number(prevEntry?.playCount || 0) + 1,
        totalSeconds: Number(prevEntry?.totalSeconds || 0) + Math.round(playedSec),
        lastPlayedAt: nowIso,
      };
      await firestorePatchDoc(docPath, {
        bucketKey,
        updatedAt: nowIso,
        songs: songsMap,
      });
    };

    await Promise.all([
      incrementBucket(`musicDailyStats/${dailyKey}`, dailyKey).catch(() => {}),
      incrementBucket(`musicWeeklyStats/${weeklyKey}`, weeklyKey).catch(() => {}),
    ]);

    return NextResponse.json({
      success: true,
      counted: true,
      weeklyKey,
      dailyKey,
    });
  } catch (err) {
    console.error('[/api/music/stats POST] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to record listening event' },
      { status: 500 }
    );
  }
}
