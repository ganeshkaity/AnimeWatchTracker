"use client";

import React, { memo } from 'react';
import { Star, Check, Play, Film, Tv, BookOpen, Headphones, MoreVertical } from 'lucide-react';
import CachedImage from '../../../utils/imageCache';
import { toFanartBigPreview } from '../../../lib/fanartUtils';
import { getEffectiveRating } from '../../../utils/ratingUtils';

function ContinueWatchingCard({
  item,
  mediaType = 'anime',
  backdropImg,
  logoUrl,
  title,
  rating,
  pct = 0,
  isCompleted = false,
  fallbackIcon,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onMobileMenuToggle,
}) {
  const defaultFallbackIcon = () => {
    if (fallbackIcon) return fallbackIcon;
    switch (mediaType) {
      case 'movie': return <Film size={28} />;
      case 'webseries': return <Tv size={28} />;
      case 'manga': return <BookOpen size={28} />;
      case 'audioStory': return <Headphones size={28} />;
      default: return <Play size={28} />;
    }
  };

  const effectiveRatingObj = getEffectiveRating(item);
  const displayRating = effectiveRatingObj ? effectiveRatingObj.value : (rating && !isNaN(parseFloat(rating)) ? parseFloat(rating).toFixed(1) : null);

  return (
    <div
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="group relative flex-none w-44 sm:w-52 md:w-60 lg:w-64 aspect-[16/9] rounded-lg overflow-hidden bg-[#0d121f] border border-white/10 md:hover:border-amber-400/50 md:hover:shadow-2xl md:hover:shadow-black/90 md:hover:-translate-y-1 transition-[transform,border-color,box-shadow] duration-200 cursor-pointer flex flex-col select-none md:will-change-transform"
    >
      <div className="relative w-full h-full overflow-hidden bg-black/60">
        {backdropImg ? (
          <CachedImage
            src={backdropImg}
            alt={title || 'Media backdrop'}
            title={title || ''}
            className="w-full h-full object-cover md:group-hover:scale-105 md:transition-transform md:duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 gap-1.5 p-3">
            {defaultFallbackIcon()}
            <span className="text-[11px] font-bold text-white/90 line-clamp-1 text-center">{title}</span>
          </div>
        )}

        {/* Ambient Gradient Overlay for text and logo contrast */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent pointer-events-none" />

        {/* Rating Badge (Top-Left) */}
        {displayRating && (
          <div className="absolute top-2 left-2 z-10 h-5 px-2 rounded-full bg-black/65 md:bg-black/40 md:backdrop-blur-md border border-white/30 text-[10px] font-extrabold text-white flex items-center gap-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_rgba(0,0,0,0.4)] pointer-events-none">
            <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
            <span className="leading-none">{displayRating}</span>
          </div>
        )}

        {/* 3-Dot Options Button (Mobile devices only) */}
        {onMobileMenuToggle && (
          <div className="absolute top-2 right-2 z-20 md:hidden">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMobileMenuToggle(e);
              }}
              className="p-1.5 rounded-full bg-black/80 hover:bg-black border border-white/30 text-white shadow-[0_4px_16px_rgba(0,0,0,0.5)] transition-all duration-200 active:scale-90 hover:scale-110 cursor-pointer"
              title="Media Options"
            >
              <MoreVertical size={13} />
            </button>
          </div>
        )}

        {/* Hover Center Play Button Action (Desktop only) */}
        <div className="hidden md:flex absolute inset-0 items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
          <div className="w-10 h-10 rounded-full bg-black/70 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-2xl group-hover:scale-110 transition-transform">
            <Play size={18} className="fill-white translate-x-0.5" />
          </div>
        </div>

        {/* Logo or Title in bottom-left */}
        <div className="absolute bottom-2.5 left-2.5 z-10 max-w-[75%] pointer-events-none">
          {logoUrl ? (
            <img
              src={logoUrl.startsWith('http') || logoUrl.startsWith('data:') ? toFanartBigPreview(logoUrl) : `/api/image?path=${encodeURIComponent(logoUrl)}`}
              alt={title}
              loading="lazy"
              decoding="async"
              className="max-h-7 sm:max-h-8 md:max-h-9 w-auto max-w-full object-contain object-left drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)]"
            />
          ) : (
            <h3 className="text-xs sm:text-sm font-black text-white tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] line-clamp-1 group-hover:text-amber-300 transition-colors">
              {title}
            </h3>
          )}
        </div>

        {/* Green Small Tick in Bottom-Right Side if watched */}
        {isCompleted && (
          <div className="absolute bottom-2.5 right-2.5 z-20 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shadow-md shadow-emerald-950/50 pointer-events-none">
            <Check size={10} strokeWidth={3} className="text-black" />
          </div>
        )}

        {/* Progress Track Bar */}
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

export default memo(ContinueWatchingCard);
