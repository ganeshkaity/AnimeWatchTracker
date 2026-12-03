"use client";

import React, { memo } from 'react';
import { Star } from 'lucide-react';
import CachedImage from '../../../utils/imageCache';
import { getEffectiveRating } from '../../../utils/ratingUtils';

function TopRatedMasterpieceCard({
  show,
  index,
  onClick,
}) {
  const effectiveRatingObj = getEffectiveRating(show);
  const displayRating = effectiveRatingObj ? effectiveRatingObj.value : (show.rating && !isNaN(parseFloat(show.rating)) ? parseFloat(show.rating).toFixed(1) : null);

  return (
    <div
      onClick={onClick}
      className="relative flex-none pl-6 sm:pl-8 group cursor-pointer select-none md:transition-transform md:duration-300 md:hover:-translate-y-1 py-2 md:will-change-transform"
    >
      {/* Poster Card */}
      <div className="relative w-32 sm:w-36 md:w-40 aspect-[2/3] rounded-lg overflow-hidden bg-[#0d121f] border border-white/10 md:group-hover:border-amber-400/50 shadow-xl md:group-hover:shadow-2xl transition-[transform,border-color,box-shadow] duration-200">
        <CachedImage
          src={show.image}
          alt={show.seriesTitle || show.title || ''}
          title={show.seriesTitle || show.title || ''}
          className="w-full h-full object-cover md:group-hover:scale-105 md:transition-transform md:duration-500"
        />

        {/* Rating Badge (Top-Right) */}
        {displayRating && (
          <div className="absolute top-2 right-2 z-10 h-5 px-2 rounded-full bg-black/65 md:bg-black/40 md:backdrop-blur-md border border-white/30 text-[10px] font-extrabold text-white flex items-center gap-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_rgba(0,0,0,0.4)] pointer-events-none">
            <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
            <span className="leading-none">{displayRating}</span>
          </div>
        )}
      </div>

      {/* Giant Metallic Rank Number Overlapping Bottom-Left Corner */}
      <div
        className="absolute left-0 -bottom-1 sm:-bottom-2 z-20 font-black text-6xl sm:text-7xl md:text-8xl select-none leading-none pointer-events-none tracking-tighter md:drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)]"
        style={{
          background: 'linear-gradient(180deg, #ffffff 0%, #cbd5e1 50%, #64748b 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          WebkitTextStroke: '1px rgba(255, 255, 255, 0.35)',
        }}
      >
        {index + 1}
      </div>
    </div>
  );
}

export default memo(TopRatedMasterpieceCard);
