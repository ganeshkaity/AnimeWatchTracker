"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, ListMusic } from 'lucide-react';

const MUSIC_APP_ORIGIN = 'https://ganeshspacemusics.vercel.app';
const DASH_MUSIC_CACHE_KEY = 'gs_dashboard_music_cache_v2';
const DASH_MUSIC_TTL_MS = 15 * 60 * 1000;
const DASH_MUSIC_MEM_CACHE = new Map();

function readDashMusicCache(cacheKey) {
  const now = Date.now();
  const mem = DASH_MUSIC_MEM_CACHE.get(cacheKey);
  if (mem && now - mem.cachedAt < DASH_MUSIC_TTL_MS) {
    return mem;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DASH_MUSIC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const entry = parsed?.[cacheKey];
    if (entry && now - entry.cachedAt < DASH_MUSIC_TTL_MS) {
      DASH_MUSIC_MEM_CACHE.set(cacheKey, entry);
      return entry;
    }
  } catch {}
  return null;
}

function writeDashMusicCache(cacheKey, youMayLike, hotPlaylists) {
  const entry = { youMayLike, hotPlaylists, cachedAt: Date.now() };
  DASH_MUSIC_MEM_CACHE.set(cacheKey, entry);
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(DASH_MUSIC_CACHE_KEY);
    const existing = raw ? JSON.parse(raw) : {};
    const trimmed = Object.entries(existing)
      .filter(([k]) => k !== cacheKey)
      .slice(-3);
    trimmed.push([cacheKey, entry]);
    window.sessionStorage.setItem(DASH_MUSIC_CACHE_KEY, JSON.stringify(Object.fromEntries(trimmed)));
  } catch {}
}

function CleanMusicSkeletonRow({ count = 7 }) {
  return (
    <div className="flex gap-3 sm:gap-4 overflow-hidden pb-2 -mx-1 px-1">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="w-[148px] sm:w-[172px] shrink-0 space-y-2">
          <div className="aspect-square w-full rounded-lg bg-white/10 animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-4/5 rounded bg-white/10 animate-pulse" />
            <div className="h-2.5 w-3/5 rounded bg-white/5 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CleanSongCard({ song }) {
  if (!song?.id) return null;
  const href = `${MUSIC_APP_ORIGIN}/musics/song/${encodeURIComponent(song.id)}`;
  const artistText = song.primaryArtistsText || song.subtitle || 'Unknown Artist';

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative flex flex-col w-[148px] sm:w-[172px] shrink-0 cursor-pointer select-none"
    >
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-white/[0.04] mb-2">
        {song.image ? (
          <img
            src={song.image}
            alt={song.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#181818]">
            <Disc3 size={34} className="text-neutral-600" />
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p
          className="text-xs sm:text-[13px] font-bold text-white group-hover:text-[#1ed760] truncate leading-snug transition-colors"
          title={song.title}
        >
          {song.title}
        </p>
        <p
          className="text-[11px] sm:text-xs text-neutral-400 truncate leading-snug mt-0.5"
          title={artistText}
        >
          {artistText}
        </p>
      </div>
    </a>
  );
}

function CleanPlaylistCard({ item }) {
  if (!item?.id) return null;
  const isAlbum = item.type === 'album';
  const href = isAlbum
    ? `${MUSIC_APP_ORIGIN}/musics/album/${encodeURIComponent(item.id)}`
    : `${MUSIC_APP_ORIGIN}/musics/playlist/${encodeURIComponent(item.id)}`;

  const title = item.title || item.name || 'Untitled';
  const image = item.image || item.coverImage || '';
  const rawCount = Number(
    item.songCount ??
      item.trackCount ??
      item.songsCount ??
      (Array.isArray(item.tracks) ? item.tracks.length : 0) ??
      0
  );
  const subtitleCountMatch =
    rawCount > 0 ? null : String(item.subtitle || '').match(/(\d+)\s*(?:songs?|tracks?)/i);
  const songCount = rawCount > 0 ? rawCount : subtitleCountMatch ? Number(subtitleCountMatch[1]) : 0;

  const subtitle =
    item.subtitle ||
    (songCount > 0
      ? `${songCount} Tracks`
      : item.year
        ? `${item.year}`
        : '') ||
    (isAlbum ? 'Album' : 'Curated Playlist');

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative flex flex-col w-[148px] sm:w-[172px] shrink-0 cursor-pointer select-none"
    >
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-white/[0.04] mb-2">
        {songCount > 0 && (
          <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-bold text-white leading-tight pointer-events-none">
            {songCount} {songCount === 1 ? 'Song' : 'Songs'}
          </span>
        )}
        {image ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#181818]">
            <ListMusic size={34} className="text-neutral-600" />
          </div>
        )}
      </div>

      <div className="min-w-0">
        <h3
          className="text-xs sm:text-[13px] font-bold text-white group-hover:text-[#1ed760] truncate leading-snug transition-colors"
          title={title}
        >
          {title}
        </h3>
        <p
          className="text-[11px] sm:text-xs text-neutral-400 truncate leading-snug mt-0.5"
          title={subtitle}
        >
          {subtitle}
        </p>
      </div>
    </a>
  );
}

function HorizontalMusicRow({ id, title, viewAllHref = `${MUSIC_APP_ORIGIN}/`, loading, children }) {
  const scrollRef = useRef(null);

  const scroll = (dir) => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const delta = dir === 'left' ? -clientWidth * 0.75 : clientWidth * 0.75;
    scrollRef.current.scrollTo({ left: scrollLeft + delta, behavior: 'smooth' });
  };

  return (
    <section id={id} className="space-y-3 dashboard-section-contain">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-wide text-white truncate">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={viewAllHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-gray-300 hover:text-white flex items-center gap-1 transition px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10"
          >
            <span>Explore</span>
            <ChevronRight size={14} />
          </a>

          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scroll('left')}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white transition cursor-pointer active:scale-95"
              title="Scroll left"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white transition cursor-pointer active:scale-95"
              title="Scroll right"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <CleanMusicSkeletonRow count={7} />
      ) : (
        <div
          ref={scrollRef}
          className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-2 -mx-1 px-1"
        >
          {children}
        </div>
      )}
    </section>
  );
}

export default function DashboardMusicDiscoverySections() {
  const [youMayLike, setYouMayLike] = useState([]);
  const [hotPlaylists, setHotPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);

  const lang = 'hindi';
  const art = 'jiosaavn';
  const cacheKey = `${lang}::${art}`;

  useLayoutEffect(() => {
    const cached = readDashMusicCache(cacheKey);
    if (cached) {
      setYouMayLike(cached.youMayLike || []);
      setHotPlaylists(cached.hotPlaylists || []);
      setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    const cached = readDashMusicCache(cacheKey);
    if (cached) {
      setYouMayLike(cached.youMayLike || []);
      setHotPlaylists(cached.hotPlaylists || []);
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);

    (async () => {
      try {
        const homeRes = await fetch(
          `/api/music/home?language=${encodeURIComponent(lang)}&artworkSource=${encodeURIComponent(art)}`
        );
        const homeJson = await homeRes.json();

        const nextSongs = Array.isArray(homeJson?.trendingSongs) ? homeJson.trendingSongs.slice(0, 20) : [];
        const nextPlaylists = Array.isArray(homeJson?.recommendedPlaylists)
          ? homeJson.recommendedPlaylists.slice(0, 20)
          : [];

        if (nextSongs.length > 0 || nextPlaylists.length > 0) {
          writeDashMusicCache(cacheKey, nextSongs, nextPlaylists);
        }

        if (active) {
          setYouMayLike(nextSongs);
          setHotPlaylists(nextPlaylists);
        }
      } catch {
        // Silent fail so main dashboard stays unaffected
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [cacheKey, lang, art]);

  return (
    <>
      <HorizontalMusicRow
        id="dashboard-you-may-like"
        title="You May Like"
        viewAllHref={`${MUSIC_APP_ORIGIN}/musics`}
        loading={loading}
      >
        {youMayLike.map((song, idx) => (
          <CleanSongCard key={`dash-yml-${song.id}-${idx}`} song={song} />
        ))}
      </HorizontalMusicRow>

      <HorizontalMusicRow
        id="dashboard-hot-playlists"
        title="Hot Playlists"
        viewAllHref={`${MUSIC_APP_ORIGIN}/musics`}
        loading={loading}
      >
        {hotPlaylists.map((pl, idx) => (
          <CleanPlaylistCard key={`dash-hpl-${pl.id}-${idx}`} item={pl} />
        ))}
      </HorizontalMusicRow>
    </>
  );
}
