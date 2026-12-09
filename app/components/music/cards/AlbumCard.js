"use client";

import React from 'react';
import Link from 'next/link';
import { Disc3, ListMusic } from 'lucide-react';

export default function AlbumCard({ item, kind = 'album' }) {
  if (!item) return null;
  const href =
    kind === 'playlist'
      ? item.isUserPlaylist
        ? `/musics/library?playlist=${encodeURIComponent(item.id)}`
        : `/musics/playlist/${encodeURIComponent(item.id)}`
      : `/musics/album/${encodeURIComponent(item.id)}`;

  const title = item.title || item.name || 'Untitled';
  const image = item.image || item.coverImage || '';
  const subtitle =
    item.subtitle ||
    (item.songCount ? `${item.songCount} Tracks` : item.tracks?.length ? `${item.tracks.length} Tracks` : '');

  return (
    <Link
      href={href}
      className="group relative flex flex-col rounded-xl bg-[#181818] hover:bg-[#242424] border border-white/[0.04] hover:border-white/[0.1] p-3 transition-colors duration-200 w-[158px] sm:w-[180px] shrink-0"
    >
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#111] mb-3 shadow-md">
        {image ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#1b1b1b]">
            {kind === 'playlist' ? (
              <ListMusic size={34} className="text-neutral-600" />
            ) : (
              <Disc3 size={34} className="text-neutral-600" />
            )}
          </div>
        )}
        {item.year && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[9px] font-bold text-neutral-200">
            {item.year}
          </span>
        )}
      </div>

      <h3
        className="text-xs sm:text-sm font-bold text-white group-hover:underline truncate"
        title={title}
      >
        {title}
      </h3>
      <p className="text-[11px] text-neutral-400 truncate mt-0.5" title={subtitle}>
        {subtitle || (kind === 'playlist' ? 'Curated Playlist' : 'Album')}
      </p>
    </Link>
  );
}
