/**
 * @file app/lib/music/firestoreClient.js
 * Client-side Firestore operations for GaneshSpace Music user library:
 * - users/{uid}/musicFavorites
 * - users/{uid}/musicPlaylists (CRUD, track reorder, cover, visibility, description)
 * - users/{uid}/musicRecentlyPlayed
 * - users/{uid}/musicFollowedArtists
 * - users/{uid}/musicSettings
 * - Deterministic Smart Playlists built strictly from real Firestore history & metadata
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { DEFAULT_MUSIC_SETTINGS } from '../../types/music';

function cleanTrackForStorage(song) {
  if (!song || !song.id) return null;
  return {
    id: String(song.id),
    provider: song.provider || 'jiosaavn',
    title: song.title || 'Untitled',
    subtitle: song.subtitle || song.primaryArtistsText || '',
    primaryArtistsText: song.primaryArtistsText || song.subtitle || '',
    artists: Array.isArray(song.artists) ? song.artists.slice(0, 5) : [],
    albumId: song.albumId || '',
    albumName: song.albumName || '',
    durationSec: Number(song.durationSec || 0),
    language: (song.language || 'hindi').toLowerCase(),
    releaseDate: song.releaseDate || '',
    year: song.year || '',
    genre: song.genre || '',
    image: song.image || '',
    streamUrl: song.streamUrl || '',
    itunesPreviewUrl: song.itunesPreviewUrl || '',
    isPreviewOnly: Boolean(song.isPreviewOnly),
    hasLyrics: Boolean(song.hasLyrics),
    permaUrl: song.permaUrl || '',
  };
}

// LocalStorage mirrors for instant startup & offline resilience
function readLocalJson(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getMusicSettings(uid) {
  const localKey = `gs_music_settings_${uid || 'anon'}`;
  const local = { ...DEFAULT_MUSIC_SETTINGS, ...readLocalJson(localKey, {}) };
  if (!db || !uid) return local;
  try {
    const ref = doc(db, 'users', uid, 'musicSettings', 'preferences');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const merged = { ...DEFAULT_MUSIC_SETTINGS, ...snap.data() };
      writeLocalJson(localKey, merged);
      return merged;
    }
  } catch {
    // Offline fallback
  }
  return local;
}

export async function saveMusicSettings(uid, partialSettings) {
  const localKey = `gs_music_settings_${uid || 'anon'}`;
  const current = await getMusicSettings(uid);
  const next = { ...current, ...partialSettings, updatedAt: new Date().toISOString() };
  writeLocalJson(localKey, next);
  if (db && uid) {
    try {
      await setDoc(doc(db, 'users', uid, 'musicSettings', 'preferences'), next, { merge: true });
    } catch {
      // Saved locally
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ganeshspace_music_settings_updated', { detail: next }));
  }
  return next;
}

export async function getFavoriteSongs(uid) {
  const localKey = `gs_music_favorites_${uid || 'anon'}`;
  const local = readLocalJson(localKey, []);
  if (!db || !uid) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicFavorites'), orderBy('addedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function toggleFavoriteSong(uid, song) {
  const cleaned = cleanTrackForStorage(song);
  if (!cleaned) return { isFavorite: false, items: [] };
  const localKey = `gs_music_favorites_${uid || 'anon'}`;
  const current = await getFavoriteSongs(uid);
  const exists = current.some((s) => s.id === cleaned.id);

  let updated;
  if (exists) {
    updated = current.filter((s) => s.id !== cleaned.id);
    writeLocalJson(localKey, updated);
    if (db && uid) {
      deleteDoc(doc(db, 'users', uid, 'musicFavorites', cleaned.id)).catch(() => {});
    }
  } else {
    const entry = { ...cleaned, addedAt: new Date().toISOString() };
    updated = [entry, ...current.filter((s) => s.id !== cleaned.id)];
    writeLocalJson(localKey, updated);
    if (db && uid) {
      setDoc(doc(db, 'users', uid, 'musicFavorites', cleaned.id), entry, { merge: true }).catch(() => {});
    }
  }

  return { isFavorite: !exists, items: updated };
}

export async function getRecentlyPlayedSongs(uid) {
  const localKey = `gs_music_recent_${uid || 'anon'}`;
  const local = readLocalJson(localKey, []);
  if (!db || !uid) return local;
  try {
    const q = query(
      collection(db, 'users', uid, 'musicRecentlyPlayed'),
      orderBy('playedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function recordRecentlyPlayedLocalAndFirestore(uid, song) {
  const cleaned = cleanTrackForStorage(song);
  if (!cleaned) return [];
  const localKey = `gs_music_recent_${uid || 'anon'}`;
  const current = readLocalJson(localKey, []);
  const existing = current.find((s) => s.id === cleaned.id);
  const entry = {
    ...cleaned,
    playedAt: new Date().toISOString(),
    userPlayCount: Number(existing?.userPlayCount || 0) + 1,
  };
  const next = [entry, ...current.filter((s) => s.id !== cleaned.id)].slice(0, 60);
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicRecentlyPlayed', cleaned.id), entry, { merge: true }).catch(() => {});
  }
  return next;
}

export async function getRecentPlaylists(uid) {
  const localKey = `gs_music_recent_playlists_${uid || 'anon'}`;
  const local = readLocalJson(localKey, []);
  if (!db || !uid) return local;
  try {
    const q = query(
      collection(db, 'users', uid, 'musicRecentPlaylists'),
      orderBy('playedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function recordRecentPlaylistLocalAndFirestore(uid, playlist) {
  if (!playlist?.id) return [];
  const cleanId = String(playlist.id);
  const localKey = `gs_music_recent_playlists_${uid || 'anon'}`;
  const current = readLocalJson(localKey, []);
  const entry = {
    id: cleanId,
    title: playlist.title || playlist.name || 'Playlist',
    subtitle: playlist.subtitle || playlist.description || 'Playlist',
    image: playlist.image || playlist.coverImage || playlist.tracks?.[0]?.image || '',
    songCount: Number(playlist.songCount || playlist.tracks?.length || 0),
    isUserPlaylist: Boolean(playlist.isUserPlaylist),
    provider: playlist.provider || 'jiosaavn',
    playedAt: new Date().toISOString(),
  };
  const next = [entry, ...current.filter((p) => p.id !== cleanId)].slice(0, 30);
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicRecentPlaylists', cleanId), entry, { merge: true }).catch(() => {});
  }
  return next;
}

export async function getFollowedArtists(uid) {
  const localKey = `gs_music_followed_artists_${uid || 'anon'}`;
  const local = readLocalJson(localKey, []);
  if (!db || !uid) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicFollowedArtists'), orderBy('followedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function toggleFollowArtist(uid, artist) {
  if (!artist?.id) return { isFollowed: false, items: [] };
  const localKey = `gs_music_followed_artists_${uid || 'anon'}`;
  const current = await getFollowedArtists(uid);
  const exists = current.some((a) => a.id === artist.id);

  let updated;
  if (exists) {
    updated = current.filter((a) => a.id !== artist.id);
    writeLocalJson(localKey, updated);
    if (db && uid) {
      deleteDoc(doc(db, 'users', uid, 'musicFollowedArtists', String(artist.id))).catch(() => {});
    }
  } else {
    const entry = {
      id: String(artist.id),
      name: artist.name || 'Artist',
      image: artist.image || '',
      provider: artist.provider || 'jiosaavn',
      dominantLanguage: artist.dominantLanguage || '',
      followedAt: new Date().toISOString(),
    };
    updated = [entry, ...current];
    writeLocalJson(localKey, updated);
    if (db && uid) {
      setDoc(doc(db, 'users', uid, 'musicFollowedArtists', String(artist.id)), entry, { merge: true }).catch(() => {});
    }
  }
  return { isFollowed: !exists, items: updated };
}

export async function getUserPlaylists(uid) {
  const localKey = `gs_music_playlists_${uid || 'anon'}`;
  const local = readLocalJson(localKey, []);
  if (!db || !uid) return local;
  try {
    const q = query(collection(db, 'users', uid, 'musicPlaylists'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    writeLocalJson(localKey, items);
    return items;
  } catch {
    return local;
  }
}

export async function createUserPlaylist(uid, { name, description = '', isPublic = false, initialTracks = [] }) {
  const cleanName = (name || '').trim() || 'Untitled Playlist';
  const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tracks = initialTracks.map(cleanTrackForStorage).filter(Boolean);
  const playlist = {
    id,
    ownerId: uid || 'local',
    name: cleanName,
    description: description.trim(),
    isPublic: Boolean(isPublic),
    coverImage: tracks[0]?.image || '',
    tracks,
    likesCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const localKey = `gs_music_playlists_${uid || 'anon'}`;
  const current = await getUserPlaylists(uid);
  const next = [playlist, ...current];
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicPlaylists', id), playlist).catch(() => {});
  }
  return playlist;
}

export async function updateUserPlaylist(uid, playlistId, patch) {
  const localKey = `gs_music_playlists_${uid || 'anon'}`;
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;

  const updated = {
    ...target,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (Array.isArray(updated.tracks) && !patch.coverImage) {
    updated.coverImage = updated.tracks[0]?.image || updated.coverImage || '';
  }

  const next = current.map((p) => (p.id === playlistId ? updated : p));
  writeLocalJson(localKey, next);

  if (db && uid) {
    setDoc(doc(db, 'users', uid, 'musicPlaylists', playlistId), updated, { merge: true }).catch(() => {});
  }
  return updated;
}

export async function deleteUserPlaylist(uid, playlistId) {
  const localKey = `gs_music_playlists_${uid || 'anon'}`;
  const current = await getUserPlaylists(uid);
  const next = current.filter((p) => p.id !== playlistId);
  writeLocalJson(localKey, next);
  if (db && uid) {
    deleteDoc(doc(db, 'users', uid, 'musicPlaylists', playlistId)).catch(() => {});
  }
  return next;
}

export async function addTrackToUserPlaylist(uid, playlistId, songsOrSingle) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;

  const incoming = (Array.isArray(songsOrSingle) ? songsOrSingle : [songsOrSingle])
    .map(cleanTrackForStorage)
    .filter(Boolean);

  const existingIds = new Set((target.tracks || []).map((t) => t.id));
  const merged = [...(target.tracks || []), ...incoming.filter((t) => !existingIds.has(t.id))];
  return updateUserPlaylist(uid, playlistId, {
    tracks: merged,
    coverImage: target.coverImage || merged[0]?.image || '',
  });
}

export async function removeTrackFromUserPlaylist(uid, playlistId, songId) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;
  const filtered = (target.tracks || []).filter((t) => t.id !== songId);
  return updateUserPlaylist(uid, playlistId, { tracks: filtered });
}

export async function reorderPlaylistTrack(uid, playlistId, fromIdx, toIdx) {
  const current = await getUserPlaylists(uid);
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;
  const list = [...(target.tracks || [])];
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) return target;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  return updateUserPlaylist(uid, playlistId, { tracks: list });
}

/**
 * Deterministic Smart Playlists computed strictly from user's genuine Firestore/local library data
 * (listening history + favorites + metadata). Never fabricates fake songs.
 */
export function buildSmartPlaylists({ favorites = [], recentlyPlayed = [], playlists = [] }) {
  const poolMap = new Map();
  [...favorites, ...recentlyPlayed, ...playlists.flatMap((p) => p.tracks || [])].forEach((song) => {
    if (song?.id && !poolMap.has(song.id)) poolMap.set(song.id, song);
  });
  const allKnown = Array.from(poolMap.values());

  const mostPlayed = [...recentlyPlayed]
    .sort((a, b) => (b.userPlayCount || 1) - (a.userPlayCount || 1))
    .slice(0, 25);

  const recentFavorites = [...favorites].slice(0, 25);

  const hindiCollection = allKnown.filter(
    (s) => (s.language || '').toLowerCase() === 'hindi'
  );

  const bengaliCollection = allKnown.filter(
    (s) => (s.language || '').toLowerCase() === 'bengali'
  );

  const romanticKeywords = /\b(love|pyaar|pyar|ishq|dil|mohabbat|romantic|aashiqui|sanam|tum|hum|tere|mera|bhalobasha|mon)\b/i;
  const romanticCollection = allKnown.filter(
    (s) =>
      romanticKeywords.test(s.title || '') ||
      romanticKeywords.test(s.albumName || '') ||
      romanticKeywords.test(s.genre || '')
  );

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const playedRecentlyIds = new Set(
    recentlyPlayed
      .filter((s) => s.playedAt && new Date(s.playedAt).getTime() >= thirtyDaysAgo)
      .map((s) => s.id)
  );
  const notPlayedRecently = favorites.filter((s) => !playedRecentlyIds.has(s.id));

  return [
    {
      id: 'smart_most_played',
      isSmart: true,
      name: 'Most Played',
      description: 'Auto-ranked by your real listening play counts',
      tracks: mostPlayed,
      coverImage: mostPlayed[0]?.image || '',
    },
    {
      id: 'smart_recent_favorites',
      isSmart: true,
      name: 'Recently Added Favorites',
      description: 'Your newest liked tracks synced across devices',
      tracks: recentFavorites,
      coverImage: recentFavorites[0]?.image || '',
    },
    {
      id: 'smart_hindi',
      isSmart: true,
      name: 'Hindi Collection',
      description: 'Hindi tracks from your favorites & listening history',
      tracks: hindiCollection,
      coverImage: hindiCollection[0]?.image || '',
    },
    {
      id: 'smart_bengali',
      isSmart: true,
      name: 'Bengali Collection',
      description: 'Bangla songs across your saved library',
      tracks: bengaliCollection,
      coverImage: bengaliCollection[0]?.image || '',
    },
    {
      id: 'smart_romantic',
      isSmart: true,
      name: 'Romantic Collection',
      description: 'Soulful love ballads matched from your library metadata',
      tracks: romanticCollection,
      coverImage: romanticCollection[0]?.image || '',
    },
    {
      id: 'smart_not_played',
      isSmart: true,
      name: 'Not Played Recently',
      description: 'Saved favorites you have not replayed recently',
      tracks: notPlayedRecently,
      coverImage: notPlayedRecently[0]?.image || '',
    },
  ].filter((sp) => sp.tracks.length > 0);
}
