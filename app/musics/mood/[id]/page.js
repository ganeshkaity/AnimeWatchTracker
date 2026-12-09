"use client";

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Play, Sparkles } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { MOOD_DISCOVERY_ITEMS, SUPPORTED_LANGUAGES } from '../../../types/music';
import MusicNavbar from '../../../components/music/MusicNavbar';
import TrackRow from '../../../components/music/cards/TrackRow';
import AlbumCard from '../../../components/music/cards/AlbumCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

export default function MoodDiscoveryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const moodId = decodeURIComponent(params?.id || 'romantic').toLowerCase();
  const { settings, playAlbumOrPlaylist } = useMusicPlayer();

  const [language, setLanguage] = useState(
    searchParams?.get('language') || settings.preferredLanguage || 'hindi'
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const moodMeta = MOOD_DISCOVERY_ITEMS.find((m) => m.id === moodId) || MOOD_DISCOVERY_ITEMS[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(
      `/api/music/mood?mood=${encodeURIComponent(moodId)}&language=${encodeURIComponent(
        language
      )}&artworkSource=${settings.artworkSource || 'jiosaavn'}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [moodId, language, settings.artworkSource]);

  const songs = data?.songs || [];
  const playlists = data?.playlists || [];

  return (
    <div className="min-h-screen bg-[#090b10] text-white pb-36 md:pb-28 overflow-x-hidden">
      <MusicNavbar />
      {loading ? (
        <MusicDetailSkeleton />
      ) : (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
          <section
            className={`rounded-2xl sm:rounded-3xl bg-gradient-to-br ${moodMeta.gradient} border border-white/15 p-4 sm:p-8 shadow-2xl space-y-4`}
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/80">
              <Sparkles size={14} /> Mood &amp; Genre Mix
            </div>
            <h1 className="text-3xl sm:text-5xl font-black text-white">{moodMeta.label} Vibes</h1>
            <p className="text-xs sm:text-sm text-white/85 max-w-2xl">{moodMeta.subtitle}</p>

            <div className="flex items-center gap-2 pt-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLanguage(l.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    language === l.id
                      ? 'bg-white text-black'
                      : 'bg-black/35 hover:bg-black/55 text-white border border-white/15'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {songs.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(songs)}
                  className="px-6 py-3 rounded-full bg-sky-500 hover:bg-sky-400 text-black font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <Play size={16} fill="currentColor" /> Play {moodMeta.label} Mix
                </button>
              </div>
            )}
          </section>

          <section className="rounded-3xl bg-[#111520]/80 border border-white/10 p-4 sm:p-6 space-y-1">
            <h2 className="text-base sm:text-lg font-black mb-3 px-2">Curated Songs</h2>
            {songs.map((song, idx) => (
              <TrackRow key={`${song.id}-${idx}`} song={song} index={idx} queueContext={songs} />
            ))}
          </section>

          {playlists.length > 0 && (
            <MusicSection title={`${moodMeta.label} Playlists`}>
              {playlists.map((pl) => (
                <AlbumCard key={pl.id} item={pl} kind="playlist" />
              ))}
            </MusicSection>
          )}
        </main>
      )}
    </div>
  );
}
