"use client";

import React, { memo } from 'react';
import { Star, Check, MoreVertical, Play, Film, Tv, BookOpen, Headphones } from 'lucide-react';
import CachedImage from '../../../utils/imageCache';
import { YoutubeLogo } from '../utils/dashboardHelpers';
import { getEffectiveRating } from '../../../utils/ratingUtils';
import { mapUsToIndianRating, normalizeIndianRating } from '../../../utils/ageRatingUtils';

function MediaCard({
  item,
  type = 'anime',
  coverImg,
  rating,
  isCompleted,
  pct = 0,
  subLeft,
  subRight,
  badgeMediaType,
  fallbackIcon,
  isYouTube = false,
  accentBorder = 'hover:border-amber-400/50',
  onClick,
  onMouseEnter,
  onMouseLeave,
  onMobileMenuToggle,
}) {
  const defaultFallbackIcon = () => {
    if (fallbackIcon) return fallbackIcon;
    switch (type) {
      case 'movie': return <Film size={28} />;
      case 'webseries': return <Tv size={28} />;
      case 'manga': return <BookOpen size={28} />;
      case 'audioStory': return <Headphones size={28} />;
      default: return <Play size={28} />;
    }
  };

  const effectiveRatingObj = getEffectiveRating(item);
  const displayRating = effectiveRatingObj ? effectiveRatingObj.value : (rating && !isNaN(parseFloat(rating)) ? parseFloat(rating).toFixed(1) : null);
  const itemAgeRating = item?.ageRating || item?.contentRating || item?.certification || (item?.omdb?.rated ? (mapUsToIndianRating(item.omdb.rated) || normalizeIndianRating(item.omdb.rated)) : null);

  return (
    <div
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`group relative flex-none w-32 sm:w-36 md:w-40 rounded-lg overflow-hidden bg-[#0d121f] border border-white/10 ${accentBorder} md:hover:shadow-2xl md:hover:shadow-black/80 md:hover:-translate-y-1 transition-[transform,border-color,box-shadow] duration-200 cursor-pointer flex flex-col md:will-change-transform select-none`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-black/60">
        <CachedImage
          src={coverImg}
          alt={item?.title || 'Media poster'}
          title={item?.title || ''}
          className="w-full h-full object-cover md:group-hover:scale-105 md:transition-transform md:duration-500"
        />

        {/* Rating Badge (Top-Left) */}
        {displayRating && (
          <div className="absolute top-2 left-2 z-10 h-5 px-2 rounded-full bg-black/65 md:bg-black/40 md:backdrop-blur-md border border-white/30 text-[10px] font-extrabold text-white flex items-center gap-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_rgba(0,0,0,0.4)] pointer-events-none">
            <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
            <span className="leading-none">{displayRating}</span>
          </div>
        )}

        {/* Red YouTube Logo Badge if YouTube folder */}
        {isYouTube && (
          <div className={`absolute top-2 ${onMobileMenuToggle ? 'right-9 md:right-2' : 'right-2'} z-10 p-1 bg-black/70 md:bg-black/45 md:backdrop-blur-md rounded-full flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_8px_rgba(0,0,0,0.4)] border border-red-400/50 pointer-events-none`}>
            <YoutubeLogo size={14} />
          </div>
        )}

        {/* Indian Age Rating Badge (Top-Right) - Matches Rating Badge */}
        {itemAgeRating && (
          <div className="absolute top-2 right-2 z-10 h-5 px-2 rounded-full bg-black/65 md:bg-black/40 md:backdrop-blur-md border border-white/30 text-[10px] font-extrabold text-white flex items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_rgba(0,0,0,0.4)] pointer-events-none tracking-wide leading-none">
            {itemAgeRating}
          </div>
        )}

        {/* 3-Dot Options Button (Mobile devices only, positioned at bottom right) */}
        {onMobileMenuToggle && (
          <div className="absolute bottom-2 right-2 z-20 md:hidden">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMobileMenuToggle(e);
              }}
              className="p-1 rounded-full bg-black/80 hover:bg-black border border-white/25 text-white shadow-[0_4px_16px_rgba(0,0,0,0.8)] transition-all duration-200 active:scale-90 hover:scale-110 cursor-pointer"
              title="Media Options"
            >
              <MoreVertical size={11} />
            </button>
          </div>
        )}

        {/* Green Small Tick in Bottom-Left Side if watched */}
        {isCompleted && (
          <div className="absolute bottom-2 left-2 z-20 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shadow-md shadow-emerald-950/50 pointer-events-none">
            <Check size={10} strokeWidth={3} className="text-black" />
          </div>
        )}

        {/* Watch Track Bar at Bottom */}
        {(isCompleted || pct > 0) && (
          <div className="absolute bottom-0 inset-x-0 h-1 sm:h-1.5 bg-black/60 z-20 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 transition-all duration-300"
              style={{ width: `${isCompleted ? 100 : Math.min(100, Math.max(3, pct))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(MediaCard);
