"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Play, Shuffle, Plus, Disc3, Clock, Calendar, AlertCircle } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatDurationCompact } from '../../../lib/music/matchers';
import MusicNavbar from '../../../components/music/MusicNavbar';
import TrackRow from '../../../components/music/cards/TrackRow';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

export default function AlbumDetailsPage() {
  const params = useParams();
  const id = decodeURIComponent(params?.id || '');
  const { settings, playAlbumOrPlaylist, openPlaylistPicker } = useMusicPlayer();

  const [album, setAlbum] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/music/album/${encodeURIComponent(id)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.success || !d.album) {
          setError(d.error || 'Album not found.');
          setAlbum(null);
        } else {
          setAlbum(d.album);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load album.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, settings.artworkSource]);

  const tracks = album?.tracks || [];

  return (
    <div className="min-h-screen bg-[#090b10] text-white pb-36 md:pb-28 overflow-x-hidden">
      <MusicNavbar />

      {loading ? (
        <MusicDetailSkeleton />
      ) : error || !album ? (
        <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
          <AlertCircle size={40} className="text-rose-400 mx-auto" />
          <h1 className="text-xl font-black">{error || 'Album unavailable'}</h1>
          <Link href="/musics" className="inline-block px-5 py-2.5 rounded-full bg-sky-500 text-black font-bold text-xs">
            Back to Music Home
          </Link>
        </div>
      ) : (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
          <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#111520] border border-white/10 p-4 sm:p-8 shadow-2xl">
            {album.image && (
              <div
                className="absolute inset-0 bg-cover bg-center opacity-20 blur-3xl scale-110 pointer-events-none"
                style={{ backgroundImage: `url(${album.image})` }}
              />
            )}
            <div className="relative z-10 flex flex-col md:flex-row gap-5 sm:gap-8 items-center md:items-end">
              <div className="w-44 h-44 sm:w-64 sm:h-64 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-white/15 shrink-0 bg-[#0b0e14]">
                {album.image ? (
                  <img src={album.image} alt={album.title} className="w-full h-full object-cover" />
                ) : (
                  <Disc3 size={64} className="m-auto mt-20 text-sky-400/40" />
                )}
              </div>

              <div className="flex-1 min-w-0 text-center md:text-left space-y-4 w-full">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[10px] font-black uppercase tracking-wider">
                  Album
                </span>
                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                  {album.title}
                </h1>
                <p className="text-sm text-gray-300 font-semibold">{album.subtitle}</p>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs text-gray-400">
                  {(album.releaseDate || album.year) && (
                    <span className="flex items-center gap-1.5">
                      <Calendar size={14} className="text-sky-400" />
                      {album.releaseDate || album.year}
                    </span>
                  )}
                  <span>{tracks.length || album.songCount || 0} Tracks</span>
                  {album.totalDurationSec > 0 && (
                    <span className="flex items-center gap-1.5">
                      <Clock size={14} className="text-sky-400" />
                      {formatDurationCompact(album.totalDurationSec)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                  <button
                    type="button"
                    disabled={tracks.length === 0}
                    onClick={() => playAlbumOrPlaylist(tracks, { startIndex: 0 })}
                    className="px-6 py-3 rounded-full bg-sky-500 hover:bg-sky-400 text-black font-black text-xs sm:text-sm flex items-center gap-2 shadow-[0_10px_28px_rgba(14,165,233,0.4)] transition cursor-pointer disabled:opacity-40"
                  >
                    <Play size={16} fill="currentColor" />
                    <span>Play Album</span>
                  </button>

                  <button
                    type="button"
                    disabled={tracks.length === 0}
                    onClick={() => playAlbumOrPlaylist(tracks, { shuffleStart: true })}
                    className="px-4 py-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                  >
                    <Shuffle size={15} />
                    <span>Shuffle</span>
                  </button>

                  <button
                    type="button"
                    disabled={tracks.length === 0}
                    onClick={() => openPlaylistPicker(tracks)}
                    className="px-4 py-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                  >
                    <Plus size={15} />
                    <span>Save Album to Playlist</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl bg-[#111520]/80 border border-white/10 p-4 sm:p-6 space-y-2">
            <h2 className="text-base sm:text-lg font-black mb-3 px-2">Tracklist</h2>
            {tracks.length === 0 ? (
              <p className="text-xs text-gray-400 px-2 py-4">No tracks found in this album.</p>
            ) : (
              tracks.map((track, idx) => (
                <TrackRow key={`${track.id}-${idx}`} song={track} index={idx} queueContext={tracks} showArtwork={false} />
              ))
            )}
          </section>
        </main>
      )}
    </div>
  );
}
