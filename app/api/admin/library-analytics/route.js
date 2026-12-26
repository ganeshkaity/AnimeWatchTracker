import { NextResponse } from 'next/server';
import {
  firestoreGetDoc,
  firestoreListCollectionRaw,
  firestoreRunSubcollectionQueryRaw,
  fromFirestoreDoc,
  isNetworkOrTimeoutError,
} from '../../../lib/music/firebaseAdmin';
import { OWNER_UID, requireAccess } from '../../../lib/auth/serverAuth';
import { getEffectiveRating } from '../../../utils/ratingUtils';

export const dynamic = 'force-dynamic';

const ANALYTICS_CACHE_TTL_MS = 60_000;
const globalAnalyticsCache = globalThis.__gsWatchAnimeAnalyticsCache || (globalThis.__gsWatchAnimeAnalyticsCache = {
  payload: null,
  fetchedAtMs: 0,
});

function parseYear(item) {
  const raw = item?.year || item?.releaseYear || item?.releaseDate || item?.firstAirDate || '';
  const match = String(raw).match(/(19\d{2}|20\d{2})/);
  return match ? match[1] : null;
}

function normalizeGenres(rawGenres) {
  if (Array.isArray(rawGenres)) {
    return rawGenres
      .map((g) => (typeof g === 'string' ? g.trim() : String(g?.name || '').trim()))
      .filter(Boolean);
  }
  if (typeof rawGenres === 'string' && rawGenres.trim()) {
    return rawGenres
      .split(/[,/|]/)
      .map((g) => g.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeVaultType(rawType) {
  const t = String(rawType || '').toLowerCase().trim();
  if (t.includes('movie')) return 'movie';
  if (t.includes('web') || t.includes('series') || t === 'tv') return 'webseries';
  if (t.includes('manga') || t.includes('webtoon') || t.includes('manhwa')) return 'manga';
  if (t.includes('audio')) return 'audiostory';
  if (t.includes('watch')) return 'watchlist';
  if (t.includes('anime')) return 'anime';
  return 'movie';
}

function isMediaFlaggedForVault(item) {
  return Boolean(item?.isLocked || item?.isHidden || item?.inVault);
}

function classifyAnimeOrSeriesStatus(item, subStats = null) {
  const rawStatus = String(item?.watchStatus || item?.status || '').toLowerCase().trim();
  const totalSubs = subStats?.total || Number(item?.episodeCount || item?.totalEpisodes || 0);
  const doneSubs = subStats?.completed || 0;
  const pct = Number(item?.progressPercent ?? item?.progressPercentage ?? 0);

  const isCompleted = Boolean(
    item?.watched ||
    item?.completed ||
    item?.isWatched ||
    rawStatus === 'completed' ||
    rawStatus === 'watched' ||
    pct >= 99 ||
    (totalSubs > 0 && doneSubs >= totalSubs)
  );
  if (isCompleted) return 'completed';

  const isInProgress = Boolean(
    rawStatus === 'watching' ||
    rawStatus === 'in progress' ||
    rawStatus === 'in-progress' ||
    pct > 0 ||
    doneSubs > 0 ||
    Number(item?.lastPositionSeconds || item?.watchedSeconds || 0) > 0
  );
  if (isInProgress) return 'inProgress';
  return 'unwatched';
}

function classifyMovieStatus(item) {
  const rawStatus = String(item?.watchStatus || item?.status || '').toLowerCase().trim();
  const pct = Number(item?.watchProgress ?? item?.progressPercentage ?? item?.progressPercent ?? 0);
  if (
    item?.watched ||
    item?.isWatched ||
    item?.completed ||
    rawStatus === 'completed' ||
    rawStatus === 'watched' ||
    pct >= 95
  ) {
    return 'completed';
  }
  if (rawStatus === 'watching' || rawStatus === 'in progress' || pct > 0 || Number(item?.currentTime || 0) > 0) {
    return 'inProgress';
  }
  return 'unwatched';
}

function classifyMangaStatus(item, subStats = null) {
  const rawStatus = String(item?.status || item?.watchStatus || '').toLowerCase().trim();
  const totalSubs = subStats?.total || Number(item?.chapterCount || item?.totalChapters || 0);
  const doneSubs = subStats?.completed || 0;
  const pct = Number(item?.progressPercent || 0);
  if (item?.isWatched || item?.isCompleted || rawStatus === 'completed' || pct >= 99 || (totalSubs > 0 && doneSubs >= totalSubs)) {
    return 'completed';
  }
  if (rawStatus === 'reading' || rawStatus === 'in progress' || pct > 0 || doneSubs > 0) {
    return 'inProgress';
  }
  return 'unwatched';
}

function classifyAudioStatus(item, subStats = null) {
  const rawStatus = String(item?.status || item?.watchStatus || '').toLowerCase().trim();
  const totalSubs = subStats?.total || Number(item?.trackCount || item?.totalTracks || 0);
  const doneSubs = subStats?.completed || 0;
  const pct = Number(item?.progressPercent || 0);
  if (item?.isWatched || item?.isCompleted || rawStatus === 'completed' || pct >= 99 || (totalSubs > 0 && doneSubs >= totalSubs)) {
    return 'completed';
  }
  if (rawStatus === 'listening' || rawStatus === 'watching' || rawStatus === 'reading' || pct > 0 || doneSubs > 0) {
    return 'inProgress';
  }
  return 'unwatched';
}

function classifyWatchlistStatus(item) {
  const rawStatus = String(item?.status || '').toLowerCase().trim();
  if (rawStatus === 'completed' || rawStatus === 'watched') return 'completed';
  if (rawStatus === 'watching' || rawStatus === 'in progress' || rawStatus === 'reading') return 'inProgress';
  return 'unwatched';
}

function parentIdFromResourceName(name, segment) {
  if (!name) return '';
  const marker = `/${segment}/`;
  const idx = name.indexOf(marker);
  if (idx === -1) return '';
  const after = name.slice(idx + marker.length);
  return after.split('/')[0] || '';
}

function getRatingBucket(num) {
  if (num >= 9) return '9.0–10';
  if (num >= 8) return '8.0–8.9';
  if (num >= 7) return '7.0–7.9';
  if (num >= 6) return '6.0–6.9';
  return '< 6.0';
}

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  let forceRefresh = false;
  try {
    const { searchParams } = new URL(request.url);
    forceRefresh = searchParams.get('refresh') === '1';
  } catch {}

  if (
    !forceRefresh &&
    globalAnalyticsCache.payload &&
    Date.now() - globalAnalyticsCache.fetchedAtMs < ANALYTICS_CACHE_TTL_MS
  ) {
    return NextResponse.json(globalAnalyticsCache.payload, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  const basePath = `users/${OWNER_UID}`;
  const mediaMask = [
    'title', 'name', 'genres', 'genre', 'year', 'releaseYear', 'releaseDate', 'firstAirDate',
    'episodeCount', 'totalEpisodes', 'totalSeasons', 'chapterCount', 'totalChapters', 'totalVolumes',
    'trackCount', 'totalTracks', 'watched', 'completed', 'isWatched', 'isCompleted',
    'watchStatus', 'status', 'progressPercent', 'progressPercentage', 'watchProgress',
    'lastPositionSeconds', 'watchedSeconds', 'currentTime', 'runtime',
    'rating', 'userRating', 'customRating', 'manualRating', 'userCustomRating', 'isManualRating',
    'imdbRating', 'tmdbRating', 'score', 'vote_average', 'malRating', 'ratingSource', 'omdb.imdbRating',
    'contentType', 'episodesCount', 'seasonsCount',
    'isLocked', 'isHidden', 'inVault',
    'createdAt', 'updatedAt',
  ];

  try {
    const [
      animeRaw,
      moviesRaw,
      webseriesRaw,
      watchlistRaw,
      mangasRaw,
      audioStoriesRaw,
      notesRaw,
      movieGroupsRaw,
      vaultItemsDoc,
      episodesQuery,
      chaptersQuery,
      tracksQuery,
    ] = await Promise.all([
      firestoreListCollectionRaw(`${basePath}/anime`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/movies`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/webseries`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/watchlist`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/mangas`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/audioStories`, { maskFieldPaths: mediaMask, pageSize: 300, maxDocs: 10000 }),
      firestoreListCollectionRaw(`${basePath}/notes`, {
        maskFieldPaths: ['tag', 'isStarred', 'isImportant', 'createdAt', 'updatedAt'],
        pageSize: 300,
        maxDocs: 10000,
      }),
      firestoreListCollectionRaw(`${basePath}/movieGroups`, {
        maskFieldPaths: ['name', 'slug', 'movies', 'movieCount', 'createdAt', 'updatedAt'],
        pageSize: 300,
        maxDocs: 10000,
      }),
      firestoreGetDoc(`${basePath}/settings/vault_items`).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return null;
      }),
      firestoreRunSubcollectionQueryRaw(basePath, 'episodes', {
        selectFieldPaths: ['isWatched', 'watchedSeconds', 'durationSeconds', 'lastPositionSeconds'],
        maxDocs: 25000,
      }).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return { docs: [], ok: false };
      }),
      firestoreRunSubcollectionQueryRaw(basePath, 'chapters', {
        selectFieldPaths: ['isWatched', 'isRead', 'progress'],
        maxDocs: 25000,
      }).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return { docs: [], ok: false };
      }),
      firestoreRunSubcollectionQueryRaw(basePath, 'tracks', {
        selectFieldPaths: ['isWatched', 'progress', 'progressPercent'],
        maxDocs: 25000,
      }).catch((err) => {
        if (isNetworkOrTimeoutError(err)) throw err;
        return { docs: [], ok: false };
      }),
    ]);

    const animes = animeRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const movies = moviesRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const webseries = webseriesRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const watchlist = watchlistRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const mangas = mangasRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const audioStories = audioStoriesRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const notes = notesRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);
    const movieGroups = movieGroupsRaw.map((d) => fromFirestoreDoc(d)).filter(Boolean);

    // ── Disambiguate shared `episodes` subcollection via resource path ──────
    const animeEpByParent = new Map();
    const wsEpByParent = new Map();
    let animeEpisodesTotal = 0;
    let animeEpisodesWatched = 0;
    let wsEpisodesTotal = 0;
    let wsEpisodesWatched = 0;

    if (episodesQuery?.ok) {
      for (const rawDoc of episodesQuery.docs) {
        const docName = String(rawDoc?.name || '');
        const parsed = fromFirestoreDoc(rawDoc);
        const done = Boolean(
          parsed?.isWatched ||
          (Number(parsed?.durationSeconds) > 0 && Number(parsed?.watchedSeconds || parsed?.lastPositionSeconds || 0) >= Number(parsed.durationSeconds) * 0.9)
        );
        if (docName.includes('/anime/')) {
          animeEpisodesTotal++;
          if (done) animeEpisodesWatched++;
          const pid = parentIdFromResourceName(docName, 'anime');
          if (pid) {
            const cur = animeEpByParent.get(pid) || { total: 0, completed: 0 };
            cur.total++;
            if (done) cur.completed++;
            animeEpByParent.set(pid, cur);
          }
        } else if (docName.includes('/webseries/')) {
          wsEpisodesTotal++;
          if (done) wsEpisodesWatched++;
          const pid = parentIdFromResourceName(docName, 'webseries');
          if (pid) {
            const cur = wsEpByParent.get(pid) || { total: 0, completed: 0 };
            cur.total++;
            if (done) cur.completed++;
            wsEpByParent.set(pid, cur);
          }
        }
      }
    } else {
      for (const a of animes) {
        animeEpisodesTotal += Number(a.episodeCount || a.totalEpisodes || 0);
      }
      for (const w of webseries) {
        wsEpisodesTotal += Number(w.episodeCount || w.totalEpisodes || 0);
      }
    }

    const chByParent = new Map();
    let mangaChaptersTotal = 0;
    let mangaChaptersRead = 0;
    if (chaptersQuery?.ok) {
      for (const rawDoc of chaptersQuery.docs) {
        const docName = String(rawDoc?.name || '');
        const parsed = fromFirestoreDoc(rawDoc);
        const done = Boolean(parsed?.isWatched || parsed?.isRead || Number(parsed?.progress || 0) >= 95);
        mangaChaptersTotal++;
        if (done) mangaChaptersRead++;
        const pid = parentIdFromResourceName(docName, 'mangas');
        if (pid) {
          const cur = chByParent.get(pid) || { total: 0, completed: 0 };
          cur.total++;
          if (done) cur.completed++;
          chByParent.set(pid, cur);
        }
      }
    } else {
      for (const m of mangas) {
        mangaChaptersTotal += Number(m.chapterCount || m.totalChapters || 0);
      }
    }

    const trByParent = new Map();
    let audioTracksTotal = 0;
    let audioTracksListened = 0;
    if (tracksQuery?.ok) {
      for (const rawDoc of tracksQuery.docs) {
        const docName = String(rawDoc?.name || '');
        const parsed = fromFirestoreDoc(rawDoc);
        const done = Boolean(parsed?.isWatched || Number(parsed?.progress || parsed?.progressPercent || 0) >= 95);
        audioTracksTotal++;
        if (done) audioTracksListened++;
        const pid = parentIdFromResourceName(docName, 'audioStories');
        if (pid) {
          const cur = trByParent.get(pid) || { total: 0, completed: 0 };
          cur.total++;
          if (done) cur.completed++;
          trByParent.set(pid, cur);
        }
      }
    } else {
      for (const s of audioStories) {
        audioTracksTotal += Number(s.trackCount || s.totalTracks || 0);
      }
    }

    // ── Per-collection tallies + global distributions ───────────────────────
    const statusBuckets = {
      Completed: 0,
      Watching: 0,
      Reading: 0,
      Listening: 0,
      'Plan to Watch': 0,
      Unwatched: 0,
    };

    const ratingBuckets = {
      '9.0–10': 0,
      '8.0–8.9': 0,
      '7.0–7.9': 0,
      '6.0–6.9': 0,
      '< 6.0': 0,
      Unrated: 0,
    };
    let ratingSum = 0;
    let ratedItemsCount = 0;

    const genreCounts = new Map();
    const yearCounts = new Map();

    const recordCommonMeta = (item) => {
      const eff = getEffectiveRating(item);
      if (eff && Number.isFinite(eff.numeric) && eff.numeric > 0 && eff.numeric <= 10) {
        ratingSum += eff.numeric;
        ratedItemsCount++;
        ratingBuckets[getRatingBucket(eff.numeric)]++;
      } else {
        ratingBuckets.Unrated++;
      }

      for (const g of normalizeGenres(item?.genres ?? item?.genre)) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }

      const yr = parseYear(item);
      if (yr) {
        yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
      }
    };

    const tally = (list, classifier, statusLabelMap, subMap = null) => {
      let completed = 0;
      let inProgress = 0;
      let unwatched = 0;
      for (const item of list) {
        recordCommonMeta(item);
        const state = classifier(item, subMap ? subMap.get(item.id) : null);
        if (state === 'completed') {
          completed++;
          statusBuckets.Completed++;
        } else if (state === 'inProgress') {
          inProgress++;
          statusBuckets[statusLabelMap.inProgress]++;
        } else {
          unwatched++;
          statusBuckets[statusLabelMap.unwatched]++;
        }
      }
      return { completed, inProgress, unwatched };
    };

    const animeProg = tally(animes, classifyAnimeOrSeriesStatus, { inProgress: 'Watching', unwatched: 'Unwatched' }, animeEpByParent);
    const moviesProg = tally(movies, classifyMovieStatus, { inProgress: 'Watching', unwatched: 'Unwatched' });
    const wsProg = tally(webseries, classifyAnimeOrSeriesStatus, { inProgress: 'Watching', unwatched: 'Unwatched' }, wsEpByParent);
    const watchlistProg = tally(watchlist, classifyWatchlistStatus, { inProgress: 'Watching', unwatched: 'Plan to Watch' });
    const mangaProg = tally(mangas, classifyMangaStatus, { inProgress: 'Reading', unwatched: 'Unwatched' }, chByParent);
    const audioProg = tally(audioStories, classifyAudioStatus, { inProgress: 'Listening', unwatched: 'Unwatched' }, trByParent);

    const watchlistEpisodes = watchlist.reduce((sum, w) => sum + Number(w?.episodesCount || 0), 0);
    const movieGroupLinks = movieGroups.reduce(
      (sum, g) => sum + (Array.isArray(g?.movies) ? g.movies.length : Number(g?.movieCount || 0)),
      0
    );

    // ── Notes Breakdown ─────────────────────────────────────────────────────
    let notesStarred = 0;
    let notesImportant = 0;
    const noteTags = new Map();
    for (const n of notes) {
      if (n?.isStarred) notesStarred++;
      if (n?.isImportant) notesImportant++;
      const tag = String(n?.tag || 'General').trim() || 'General';
      noteTags.set(tag, (noteTags.get(tag) || 0) + 1);
    }

    // ── Secret Vault Aggregate ONLY (never expose titles, IDs, or PINs) ─────
    const vaultDedupMap = new Map(); // id -> normalized mediaType
    const docItems = Array.isArray(vaultItemsDoc?.items) ? vaultItemsDoc.items : [];
    for (const vi of docItems) {
      if (!vi?.id) continue;
      vaultDedupMap.set(String(vi.id), normalizeVaultType(vi.mediaType || vi.type || vi.contentType));
    }
    const scanVaultFlags = (list, defaultType) => {
      for (const item of list) {
        if (item?.id && isMediaFlaggedForVault(item) && !vaultDedupMap.has(String(item.id))) {
          vaultDedupMap.set(String(item.id), defaultType);
        }
      }
    };
    scanVaultFlags(animes, 'anime');
    scanVaultFlags(movies, 'movie');
    scanVaultFlags(webseries, 'webseries');
    scanVaultFlags(watchlist, 'watchlist');
    scanVaultFlags(mangas, 'manga');
    scanVaultFlags(audioStories, 'audiostory');

    const vaultTypeCounts = {
      movie: 0,
      anime: 0,
      webseries: 0,
      manga: 0,
      audiostory: 0,
      watchlist: 0,
    };
    for (const type of vaultDedupMap.values()) {
      vaultTypeCounts[type] = (vaultTypeCounts[type] || 0) + 1;
    }

    const completedItems =
      animeProg.completed + moviesProg.completed + wsProg.completed + watchlistProg.completed + mangaProg.completed + audioProg.completed;
    const inProgressItems =
      animeProg.inProgress + moviesProg.inProgress + wsProg.inProgress + watchlistProg.inProgress + mangaProg.inProgress + audioProg.inProgress;
    const unwatchedItems =
      animeProg.unwatched + moviesProg.unwatched + wsProg.unwatched + watchlistProg.unwatched + mangaProg.unwatched + audioProg.unwatched;
    const watchableTotal = completedItems + inProgressItems + unwatchedItems;
    const totalLibraryItems =
      animes.length + movies.length + webseries.length + watchlist.length + mangas.length + audioStories.length + notes.length + movieGroups.length;
    const totalSubItems = animeEpisodesTotal + wsEpisodesTotal + mangaChaptersTotal + audioTracksTotal;

    const payload = {
      success: true,
      generatedAt: new Date().toISOString(),
      summary: {
        totalLibraryItems,
        totalSubItems,
        totalEpisodes: animeEpisodesTotal + wsEpisodesTotal,
        animeEpisodes: animeEpisodesTotal,
        webseriesEpisodes: wsEpisodesTotal,
        mangaChapters: mangaChaptersTotal,
        audioTracks: audioTracksTotal,
        watchedEpisodes: animeEpisodesWatched + wsEpisodesWatched,
        readChapters: mangaChaptersRead,
        listenedTracks: audioTracksListened,
        completedItems,
        inProgressItems,
        unwatchedItems,
        completionRatePercent: watchableTotal > 0 ? Math.round((completedItems / watchableTotal) * 100) : 0,
        averageRating: ratedItemsCount > 0 ? Number((ratingSum / ratedItemsCount).toFixed(2)) : 0,
        ratedItemsCount,
        vaultTotal: vaultDedupMap.size,
      },
      collections: [
        { key: 'anime', label: 'Anime', items: animes.length, subItems: animeEpisodesTotal, subUnit: 'Episodes', ...animeProg, color: '#7c5cff' },
        { key: 'movies', label: 'Movies', items: movies.length, subItems: 0, subUnit: null, ...moviesProg, color: '#f59e0b' },
        { key: 'webseries', label: 'Web Series', items: webseries.length, subItems: wsEpisodesTotal, subUnit: 'Episodes', ...wsProg, color: '#06b6d4' },
        { key: 'watchlist', label: 'Watchlist', items: watchlist.length, subItems: watchlistEpisodes, subUnit: 'Episodes', ...watchlistProg, color: '#eab308' },
        { key: 'mangas', label: 'Manga', items: mangas.length, subItems: mangaChaptersTotal, subUnit: 'Chapters', ...mangaProg, color: '#ec4899' },
        { key: 'audioStories', label: 'Audio Stories', items: audioStories.length, subItems: audioTracksTotal, subUnit: 'Tracks', ...audioProg, color: '#10b981' },
        { key: 'notes', label: 'Notes', items: notes.length, subItems: 0, subUnit: null, completed: 0, inProgress: 0, unwatched: 0, color: '#38bdf8' },
        { key: 'movieGroups', label: 'Movie Groups', items: movieGroups.length, subItems: movieGroupLinks, subUnit: 'Linked Movies', completed: 0, inProgress: 0, unwatched: 0, color: '#a855f7' },
      ],
      watchProgress: {
        completed: completedItems,
        inProgress: inProgressItems,
        unwatched: unwatchedItems,
        subItems: {
          animeEpisodes: { total: animeEpisodesTotal, completed: animeEpisodesWatched },
          webseriesEpisodes: { total: wsEpisodesTotal, completed: wsEpisodesWatched },
          mangaChapters: { total: mangaChaptersTotal, completed: mangaChaptersRead },
          audioTracks: { total: audioTracksTotal, completed: audioTracksListened },
        },
      },
      statusDistribution: [
        { status: 'Completed', count: statusBuckets.Completed, color: '#10b981' },
        { status: 'Watching', count: statusBuckets.Watching, color: '#7c5cff' },
        { status: 'Reading', count: statusBuckets.Reading, color: '#ec4899' },
        { status: 'Listening', count: statusBuckets.Listening, color: '#06b6d4' },
        { status: 'Plan to Watch', count: statusBuckets['Plan to Watch'], color: '#eab308' },
        { status: 'Unwatched', count: statusBuckets.Unwatched, color: '#475569' },
      ].filter((s) => s.count > 0),
      ratingDistribution: [
        { bucket: '9.0–10', count: ratingBuckets['9.0–10'], color: '#10b981' },
        { bucket: '8.0–8.9', count: ratingBuckets['8.0–8.9'], color: '#06b6d4' },
        { bucket: '7.0–7.9', count: ratingBuckets['7.0–7.9'], color: '#7c5cff' },
        { bucket: '6.0–6.9', count: ratingBuckets['6.0–6.9'], color: '#f59e0b' },
        { bucket: '< 6.0', count: ratingBuckets['< 6.0'], color: '#f43f5e' },
        { bucket: 'Unrated', count: ratingBuckets.Unrated, color: '#475569' },
      ],
      genreDistribution: Array.from(genreCounts.entries())
        .map(([genre, count]) => ({ genre, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
      yearDistribution: Array.from(yearCounts.entries())
        .map(([year, count]) => ({ year, count }))
        .sort((a, b) => Number(a.year) - Number(b.year))
        .slice(-18),
      notesBreakdown: {
        total: notes.length,
        starred: notesStarred,
        important: notesImportant,
        byTag: Array.from(noteTags.entries())
          .map(([tag, count]) => ({ tag, count }))
          .sort((a, b) => b.count - a.count),
      },
      vault: {
        total: vaultDedupMap.size,
        byType: [
          { type: 'movie', label: 'Movies', count: vaultTypeCounts.movie },
          { type: 'anime', label: 'Anime', count: vaultTypeCounts.anime },
          { type: 'webseries', label: 'Web Series', count: vaultTypeCounts.webseries },
          { type: 'manga', label: 'Manga', count: vaultTypeCounts.manga },
          { type: 'audiostory', label: 'Audio Stories', count: vaultTypeCounts.audiostory },
          { type: 'watchlist', label: 'Watchlist', count: vaultTypeCounts.watchlist },
        ],
      },
    };

    globalAnalyticsCache.payload = payload;
    globalAnalyticsCache.fetchedAtMs = Date.now();

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return NextResponse.json(
        { success: false, code: 'SERVICE_OFFLINE', error: 'Library analytics require a live online connection.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to compute library analytics.' },
      { status: 500 }
    );
  }
}
