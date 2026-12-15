"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import EpornerVideoCard from './EpornerVideoCard';

export default function EpornerCarouselSection({
  title,
  subtitle,
  seeAllHref,
  videos = [],
  loading = false,
  watchedIds,
}) {
  const trackRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCanScrollLeft(left);
    setCanScrollRight(right);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [videos.length, loading, updateScrollEdges]);

  const scrollTrack = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const delta = direction === 'left' ? -el.clientWidth * 0.78 : el.clientWidth * 0.78;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-neutral-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {seeAllHref && (
          <Link
            href={seeAllHref}
            className="text-xs font-semibold text-neutral-300 hover:text-red-400 transition-colors shrink-0"
          >
            View all →
          </Link>
        )}
      </div>

      {loading ? (
        <div className="flex gap-3.5 sm:gap-4 overflow-hidden pb-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="w-[210px] sm:w-[245px] md:w-[265px] shrink-0 space-y-2 animate-pulse">
              <div className="aspect-video w-full rounded-sm bg-white/10" />
              <div className="h-3.5 w-5/6 rounded-sm bg-white/10" />
              <div className="h-3 w-1/2 rounded-sm bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <p className="text-xs text-neutral-500 py-4">No videos available in this section right now.</p>
      ) : (
        <div className="relative group/carousel">
          {/* Desktop Left Black Vignette & Chevron (Only shown when scrolled past start) */}
          {canScrollLeft && (
            <>
              <div
                aria-hidden="true"
                className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-16 z-10"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(10,11,14,0.95) 0%, rgba(10,11,14,0.55) 45%, transparent 100%)',
                }}
              />
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                className="hidden md:flex items-center justify-center absolute left-1.5 top-[38%] -translate-y-1/2 z-20 w-9 h-12 rounded-sm bg-[#0a0b0e]/90 hover:bg-black border border-white/20 hover:border-white/50 text-white transition-opacity opacity-0 group-hover/carousel:opacity-100 cursor-pointer"
                aria-label={`Scroll ${title} left`}
                title="Scroll left"
              >
                <ChevronLeft size={20} />
              </button>
            </>
          )}

          {/* Horizontal Scroll Track (Swipeable on mobile, button + wheel on desktop) */}
          <div
            ref={trackRef}
            onScroll={updateScrollEdges}
            className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar scroll-smooth pb-1 md:px-1"
          >
            {videos.map((video) => (
              <EpornerVideoCard
                key={`${title}-${video.id}`}
                video={video}
                isWatched={watchedIds?.has(video.id)}
                className="w-[215px] sm:w-[245px] md:w-[265px] shrink-0"
              />
            ))}
          </div>

          {/* Desktop Right Black Vignette & Chevron (Only shown when more items exist on right) */}
          {canScrollRight && (
            <>
              <div
                aria-hidden="true"
                className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-16 z-10"
                style={{
                  background:
                    'linear-gradient(270deg, rgba(10,11,14,0.95) 0%, rgba(10,11,14,0.55) 45%, transparent 100%)',
                }}
              />
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                className="hidden md:flex items-center justify-center absolute right-1.5 top-[38%] -translate-y-1/2 z-20 w-9 h-12 rounded-sm bg-[#0a0b0e]/90 hover:bg-black border border-white/20 hover:border-white/50 text-white transition-opacity opacity-0 group-hover/carousel:opacity-100 cursor-pointer"
                aria-label={`Scroll ${title} right`}
                title="Scroll right"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
