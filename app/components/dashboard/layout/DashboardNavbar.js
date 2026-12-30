import React, { useRef, useState, useEffect, memo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, Wifi, WifiOff, Plus, ChevronDown, Settings,
  SlidersHorizontal, Menu, Bookmark, Tv, Film, Headphones, BookOpen,
  FolderPlus, Layers, Trophy, Keyboard, Lock, CalendarDays, Image as ImageIcon,
  LogOut, ShieldCheck, User
} from 'lucide-react';
import { getVaultPin } from '../../../utils/localStore';
import { useAuth } from '../../../context/AuthContext';
import { getAccessStatusLabel } from '../../../lib/auth/authClient';
import CachedImage from '../../../utils/imageCache';
import { toFanartBigPreview, toFanartPreview, toSearchThumbnail } from '../../../lib/fanartUtils';
import { getInitials } from '../utils/dashboardHelpers';

function DashboardNavbar({
  isScrolled,
  search,
  setSearch,
  isSearchPending = false,
  autocompleteMatches = [],
  autocompleteMangaMatches = [],
  autocompleteAudioStoryMatches = [],
  autocompleteMovieMatches = [],
  autocompleteWebseriesMatches = [],
  autocompleteWatchlistMatches = [],
  isOffline,
  isManualOffline,
  setManualOffline,
  showActionModal,
  setShowActionModal,
  quickActionsOpen,
  setQuickActionsOpen,
  mobileMenuOpen,
  setMobileMenuOpen,
  onSelectAnime,
  setShowAddModal,
  setShowAddMangaModal,
  setShowAddAudioStoryModal,
  setShowAddMovieModal,
  setShowAddWebseriesModal,
  setShowAddWatchlistModal,
  setShowSettings,
  onOpenAchievements,
  onOpenShortcuts,
  onOpenVault,
}) {
  const router = useRouter();
  const { authUser, isApproved, isAdmin, isOwner, accessStatus, requireWrite, signOutUser } = useAuth();
  const canShowMediaActions = Boolean(authUser && isApproved);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [vaultPin, setVaultPinState] = useState(() => (typeof window !== 'undefined' ? getVaultPin() : null));
  const desktopSearchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const actionModalTimerRef = useRef(null);
  const actionModalRef = useRef(null);
  const accountMenuRef = useRef(null);

  // Close search results dropdown/modal when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      const inDesktop = desktopSearchRef.current && desktopSearchRef.current.contains(e.target);
      const inMobile = mobileSearchRef.current && mobileSearchRef.current.contains(e.target);
      if (!inDesktop && !inMobile) {
        setIsSearchOpen(false);
      }
      if (actionModalRef.current && !actionModalRef.current.contains(e.target)) {
        setShowActionModal(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setShowActionModal(false);
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    const handlePinSync = () => setVaultPinState(getVaultPin());
    window.addEventListener('vault_pin_updated', handlePinSync);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('vault_pin_updated', handlePinSync);
    };
  }, []);

  const isVaultPinMatch = Boolean(vaultPin && search.trim() === vaultPin);
  const normalizedSearchKeyword = search.trim().toLowerCase().replace(/\s+/g, ' ');
  const isEpornerKeywordMatch = ['eporner', 'panu', 'panu hub', 'porn'].includes(normalizedSearchKeyword);

  const handleTriggerOpenVault = () => {
    setSearch('');
    setIsSearchOpen(false);
    setMobileSearchOpen(false);
    if (onOpenVault) onOpenVault();
  };

  const handleTriggerOpenEporner = () => {
    setSearch('');
    setIsSearchOpen(false);
    setMobileSearchOpen(false);
    router.push('/gs-eporner');
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 px-3 sm:px-5 md:px-8 py-1.5 sm:py-2 flex items-center justify-between transition-all duration-300 ease-out ${isScrolled
        ? 'bg-black/80 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/40'
        : 'bg-transparent backdrop-blur-none border-b border-transparent shadow-none'
        }`}
    >
      {/* Left Brand */}
      <div className={`flex items-center gap-5 ${mobileSearchOpen ? 'hidden' : 'flex'} shrink-0 min-w-0`}>
        <Link href="/" className="flex items-center gap-2 group shrink-0">
          <img
            src="/logo.png"
            alt="GaneshSpace Logo"
            className="h-6 sm:h-7 w-auto group-hover:scale-105 transition-transform duration-200 shrink-0"
          />
          <div className="shrink-0">
            <span className="text-sm sm:text-base font-extrabold tracking-wider text-white whitespace-nowrap">
              GANESH<span className="text-[#7c5cff]">SPACE</span>
            </span>
          </div>
        </Link>
      </div>

      {/* Mobile Opened Search Bar (Logo + Full Search Bar + Close button) */}
      {mobileSearchOpen && (
        <div className="flex md:hidden items-center gap-2.5 w-full">
          <Link href="/" className="shrink-0">
            <img
              src="/logo.png"
              alt="GaneshSpace Logo"
              className="h-9 w-auto"
            />
          </Link>
          <div ref={mobileSearchRef} className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/80 pointer-events-none z-10" size={15} />
            <input
              type="text"
              autoFocus
              placeholder="Search titles or names..."
              value={search}
              onFocus={() => {
                if (search.trim().length > 0) setIsSearchOpen(true);
              }}
              onChange={(e) => {
                setSearch(e.target.value);
                setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && search.trim()) {
                  if (isVaultPinMatch) {
                    handleTriggerOpenVault();
                    return;
                  }
                  if (isEpornerKeywordMatch) {
                    handleTriggerOpenEporner();
                    return;
                  }
                  router.push(`/results?filter=${encodeURIComponent(search.trim())}`);
                  setIsSearchOpen(false);
                }
              }}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-full bg-[#111827] border border-white/20 text-white placeholder-gray-400 focus:outline-none focus:border-[#7c5cff]"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setIsSearchOpen(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full bg-white/10 text-gray-300 hover:text-white cursor-pointer"
              >
                <X size={12} />
              </button>
            )}

            {/* Mobile Search Results Dropdown */}
            {search.trim().length > 0 && isSearchOpen && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-[#0e131f]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] z-50 max-h-[min(65dvh,calc(100dvh-4.5rem))] overflow-y-auto custom-scrollbar overscroll-contain">
                {!isVaultPinMatch && !isEpornerKeywordMatch && autocompleteMatches.length === 0 && autocompleteMangaMatches.length === 0 && autocompleteAudioStoryMatches.length === 0 && autocompleteMovieMatches.length === 0 && autocompleteWebseriesMatches.length === 0 && autocompleteWatchlistMatches.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-400">
                    {isSearchPending ? 'Searching...' : 'No anime, manga, audio story, movie, webseries, or watchlist matches found'}
                  </div>
                ) : (
                  <div className="p-2 space-y-1">
                    {isEpornerKeywordMatch && (
                      <button
                        type="button"
                        onClick={handleTriggerOpenEporner}
                        className="w-full flex items-center gap-3 p-2.5 rounded bg-[#14161d] hover:bg-[#1b1e28] border border-red-500/40 transition cursor-pointer text-left"
                      >
                        <div className="w-10 h-10 rounded-sm bg-red-600 border border-red-500 flex items-center justify-center text-white text-sm font-black flex-shrink-0">
                          পা
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-red-400 block">
                            18+ Streaming Hub
                          </span>
                          <span className="text-xs font-bold text-white block">
                            Open The পাnu Hub
                          </span>
                        </div>
                      </button>
                    )}
                    {isVaultPinMatch && (
                      <button
                        type="button"
                        onClick={handleTriggerOpenVault}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/45 hover:to-indigo-600/45 border border-purple-400/50 transition cursor-pointer text-left"
                      >
                        <div className="w-10 h-10 rounded-lg bg-purple-500/25 border border-purple-400/40 flex items-center justify-center text-purple-200 flex-shrink-0">
                          <Lock size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[9px] font-black uppercase tracking-wider text-purple-300 block">
                            Secret Vault Unlocked
                          </span>
                          <span className="text-xs font-extrabold text-white block">
                            Open Secret Vault
                          </span>
                        </div>
                      </button>
                    )}
                    {autocompleteWatchlistMatches.slice(0, 4).map((item) => {
                      const coverImg = toSearchThumbnail(item.posterUrl || (item.images?.posters?.[0]?.url || item.backdropUrl || null));
                      return (
                        <div
                          key={`m-search-watchlist-${item.id}`}
                          onClick={() => {
                            router.push(`/watchlist/${item.id}`);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-amber-950/40 border border-amber-500/20 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-amber-950/60 flex-shrink-0 relative flex items-center justify-center">
                            {coverImg ? (
                              <img src={coverImg} alt={item.title} className="w-full h-full object-cover" />
                            ) : (
                              <Bookmark size={16} className="text-amber-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-400 to-yellow-500 text-[8px] font-extrabold text-black uppercase flex items-center gap-0.5 shadow-sm">
                                <Bookmark size={8} /> Watchlist
                              </span>
                              {item.contentType && (
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[8px] font-bold text-gray-300 uppercase">
                                  {item.contentType}
                                </span>
                              )}
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={item.title}>{item.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {item.year ? `${item.year} • ` : ''}{item.status || 'Plan to Watch'}{item.rating ? ` • ★ ${parseFloat(item.rating).toFixed(1)}` : ''}{item.episodesCount ? ` • ${item.episodesCount} Ep` : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {autocompleteWebseriesMatches.slice(0, 3).map((ws) => {
                      const coverImg = toSearchThumbnail(ws.posterUrl || ws.posterPath);
                      return (
                        <div
                          key={`m-search-webseries-${ws.id}`}
                          onClick={() => {
                            router.push(`/webseries/${ws.id}`);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-cyan-950/40 border border-cyan-500/20 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-cyan-950/60 flex-shrink-0 relative flex items-center justify-center">
                            {coverImg ? (
                              <img src={coverImg} alt={ws.title} className="w-full h-full object-cover" />
                            ) : (
                              <Tv size={16} className="text-cyan-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-cyan-500 to-blue-600 text-[8px] font-bold text-white uppercase">Series</span>
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={ws.title}>{ws.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {ws.year ? `${ws.year} • ` : ''}{ws.episodeCount ? `${ws.episodeCount} Ep` : 'Web-series'}{ws.rating ? ` • ★ ${parseFloat(ws.rating).toFixed(1)}` : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {autocompleteMovieMatches.slice(0, 3).map((mov) => {
                      const coverImg = toSearchThumbnail(mov.posterUrl || mov.posterPath);
                      return (
                        <div
                          key={`m-search-movie-${mov.id}`}
                          onClick={() => {
                            router.push(`/movies/${mov.id}`);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-amber-950/40 border border-amber-500/20 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-amber-950/60 flex-shrink-0 relative flex items-center justify-center">
                            {coverImg ? (
                              <img src={coverImg} alt={mov.title} className="w-full h-full object-cover" />
                            ) : (
                              <Film size={16} className="text-amber-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500 to-rose-600 text-[8px] font-bold text-black uppercase">Movie</span>
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={mov.title}>{mov.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {mov.year ? `${mov.year} • ` : ''}{mov.runtime ? `${Math.floor(mov.runtime / 60)}h ${mov.runtime % 60}m` : 'Feature Film'}{mov.rating ? ` • ★ ${parseFloat(mov.rating).toFixed(1)}` : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {autocompleteAudioStoryMatches.slice(0, 3).map((a) => {
                      const coverImg = toSearchThumbnail(a.thumbnailBase64 || (a.thumbnailPath ? `/api/image?path=${encodeURIComponent(a.thumbnailPath)}` : null));
                      return (
                        <div
                          key={`m-search-audio-${a.id}`}
                          onClick={() => {
                            router.push(`/audio-story/${a.id}`);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-cyan-950/40 border border-cyan-500/20 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-cyan-950/60 flex-shrink-0 relative flex items-center justify-center">
                            {coverImg ? (
                              <img src={coverImg} alt={a.title} className="w-full h-full object-cover" />
                            ) : (
                              <Headphones size={16} className="text-cyan-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-cyan-600 to-blue-600 text-[8px] font-bold text-white uppercase">Audio</span>
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={a.title}>{a.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {a.trackCount || a.totalTracks || 0} Tracks • Audio Story
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {autocompleteMangaMatches.slice(0, 3).map((m) => {
                      const coverImg = toSearchThumbnail(m.thumbnailBase64 || m.coverUrl);
                      return (
                        <div
                          key={`m-search-manga-${m.id}`}
                          onClick={() => {
                            router.push(`/manga/${m.id}`);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-purple-950/40 border border-purple-500/20 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-purple-950/60 flex-shrink-0 relative flex items-center justify-center">
                            {coverImg ? (
                              <img src={coverImg} alt={m.title} className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen size={16} className="text-purple-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-purple-600 text-[8px] font-bold text-white uppercase">Manga</span>
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={m.title}>{m.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {m.chapterCount || m.totalChapters || 0} Chapters • Local PDF
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {autocompleteMatches.slice(0, 4).map((anime) => {
                      const rawCover = anime.posterUrl || anime.coverUrl || (anime.thumbnailBase64 && (anime.thumbnailBase64.startsWith('http') || anime.thumbnailBase64.startsWith('data:')) ? anime.thumbnailBase64 : (anime.thumbnailPath ? `/api/image?path=${encodeURIComponent(anime.thumbnailPath || '')}` : null));
                      const coverImg = toSearchThumbnail(rawCover);
                      return (
                        <div
                          key={`m-search-anime-${anime.id}`}
                          onClick={() => {
                            onSelectAnime(anime.id);
                            setSearch('');
                            setMobileSearchOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition cursor-pointer"
                        >
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-white/5 flex-shrink-0 relative">
                            {coverImg ? (
                              <CachedImage
                                src={coverImg}
                                alt={anime.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className={`w-full h-full bg-gradient-to-tr ${anime.coverGradient || 'from-violet-600 to-indigo-700'} flex items-center justify-center font-bold text-[8px] text-white/50`}>
                                {getInitials(anime.title)}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-[#7c5cff] text-[8px] font-bold text-white uppercase">Anime</span>
                            </div>
                            <h4 className="font-bold text-xs text-white truncate" title={anime.title}>{anime.title}</h4>
                            <p className="text-[10px] text-gray-400 truncate">
                              {anime.totalSeasons ? `S${anime.totalSeasons} • ` : ''}
                              {anime.totalEpisodes || anime.episodeCount} Episodes
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen(false);
              setSearch('');
            }}
            className="p-2 rounded-lg bg-white/10 text-gray-300 hover:text-white shrink-0"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Right Actions & Search */}
      <div className={`items-center gap-1.5 sm:gap-2 shrink-0 ${mobileSearchOpen ? 'hidden md:flex' : 'flex'}`}>
        {/* Quick Search Input (Liquid Glass — expands leftward on focus) */}
        <div ref={desktopSearchRef} className="relative hidden md:block w-52 lg:w-64 focus-within:w-64 lg:focus-within:w-72 transition-all duration-200 group">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/75 group-focus-within:text-[#a78bfa] pointer-events-none z-10 transition-colors" size={14} />
          <input
            type="text"
            placeholder="Search library..."
            value={search}
            onFocus={() => {
              if (search.trim().length > 0) setIsSearchOpen(true);
            }}
            onChange={(e) => {
              setSearch(e.target.value);
              setIsSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.trim()) {
                if (isVaultPinMatch) {
                  handleTriggerOpenVault();
                  return;
                }
                if (isEpornerKeywordMatch) {
                  handleTriggerOpenEporner();
                  return;
                }
                router.push(`/results?filter=${encodeURIComponent(search.trim())}`);
                setIsSearchOpen(false);
              }
            }}
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-full nav-liquid-glass text-white placeholder-gray-300/75"
          />
          {search.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setIsSearchOpen(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 hover:text-white transition cursor-pointer z-10"
              title="Clear search"
            >
              <X size={12} />
            </button>
          )}
          {/* Search Recommendations Dropdown */}
          {search.trim().length > 0 && isSearchOpen && (
            <div className="absolute top-full right-0 w-80 lg:w-96 mt-2 bg-[#0e131f]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] z-50 max-h-[min(26rem,calc(100dvh-5.5rem))] overflow-y-auto custom-scrollbar overscroll-contain">
              {!isVaultPinMatch && !isEpornerKeywordMatch && autocompleteMatches.length === 0 && autocompleteMangaMatches.length === 0 && autocompleteAudioStoryMatches.length === 0 && autocompleteMovieMatches.length === 0 && autocompleteWebseriesMatches.length === 0 && autocompleteWatchlistMatches.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-400">
                  {isSearchPending ? 'Searching...' : 'No anime, manga, audio story, movie, webseries, or watchlist matches found'}
                </div>
              ) : (
                <div className="p-2 space-y-1">
                  {isEpornerKeywordMatch && (
                    <button
                      type="button"
                      onClick={handleTriggerOpenEporner}
                      className="w-full flex items-center gap-3 p-2.5 rounded bg-[#14161d] hover:bg-[#1b1e28] border border-red-500/40 transition cursor-pointer text-left"
                    >
                      <div className="w-10 h-10 rounded-sm bg-red-600 border border-red-500 flex items-center justify-center text-white text-sm font-black flex-shrink-0">
                        পা
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-red-400 block">
                          18+ Streaming Hub
                        </span>
                        <span className="text-xs font-bold text-white block">
                          Open The পাnu Hub
                        </span>
                      </div>
                    </button>
                  )}
                  {isVaultPinMatch && (
                    <button
                      type="button"
                      onClick={handleTriggerOpenVault}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/45 hover:to-indigo-600/45 border border-purple-400/50 transition cursor-pointer text-left"
                    >
                      <div className="w-10 h-10 rounded-lg bg-purple-500/25 border border-purple-400/40 flex items-center justify-center text-purple-200 flex-shrink-0">
                        <Lock size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[9px] font-black uppercase tracking-wider text-purple-300 block">
                          Secret Vault Unlocked
                        </span>
                        <span className="text-xs font-extrabold text-white block">
                          Open Secret Vault
                        </span>
                      </div>
                    </button>
                  )}
                  {autocompleteWatchlistMatches.slice(0, 4).map((item) => {
                    const coverImg = toSearchThumbnail(item.posterUrl || (item.images?.posters?.[0]?.url || item.backdropUrl || null));
                    return (
                      <div
                        key={`search-watchlist-${item.id}`}
                        onClick={() => {
                          router.push(`/watchlist/${item.id}`);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-amber-950/40 border border-amber-500/20 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-amber-950/60 flex-shrink-0 relative flex items-center justify-center">
                          {coverImg ? (
                            <img src={coverImg} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <Bookmark size={16} className="text-amber-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-400 to-yellow-500 text-[8px] font-extrabold text-black uppercase flex items-center gap-0.5 shadow-sm">
                              <Bookmark size={8} /> Watchlist
                            </span>
                            {item.contentType && (
                              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[8px] font-bold text-gray-300 uppercase">
                                {item.contentType}
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={item.title}>{item.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {item.year ? `${item.year} • ` : ''}
                            {item.status || 'Plan to Watch'}
                            {item.rating ? ` • ★ ${parseFloat(item.rating).toFixed(1)}` : ''}
                            {item.episodesCount ? ` • ${item.episodesCount} Ep` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {autocompleteWebseriesMatches.slice(0, 3).map((ws) => {
                    const coverImg = toSearchThumbnail(ws.posterUrl || ws.posterPath);
                    return (
                      <div
                        key={`search-webseries-${ws.id}`}
                        onClick={() => {
                          router.push(`/webseries/${ws.id}`);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-cyan-950/40 border border-cyan-500/20 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-cyan-950/60 flex-shrink-0 relative flex items-center justify-center">
                          {coverImg ? (
                            <img src={coverImg} alt={ws.title} className="w-full h-full object-cover" />
                          ) : (
                            <Tv size={16} className="text-cyan-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-cyan-500 to-blue-600 text-[8px] font-bold text-white uppercase">Series</span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={ws.title}>{ws.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {ws.year ? `${ws.year} • ` : ''}{ws.episodeCount ? `${ws.episodeCount} Ep` : 'Web-series'}{ws.rating ? ` • ★ ${parseFloat(ws.rating).toFixed(1)}` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {autocompleteMovieMatches.slice(0, 3).map((mov) => {
                    const coverImg = toSearchThumbnail(mov.posterUrl || mov.posterPath);
                    return (
                      <div
                        key={`search-movie-${mov.id}`}
                        onClick={() => {
                          router.push(`/movies/${mov.id}`);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-amber-950/40 border border-amber-500/20 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-amber-950/60 flex-shrink-0 relative flex items-center justify-center">
                          {coverImg ? (
                            <img src={coverImg} alt={mov.title} className="w-full h-full object-cover" />
                          ) : (
                            <Film size={16} className="text-amber-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500 to-rose-600 text-[8px] font-bold text-black uppercase">Movie</span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={mov.title}>{mov.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {mov.year ? `${mov.year} • ` : ''}{mov.runtime ? `${Math.floor(mov.runtime / 60)}h ${mov.runtime % 60}m` : 'Feature Film'}{mov.rating ? ` • ★ ${mov.rating}` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {autocompleteAudioStoryMatches.slice(0, 3).map((a) => {
                    const coverImg = toSearchThumbnail(a.thumbnailBase64 || (a.thumbnailPath ? `/api/image?path=${encodeURIComponent(a.thumbnailPath)}` : null));
                    return (
                      <div
                        key={`search-audio-${a.id}`}
                        onClick={() => {
                          router.push(`/audio-story/${a.id}`);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-cyan-950/40 border border-cyan-500/20 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-cyan-950/60 flex-shrink-0 relative flex items-center justify-center">
                          {coverImg ? (
                            <img src={coverImg} alt={a.title} className="w-full h-full object-cover" />
                          ) : (
                            <Headphones size={16} className="text-cyan-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-cyan-600 to-blue-600 text-[8px] font-bold text-white uppercase">Audio</span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={a.title}>{a.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {a.trackCount || a.totalTracks || 0} Tracks • Audio Story
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {autocompleteMangaMatches.slice(0, 3).map((m) => {
                    const coverImg = toSearchThumbnail(m.thumbnailBase64 || m.coverUrl);
                    return (
                      <div
                        key={`search-manga-${m.id}`}
                        onClick={() => {
                          router.push(`/manga/${m.id}`);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-purple-950/40 border border-purple-500/20 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-purple-950/60 flex-shrink-0 relative flex items-center justify-center">
                          {coverImg ? (
                            <img src={coverImg} alt={m.title} className="w-full h-full object-cover" />
                          ) : (
                            <BookOpen size={16} className="text-purple-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-purple-600 text-[8px] font-bold text-white uppercase">Manga</span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={m.title}>{m.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {m.chapterCount || m.totalChapters || 0} Chapters • Local PDF
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {autocompleteMatches.slice(0, 4).map((anime) => {
                    const rawCover = anime.posterUrl || anime.coverUrl || (anime.thumbnailBase64 && (anime.thumbnailBase64.startsWith('http') || anime.thumbnailBase64.startsWith('data:')) ? anime.thumbnailBase64 : (anime.thumbnailPath ? `/api/image?path=${encodeURIComponent(anime.thumbnailPath || '')}` : null));
                    const coverImg = toSearchThumbnail(rawCover);
                    return (
                      <div
                        key={anime.id}
                        onClick={() => {
                          onSelectAnime(anime.id);
                          setSearch('');
                          setIsSearchOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-white/5 flex-shrink-0 relative">
                          {coverImg ? (
                            <CachedImage
                              src={coverImg}
                              alt={anime.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className={`w-full h-full bg-gradient-to-tr ${anime.coverGradient || 'from-violet-600 to-indigo-700'} flex items-center justify-center font-bold text-[8px] text-white/50`}>
                              {getInitials(anime.title)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#7c5cff] text-[8px] font-bold text-white uppercase">Anime</span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate" title={anime.title}>{anime.title}</h4>
                          <p className="text-[10px] text-gray-400 truncate">
                            {anime.totalSeasons ? `S${anime.totalSeasons} • ` : ''}
                            {anime.totalEpisodes ? (
                              anime.episodeCount && anime.episodeCount !== Number(anime.totalEpisodes)
                                ? `${anime.episodeCount}/${anime.totalEpisodes} Ep`
                                : `${anime.totalEpisodes} Episodes`
                            ) : `${anime.episodeCount} Episodes`} • {Math.round(anime.progressPercent || 0)}% completed
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desktop Unified Media Actions Trigger (Click Only Modal — shown only to approved users) */}
        {canShowMediaActions && (
        <div
          ref={actionModalRef}
          className="relative hidden sm:block"
        >
          <button
            type="button"
            onClick={() => setShowActionModal(prev => !prev)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold nav-liquid-glass text-white cursor-pointer ${showActionModal
              ? '!border-[#a78bfa]/70 shadow-[0_0_20px_rgba(124,92,255,0.35)]'
              : ''
              }`}
            title="Add Media & Stream"
          >
            <span>Add / Stream</span>
          </button>

          {/* Small Floating Modal on Hover/Click */}
          <AnimatePresence>
            {showActionModal && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="absolute top-full right-0 mt-2.5 w-72 max-h-[85vh] overflow-y-auto no-scrollbar bg-[#0d111b]/95 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 shadow-2xl shadow-black/80 z-50 space-y-1"
                onMouseEnter={() => {
                  if (actionModalTimerRef.current) clearTimeout(actionModalTimerRef.current);
                  setShowActionModal(true);
                }}
                onMouseLeave={() => {
                  actionModalTimerRef.current = setTimeout(() => {
                    setShowActionModal(false);
                  }, 220);
                }}
              >
                <div className="px-3 py-1.5 flex items-center justify-between border-b border-white/10 mb-1">
                  <span className="text-[10px] uppercase font-extrabold tracking-wider text-gray-400">Media Actions</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 font-bold">Fast Track</span>
                </div>

                {/* Connection Mode Toggle (Offline / Online) */}
                <button
                  type="button"
                  onClick={() => setManualOffline(!isManualOffline)}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition cursor-pointer mb-1.5 ${isOffline
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                  }`}
                  title={isOffline ? "Switch to Online Mode" : "Switch to Offline Mode"}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isOffline ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                      {isOffline ? <WifiOff size={16} /> : <Wifi size={16} />}
                    </div>
                    <div className="text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="text-white text-xs font-bold">Connection</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase ${isOffline ? 'bg-amber-500/30 text-amber-300' : 'bg-emerald-500/30 text-emerald-300'}`}>
                          {isOffline ? 'Offline' : 'Online'}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400">Switch {isOffline ? 'to Online' : 'to Offline'}</p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-extrabold px-2 py-1 rounded-lg ${isOffline ? 'bg-amber-500 text-black' : 'bg-emerald-500 text-black'}`}>
                    Switch
                  </span>
                </button>

                {/* 1. Add Anime */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (!isOffline && requireWrite('add an anime')) setShowAddModal(true);
                  }}
                  disabled={isOffline}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group ${isOffline
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-purple-950/40 border border-transparent hover:border-purple-500/30 cursor-pointer'
                    }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-[#7c5cff]/20 text-[#a855f7] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Film size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-purple-300 transition-colors">Add Anime</h4>
                      <span className="text-[9px] font-bold text-gray-400">Video</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track local anime folder</p>
                  </div>
                </button>

                {/* 2. Add Manga */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (!isOffline && requireWrite('add a manga')) setShowAddMangaModal(true);
                  }}
                  disabled={isOffline}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group ${isOffline
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-pink-950/40 border border-transparent hover:border-pink-500/30 cursor-pointer'
                    }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-pink-500/20 text-pink-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <BookOpen size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-pink-300 transition-colors">Add Manga</h4>
                      <span className="text-[9px] font-bold text-gray-400">PDF</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track manga & webtoon folder</p>
                  </div>
                </button>

                {/* 3. Add Audio */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (!isOffline && requireWrite('add an audio story')) setShowAddAudioStoryModal(true);
                  }}
                  disabled={isOffline}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group ${isOffline
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-cyan-950/40 border border-transparent hover:border-cyan-500/30 cursor-pointer'
                    }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Headphones size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">Add Audio Story</h4>
                      <span className="text-[9px] font-bold text-gray-400">Audio/Video</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track audio story folder</p>
                  </div>
                </button>

                {/* 4. Add Movie */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (!isOffline && requireWrite('add a movie')) setShowAddMovieModal(true);
                  }}
                  disabled={isOffline}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group ${isOffline
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-amber-950/40 border border-transparent hover:border-amber-500/30 cursor-pointer'
                    }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Film size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Add Movie</h4>
                      <span className="text-[9px] font-bold text-amber-400">TMDB</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track local movie with TMDB</p>
                  </div>
                </button>

                {/* 5. Add Web-series */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (!isOffline && requireWrite('add a web series')) setShowAddWebseriesModal(true);
                  }}
                  disabled={isOffline}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group ${isOffline
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-cyan-950/40 border border-transparent hover:border-cyan-500/30 cursor-pointer'
                    }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Tv size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">Add Web-series</h4>
                      <span className="text-[9px] font-bold text-cyan-400">TMDB</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track local web-series with TMDB</p>
                  </div>
                </button>

                {/* 6. Add to Watchlist */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (requireWrite('add to watchlist')) setShowAddWatchlistModal(true);
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-amber-950/40 border border-transparent hover:border-amber-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Bookmark size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Add Watchlist</h4>
                      <span className="text-[9px] font-bold text-amber-400">Save</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Track movies, series & anime</p>
                  </div>
                </button>

                {/* 7. Stream Link */}
                <Link
                  href="/stream"
                  onClick={() => setShowActionModal(false)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-emerald-950/40 border border-transparent hover:border-emerald-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Wifi size={16} className="text-cyan-300 animate-pulse" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">Local Stream</h4>
                      <span className="text-[9px] font-bold text-cyan-400 uppercase">Live</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Hotspot wireless stream page</p>
                  </div>
                </Link>

                {/* 8. Create Movie Group */}
                <Link
                  href="/create-group"
                  onClick={() => setShowActionModal(false)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-purple-950/40 border border-transparent hover:border-purple-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <FolderPlus size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-purple-300 transition-colors">Create Group</h4>
                      <span className="text-[9px] font-bold text-purple-400 uppercase">New</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Sequential movie collections</p>
                  </div>
                </Link>

                {/* 9. All Movie Groups */}
                <Link
                  href="/group"
                  onClick={() => setShowActionModal(false)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-amber-950/40 border border-transparent hover:border-amber-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Layers size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Movie Groups</h4>
                      <span className="text-[9px] font-bold text-amber-400 uppercase">View All</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Browse &amp; watch franchise sets</p>
                  </div>
                </Link>

                {/* 10. Release Calendar */}
                <Link
                  href="/release-calendar"
                  onClick={() => setShowActionModal(false)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-purple-950/40 border border-transparent hover:border-[#7c5cff]/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#7c5cff]/20 text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <CalendarDays size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-purple-300 transition-colors">Release Calendar</h4>
                      <span className="text-[9px] font-bold text-purple-400 uppercase">Explore</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Monthly movie &amp; anime drops</p>
                  </div>
                </Link>

                {/* 10b. Anime Image Search (trace.moe) */}
                <Link
                  href="/anime-image-search"
                  onClick={() => setShowActionModal(false)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-md transition text-left group hover:bg-white/[0.06] border border-transparent hover:border-white/15 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-sm bg-[#161925] border border-white/10 text-neutral-200 flex items-center justify-center shrink-0">
                    <ImageIcon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white transition-colors">Anime Image Search</h4>
                      <span className="text-[9px] font-semibold text-neutral-400">trace.moe</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Find anime title from screenshot</p>
                  </div>
                </Link>

                {/* 11. Achievements & Badges */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (onOpenAchievements) onOpenAchievements();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-amber-950/40 border border-transparent hover:border-amber-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-yellow-500/20 text-yellow-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Trophy size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-yellow-300 transition-colors">Achievements</h4>
                      <span className="text-[9px] font-bold text-yellow-400 uppercase">Ranks</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Milestones &amp; unlockable badges</p>
                  </div>
                </button>

                {/* 11. Keyboard Shortcuts */}
                <button
                  onClick={() => {
                    setShowActionModal(false);
                    if (onOpenShortcuts) onOpenShortcuts();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl transition text-left group hover:bg-purple-950/40 border border-transparent hover:border-purple-500/30 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Keyboard size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white group-hover:text-purple-300 transition-colors">Shortcuts</h4>
                      <span className="text-[9px] font-mono font-bold text-purple-300">Ctrl+H</span>
                    </div>
                    <p className="text-[10px] text-gray-400 truncate">Quick hotkeys cheatsheet</p>
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        )}

        {/* Account / Auth Trigger (matches nav-liquid-glass pill buttons) */}
        <div ref={accountMenuRef} className="relative hidden md:block shrink-0">
          {!authUser ? (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full nav-liquid-glass text-xs font-bold text-white whitespace-nowrap"
            >
              <User size={13} />
              <span>Sign In</span>
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full nav-liquid-glass text-xs font-bold text-white cursor-pointer whitespace-nowrap ${accountMenuOpen
                  ? '!border-[#a78bfa]/70 shadow-[0_0_20px_rgba(124,92,255,0.35)]'
                  : ''
                  }`}
                title={authUser.email || authUser.displayName}
              >
                <span className="w-5 h-5 rounded-full bg-[#7c5cff]/30 border border-[#a78bfa]/60 text-[#ddd6fe] text-[10px] font-bold flex items-center justify-center shrink-0">
                  {getInitials(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                </span>
                <span className="max-w-[96px] truncate hidden lg:inline">
                  {isAdmin ? 'Admin' : accessStatus === 'pending' ? 'Pending' : authUser.displayName || 'Account'}
                </span>
                <ChevronDown size={12} className="text-white/70" />
              </button>

              {accountMenuOpen && (
                <div className="absolute top-full right-0 mt-2 w-60 bg-[#0b1120] border border-white/15 rounded-[4px] shadow-2xl shadow-black/80 z-50 text-xs overflow-hidden">
                  <div className="px-3.5 py-3 border-b border-white/10">
                    <p className="font-semibold text-white truncate">
                      {authUser.displayName || 'Account'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {authUser.email}
                    </p>
                    <p className={`text-[10px] font-semibold uppercase tracking-wider mt-1.5 ${
                      isAdmin ? 'text-[#7c5cff]' : accessStatus === 'approved' ? 'text-emerald-400' : accessStatus === 'rejected' ? 'text-rose-400' : 'text-amber-400'
                    }`}>
                      {isOwner ? 'Primary Owner' : isAdmin ? 'Administrator' : getAccessStatusLabel(accessStatus)}
                    </p>
                  </div>

                  <div className="py-1 divide-y divide-white/[0.06]">
                    {isAdmin && (
                      <div className="py-1">
                        <Link
                          href="/admin"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-2 text-slate-200 hover:bg-white/[0.05] hover:text-white transition-colors"
                        >
                          <ShieldCheck size={14} className="text-[#7c5cff]" />
                          <span>Admin Panel</span>
                        </Link>
                        <Link
                          href="/admin/manage"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-2 text-slate-200 hover:bg-white/[0.05] hover:text-white transition-colors"
                        >
                          <SlidersHorizontal size={14} className="text-slate-400" />
                          <span>Manage Home</span>
                        </Link>
                        <Link
                          href="/admin/permissions"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-2 text-slate-200 hover:bg-white/[0.05] hover:text-white transition-colors"
                        >
                          <Lock size={14} className="text-slate-400" />
                          <span>Permissions</span>
                        </Link>
                        <Link
                          href="/admin/settings"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-2 text-slate-200 hover:bg-white/[0.05] hover:text-white transition-colors"
                        >
                          <Settings size={14} className="text-slate-400" />
                          <span>Settings</span>
                        </Link>
                      </div>
                    )}

                    <div className="py-1">
                      <Link
                        href="/pending"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2 px-3.5 py-2 text-slate-300 hover:bg-white/[0.05] hover:text-white transition-colors"
                      >
                        <User size={14} className="text-slate-400" />
                        <span>Account &amp; Access Status</span>
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          setAccountMenuOpen(false);
                          await signOutUser();
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
                      >
                        <LogOut size={14} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Mobile Search Button */}
        <button
          onClick={() => {
            setMobileSearchOpen(true);
            if (quickActionsOpen) setQuickActionsOpen(false);
            if (mobileMenuOpen) setMobileMenuOpen(false);
          }}
          className="w-8 h-8 flex items-center justify-center rounded-full nav-liquid-glass text-gray-200 hover:text-white cursor-pointer md:hidden active:scale-95 shrink-0"
          title="Search"
        >
          <Search size={15} />
        </button>

        {/* Quick Actions Dropdown Trigger for Mobile */}
        <button
          onClick={() => {
            setQuickActionsOpen(!quickActionsOpen);
            if (mobileMenuOpen) setMobileMenuOpen(false);
            if (mobileSearchOpen) setMobileSearchOpen(false);
          }}
          className={`w-8 h-8 flex items-center justify-center rounded-full nav-liquid-glass text-gray-200 hover:text-white cursor-pointer md:hidden relative active:scale-95 shrink-0 ${quickActionsOpen ? '!border-[#a78bfa]/70 text-white' : ''
            }`}
          title="Quick Actions"
        >
          {quickActionsOpen ? <X size={15} /> : <SlidersHorizontal size={15} />}
        </button>

        {/* Hamburger Menu Trigger */}
        <button
          onClick={() => {
            setMobileMenuOpen(!mobileMenuOpen);
            if (quickActionsOpen) setQuickActionsOpen(false);
            if (mobileSearchOpen) setMobileSearchOpen(false);
          }}
          className={`w-8 h-8 flex items-center justify-center rounded-full nav-liquid-glass text-gray-200 hover:text-white cursor-pointer active:scale-95 shrink-0 ${mobileMenuOpen ? '!border-[#a78bfa]/70 text-white' : ''}`}
          title="Menu"
        >
          {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>

      {/* Mobile Quick Actions Dropdown */}
      <AnimatePresence>
        {quickActionsOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            data-overlay-open="true"
            className="absolute top-14 sm:top-16 right-3 sm:right-4 z-50 w-56 bg-[#0c101b] rounded-2xl p-4 shadow-2xl border border-white/15 flex flex-col gap-2.5 md:hidden"
          >
            <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Quick Actions</span>

            {/* 1. Connection Toggle */}
            <button
              onClick={() => {
                setManualOffline(!isManualOffline);
                setQuickActionsOpen(false);
              }}
              className={`flex items-center justify-between w-full px-3 py-2 rounded-xl border text-[11px] font-bold uppercase tracking-wider transition ${isOffline
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20'
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                }`}
            >
              <span className="flex items-center gap-1.5">
                {isOffline ? <WifiOff size={14} /> : <Wifi size={14} />}
                {isOffline ? 'Offline' : 'Online'}
              </span>
              <span className="text-[9px] opacity-60">Toggle</span>
            </button>

            {canShowMediaActions && (
              <>
                {/* 2. Add Anime for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add an anime')) setShowAddModal(true);
                  }}
                  disabled={isOffline}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${isOffline
                    ? 'opacity-40 cursor-not-allowed bg-white/5 text-gray-400'
                    : 'bg-purple-600/20 text-purple-300 hover:text-white border border-purple-500/30 cursor-pointer'
                    }`}
                >
                  <Plus size={14} />
                  <span>Add Anime</span>
                </button>

                {/* 3. Add Manga for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add a manga')) setShowAddMangaModal(true);
                  }}
                  disabled={isOffline}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${isOffline
                    ? 'opacity-40 cursor-not-allowed bg-white/5 text-gray-400'
                    : 'bg-pink-600/20 text-pink-300 hover:text-white border border-pink-500/30 cursor-pointer'
                    }`}
                >
                  <BookOpen size={14} />
                  <span>Add Manga</span>
                </button>

                {/* 4. Add Audio Stories for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add an audio story')) setShowAddAudioStoryModal(true);
                  }}
                  disabled={isOffline}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${isOffline
                    ? 'opacity-40 cursor-not-allowed bg-white/5 text-gray-400'
                    : 'bg-cyan-600/20 text-cyan-300 hover:text-white border border-cyan-500/30 cursor-pointer'
                    }`}
                >
                  <Headphones size={14} />
                  <span>Add Audio</span>
                </button>

                {/* 5. Add Movie for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add a movie')) setShowAddMovieModal(true);
                  }}
                  disabled={isOffline}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${isOffline
                    ? 'opacity-40 cursor-not-allowed bg-white/5 text-gray-400'
                    : 'bg-amber-600/20 text-amber-300 hover:text-white border border-amber-500/30 cursor-pointer'
                    }`}
                >
                  <Film size={14} />
                  <span>Add Movie</span>
                </button>

                {/* Add Web-series for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add a web series')) setShowAddWebseriesModal(true);
                  }}
                  disabled={isOffline}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${isOffline
                    ? 'opacity-40 cursor-not-allowed bg-white/5 text-gray-400'
                    : 'bg-cyan-600/20 text-cyan-300 hover:text-white border border-cyan-500/30 cursor-pointer'
                    }`}
                >
                  <Tv size={14} />
                  <span>Add Web-series</span>
                </button>

                {/* Add Watchlist for Mobile */}
                <button
                  onClick={() => {
                    setQuickActionsOpen(false);
                    if (requireWrite('add to watchlist')) setShowAddWatchlistModal(true);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition bg-amber-600/20 text-amber-300 hover:text-white border border-amber-500/30 cursor-pointer"
                >
                  <Bookmark size={14} />
                  <span>Add Watchlist</span>
                </button>
              </>
            )}

            {/* 6. Stream Page Link */}
            <Link
              href="/stream"
              onClick={() => setQuickActionsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600/80 to-indigo-600/80 hover:from-purple-600 hover:to-indigo-600 text-white border border-purple-500/30 transition shadow-md cursor-pointer"
            >
              <Wifi size={14} className="text-cyan-300 animate-pulse" />
              <span>Local Stream</span>
            </Link>

            {/* Release Calendar for Mobile */}
            <Link
              href="/release-calendar"
              onClick={() => setQuickActionsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#7c5cff]/15 hover:bg-[#7c5cff]/25 text-purple-200 border border-[#7c5cff]/35 transition cursor-pointer text-xs font-bold"
            >
              <CalendarDays size={14} />
              <span>Release Calendar</span>
            </Link>

            {/* Anime Image Search (trace.moe) for Mobile */}
            <Link
              href="/anime-image-search"
              onClick={() => setQuickActionsOpen(false)}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#141720] hover:bg-[#1b1f2b] text-neutral-100 border border-white/15 transition cursor-pointer text-xs font-bold"
            >
              <span className="flex items-center gap-2">
                <ImageIcon size={14} />
                <span>Anime Image Search</span>
              </span>
              <span className="text-[9px] font-medium text-neutral-400">trace.moe</span>
            </Link>

            {/* Achievements & Badges for Mobile */}
            <button
              onClick={() => {
                if (onOpenAchievements) onOpenAchievements();
                setQuickActionsOpen(false);
              }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 transition cursor-pointer text-xs font-bold"
            >
              <Trophy size={14} />
              <span>Achievements &amp; Badges</span>
            </button>

            {/* 7. Settings Trigger */}
            <button
              onClick={() => {
                setShowSettings(true);
                setQuickActionsOpen(false);
              }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition cursor-pointer text-xs font-bold"
            >
              <Settings size={14} />
              <span>Settings</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export default memo(DashboardNavbar);
