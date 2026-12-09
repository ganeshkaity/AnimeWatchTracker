"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, Music, Disc3, Users, ListMusic } from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import { MOOD_DISCOVERY_ITEMS, SUPPORTED_LANGUAGES } from '../../types/music';
import MusicNavbar from '../../components/music/MusicNavbar';
import TrackRow from '../../components/music/cards/TrackRow';
import AlbumCard from '../../components/music/cards/AlbumCard';
import ArtistCircleCard from '../../components/music/cards/ArtistCircleCard';
import { MusicCarouselSkeleton, MusicDetailSkeleton } from '../../components/music/sections/MusicSkeletons';

const SEARCH_TABS = [
  { id: 'all', label: 'All', icon: Search },
  { id: 'songs', label: 'Songs', icon: Music },
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'albums', label: 'Albums', icon: Disc3 },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
];

function MusicSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { settings } = useMusicPlayer();

  const initialQ = searchParams?.get('q') || '';
  const initialType = searchParams?.get('type') || 'all';
  const initialLang = searchParams?.get('language') || 'all';

  const [query, setQuery] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQ);
  const [activeTab, setActiveTab] = useState(initialType);
  const [language, setLanguage] = useState(initialLang);
  const [page, setPage] = useState(1);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQ);
    setDebouncedQuery(initialQ);
  }, [initialQ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults(null);
      return;
    }
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      q: debouncedQuery,
      type: activeTab,
      language: language === 'all' ? '' : language,
      page: String(page),
      limit: '20',
      artworkSource: settings.artworkSource || 'jiosaavn',
    });

    fetch(`/api/music/search?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.success) return;
        if (page === 1) {
          setResults(d);
        } else {
          setResults((prev) => ({
            ...d,
            songs: [...(prev?.songs || []), ...(d.songs || [])],
            albums: [...(prev?.albums || []), ...(d.albums || [])],
            artists: [...(prev?.artists || []), ...(d.artists || [])],
            playlists: [...(prev?.playlists || []), ...(d.playlists || [])],
          }));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, activeTab, language, page, settings.artworkSource]);

  const songs = results?.songs || [];
  const albums = results?.albums || [];
  const artists = results?.artists || [];
  const playlists = results?.playlists || [];

  return (
    <div className="min-h-screen bg-[#121212] text-white pb-36 md:pb-24 overflow-x-hidden">
      <MusicNavbar initialQuery={query} />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 space-y-6">
        {/* Clean Search Header & Underline Filter Bar (No Capsules) */}
        <section className="rounded-xl bg-[#181818] border border-white/[0.06] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) router.replace('/musics/search');
                }}
                placeholder="Search songs, artists, albums, playlists..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#242424] border border-white/10 text-sm text-white placeholder-neutral-400 focus:outline-none focus:border-[#1ed760]"
              />
            </div>

            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48 px-3 py-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold text-neutral-200 focus:outline-none focus:border-[#1ed760]"
            >
              <option value="all">All Languages</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} ({l.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-white/10">
            {SEARCH_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(1);
                  }}
                  className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {!debouncedQuery ? (
          <section className="space-y-4">
            <h2 className="text-lg font-black text-white">Browse All</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {MOOD_DISCOVERY_ITEMS.map((mood) => (
                <Link
                  key={mood.id}
                  href={`/musics/mood/${encodeURIComponent(mood.id)}`}
                  className={`rounded-xl bg-gradient-to-br ${mood.gradient} border border-white/10 hover:border-white/30 p-4 transition hover:-translate-y-0.5`}
                >
                  <p className="text-sm font-black text-white">{mood.label}</p>
                  <p className="text-[11px] text-white/80 mt-1">{mood.subtitle}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : loading && page === 1 ? (
          <MusicCarouselSkeleton count={6} />
        ) : songs.length === 0 && albums.length === 0 && artists.length === 0 && playlists.length === 0 ? (
          <div className="rounded-xl bg-[#181818] border border-white/[0.06] p-10 text-center space-y-2">
            <p className="text-base font-bold text-white">No music matches found for "{debouncedQuery}"</p>
            <p className="text-xs text-neutral-400">
              Try another spelling, artist name, or switch language to All Languages.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {artists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black">Artists</h2>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {artists.map((a) => (
                    <ArtistCircleCard key={a.id} artist={a} />
                  ))}
                </div>
              </section>
            )}

            {songs.length > 0 && (
              <section className="rounded-xl bg-[#181818] border border-white/[0.06] p-4 sm:p-6 space-y-2">
                <h2 className="text-base sm:text-lg font-black px-2 mb-2">Songs</h2>
                {songs.map((song, idx) => (
                  <TrackRow key={`${song.id}-${idx}`} song={song} index={idx} queueContext={songs} />
                ))}
                <div className="pt-4 text-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-5 py-2.5 rounded-lg bg-[#242424] hover:bg-[#303030] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Loading More...' : 'Load More Results'}
                  </button>
                </div>
              </section>
            )}

            {albums.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black">Albums</h2>
                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
                  {albums.map((alb) => (
                    <AlbumCard key={alb.id} item={alb} kind="album" />
                  ))}
                </div>
              </section>
            )}

            {playlists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-black">Playlists</h2>
                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
                  {playlists.map((pl) => (
                    <AlbumCard key={pl.id} item={pl} kind="playlist" />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function MusicSearchPage() {
  return (
    <Suspense fallback={<MusicDetailSkeleton />}>
      <MusicSearchContent />
    </Suspense>
  );
}
