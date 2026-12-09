/**
 * @file app/lib/music/musicService.js
 * Centralized Music Service Layer orchestrating JioSaavn (primary) + Apple iTunes (secondary)
 * + LRCLIB (lyrics), strict cross-provider matching, user-preferred artwork resolution,
 * TTL caching, and graceful degradation when any provider is unavailable.
 */

import { withCache } from './cache';
import { resolvePreferredArtwork } from './matchers';
import {
  checkJioSaavnAvailability,
  getSaavnAlbumById,
  getSaavnArtistById,
  getSaavnHomeModules,
  getSaavnPlaylistById,
  getSaavnSongById,
  getSaavnSongRecommendations,
  searchSaavnAlbums,
  searchSaavnArtists,
  searchSaavnPlaylists,
  searchSaavnSongs,
} from './providers/jiosaavn';
import {
  checkItunesAvailability,
  findVerifiedItunesMatch,
  getItunesAlbumById,
  getItunesArtistById,
  getItunesSongById,
  searchItunesAlbums,
  searchItunesArtists,
  searchItunesSongs,
} from './providers/itunes';
import { resolveLyrics } from './providers/lyrics';
import { MOOD_DISCOVERY_ITEMS, POPULAR_INDIAN_ARTISTS_QUERIES } from '../../types/music';

/**
 * Enrich a song with verified Apple iTunes match (high-res artwork & eligible 30s preview).
 * Never pairs mismatched artwork: strictly guarded by `findVerifiedItunesMatch`.
 */
export async function enrichSongWithArtworkAndPreview(song, artworkSource = 'jiosaavn', { deepEnrich = false } = {}) {
  if (!song) return null;

  // Avoid extra external lookups unless iTunes artwork was selected OR deep enrichment is requested
  // (e.g., song details page or playback resolution).
  const needsItunesLookup =
    deepEnrich ||
    artworkSource === 'itunes' ||
    !song.image ||
    (!song.streamUrl && !song.itunesPreviewUrl);

  if (!needsItunesLookup || song.provider === 'itunes') {
    const resolved = resolvePreferredArtwork({
      jiosaavnImage: song.provider === 'jiosaavn' ? song.image : '',
      itunesImage: song.provider === 'itunes' ? song.image : '',
      preferredSource: artworkSource,
    });
    return {
      ...song,
      image: resolved.url || song.image || '',
      artwork: {
        ...(song.artwork || {}),
        source: resolved.source,
        large: resolved.url || song.image || '',
      },
    };
  }

  const itunesMatch = await findVerifiedItunesMatch(song).catch(() => null);
  const resolved = resolvePreferredArtwork({
    jiosaavnImage: song.image,
    itunesImage: itunesMatch?.image || '',
    preferredSource: artworkSource,
  });

  const resolvedStream = song.streamUrl || itunesMatch?.itunesPreviewUrl || '';
  const isPreviewOnly = !song.streamUrl
    ? Boolean(itunesMatch?.itunesPreviewUrl)
    : Boolean(song.isPreviewOnly);

  return {
    ...song,
    isrc: song.isrc || itunesMatch?.isrc,
    image: resolved.url || song.image || '',
    artwork: {
      small: (resolved.source === 'itunes' ? itunesMatch?.artwork?.small : song.artwork?.small) || resolved.url || '',
      medium: (resolved.source === 'itunes' ? itunesMatch?.artwork?.medium : song.artwork?.medium) || resolved.url || '',
      large: resolved.url || song.image || '',
      source: resolved.source,
    },
    itunesPreviewUrl: itunesMatch?.itunesPreviewUrl || song.itunesPreviewUrl || '',
    itunesTrackId: itunesMatch?.itunesTrackId || song.itunesTrackId,
    itunesTrackViewUrl: itunesMatch?.itunesTrackViewUrl || song.itunesTrackViewUrl,
    streamUrl: resolvedStream,
    isPreviewOnly,
    genre: song.genre || itunesMatch?.genre || '',
  };
}

export async function enrichSongsList(songs = [], artworkSource = 'jiosaavn', { concurrency = 6, maxEnrich = 20 } = {}) {
  if (!Array.isArray(songs) || songs.length === 0) return [];
  if (artworkSource !== 'itunes') {
    // Only enrich items missing image or stream when using JioSaavn artwork to keep home fast
    const out = [...songs];
    const indicesToEnrich = out
      .map((s, idx) => (!s.image || !s.streamUrl ? idx : -1))
      .filter((idx) => idx !== -1)
      .slice(0, maxEnrich);

    for (let i = 0; i < indicesToEnrich.length; i += concurrency) {
      const slice = indicesToEnrich.slice(i, i + concurrency);
      const enriched = await Promise.all(
        slice.map((idx) => enrichSongWithArtworkAndPreview(out[idx], artworkSource, { deepEnrich: true }))
      );
      slice.forEach((idx, pos) => {
        if (enriched[pos]) out[idx] = enriched[pos];
      });
    }
    return out;
  }

  // User explicitly selected Apple iTunes artwork: enrich visible slice safely in parallel batches
  const out = [...songs];
  const limit = Math.min(out.length, maxEnrich);
  for (let i = 0; i < limit; i += concurrency) {
    const chunk = out.slice(i, i + concurrency);
    const enriched = await Promise.all(
      chunk.map((s) => enrichSongWithArtworkAndPreview(s, 'itunes', { deepEnrich: true }))
    );
    enriched.forEach((item, offset) => {
      if (item) out[i + offset] = item;
    });
  }
  return out;
}

export async function getProvidersStatus() {
  const [jiosaavn, itunes] = await Promise.all([
    checkJioSaavnAvailability(),
    checkItunesAvailability(),
  ]);
  return {
    jiosaavn,
    itunes,
    checkedAt: new Date().toISOString(),
  };
}

export async function getPopularIndianArtists() {
  return withCache('music:popular_artists:v1', 12 * 60 * 60 * 1000, async () => {
    const results = await Promise.all(
      POPULAR_INDIAN_ARTISTS_QUERIES.map(async (name) => {
        try {
          const res = await searchSaavnArtists(name, { page: 1, limit: 2 });
          const exact = res.results.find(
            (a) => a.name.toLowerCase() === name.toLowerCase()
          );
          return exact || res.results[0] || null;
        } catch {
          return null;
        }
      })
    );
    return results.filter(Boolean);
  });
}

export async function getMusicHomeFeed({ language = 'hindi', artworkSource = 'jiosaavn' } = {}) {
  const safeLang = (language || 'hindi').toLowerCase();
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';

  return withCache(`music:home:${safeLang}:${safeArt}`, 5 * 60 * 1000, async () => {
    const [providers, saavnModules, popularArtists] = await Promise.all([
      getProvidersStatus(),
      getSaavnHomeModules(safeLang).catch(() => null),
      getPopularIndianArtists().catch(() => []),
    ]);

    let trendingSongs = saavnModules?.trendingSongs || [];
    let newAlbums = saavnModules?.newAlbums || [];
    let playlists = saavnModules?.playlists || [];

    // Language-specific enrichment if JioSaavn launch/trending returned fewer than 20
    if (trendingSongs.length < 20) {
      const langSearch = await searchSaavnSongs(`${safeLang} trending songs`, { limit: 20 }).catch(() => ({ results: [] }));
      for (const s of langSearch.results || []) {
        if (!trendingSongs.some((t) => t.id === s.id)) {
          trendingSongs.push(s);
        }
      }
    }

    if (newAlbums.length < 20) {
      const albSearch = await searchSaavnAlbums(`new ${safeLang} songs`, { limit: 20 }).catch(() => ({ results: [] }));
      for (const a of albSearch.results || []) {
        if (!newAlbums.some((x) => x.id === a.id)) newAlbums.push(a);
      }
    }

    if (playlists.length < 20) {
      const plSearch = await searchSaavnPlaylists(`top ${safeLang} hits`, { limit: 20 }).catch(() => ({ results: [] }));
      for (const p of plSearch.results || []) {
        if (!playlists.some((x) => x.id === p.id)) playlists.push(p);
      }
    }

    // Complete fallback to iTunes if JioSaavn completely failed
    let fallbackUsed = false;
    if (trendingSongs.length === 0 && newAlbums.length === 0) {
      fallbackUsed = true;
      const [itunesSongs, itunesAlbums] = await Promise.all([
        searchItunesSongs(`${safeLang} top hits india`, { limit: 20 }),
        searchItunesAlbums(`${safeLang} bollywood`, { limit: 16 }),
      ]);
      trendingSongs = itunesSongs;
      newAlbums = itunesAlbums;
    }

    const enrichedTrending = await enrichSongsList(trendingSongs.slice(0, 20), safeArt, { maxEnrich: 20 });

    return {
      language: safeLang,
      artworkSource: safeArt,
      providers,
      fallbackUsed,
      trendingSongs: enrichedTrending,
      newReleases: newAlbums.slice(0, 20),
      recommendedPlaylists: playlists.slice(0, 20),
      popularArtists,
      moods: MOOD_DISCOVERY_ITEMS,
    };
  });
}

export async function searchMusicCatalog({
  query,
  type = 'all',
  language = '',
  page = 1,
  limit = 20,
  artworkSource = 'jiosaavn',
} = {}) {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) {
    return {
      songs: [],
      albums: [],
      artists: [],
      playlists: [],
      totals: { songs: 0, albums: 0, artists: 0, playlists: 0 },
    };
  }

  const effectiveQuery = language && language !== 'all' ? `${cleanQuery} ${language}` : cleanQuery;
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const key = `music:search:${type}:${effectiveQuery.toLowerCase()}:p${page}:l${limit}:${safeArt}`;

  return withCache(key, 3 * 60 * 1000, async () => {
    const fetchSongs = type === 'all' || type === 'songs';
    const fetchAlbums = type === 'all' || type === 'albums';
    const fetchArtists = type === 'all' || type === 'artists';
    const fetchPlaylists = type === 'all' || type === 'playlists';

    const [songsRes, albumsRes, artistsRes, playlistsRes] = await Promise.all([
      fetchSongs ? searchSaavnSongs(effectiveQuery, { page, limit }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchAlbums ? searchSaavnAlbums(effectiveQuery, { page, limit: Math.min(limit, 15) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchArtists ? searchSaavnArtists(cleanQuery, { page, limit: Math.min(limit, 12) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
      fetchPlaylists ? searchSaavnPlaylists(effectiveQuery, { page, limit: Math.min(limit, 12) }).catch(() => ({ results: [], total: 0 })) : { results: [], total: 0 },
    ]);

    let songs = songsRes.results || [];
    let albums = albumsRes.results || [];
    let artists = artistsRes.results || [];
    const playlists = playlistsRes.results || [];

    // Secondary iTunes fallback if JioSaavn yielded nothing
    if (fetchSongs && songs.length === 0) {
      songs = await searchItunesSongs(effectiveQuery, { limit });
    }
    if (fetchAlbums && albums.length === 0) {
      albums = await searchItunesAlbums(effectiveQuery, { limit: Math.min(limit, 15) });
    }
    if (fetchArtists && artists.length === 0) {
      artists = await searchItunesArtists(cleanQuery, { limit: 10 });
    }

    const enrichedSongs = await enrichSongsList(songs, safeArt, { maxEnrich: Math.min(songs.length, 16) });

    return {
      query: cleanQuery,
      songs: enrichedSongs,
      albums,
      artists,
      playlists,
      totals: {
        songs: songsRes.total || enrichedSongs.length,
        albums: albumsRes.total || albums.length,
        artists: artistsRes.total || artists.length,
        playlists: playlistsRes.total || playlists.length,
      },
    };
  });
}

export async function getSongDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:song:${id}:${safeArt}`, 10 * 60 * 1000, async () => {
    let song = null;
    if (String(id).startsWith('itunes_')) {
      song = await getItunesSongById(id);
    } else {
      song = await getSaavnSongById(id).catch(() => null);
    }

    if (!song) return null;

    const [enrichedSong, recommendations] = await Promise.all([
      enrichSongWithArtworkAndPreview(song, safeArt, { deepEnrich: true }),
      String(id).startsWith('itunes_')
        ? searchItunesSongs(song.primaryArtistsText || song.title, { limit: 12 })
        : getSaavnSongRecommendations(song.id, 12),
    ]);

    const related = await enrichSongsList(
      recommendations.filter((r) => r.id !== song.id).slice(0, 12),
      safeArt,
      { maxEnrich: 12 }
    );

    return {
      song: enrichedSong,
      relatedSongs: related,
    };
  });
}

export async function getAlbumDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:album:${id}:${safeArt}`, 10 * 60 * 1000, async () => {
    const album = String(id).startsWith('itunes_alb_')
      ? await getItunesAlbumById(id)
      : await getSaavnAlbumById(id).catch(() => null);

    if (!album) return null;

    const enrichedTracks = await enrichSongsList(album.tracks || [], safeArt, {
      maxEnrich: Math.min((album.tracks || []).length, 25),
    });

    const totalDurationSec = enrichedTracks.reduce((acc, t) => acc + (Number(t.durationSec) || 0), 0);

    let albumImage = album.image;
    if (safeArt === 'itunes' && enrichedTracks[0]?.image) {
      albumImage = enrichedTracks[0].image;
    }

    return {
      ...album,
      image: albumImage,
      tracks: enrichedTracks,
      totalDurationSec,
    };
  });
}

export async function getArtistDetails(id, { page = 1, artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:artist:${id}:p${page}:${safeArt}`, 10 * 60 * 1000, async () => {
    const profile = String(id).startsWith('itunes_art_')
      ? await getItunesArtistById(id)
      : await getSaavnArtistById(id, { page }).catch(() => null);

    if (!profile) return null;

    const [enrichedTopSongs, relatedArtists] = await Promise.all([
      enrichSongsList((profile.topSongs || []).slice(0, 20), safeArt, { maxEnrich: 20 }),
      searchSaavnArtists(profile.artist?.dominantLanguage || 'indian singers', { limit: 8 })
        .then((r) => (r.results || []).filter((a) => a.id !== profile.artist.id).slice(0, 8))
        .catch(() => []),
    ]);

    return {
      ...profile,
      topSongs: enrichedTopSongs,
      relatedArtists,
    };
  });
}

export async function getPlaylistDetails(id, { artworkSource = 'jiosaavn' } = {}) {
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  return withCache(`music:playlist:${id}:${safeArt}`, 5 * 60 * 1000, async () => {
    const playlist = await getSaavnPlaylistById(id).catch(() => null);
    if (!playlist) return null;
    const enrichedTracks = await enrichSongsList(playlist.tracks || [], safeArt, {
      maxEnrich: Math.min((playlist.tracks || []).length, 30),
    });
    return {
      ...playlist,
      tracks: enrichedTracks,
    };
  });
}

export async function getMoodDiscoveryFeed(moodId, { language = 'hindi', artworkSource = 'jiosaavn' } = {}) {
  const mood = MOOD_DISCOVERY_ITEMS.find((m) => m.id === moodId) || MOOD_DISCOVERY_ITEMS[0];
  const safeArt = artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
  const query = language && language !== 'all' ? `${mood.label} ${language} songs` : mood.query;

  return withCache(`music:mood:${mood.id}:${language}:${safeArt}`, 10 * 60 * 1000, async () => {
    const [songsRes, playlistsRes] = await Promise.all([
      searchSaavnSongs(query, { limit: 20 }).catch(() => ({ results: [] })),
      searchSaavnPlaylists(`${mood.label} ${language}`, { limit: 10 }).catch(() => ({ results: [] })),
    ]);

    let songs = songsRes.results || [];
    if (songs.length === 0) {
      songs = await searchItunesSongs(query, { limit: 20 });
    }

    const enrichedSongs = await enrichSongsList(songs, safeArt, { maxEnrich: 20 });
    return {
      mood,
      songs: enrichedSongs,
      playlists: playlistsRes.results || [],
    };
  });
}

export { resolveLyrics };
