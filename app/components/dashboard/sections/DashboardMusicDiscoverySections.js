"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Sparkles, Flame } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import SongCard from '../../music/cards/SongCard';
import AlbumCard from '../../music/cards/AlbumCard';
import { MusicCarouselSkeleton } from '../../music/sections/MusicSkeletons';

function HorizontalMusicRow({ id, title, icon: Icon, iconColor = 'text-[#1ed760]', viewAllHref = '/musics', loading, children }) {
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
          <Link
            href={viewAllHref}
            className="text-xs font-bold text-gray-300 hover:text-white flex items-center gap-1 transition px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10"
          >
            <span>Explore</span>
            <ChevronRight size={14} />
          </Link>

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
        <MusicCarouselSkeleton count={7} />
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

const DASH_MUSIC_CACHE_KEY = 'gs_dashboard_music_cache_v1';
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

export default function DashboardMusicDiscoverySections() {
  const { settings, recentlyPlayed, favorites } = useMusicPlayer();
  const [youMayLike, setYouMayLike] = useState([]);
  const [hotPlaylists, setHotPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);

  const lang = settings?.preferredLanguage || 'hindi';
  const art = settings?.artworkSource || 'jiosaavn';
  const seedId = recentlyPlayed[0]?.id || favorites[0]?.id || '';
  const cacheKey = `${lang}::${art}::${seedId}`;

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

        let songs = Array.isArray(homeJson?.trendingSongs) ? homeJson.trendingSongs : [];
        const pls = Array.isArray(homeJson?.recommendedPlaylists) ? homeJson.recommendedPlaylists : [];

        // Blend personalized recommendations if user has listening history
        if (seedId) {
          try {
            const recRes = await fetch(
              `/api/music/song/${encodeURIComponent(seedId)}?artworkSource=${encodeURIComponent(art)}`
            );
            if (recRes.ok) {
              const recJson = await recRes.json();
              const recs = Array.isArray(recJson?.relatedSongs) ? recJson.relatedSongs : [];
              const merged = [...recs];
              for (const s of songs) {
                if (!merged.some((m) => m.id === s.id)) merged.push(s);
              }
              songs = merged;
            }
          } catch {}
        }

        const nextSongs = songs.slice(0, 20);
        const nextPlaylists = pls.slice(0, 20);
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
  }, [cacheKey, lang, art, seedId]);

  return (
    <>
      <HorizontalMusicRow
        id="dashboard-you-may-like"
        title="You May Like"
        icon={Sparkles}
        iconColor="text-[#1ed760]"
        viewAllHref="/musics"
        loading={loading}
      >
        {youMayLike.map((song, idx) => (
          <SongCard key={`dash-yml-${song.id}-${idx}`} song={song} queueContext={youMayLike} />
        ))}
      </HorizontalMusicRow>

      <HorizontalMusicRow
        id="dashboard-hot-playlists"
        title="Hot Playlists"
        icon={Flame}
        iconColor="text-rose-400"
        viewAllHref="/musics"
        loading={loading}
      >
        {hotPlaylists.map((pl, idx) => (
          <AlbumCard key={`dash-hpl-${pl.id}-${idx}`} item={pl} kind="playlist" />
        ))}
      </HorizontalMusicRow>
    </>
  );
}
