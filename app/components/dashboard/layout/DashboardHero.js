"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, ChevronRight, ChevronLeft, Star, Film, Tv, BookOpen,
  Headphones, Clock, Calendar
} from 'lucide-react';
import { toFanartBigPreview, toFanartFull } from '../../../lib/fanartUtils';
import HeroSkeleton from '../skeletons/HeroSkeleton';
import { getEffectiveRating } from '../../../utils/ratingUtils';

function DashboardHero({
  heroSlides = [],
  currentSlide: externalSlide,
  setCurrentSlide: externalSetCurrentSlide,
  slideDirection: externalDirection,
  setSlideDirection: externalSetDirection,
  currentHero: externalCurrentHero,
  animesCount = 0,
  onSelectAnime,
  setShowAddModal,
  isLoading = false,
}) {
  const router = useRouter();
  const heroRef = useRef(null);

  // Self-contained slide index & direction so autoplay never causes the parent Dashboard to re-render
  const [internalSlide, setInternalSlide] = useState(0);
  const [internalDirection, setInternalDirection] = useState(1);

  const slideIndex = externalSlide !== undefined ? externalSlide : internalSlide;
  const direction = externalDirection !== undefined ? externalDirection : internalDirection;

  const slidesLength = Array.isArray(heroSlides) ? heroSlides.length : 0;
  const safeIndex = slidesLength > 0 ? (slideIndex % slidesLength) : 0;
  const currentHero = heroSlides[safeIndex] || externalCurrentHero;

  // Viewport Intersection & Tab Visibility States for Pausing Autoplay
  const [isInViewport, setIsInViewport] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);

  // Pause when scrolled out of view
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause when browser tab is inactive / minimized
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Navigation handlers
  const goToNextSlide = useCallback(() => {
    if (slidesLength <= 1) return;
    if (externalSetDirection) externalSetDirection(1);
    else setInternalDirection(1);

    if (externalSetCurrentSlide) {
      externalSetCurrentSlide((prev) => (prev + 1) % slidesLength);
    } else {
      setInternalSlide((prev) => (prev + 1) % slidesLength);
    }
  }, [slidesLength, externalSetDirection, externalSetCurrentSlide]);

  const goToPrevSlide = useCallback(() => {
    if (slidesLength <= 1) return;
    if (externalSetDirection) externalSetDirection(-1);
    else setInternalDirection(-1);

    if (externalSetCurrentSlide) {
      externalSetCurrentSlide((prev) => (prev === 0 ? slidesLength - 1 : prev - 1));
    } else {
      setInternalSlide((prev) => (prev === 0 ? slidesLength - 1 : prev - 1));
    }
  }, [slidesLength, externalSetDirection, externalSetCurrentSlide]);

  // Clean, lightweight autoplay timer (Advances every 30 seconds, pauses when hidden/scrolled)
  useEffect(() => {
    if (!isInViewport || !isTabVisible || slidesLength <= 1) return;

    const timer = setInterval(() => {
      goToNextSlide();
    }, 30000);

    return () => clearInterval(timer);
  }, [isInViewport, isTabVisible, slidesLength, goToNextSlide]);

  // Smart background prefetching: only lazily warms the SINGLE next slide (never all 20 slides at once)
  useEffect(() => {
    if (slidesLength <= 1 || typeof window === 'undefined') return;

    const nextIdx = (safeIndex + 1) % slidesLength;
    const nextSlide = heroSlides[nextIdx];
    if (!nextSlide) return;

    const idleTimer = setTimeout(() => {
      if (nextSlide.logoUrl) {
        const logoImg = new Image();
        logoImg.decoding = 'async';
        logoImg.src = toFanartBigPreview(nextSlide.logoUrl);
      }
      const bgUrl = toFanartFull(nextSlide.banner || nextSlide.poster);
      if (bgUrl) {
        const bgImg = new Image();
        bgImg.decoding = 'async';
        bgImg.src = bgUrl;
      }
    }, 1500);

    return () => clearTimeout(idleTimer);
  }, [safeIndex, slidesLength, heroSlides]);

  // Touch / Swipe Gestures with touch-action: pan-y (vertical page scroll is 100% native and never blocked)
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const isSwiping = useRef(false);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
      isSwiping.current = true;
    }
  };

  const handleTouchEnd = (e) => {
    if (!isSwiping.current) return;
    isSwiping.current = false;
    if (!e.changedTouches || e.changedTouches.length === 0) return;

    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;

    // Trigger horizontal slide only if gesture is predominantly horizontal (> 50px)
    if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      if (deltaX < 0) {
        goToNextSlide();
      } else {
        goToPrevSlide();
      }
    }
  };

  if (isLoading || !currentHero) {
    return <HeroSkeleton />;
  }

  return (
    <>
      <section
        ref={heroRef}
        id="hero"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full overflow-hidden shadow-2xl bg-[#07090f] aspect-video md:aspect-auto md:h-[98vh] md:min-h-[580px] md:max-h-[98vh] flex items-end select-none"
        style={{ touchAction: 'pan-y' }}
      >
        {/* Animated Slide Content - Slides Horizontally with GPU translate3d */}
        <AnimatePresence custom={direction} mode="popLayout">
          <motion.div
            key={currentHero.id || safeIndex}
            custom={direction}
            initial={(dir) => ({
              opacity: 0,
              x: dir > 0 ? '100%' : '-100%'
            })}
            animate={{
              opacity: 1,
              x: 0
            }}
            exit={(dir) => ({
              opacity: 0,
              x: dir > 0 ? '-100%' : '100%'
            })}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 z-10 flex items-end justify-between will-change-transform"
          >
            {/* Background Image: Crisp wide 16:9 banner on both mobile and desktop */}
            <div
              className="absolute inset-0 z-0 bg-cover bg-top filter blur-none scale-100 brightness-105 saturate-[1.1]"
              style={{
                backgroundImage: `url(${toFanartFull(currentHero.banner || currentHero.poster)})`,
                backgroundPosition: 'center top',
              }}
            />

            {/* Top Dark Vignette (Minimal top edge fade behind thinner navbar) */}
            <div
              className="absolute top-0 inset-x-0 h-14 sm:h-20 md:h-28 z-20 pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, rgba(0, 0, 0, 0.58) 0%, rgba(0, 0, 0, 0.2) 55%, transparent 100%)'
              }}
            />

            {/* Left Vignette Overlay - ensures title, genres and description are crystal clear */}
            <div
              className="absolute inset-0 z-10 pointer-events-none"
              style={{
                background: 'linear-gradient(90deg, rgba(7, 9, 15, 0.94) 0%, rgba(7, 9, 15, 0.78) 42%, rgba(7, 9, 15, 0.25) 75%, transparent 100%)'
              }}
            />

            {/* Subtle bottom edge blend */}
            <div
              className="absolute bottom-0 inset-x-0 h-14 md:h-24 z-10 pointer-events-none bg-gradient-to-t from-black via-black/40 to-transparent"
            />

            {/* Hero Content Overlay */}
            <div className="relative z-30 w-full max-w-7xl mx-auto px-3.5 sm:px-6 md:px-8 pt-12 sm:pt-20 md:pt-48 pb-3 sm:pb-6 md:pb-24">
              <div className="w-full md:max-w-2xl lg:max-w-3xl space-y-1.5 sm:space-y-2.5 md:space-y-4">
                {/* Title or Custom Movie Logo */}
                <div>
                  {currentHero.logoUrl ? (
                    <div className="mb-1 sm:mb-2 md:mb-3 max-w-[170px] sm:max-w-[280px] md:max-w-[480px] max-h-10 sm:max-h-16 md:max-h-28 flex items-center">
                      <img
                        src={toFanartBigPreview(currentHero.logoUrl)}
                        alt={currentHero.title || ''}
                        fetchPriority="high"
                        loading="eager"
                        decoding="async"
                        className="max-h-10 sm:max-h-16 md:max-h-28 w-auto max-w-full object-contain object-left drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]"
                      />
                    </div>
                  ) : (
                    <h1 className="text-base sm:text-2xl md:text-5xl lg:text-6xl font-extrabold uppercase tracking-tight text-amber-300 leading-tight drop-shadow-lg line-clamp-1 md:line-clamp-none">
                      {currentHero.title}
                    </h1>
                  )}
                  {/* Genres Tag Pills */}
                  <div className="flex flex-wrap items-center gap-0.5 sm:gap-1 md:gap-1.5 mt-0.5 sm:mt-1 md:mt-2">
                    {currentHero.isManga && (
                      <span className="px-1 py-0 md:px-2.5 md:py-0.5 text-purple-200 text-[8px] sm:text-[9px] md:text-[10px] font-bold md:font-black uppercase tracking-wide md:tracking-wider flex items-center gap-0.5 md:gap-1 shadow-sm">
                        <BookOpen className="w-2 h-2 md:w-2.5 md:h-2.5" />| Manga
                      </span>
                    )}
                    {currentHero.isAudio && (
                      <span className="px-1 py-0 md:px-2.5 md:py-0.5 text-cyan-200 text-[8px] sm:text-[9px] md:text-[10px] font-bold md:font-black uppercase tracking-wide md:tracking-wider flex items-center gap-0.5 md:gap-1 shadow-sm">
                        <Headphones className="w-2 h-2 md:w-2.5 md:h-2.5" />| Audio Story
                      </span>
                    )}
                    {currentHero.isWebseries && (
                      <span className="px-1 py-0 md:px-2.5 md:py-0.5 text-emerald-200 text-[8px] sm:text-[9px] md:text-[10px] font-bold md:font-black uppercase tracking-wide md:tracking-wider flex items-center gap-0.5 md:gap-1 shadow-sm">
                        <Tv className="w-2 h-2 md:w-2.5 md:h-2.5" />| Web Series
                      </span>
                    )}
                    {currentHero.genres && currentHero.genres.slice(0, 2).map((genre, idx) => (
                      <span
                        key={idx}
                        className="px-1 py-0 md:px-2.5 md:py-0.5 text-cyan text-[8px] sm:text-[9px] md:text-[10px] font-bold md:font-black uppercase tracking-wide md:tracking-wider"
                      >
                        | {genre}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Metadata Section (Mobile: max 4 items — Rating, Duration/Episodes, Year, Age Rating; Desktop: full metadata) */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 md:gap-4 text-[10px] sm:text-xs font-bold text-gray-400">
                  <span className="flex items-center gap-1">
                    <Star className="w-3 h-3 md:w-3.5 md:h-3.5 fill-amber-400 text-amber-400" />
                    <span className="text-amber-400 font-extrabold">{getEffectiveRating(currentHero)?.value || currentHero.rating}</span>
                  </span>
                  {currentHero.isMovie ? (
                    <span className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-amber-300">
                      <Film size={13} className="text-amber-400" />
                      <span>{currentHero.episodes}</span>
                    </span>
                  ) : currentHero.isWebseries ? (
                    <span className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-emerald-300">
                      <Tv size={13} className="text-emerald-400" />
                      <span>{currentHero.totalSeasons ? (currentHero.totalSeasons > 1 ? `${currentHero.totalSeasons} Seasons` : 'Season 1') : 'TV'}</span>
                    </span>
                  ) : currentHero.isManga ? (
                    <span className="flex items-center gap-1 md:gap-1.5 md:px-2.5 py-0 md:py-0.5 rounded-lg text-purple-300">
                      <BookOpen className="w-3 h-3 md:w-[13px] md:h-[13px] text-purple-400" />
                      <span>{currentHero.episodes}</span>
                    </span>
                  ) : currentHero.isAudio ? (
                    <span className="flex items-center gap-1 md:gap-1.5 md:px-2.5 py-0 md:py-0.5 rounded-lg text-cyan-300">
                      <Headphones className="w-3 h-3 md:w-[13px] md:h-[13px] text-cyan-400" />
                      <span>{currentHero.episodes}</span>
                    </span>
                  ) : (
                    <span className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[#c084fc]">
                      <Tv size={13} className="text-[#a855f7]" />
                      {currentHero.totalSeasons ? (currentHero.totalSeasons > 1 ? `${currentHero.totalSeasons} Seasons` : 'Season 1') : 'TV'}
                    </span>
                  )}
                  <span className={`${(currentHero.isManga || currentHero.isAudio) ? 'hidden md:flex' : 'flex'} items-center gap-1 md:gap-1.5 md:px-2.5 py-0 md:py-0.5 rounded-lg text-pink-300`}>
                    <Clock className="w-3 h-3 md:w-[13px] md:h-[13px] text-pink-400" /> {currentHero.isMovie ? (currentHero.episodes || 'Movie') : (currentHero.isManga || currentHero.isAudio ? currentHero.quality : currentHero.episodes)}
                  </span>
                  <span className="flex items-center gap-1 md:gap-1.5 text-cyan-300">
                    <Calendar className="w-3 h-3 md:w-3.5 md:h-3.5 text-cyan-400" /> {currentHero.year}
                  </span>
                  {currentHero.ageRating && (
                    <span className="flex items-center gap-1 md:gap-1.5 text-pink-300 font-extrabold tracking-wide">
                      {currentHero.ageRating}
                    </span>
                  )}
                </div>

                {/* Description (Desktop / tablet only - hidden on mobile, clamped to 3 lines) */}
                {currentHero.description ? (
                  <p className="hidden md:line-clamp-3 text-sm text-gray-400 leading-relaxed max-w-xl">
                    {currentHero.description}
                  </p>
                ) : null}

                {/* CTA Buttons (Primary opens player/reader directly; Detail opens details page) */}
                <div className="flex flex-wrap items-center gap-2 md:gap-3 pt-0.5 md:pt-1">
                  {currentHero.isMovie ? (
                    <button
                      onClick={() => router.push(`/player/${currentHero.isYouTube ? 'youtube' : 'mediaserver'}/${currentHero.id}?type=movie`)}
                      className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 text-black font-extrabold flex items-center gap-1.5 md:gap-2 cursor-pointer shadow-lg shadow-amber-500/30 transition-all duration-300"
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Watch Movie</span>
                    </button>
                  ) : currentHero.isWebseries ? (
                    <button
                      onClick={() => router.push(`/player/${currentHero.isYouTube ? 'youtube' : 'mediaserver'}/${currentHero.id}?type=webseries`)}
                      className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-extrabold flex items-center gap-1.5 md:gap-2 cursor-pointer shadow-lg shadow-emerald-500/30 transition-all duration-300"
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Watch Series</span>
                    </button>
                  ) : currentHero.isAudio ? (
                    <button
                      onClick={() => router.push(`/audio-player/${currentHero.id}`)}
                      className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-gradient-to-r from-cyan-500 to-purple-600 hover:brightness-110 text-white flex items-center gap-1.5 md:gap-2 cursor-pointer shadow-lg shadow-cyan-500/30 transition-all duration-300"
                    >
                      <Headphones size={13} />
                      <span>Listen Now</span>
                    </button>
                  ) : currentHero.isManga ? (
                    <button
                      onClick={() => router.push(`/reader/${currentHero.id}`)}
                      className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 text-black font-extrabold flex items-center gap-1.5 md:gap-2 cursor-pointer shadow-lg shadow-amber-500/30 transition-all duration-300"
                    >
                      <BookOpen size={13} />
                      <span>Read Manga</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (animesCount > 0 && currentHero?.id !== 'placeholder') {
                          router.push(`/player/${currentHero.isYouTube ? 'youtube' : 'mediaserver'}/${currentHero.id}`);
                        } else {
                          setShowAddModal(true);
                        }
                      }}
                      className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-gradient-to-r from-pink-500 to-[#a855f7] hover:brightness-110 text-white flex items-center gap-1.5 md:gap-2 cursor-pointer shadow-lg shadow-pink-500/20 transition-all duration-300"
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Watch Now</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      if (currentHero.isMovie) {
                        router.push(`/movies/${currentHero.id}`);
                      } else if (currentHero.isWebseries) {
                        router.push(`/webseries/${currentHero.id}`);
                      } else if (currentHero.isAudio) {
                        router.push(`/audio-story/${currentHero.id}`);
                      } else if (currentHero.isManga) {
                        router.push(`/manga/${currentHero.id}`);
                      } else if (animesCount > 0 && currentHero?.id !== 'placeholder') {
                        onSelectAnime(currentHero.id);
                      }
                    }}
                    className="px-3.5 py-1.5 md:px-6 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs uppercase tracking-wider bg-white/10 hover:bg-white/20 border border-white/10 text-white transition flex items-center gap-1 cursor-pointer"
                  >
                    <span>Detail</span>
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Animated Cute Mouse Scroll Indicator (Middle Bottom - desktop only so it doesn't crowd compact 16:9 mobile banner) */}
        <button
          type="button"
          onClick={() => {
            document.getElementById('media-categories')?.scrollIntoView({ behavior: 'smooth' });
          }}
          aria-label="Scroll down to browse"
          title="Scroll down"
          className="hidden md:flex absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex-col items-center gap-1 group cursor-pointer focus:outline-none"
        >
          <div className="w-5 h-8 rounded-full border-2 border-white/60 group-hover:border-white bg-black/30 backdrop-blur-sm flex justify-center pt-1.5 transition-colors shadow-md">
            <motion.span
              animate={{ y: [0, 7, 0], opacity: [1, 0.35, 1] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              className="w-1 h-1.5 rounded-full bg-white"
            />
          </div>
          <motion.div
            animate={{ y: [0, 2.5, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            className="w-1.5 h-1.5 border-r-[1.5px] border-b-[1.5px] border-white/70 rotate-45"
          />
        </button>

        {/* Slider Navigation Chevron Controls (Liquid Glass Effect, No Dots) */}
        {slidesLength > 1 && (
          <div className="absolute right-3 bottom-3 md:right-8 md:bottom-8 lg:right-12 lg:bottom-10 z-30 flex items-center gap-1.5 md:gap-2.5">
            <button
              type="button"
              onClick={goToPrevSlide}
              className="w-8 h-8 md:w-11 md:h-11 rounded-full liquid-glass-chevron text-white flex items-center justify-center cursor-pointer shadow-lg active:scale-95 transition-all"
              title="Previous Slide"
              aria-label="Previous Slide"
            >
              <ChevronLeft className="w-4 h-4 md:w-5 md:h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
            </button>
            <button
              type="button"
              onClick={goToNextSlide}
              className="w-8 h-8 md:w-11 md:h-11 rounded-full liquid-glass-chevron text-white flex items-center justify-center cursor-pointer shadow-lg active:scale-95 transition-all"
              title="Next Slide"
              aria-label="Next Slide"
            >
              <ChevronRight className="w-4 h-4 md:w-5 md:h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
            </button>
          </div>
        )}
      </section>
    </>
  );
}

export default memo(DashboardHero);
