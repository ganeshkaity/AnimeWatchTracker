"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Search,
  SlidersHorizontal,
  ArrowLeft,
  Disc3,
  Heart,
  ListMusic,
  History,
  X,
  Compass,
  Home,
} from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';

const SEARCH_HISTORY_KEY = 'gs_music_search_history_v1';

export default function MusicNavbar({ initialQuery = '', onOpenSearchFocus }) {
  const router = useRouter();
  const pathname = usePathname() || '/musics';
  const { setSettingsModalOpen, currentTrack, isPlaying, setIsExpanded } = useMusicPlayer();

  const [query, setQuery] = useState(initialQuery);
  const [history, setHistory] = useState([]);
  const [focused, setFocused] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(
    Boolean(initialQuery) || pathname.startsWith('/musics/search')
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setQuery(initialQuery);
    if (initialQuery) setMobileSearchOpen(true);
  }, [initialQuery]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
      if (Array.isArray(saved)) setHistory(saved);
    } catch {
      setHistory([]);
    }
  }, []);

  const handleStepBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/musics');
    }
  };

  const submitSearch = (qText) => {
    const clean = (qText ?? query).trim();
    if (!clean) return;
    const nextHist = [clean, ...history.filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    setHistory(nextHist);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(nextHist));
      } catch {}
    }
    setFocused(false);
    router.push(`/musics/search?q=${encodeURIComponent(clean)}`);
  };

  const renderSearchForm = (autoFocusMobile = false) => (
    <div className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitSearch();
        }}
        className="relative group"
      >
        <Search
          size={15}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-[#1ed760] transition-colors pointer-events-none"
        />
        <input
          type="text"
          autoFocus={autoFocusMobile}
          value={query}
          onFocus={() => {
            setFocused(true);
            if (onOpenSearchFocus) onOpenSearchFocus();
          }}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you want to listen to?"
          className="w-full pl-10 pr-9 py-2 rounded-lg bg-black/25 hover:bg-black/35 focus:bg-black/45 border border-white/10 focus:border-[#1ed760]/60 text-xs sm:text-sm text-white placeholder-neutral-300/70 focus:outline-none transition-all backdrop-blur-md"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white cursor-pointer"
          >
            <X size={13} />
          </button>
        )}
      </form>

      {focused && history.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 rounded-xl bg-[#181818] border border-white/10 shadow-2xl p-2 z-50">
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            <span>Recent Searches</span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setHistory([]);
                if (typeof window !== 'undefined') window.localStorage.removeItem(SEARCH_HISTORY_KEY);
              }}
              className="text-neutral-500 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          </div>
          {history.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery(item);
                submitSearch(item);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/[0.07] text-left text-xs text-neutral-200 cursor-pointer"
            >
              <History size={13} className="text-neutral-400 shrink-0" />
              <span className="truncate">{item}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const isMusicHome = pathname === '/musics';
  const isExplore = pathname.startsWith('/musics/search') || pathname.startsWith('/musics/mood');
  const isLibrary = pathname.startsWith('/musics/library');

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-300 ${
        scrolled
          ? 'bg-black/45 backdrop-blur-xl border-b border-white/[0.10] shadow-lg'
          : 'bg-black/15 backdrop-blur-md border-b border-white/[0.06]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-6">
        {/* LEFT: Step Back Button + Crisp Editorial Brand */}
        <div className="flex items-center gap-3 md:gap-4 shrink-0">
          <button
            type="button"
            onClick={handleStepBack}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/45 border border-white/10 text-xs font-bold text-neutral-100 hover:text-white transition cursor-pointer shrink-0 active:scale-95"
            title="Go Back"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>

          <Link href="/musics" className="hidden sm:flex items-center gap-2.5 group shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#1ed760] flex items-center justify-center shrink-0">
              <Disc3 size={18} className="text-black" />
            </div>
            <div className="leading-none">
              <span className="text-sm md:text-base font-black tracking-tight text-white block">
                GaneshSpace <span className="text-[#1ed760]">Music</span>
              </span>
            </div>
          </Link>
        </div>

        {/* CENTER (Desktop): Clean Underline Tab Bar + Dark Rectangular Search */}
        <div className="hidden md:flex items-center gap-6 flex-1 max-w-3xl">
          <nav aria-label="Music Sections" className="flex items-center gap-5 shrink-0 h-16">
            <Link
              href="/musics"
              className={`h-full flex items-center gap-1.5 text-xs font-bold border-b-2 transition ${
                isMusicHome
                  ? 'border-[#1ed760] text-white'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <Home size={14} />
              <span>Home</span>
            </Link>
            <Link
              href="/musics/search"
              className={`h-full flex items-center gap-1.5 text-xs font-bold border-b-2 transition ${
                isExplore
                  ? 'border-[#1ed760] text-white'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <Compass size={14} />
              <span>Explore</span>
            </Link>
            <Link
              href="/musics/library"
              className={`h-full flex items-center gap-1.5 text-xs font-bold border-b-2 transition ${
                isLibrary
                  ? 'border-[#1ed760] text-white'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <ListMusic size={14} />
              <span>Library</span>
            </Link>
          </nav>

          <div className="flex-1 max-w-md">{renderSearchForm(false)}</div>
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((o) => !o)}
            className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center border transition cursor-pointer ${
              mobileSearchOpen
                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                : 'bg-black/25 border-white/10 text-neutral-200 hover:text-white hover:bg-black/45'
            }`}
            title="Toggle Search"
            aria-label="Toggle Search"
          >
            {mobileSearchOpen ? <X size={15} /> : <Search size={15} />}
          </button>

          <Link
            href="/musics/search"
            className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center border transition ${
              isExplore
                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                : 'bg-black/25 border-white/10 text-neutral-200 hover:text-white hover:bg-black/45'
            }`}
            title="Explore Music"
            aria-label="Explore Music"
          >
            <Compass size={14} />
          </Link>

          <Link
            href="/musics/library"
            className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center border transition ${
              isLibrary
                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                : 'bg-black/25 border-white/10 text-neutral-200 hover:text-white hover:bg-black/45'
            }`}
            title="Your Music Library"
          >
            <ListMusic size={14} />
          </Link>

          {currentTrack && (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1ed760]/15 hover:bg-[#1ed760]/25 border border-[#1ed760]/30 text-[#1ed760] text-xs font-bold cursor-pointer transition"
              title="Open Player"
            >
              <span className={`w-2 h-2 rounded-full bg-[#1ed760] ${isPlaying ? 'animate-ping' : ''}`} />
              <span className="max-w-[120px] truncate">{currentTrack.title}</span>
            </button>
          )}

          <Link
            href="/musics/library?tab=favorites"
            className="hidden md:flex items-center justify-center w-9 h-9 rounded-lg bg-black/25 hover:bg-black/45 border border-white/10 text-neutral-200 hover:text-rose-400 transition"
            title="Favorites"
          >
            <Heart size={15} />
          </Link>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="w-8 h-8 md:w-auto md:h-9 md:px-3 rounded-lg flex items-center justify-center gap-2 bg-black/25 hover:bg-black/45 border border-white/10 text-neutral-100 hover:text-white text-xs font-bold transition cursor-pointer"
            title="Music Settings"
          >
            <SlidersHorizontal size={14} />
            <span className="hidden lg:inline">Settings</span>
          </button>
        </div>
      </div>

      {/* Expandable Mobile Search Row */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 pb-3 pt-1.5 border-t border-white/[0.06] bg-transparent">
          {renderSearchForm(!pathname.startsWith('/musics/search'))}
        </div>
      )}
    </header>
  );
}
