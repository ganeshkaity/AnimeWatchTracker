"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  TrendingUp,
  Sparkles,
  Users,
  Heart,
  ListMusic,
  History,
  Disc3,
  Globe,
  Play,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { SUPPORTED_LANGUAGES, MOOD_DISCOVERY_ITEMS } from '../types/music';
import MusicNavbar from '../components/music/MusicNavbar';
import SongCard from '../components/music/cards/SongCard';
import AlbumCard from '../components/music/cards/AlbumCard';
import ArtistCircleCard from '../components/music/cards/ArtistCircleCard';
import MusicSection from '../components/music/sections/MusicSection';
import { MusicArtistRowSkeleton, MusicCarouselSkeleton } from '../components/music/sections/MusicSkeletons';

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function MusicsHomePage() {
  const {
    settings,
    recentlyPlayed,
    recentPlaylists,
    favorites,
    playlists,
    smartPlaylists,
    playAlbumOrPlaylist,
  } = useMusicPlayer();

  const [selectedLang, setSelectedLang] = useState(settings.preferredLanguage || 'hindi');
  const [homeData, setHomeData] = useState(null);
  const [recommendedForYou, setRecommendedForYou] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings.preferredLanguage) {
      setSelectedLang(settings.preferredLanguage);
    }
  }, [settings.preferredLanguage]);

  const fetchHome = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/music/home?language=${encodeURIComponent(selectedLang)}&artworkSource=${
          settings.artworkSource || 'jiosaavn'
        }`
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not load music discovery feed.');
      }
      setHomeData(data);
    } catch (err) {
      setError(err?.message || 'Unable to connect to music providers.');
    } finally {
      setLoading(false);
    }
  }, [selectedLang, settings.artworkSource]);

  useEffect(() => {
    fetchHome();
  }, [fetchHome]);

  useEffect(() => {
    const seedTrack = recentlyPlayed[0] || favorites[0];
    if (!seedTrack?.id) {
      setRecommendedForYou([]);
      return;
    }
    let active = true;
    fetch(
      `/api/music/song/${encodeURIComponent(seedTrack.id)}?artworkSource=${
        settings.artworkSource || 'jiosaavn'
      }`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.relatedSongs)) {
          setRecommendedForYou(d.relatedSongs.slice(0, 12));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [recentlyPlayed, favorites, settings.artworkSource]);

  const greeting = useMemo(() => getTimeGreeting(), []);

  const trendingSongs = homeData?.trendingSongs || [];
  const mostPlayedWeekly = homeData?.mostPlayedWeekly || [];
  const newReleases = homeData?.newReleases || [];
  const popularArtists = homeData?.popularArtists || [];
  const recommendedPlaylists = homeData?.recommendedPlaylists || [];

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden"
      style={{
        background: 'linear-gradient(180deg, #163326 0%, #121212 360px, #121212 100%)',
      }}
    >
      <MusicNavbar />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-9 sm:space-y-10">
        {/* A. GREETING & EDITORIAL QUICK SHORTCUTS (Spotify-style, non-capsule) */}
        <section className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1ed760] uppercase tracking-wider">
                <Disc3 size={14} />
                <span>GaneshSpace Music</span>
                {homeData?.fallbackUsed && (
                  <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px]">
                    iTunes Fallback Active
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                {greeting}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl">
                Trending Indian hits, lossless artwork matching, synced lyrics, and persistent
                playback across your entire media library.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {trendingSongs.length > 0 && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(trendingSongs)}
                  className="px-5 py-2.5 rounded-lg bg-[#1ed760]/25 hover:bg-[#1ed760]/35 backdrop-blur-md border border-[#1ed760]/45 shadow-[0_8px_24px_rgba(30,215,96,0.2),inset_0_1px_0_rgba(255,255,255,0.22)] text-white font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 cursor-pointer"
                >
                  <Play size={16} fill="currentColor" className="text-[#1ed760]" />
                  <span>Play Top 20 Mix</span>
                </button>
              )}
              <Link
                href="/musics/library"
                className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-white font-bold text-xs sm:text-sm transition"
              >
                Library ({favorites.length + playlists.length})
              </Link>
            </div>
          </div>

          {/* Language Underline Strip */}
          <div className="border-b border-white/10 flex items-center gap-5 overflow-x-auto no-scrollbar">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSelectedLang(lang.id)}
                  className={`pb-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchHome}
              className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* RECENT PLAYLISTS YOU'VE LISTENED TO (#1) */}
        {recentPlaylists.length > 0 && (
          <MusicSection
            title="Recent Playlists You've Listened To"
            subtitle="Jump straight back into your recently opened playlists"
            icon={ListMusic}
            seeAllHref="/musics/library?tab=recent_playlists"
          >
            {recentPlaylists.slice(0, 14).map((pl) => (
              <AlbumCard key={`recpl-${pl.id}`} item={pl} kind="playlist" />
            ))}
          </MusicSection>
        )}

        {/* B. CONTINUE LISTENING */}
        {recentlyPlayed.length > 0 && (
          <MusicSection
            title="Continue Listening"
            subtitle="Recently played tracks synced across your sessions"
            icon={History}
            seeAllHref="/musics/library?tab=recent"
          >
            {recentlyPlayed.slice(0, 14).map((song) => (
              <SongCard key={`cont-${song.id}`} song={song} queueContext={recentlyPlayed} />
            ))}
          </MusicSection>
        )}

        {/* C. TRENDING INDIAN MUSIC TODAY */}
        <MusicSection
          title={`Trending Today - ${
            SUPPORTED_LANGUAGES.find((l) => l.id === selectedLang)?.label || selectedLang
          }`}
          subtitle=""
          icon={Flame}
          enableExpandToggle
        >
          {loading ? (
            <MusicCarouselSkeleton count={7} />
          ) : trendingSongs.length > 0 ? (
            trendingSongs.map((song, idx) => (
              <SongCard
                key={`trend-${song.id}-${idx}`}
                song={song}
                rank={idx + 1}
                queueContext={trendingSongs}
              />
            ))
          ) : (
            <p className="text-xs text-neutral-400 py-6">
              No trending results returned for this language right now.
            </p>
          )}
        </MusicSection>

        {/* D. MOST PLAYED THIS WEEK */}
        <MusicSection
          title="Most Played This Week"
          subtitle=""
          icon={TrendingUp}
          enableExpandToggle={mostPlayedWeekly.length > 0}
        >
          {loading ? (
            <MusicCarouselSkeleton count={5} />
          ) : mostPlayedWeekly.length > 0 ? (
            mostPlayedWeekly.map((song, idx) => (
              <SongCard
                key={`weekly-${song.id}`}
                song={song}
                rank={idx + 1}
                queueContext={mostPlayedWeekly}
              />
            ))
          ) : (
            <div className="w-full rounded-xl bg-[#181818] border border-white/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Weekly Charts Warm-Up</p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Play any song across GaneshSpace to populate the live weekly Top 20 charts.
                </p>
              </div>
              {trendingSongs[0] && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(trendingSongs)}
                  className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs shrink-0 cursor-pointer"
                >
                  Start Listening
                </button>
              )}
            </div>
          )}
        </MusicSection>

        {/* E. NEW RELEASES */}
        <MusicSection
          title="New Releases"
          subtitle="Fresh albums and singles across India"
          icon={Sparkles}
          enableExpandToggle
        >
          {loading ? (
            <MusicCarouselSkeleton count={7} />
          ) : (
            newReleases.map((album) => <AlbumCard key={`new-${album.id}`} item={album} kind="album" />)
          )}
        </MusicSection>

        {/* F. POPULAR ARTISTS */}
        <MusicSection
          title="Popular Artists"
          subtitle="Explore top songs, albums & discographies"
          icon={Users}
          seeAllHref="/musics/search?type=artists&q=indian%20singers"
        >
          {loading ? (
            <MusicArtistRowSkeleton count={8} />
          ) : (
            popularArtists.map((artist) => <ArtistCircleCard key={`art-${artist.id}`} artist={artist} />)
          )}
        </MusicSection>

        {/* G. MOOD & GENRE DISCOVERY (Editorial Color Tiles) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                <Globe size={18} className="text-[#1ed760]" />
                Mood &amp; Genre Discovery
              </h2>
              <p className="text-xs text-neutral-400">Curated stations by mood &amp; regional vibe</p>
            </div>
            <Link href="/musics/search" className="text-xs font-bold text-[#1ed760] hover:underline">
              Explore →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {MOOD_DISCOVERY_ITEMS.map((mood) => (
              <Link
                key={mood.id}
                href={`/musics/mood/${encodeURIComponent(mood.id)}?language=${encodeURIComponent(selectedLang)}`}
                className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${mood.gradient} border border-white/10 hover:border-white/30 p-4 transition-all duration-200 hover:-translate-y-0.5 shadow-md`}
              >
                <div className="space-y-1 relative z-10">
                  <span className="text-sm sm:text-base font-black text-white block">
                    {mood.label}
                  </span>
                  <span className="text-[11px] text-white/80 line-clamp-2 leading-snug">
                    {mood.subtitle}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* H. RECOMMENDED PLAYLISTS */}
        <MusicSection
          title="Recommended Playlists"
          subtitle="Editorial playlists & Top mixes"
          icon={ListMusic}
          enableExpandToggle
        >
          {loading ? (
            <MusicCarouselSkeleton count={6} />
          ) : (
            recommendedPlaylists.map((pl) => <AlbumCard key={`pl-${pl.id}`} item={pl} kind="playlist" />)
          )}
        </MusicSection>

        {/* I. PERSONALIZED SECTIONS */}
        {favorites.length > 0 && (
          <MusicSection
            title="Your Favorites"
            subtitle="Tracks you liked across GaneshSpace Music"
            icon={Heart}
            seeAllHref="/musics/library?tab=favorites"
          >
            {favorites.slice(0, 14).map((song) => (
              <SongCard key={`fav-${song.id}`} song={song} queueContext={favorites} />
            ))}
          </MusicSection>
        )}

        {(playlists.length > 0 || smartPlaylists.length > 0) && (
          <MusicSection
            title="Your Playlists & Smart Collections"
            subtitle="Custom playlists + dynamic smart mixes built from your history"
            icon={ListMusic}
            seeAllHref="/musics/library?tab=playlists"
          >
            {[...playlists.map((p) => ({ ...p, isUserPlaylist: true })), ...smartPlaylists].map(
              (pl) => (
                <AlbumCard
                  key={`mypl-${pl.id}`}
                  item={{ ...pl, isUserPlaylist: true }}
                  kind="playlist"
                />
              )
            )}
          </MusicSection>
        )}

        {recommendedForYou.length > 0 && (
          <MusicSection
            title="Recommended For You"
            subtitle={`Inspired by "${(recentlyPlayed[0] || favorites[0])?.title}"`}
            icon={Sparkles}
          >
            {recommendedForYou.map((song) => (
              <SongCard key={`rec-${song.id}`} song={song} queueContext={recommendedForYou} />
            ))}
          </MusicSection>
        )}
      </main>
    </div>
  );
}
