"use client";

import React from 'react';
import Link from 'next/link';
import { Play, Pause, Heart, Plus, Disc3 } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatDurationCompact } from '../../../lib/music/matchers';

export default function SongCard({ song, queueContext = null, rank = null }) {
  const {
    currentTrack,
    isPlaying,
    playSong,
    togglePlayPause,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
  } = useMusicPlayer();

  if (!song) return null;

  const isCurrent = currentTrack?.id === song.id;
  const isFav = favoriteIds.has(song.id);

  const handlePlay = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isCurrent) {
      togglePlayPause();
    } else {
      playSong(song, queueContext || [song]);
    }
  };

  return (
    <div className="group relative flex flex-col rounded-xl bg-[#181818] hover:bg-[#242424] border border-white/[0.04] hover:border-white/[0.1] p-3 transition-colors duration-200 w-[158px] sm:w-[180px] shrink-0">
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#111] mb-3 shadow-md">
        <Link href={`/musics/song/${encodeURIComponent(song.id)}`} className="block w-full h-full">
          {song.image ? (
            <img
              src={song.image}
              alt={song.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#1b1b1b]">
              <Disc3 size={34} className="text-neutral-600" />
            </div>
          )}
        </Link>

        {/* Top markers */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none">
          {rank !== null ? (
            <span className="px-2 py-0.5 rounded bg-black/80 text-[10px] font-black text-[#1ed760]">
              #{rank}
            </span>
          ) : song.isPreviewOnly ? (
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black uppercase">
              Preview
            </span>
          ) : (
            <span />
          )}

          {song.playCount && rank !== null && (
            <span className="px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-bold text-neutral-200">
              {song.playCount} plays
            </span>
          )}
        </div>

        {/* Spotify Green Floating Play Button */}
        <button
          type="button"
          onClick={handlePlay}
          className={`absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1ed760] hover:scale-105 text-black flex items-center justify-center shadow-[0_8px_20px_rgba(0,0,0,0.6)] transition-all duration-200 cursor-pointer ${
            isCurrent
              ? 'opacity-100 translate-y-0'
              : 'opacity-100 translate-y-0 md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0'
          }`}
          title={isCurrent && isPlaying ? 'Pause' : 'Play'}
        >
          {isCurrent && isPlaying ? (
            <Pause size={17} fill="currentColor" />
          ) : (
            <Play size={17} fill="currentColor" className="ml-0.5" />
          )}
        </button>
      </div>

      <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
        <div>
          <Link
            href={`/musics/song/${encodeURIComponent(song.id)}`}
            className={`text-xs sm:text-sm font-bold truncate block transition-colors ${
              isCurrent ? 'text-[#1ed760]' : 'text-white hover:underline'
            }`}
            title={song.title}
          >
            {song.title}
          </Link>
          <p className="text-[11px] text-neutral-400 truncate mt-0.5" title={song.primaryArtistsText}>
            {song.primaryArtistsText || song.subtitle || 'Unknown Artist'}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-white/[0.06]">
          <span className="text-[10px] font-mono text-neutral-500">
            {song.durationSec ? formatDurationCompact(song.durationSec) : (song.language || '').toUpperCase()}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                toggleFavorite(song);
              }}
              className={`p-1 rounded transition cursor-pointer ${
                isFav ? 'text-[#1ed760]' : 'text-neutral-400 hover:text-white'
              }`}
              title={isFav ? 'Remove Favorite' : 'Add to Favorites'}
            >
              <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                openPlaylistPicker(song);
              }}
              className="p-1 rounded text-neutral-400 hover:text-white transition cursor-pointer"
              title="Add to Playlist"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
