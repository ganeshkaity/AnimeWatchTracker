"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  addTrackToUserPlaylist,
  buildSmartPlaylists,
  createUserPlaylist,
  deleteUserPlaylist,
  getFavoriteSongs,
  getFollowedArtists,
  getMusicSettings,
  getRecentlyPlayedSongs,
  getRecentPlaylists,
  getUserPlaylists,
  recordRecentPlaylistLocalAndFirestore,
  recordRecentlyPlayedLocalAndFirestore,
  removeTrackFromUserPlaylist,
  reorderPlaylistTrack,
  saveMusicSettings,
  toggleFavoriteSong,
  toggleFollowArtist,
  updateUserPlaylist,
} from '../lib/music/firestoreClient';
import { DEFAULT_MUSIC_SETTINGS } from '../types/music';

const MusicPlayerContext = createContext(null);

const PLAYER_STORAGE_KEY = 'gs_music_player_state_v1';

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) {
    throw new Error('useMusicPlayer must be used inside <MusicPlayerProvider>');
  }
  return ctx;
}

function getEffectiveStreamUrl(song, settings) {
  if (!song) return { url: '', isPreview: false, sourceLabel: 'Unavailable' };
  if (song.customMediaUrl) {
    return { url: song.customMediaUrl, isPreview: false, sourceLabel: 'Authorized Custom Source' };
  }
  const qMap = song.streamUrlsByQuality || {};
  const prefQ = settings?.audioQuality || '320kbps';
  const saavnStream =
    qMap[prefQ] ||
    qMap['320kbps'] ||
    qMap['160kbps'] ||
    qMap['96kbps'] ||
    song.streamUrl ||
    '';

  if (saavnStream && !song.isPreviewOnly) {
    return { url: saavnStream, isPreview: false, sourceLabel: 'JioSaavn HD Stream' };
  }
  if (saavnStream && song.isPreviewOnly) {
    return { url: saavnStream, isPreview: true, sourceLabel: 'Official Preview' };
  }
  if (song.itunesPreviewUrl) {
    return { url: song.itunesPreviewUrl, isPreview: true, sourceLabel: 'Apple iTunes 30s Preview' };
  }
  return { url: '', isPreview: false, sourceLabel: 'No Audio Stream' };
}

export function MusicPlayerProvider({ children }) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || 'local';

  const audioRef = useRef(null);
  const listenedSecondsRef = useRef(0);
  const playLoggedForSessionRef = useRef('');

  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [isExpanded, setIsExpandedState] = useState(false);
  const isExpandedRef = useRef(false);
  const [isLyricsFullscreen, setIsLyricsFullscreenState] = useState(false);
  const isLyricsFullscreenRef = useRef(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [showLyricsModal, setShowLyricsModal] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [youtubeMode, setYoutubeMode] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutesState] = useState(0);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState(0);

  // User Library & Settings
  const [settings, setSettings] = useState(DEFAULT_MUSIC_SETTINGS);
  const [favorites, setFavorites] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [recentPlaylists, setRecentPlaylists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [followedArtists, setFollowedArtists] = useState([]);
  const [playlistPickerSong, setPlaylistPickerSong] = useState(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [ytDlpAvailable, setYtDlpAvailable] = useState(false);

  const currentTrack = queueIndex >= 0 && queue[queueIndex] ? queue[queueIndex] : null;
  const effectiveSource = useMemo(() => getEffectiveStreamUrl(currentTrack, settings), [currentTrack, settings]);
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const followedArtistIds = useMemo(() => new Set(followedArtists.map((a) => a.id)), [followedArtists]);
  const smartPlaylists = useMemo(
    () => buildSmartPlaylists({ favorites, recentlyPlayed, playlists }),
    [favorites, recentlyPlayed, playlists]
  );

  // Load persisted library & player state once auth settles
  useEffect(() => {
    let active = true;
    (async () => {
      const [s, favs, recent, recPls, pls, artists] = await Promise.all([
        getMusicSettings(uid),
        getFavoriteSongs(uid),
        getRecentlyPlayedSongs(uid),
        getRecentPlaylists(uid),
        getUserPlaylists(uid),
        getFollowedArtists(uid),
      ]);
      if (!active) return;
      setSettings(s);
      setShuffle(Boolean(s.defaultShuffle));
      setRepeatMode(s.defaultRepeat || 'off');
      setFavorites(favs);
      setRecentlyPlayed(recent);
      setRecentPlaylists(recPls);
      setPlaylists(pls);
      setFollowedArtists(artists);
    })();

    // Probe server yt-dlp availability silently once
    fetch('/api/music/download')
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.ytDlpAvailable) setYtDlpAvailable(true);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [uid]);

  // Restore saved queue/volume on initial client mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(PLAYER_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.queue) && saved.queue.length > 0) {
        setQueue(saved.queue);
        setQueueIndex(Math.min(Math.max(0, Number(saved.queueIndex || 0)), saved.queue.length - 1));
        const params = new URLSearchParams(window.location.search);
        if (params.get('player') === 'true') {
          isExpandedRef.current = true;
          setIsExpandedState(true);
        }
        if (params.get('lyrics_fullsc') === 'true') {
          isExpandedRef.current = true;
          setIsExpandedState(true);
          isLyricsFullscreenRef.current = true;
          setIsLyricsFullscreenState(true);
        }
      } else if (
        new URLSearchParams(window.location.search).get('player') === 'true' ||
        new URLSearchParams(window.location.search).get('lyrics_fullsc') === 'true'
      ) {
        const url = new URL(window.location.href);
        url.searchParams.delete('player');
        url.searchParams.delete('lyrics_fullsc');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
      if (typeof saved.volume === 'number') setVolumeState(saved.volume);
      if (typeof saved.isMuted === 'boolean') setIsMuted(saved.isMuted);
      if (typeof saved.shuffle === 'boolean') setShuffle(saved.shuffle);
      if (saved.repeatMode) setRepeatMode(saved.repeatMode);
    } catch {
      // Ignore corrupt cache
    }
  }, []);

  // Save queue/volume state safely
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        PLAYER_STORAGE_KEY,
        JSON.stringify({
          queue: queue.slice(0, 60),
          queueIndex,
          volume,
          isMuted,
          shuffle,
          repeatMode,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [queue, queueIndex, volume, isMuted, shuffle, repeatMode]);

  // Sync Audio volume & mute
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [volume, isMuted]);

  const enrichMissingStreamIfNeeded = useCallback(async (song) => {
    if (!song) return song;
    if (song.customMediaUrl) return song;
    const needsFullUpgrade =
      song.provider === 'jiosaavn' &&
      (song.isPreviewOnly || !song.streamUrl || !song.streamUrlsByQuality || Object.keys(song.streamUrlsByQuality).length === 0);
    if (!needsFullUpgrade && (song.streamUrl || song.itunesPreviewUrl)) return song;
    try {
      const res = await fetch(
        `/api/music/song/${encodeURIComponent(song.id)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`
      );
      const data = await res.json();
      if (data?.song) {
        setQueue((prev) => prev.map((t) => (t.id === song.id ? { ...t, ...data.song } : t)));
        return { ...song, ...data.song };
      }
    } catch {
      // Handled by UI fallback
    }
    return song;
  }, [settings.artworkSource]);

  const startTrackInAudio = useCallback(async (song) => {
    if (!song) return;
    setPlaybackError('');
    setYoutubeMode(false);
    setCurrentTime(0);
    setDuration(Number(song.durationSec || 0));
    listenedSecondsRef.current = 0;
    playLoggedForSessionRef.current = '';

    const resolvedSong = await enrichMissingStreamIfNeeded(song);
    const srcInfo = getEffectiveStreamUrl(resolvedSong, settings);
    const audio = audioRef.current;
    if (!audio) return;

    if (!srcInfo.url) {
      setIsPlaying(false);
      setIsBuffering(false);
      setPlaybackError(
        'Direct stream unavailable from current provider for this track. Try YouTube Embed or official link.'
      );
      return;
    }

    setIsBuffering(true);
    try {
      if (audio.src !== srcInfo.url) {
        audio.src = srcInfo.url;
        audio.load();
      }
      await audio.play();
      setIsPlaying(true);
      setIsBuffering(false);
    } catch (err) {
      setIsPlaying(false);
      setIsBuffering(false);
      setPlaybackError(err?.message || 'Playback interrupted or blocked by browser autoplay policy.');
    }
  }, [enrichMissingStreamIfNeeded, settings]);

  const playSong = useCallback(
    async (song, newQueue = null) => {
      if (!song) return;
      if (Array.isArray(newQueue) && newQueue.length > 0) {
        const idx = newQueue.findIndex((t) => t.id === song.id);
        setQueue(newQueue);
        setQueueIndex(idx >= 0 ? idx : 0);
      } else {
        setQueue((prev) => {
          const existingIdx = prev.findIndex((t) => t.id === song.id);
          if (existingIdx >= 0) {
            setQueueIndex(existingIdx);
            return prev;
          }
          const next = [song, ...prev].slice(0, 60);
          setQueueIndex(0);
          return next;
        });
      }
      await startTrackInAudio(song);
    },
    [startTrackInAudio]
  );

  const recordRecentPlaylist = useCallback(
    async (playlistMeta) => {
      if (!playlistMeta?.id) return;
      const next = await recordRecentPlaylistLocalAndFirestore(uid, playlistMeta);
      if (Array.isArray(next)) setRecentPlaylists(next);
    },
    [uid]
  );

  const playAlbumOrPlaylist = useCallback(
    async (tracks = [], { startIndex = 0, shuffleStart = false, playlistMeta = null } = {}) => {
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      if (playlistMeta?.id) {
        recordRecentPlaylist(playlistMeta);
      }
      const list = shuffleStart
        ? [...tracks].sort(() => Math.random() - 0.5)
        : [...tracks];
      if (shuffleStart) setShuffle(true);
      const targetIdx = Math.min(Math.max(0, startIndex), list.length - 1);
      setQueue(list);
      setQueueIndex(targetIdx);
      await startTrackInAudio(list[targetIdx]);
    },
    [startTrackInAudio, recordRecentPlaylist]
  );

  const addToQueue = useCallback((songOrList) => {
    const items = (Array.isArray(songOrList) ? songOrList : [songOrList]).filter(Boolean);
    if (items.length === 0) return;
    setQueue((prev) => {
      const existingIds = new Set(prev.map((s) => s.id));
      const merged = [...prev, ...items.filter((i) => !existingIds.has(i.id))];
      if (prev.length === 0) setQueueIndex(0);
      return merged;
    });
  }, []);

  const removeFromQueue = useCallback(
    (index) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = prev.filter((_, i) => i !== index);
        if (next.length === 0) {
          setQueueIndex(-1);
          setIsPlaying(false);
          if (audioRef.current) audioRef.current.pause();
        } else if (index < queueIndex) {
          setQueueIndex((i) => Math.max(0, i - 1));
        } else if (index === queueIndex) {
          const nextIdx = Math.min(index, next.length - 1);
          setQueueIndex(nextIdx);
          startTrackInAudio(next[nextIdx]);
        }
        return next;
      });
    },
    [queueIndex, startTrackInAudio]
  );

  // URL ?player=true sync without page reload so Back minimizes full-screen player on Mobile & PC
  const setIsExpanded = useCallback((nextOrUpdater, options = {}) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isExpandedRef.current))
        : Boolean(nextOrUpdater);

    if (next === isExpandedRef.current) return;

    isExpandedRef.current = next;
    setIsExpandedState(next);
    if (!next && isLyricsFullscreenRef.current) {
      isLyricsFullscreenRef.current = false;
      setIsLyricsFullscreenState(false);
    }

    if (options?.skipHistory) return;

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasPlayerParam = url.searchParams.get('player') === 'true';
        if (next && !hasPlayerParam) {
          url.searchParams.set('player', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicPlayerExpanded: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && (hasPlayerParam || url.searchParams.get('lyrics_fullsc') === 'true')) {
          if (window.history.state?.gsMusicPlayerExpanded && !window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('player');
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  // URL ?lyrics_fullsc=true sync without reload for fullscreen lyrics view
  const setIsLyricsFullscreen = useCallback((nextOrUpdater) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isLyricsFullscreenRef.current))
        : Boolean(nextOrUpdater);

    if (next === isLyricsFullscreenRef.current) return;

    isLyricsFullscreenRef.current = next;
    setIsLyricsFullscreenState(next);
    if (next && !isExpandedRef.current) {
      isExpandedRef.current = true;
      setIsExpandedState(true);
    }

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasLyricsParam = url.searchParams.get('lyrics_fullsc') === 'true';
        if (next && !hasLyricsParam) {
          url.searchParams.set('player', 'true');
          url.searchParams.set('lyrics_fullsc', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicLyricsFullscreen: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && hasLyricsParam) {
          if (window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const hasLyricsParam = params.get('lyrics_fullsc') === 'true';
      const hasPlayerParam = params.get('player') === 'true' || hasLyricsParam;
      isLyricsFullscreenRef.current = hasLyricsParam;
      setIsLyricsFullscreenState(hasLyricsParam);
      isExpandedRef.current = hasPlayerParam;
      setIsExpandedState(hasPlayerParam);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const clearQueue = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setIsExpanded(false);
  }, [setIsExpanded]);

  const playNext = useCallback(async () => {
    if (queue.length === 0) return;
    if (repeatMode === 'one' && currentTrack) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        await audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === queueIndex);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') nextIdx = 0;
      else {
        setIsPlaying(false);
        return;
      }
    }

    setQueueIndex(nextIdx);
    await startTrackInAudio(queue[nextIdx]);
  }, [queue, queueIndex, repeatMode, shuffle, currentTrack, startTrackInAudio]);

  const playPrevious = useCallback(async () => {
    if (queue.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const prevIdx = queueIndex - 1 < 0 ? (repeatMode === 'all' ? queue.length - 1 : 0) : queueIndex - 1;
    setQueueIndex(prevIdx);
    await startTrackInAudio(queue[prevIdx]);
  }, [queue, queueIndex, repeatMode, startTrackInAudio]);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!currentTrack) return;
    if (!audio || !audio.src) {
      await startTrackInAudio(currentTrack);
      return;
    }
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setPlaybackError(err?.message || 'Unable to resume audio.');
      }
    }
  }, [currentTrack, isPlaying, startTrackInAudio]);

  const seekTo = useCallback((sec) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(sec)) return;
    const clamped = Math.max(0, Math.min(sec, audio.duration || duration || sec));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const setVolume = useCallback((val) => {
    const v = Math.min(1, Math.max(0, Number(val)));
    setVolumeState(v);
    if (v > 0 && isMuted) setIsMuted(false);
  }, [isMuted]);

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const setSleepTimer = useCallback((minutes) => {
    const mins = Number(minutes) || 0;
    setSleepTimerMinutesState(mins);
    setSleepTimerRemainingSec(mins > 0 ? Math.round(mins * 60) : 0);
  }, []);

  useEffect(() => {
    if (sleepTimerRemainingSec <= 0) return;
    const interval = setInterval(() => {
      setSleepTimerRemainingSec((prev) => {
        if (prev <= 1) {
          if (audioRef.current) {
            audioRef.current.pause();
          }
          setIsPlaying(false);
          setSleepTimerMinutesState(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerRemainingSec > 0]);

  // Track active audio time + log validated listening event for Recently Played & Weekly Top 20
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      if (!audio.paused) {
        listenedSecondsRef.current += 0.25;
      }
      if (
        currentTrack &&
        playLoggedForSessionRef.current !== currentTrack.id &&
        listenedSecondsRef.current >= (effectiveSource.isPreview ? 8 : 12)
      ) {
        playLoggedForSessionRef.current = currentTrack.id;
        recordRecentlyPlayedLocalAndFirestore(uid, currentTrack).then((updatedRecent) => {
          if (Array.isArray(updatedRecent) && updatedRecent.length > 0) {
            setRecentlyPlayed(updatedRecent);
          }
        });
        fetch('/api/music/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: uid,
            song: currentTrack,
            listenedSeconds: Math.round(listenedSecondsRef.current),
          }),
        }).catch(() => {});
      }
    };

    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsBuffering(false);
    };

    const onEnded = () => {
      // Stop cleanly if a 30s preview finished and autoplay queue is disabled
      if (effectiveSource.isPreview && !settings.autoplayQueue && repeatMode === 'off') {
        setIsPlaying(false);
        return;
      }
      if (settings.autoplayQueue || repeatMode !== 'off') {
        playNext();
      } else {
        setIsPlaying(false);
      }
    };

    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setPlaybackError('Audio stream error. You can try YouTube Embed fallback or play another track.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('error', onError);
    };
  }, [currentTrack, effectiveSource.isPreview, playNext, repeatMode, settings.autoplayQueue, uid]);

  // Browser Media Session API integration (lock-screen / desktop media keys)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title || 'Unknown Track',
        artist: currentTrack.primaryArtistsText || 'GaneshSpace Music',
        album: currentTrack.albumName || 'GaneshSpace',
        artwork: currentTrack.image
          ? [{ src: currentTrack.image, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime);
      });
    } catch {
      // Ignore unsupported handlers
    }
  }, [currentTrack, playNext, playPrevious, seekTo, togglePlayPause]);

  // Library actions
  const handleToggleFavorite = useCallback(
    async (song) => {
      const target = song || currentTrack;
      if (!target) return false;
      const res = await toggleFavoriteSong(uid, target);
      setFavorites(res.items);
      return res.isFavorite;
    },
    [currentTrack, uid]
  );

  const handleToggleFollowArtist = useCallback(
    async (artist) => {
      if (!artist) return false;
      const res = await toggleFollowArtist(uid, artist);
      setFollowedArtists(res.items);
      return res.isFollowed;
    },
    [uid]
  );

  const handleCreatePlaylist = useCallback(
    async (payload) => {
      const created = await createUserPlaylist(uid, payload);
      const list = await getUserPlaylists(uid);
      setPlaylists(list);
      return created;
    },
    [uid]
  );

  const handleAddToPlaylist = useCallback(
    async (playlistId, songsOrSingle) => {
      await addTrackToUserPlaylist(uid, playlistId, songsOrSingle);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleRemoveFromPlaylist = useCallback(
    async (playlistId, songId) => {
      await removeTrackFromUserPlaylist(uid, playlistId, songId);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleUpdatePlaylist = useCallback(
    async (playlistId, patch) => {
      await updateUserPlaylist(uid, playlistId, patch);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleDeletePlaylist = useCallback(
    async (playlistId) => {
      const next = await deleteUserPlaylist(uid, playlistId);
      setPlaylists(next);
    },
    [uid]
  );

  const handleReorderPlaylistTrack = useCallback(
    async (playlistId, fromIdx, toIdx) => {
      await reorderPlaylistTrack(uid, playlistId, fromIdx, toIdx);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleSaveSettings = useCallback(
    async (partial) => {
      const next = await saveMusicSettings(uid, partial);
      setSettings(next);
      return next;
    },
    [uid]
  );

  const value = {
    queue,
    queueIndex,
    currentTrack,
    effectiveSource,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isExpanded,
    setIsExpanded,
    isLyricsFullscreen,
    setIsLyricsFullscreen,
    showQueueDrawer,
    setShowQueueDrawer,
    showLyricsModal,
    setShowLyricsModal,
    playbackError,
    setPlaybackError,
    youtubeMode,
    setYoutubeMode,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    setSleepTimer,
    playSong,
    playAlbumOrPlaylist,
    addToQueue,
    removeFromQueue,
    clearQueue,
    playNext,
    playPrevious,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    settings,
    saveSettings: handleSaveSettings,
    favorites,
    favoriteIds,
    toggleFavorite: handleToggleFavorite,
    recentlyPlayed,
    recentPlaylists,
    recordRecentPlaylist,
    playlists,
    smartPlaylists,
    followedArtists,
    followedArtistIds,
    toggleFollowArtist: handleToggleFollowArtist,
    createPlaylist: handleCreatePlaylist,
    addToPlaylist: handleAddToPlaylist,
    removeFromPlaylist: handleRemoveFromPlaylist,
    updatePlaylist: handleUpdatePlaylist,
    deletePlaylist: handleDeletePlaylist,
    reorderPlaylistTrack: handleReorderPlaylistTrack,
    playlistPickerSong,
    openPlaylistPicker: (songOrList) => setPlaylistPickerSong(songOrList),
    closePlaylistPicker: () => setPlaylistPickerSong(null),
    settingsModalOpen,
    setSettingsModalOpen,
    ytDlpAvailable,
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {children}
      {/* Single persistent HTML5 Audio element shared across the entire GaneshSpace app */}
      <audio ref={audioRef} preload="metadata" className="hidden" />
    </MusicPlayerContext.Provider>
  );
}
