"use client";

import React, { memo } from 'react';
import Link from 'next/link';
import { Compass, Tv, Film, BookOpen, Headphones, Bookmark, ChevronDown, Disc3 } from 'lucide-react';

function MediaCategoriesBar({
  animesCount = 0,
  moviesCount = 0,
  webseriesCount = 0,
  mangasCount = 0,
  audioStoriesCount = 0,
  watchlistCount = 0,
  onSectionJump,
}) {
  const categories = [
    {
      id: 'anime',
      title: 'Anime',
      subtitle: `${animesCount} Series`,
      icon: Tv,
      cardClass:
        'from-[#7c5cff]/25 to-indigo-950/60 border-[#7c5cff]/45 shadow-[0_8px_24px_rgba(124,92,255,0.18)] hover:from-[#7c5cff]/40 hover:to-indigo-900/75 hover:border-purple-300/70 hover:shadow-[0_12px_32px_rgba(124,92,255,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-[#7c5cff] to-indigo-500 text-white shadow-[#7c5cff]/35',
      titleClass: 'text-purple-200 group-hover:text-white',
      subClass: 'text-purple-200/80 group-hover:text-purple-100',
      chevronClass: 'bg-[#7c5cff]/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-[#7c5cff]',
    },
    {
      id: 'movies',
      title: 'Movies',
      subtitle: `${moviesCount} Films`,
      icon: Film,
      cardClass:
        'from-amber-500/20 to-rose-950/60 border-amber-500/45 shadow-[0_8px_24px_rgba(245,158,11,0.18)] hover:from-amber-500/35 hover:to-rose-900/75 hover:border-amber-300/75 hover:shadow-[0_12px_32px_rgba(245,158,11,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-amber-500 to-rose-600 text-black font-extrabold shadow-amber-500/35',
      titleClass: 'text-amber-200 group-hover:text-white',
      subClass: 'text-amber-200/80 group-hover:text-amber-100',
      chevronClass: 'bg-amber-500/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-amber-500',
    },
    {
      id: 'webseries',
      title: 'Web Series',
      subtitle: `${webseriesCount} Series`,
      icon: Tv,
      cardClass:
        'from-cyan-500/20 to-indigo-950/60 border-cyan-500/45 shadow-[0_8px_24px_rgba(6,182,212,0.18)] hover:from-cyan-500/35 hover:to-indigo-900/75 hover:border-cyan-300/75 hover:shadow-[0_12px_32px_rgba(6,182,212,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white shadow-cyan-500/35',
      titleClass: 'text-cyan-200 group-hover:text-white',
      subClass: 'text-cyan-200/80 group-hover:text-cyan-100',
      chevronClass: 'bg-cyan-500/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-cyan-500',
    },
    {
      id: 'manga',
      title: 'Manga',
      subtitle: `${mangasCount} Manga`,
      icon: BookOpen,
      cardClass:
        'from-pink-500/20 to-purple-950/60 border-pink-500/45 shadow-[0_8px_24px_rgba(236,72,153,0.18)] hover:from-pink-500/35 hover:to-purple-900/75 hover:border-pink-300/75 hover:shadow-[0_12px_32px_rgba(236,72,153,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-pink-500 to-purple-600 text-white shadow-pink-500/35',
      titleClass: 'text-pink-200 group-hover:text-white',
      subClass: 'text-pink-200/80 group-hover:text-pink-100',
      chevronClass: 'bg-pink-500/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-pink-500',
    },
    {
      id: 'audios',
      title: 'Audios',
      subtitle: audioStoriesCount === 1 ? '1 Story' : `${audioStoriesCount} Stories`,
      icon: Headphones,
      cardClass:
        'from-cyan-500/20 to-blue-950/60 border-cyan-500/45 shadow-[0_8px_24px_rgba(6,182,212,0.18)] hover:from-cyan-500/35 hover:to-blue-900/75 hover:border-sky-300/75 hover:shadow-[0_12px_32px_rgba(6,182,212,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-cyan-500/35',
      titleClass: 'text-sky-200 group-hover:text-white',
      subClass: 'text-sky-200/80 group-hover:text-sky-100',
      chevronClass: 'bg-cyan-500/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-cyan-500',
    },
    {
      id: 'watchlist',
      title: 'Watchlist',
      subtitle: `${watchlistCount} Saved`,
      icon: Bookmark,
      cardClass:
        'from-amber-500/20 to-yellow-950/60 border-amber-500/45 shadow-[0_8px_24px_rgba(245,158,11,0.18)] hover:from-amber-500/35 hover:to-yellow-900/75 hover:border-yellow-300/75 hover:shadow-[0_12px_32px_rgba(245,158,11,0.38)]',
      iconWrapClass: 'bg-gradient-to-tr from-amber-500 to-yellow-500 text-black font-extrabold shadow-amber-500/35',
      titleClass: 'text-amber-200 group-hover:text-white',
      subClass: 'text-amber-200/80 group-hover:text-amber-100',
      chevronClass: 'bg-amber-500/30 text-white group-hover:bg-white group-hover:text-black',
      bottomLineClass: 'via-amber-500',
    },
  ];

  return (
    <section id="media-categories" className="relative z-20 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass size={18} className="text-[#7c5cff]" />
          <h2 className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-white">
            Browse by Category
          </h2>
        </div>
        <span className="text-[11px] text-gray-300 font-medium hidden sm:inline">
          Jump directly to library sections
        </span>
      </div>

      {/* Horizontal scrollable row on mobile/tablet, 7-column grid on desktop */}
      <div className="flex lg:grid lg:grid-cols-7 gap-1.5 sm:gap-2 lg:gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar smooth-scroll-gpu py-1 -mx-1 px-1 lg:mx-0 lg:px-0">
        {categories.map((cat) => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSectionJump(cat.id)}
              className={`group relative flex items-center justify-between p-1.5 sm:p-2 lg:p-3 rounded-lg lg:rounded-xl bg-gradient-to-br border md:backdrop-blur-md transition-all duration-300 md:hover:-translate-y-1 active:scale-[0.98] text-left cursor-pointer overflow-hidden min-w-[126px] sm:min-w-[152px] lg:min-w-0 flex-shrink-0 lg:flex-shrink ${cat.cardClass}`}
            >
              {/* Subtle top sheen on hover */}
              <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

              <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 min-w-0 flex-1 relative z-10">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 rounded-md lg:rounded-lg flex items-center justify-center shadow-md group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300 flex-shrink-0 ${cat.iconWrapClass}`}>
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-[18px] lg:h-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className={`text-[11px] sm:text-xs lg:text-sm font-extrabold tracking-wide block leading-tight transition-colors whitespace-nowrap ${cat.titleClass}`}>
                    {cat.title}
                  </span>
                  <span className={`text-[9px] sm:text-[10px] lg:text-[11px] font-medium block leading-tight transition-colors whitespace-nowrap ${cat.subClass}`}>
                    {cat.subtitle}
                  </span>
                </div>
              </div>

              <div className={`w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 rounded-full flex items-center justify-center transition-all duration-300 flex-shrink-0 ml-1 lg:ml-1.5 relative z-10 ${cat.chevronClass}`}>
                <ChevronDown className="w-2.5 h-2.5 lg:w-[13px] lg:h-[13px] group-hover:translate-y-0.5 transition-transform" />
              </div>

              <div className={`absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent to-transparent opacity-85 group-hover:opacity-100 group-hover:h-[3px] transition-all ${cat.bottomLineClass}`} />
            </button>
          );
        })}

        {/* Dedicated Route Card: GaneshSpace Music Ecosystem */}
        <Link
          href="/musics"
          className="group relative flex items-center justify-between p-1.5 sm:p-2 lg:p-3 rounded-lg lg:rounded-xl bg-gradient-to-br from-sky-500/20 to-blue-950/70 border border-sky-400/45 shadow-[0_8px_24px_rgba(56,189,248,0.18)] hover:from-sky-500/35 hover:to-blue-900/80 hover:border-sky-300/75 hover:shadow-[0_12px_32px_rgba(56,189,248,0.38)] md:backdrop-blur-md transition-all duration-300 md:hover:-translate-y-1 active:scale-[0.98] text-left cursor-pointer overflow-hidden min-w-[126px] sm:min-w-[152px] lg:min-w-0 flex-shrink-0 lg:flex-shrink"
        >
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 min-w-0 flex-1 relative z-10">
            <div className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 rounded-md lg:rounded-lg flex items-center justify-center shadow-md group-hover:scale-110 transition-transform duration-300 flex-shrink-0 bg-gradient-to-tr from-sky-500 to-blue-600 text-black font-extrabold shadow-sky-500/35">
              <Disc3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-[18px] lg:h-[18px]" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] sm:text-xs lg:text-sm font-extrabold tracking-wide block leading-tight text-sky-200 group-hover:text-white whitespace-nowrap">
                Music
              </span>
              <span className="text-[9px] sm:text-[10px] lg:text-[11px] font-medium block leading-tight text-sky-200/80 group-hover:text-sky-100 whitespace-nowrap">
                Stream Now
              </span>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-sky-400 to-transparent opacity-85 group-hover:opacity-100 group-hover:h-[3px] transition-all" />
        </Link>
      </div>
    </section>
  );
}

export default memo(MediaCategoriesBar);
