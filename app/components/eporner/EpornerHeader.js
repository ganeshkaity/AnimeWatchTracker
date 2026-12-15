"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  History,
  Home,
  Compass,
  ArrowLeft,
  X,
  Menu,
  Grid,
  Users,
  ChevronDown,
  ChevronRight,
  Bookmark,
  Trash2,
} from 'lucide-react';
import {
  EPORNER_TYPES,
  fetchEporner,
  getCachedFeed,
  getEpornerTypePref,
  setCachedFeed,
  setEpornerTypePref,
} from '../../lib/eporner/epornerStore';
import {
  clearAllRecentSearches,
  getRecentSearchesLocal,
  loadRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
  startPeriodicEpornerSync,
} from '../../lib/eporner/epornerDbSync';
import { EpornerTypeIcon } from './EpornerTypeIcons';

const FALLBACK_CATEGORIES = [
  { name: 'Indian', slug: 'indian' },
  { name: 'Homemade', slug: 'homemade' },
  { name: 'Amateur', slug: 'amateur' },
  { name: 'Asian', slug: 'asian' },
  { name: 'MILF', slug: 'milf' },
  { name: 'Teen (18+)', slug: 'teen' },
  { name: 'Lesbian', slug: 'lesbian' },
  { name: 'Massage', slug: 'massage' },
  { name: 'Anal', slug: 'anal' },
  { name: 'Blowjob', slug: 'blowjob' },
  { name: 'Hardcore', slug: 'hardcore' },
  { name: '4K Ultra HD', slug: '4k' },
  { name: 'Blonde', slug: 'blonde' },
  { name: 'Brunette', slug: 'brunette' },
  { name: 'Big Tits', slug: 'big-tits' },
  { name: 'POV', slug: 'pov' },
  { name: 'Latina', slug: 'latina' },
  { name: 'Ebony', slug: 'ebony' },
  { name: 'Redhead', slug: 'redhead' },
  { name: 'Threesome', slug: 'threesome' },
  { name: 'Creampie', slug: 'creampie' },
  { name: 'Public', slug: 'public' },
  { name: 'Reality', slug: 'reality' },
  { name: 'Solo', slug: 'solo' },
];

const EXPLORE_PRESETS = [
  { label: 'Most Popular', href: '/eporner-search?order=most-popular&page=1' },
  { label: 'Top Rated', href: '/eporner-search?order=top-rated&page=1' },
  { label: 'Latest Uploads', href: '/eporner-search?order=latest&page=1' },
  { label: 'Top Weekly', href: '/eporner-search?order=top-weekly&page=1' },
  { label: 'Top Monthly', href: '/eporner-search?order=top-monthly&page=1' },
  { label: 'Longest Videos', href: '/eporner-search?order=longest&page=1' },
];

function parseCategoryNames(raw) {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.categories) ? raw.categories : [];
  const mapped = arr
    .map((c) => {
      if (typeof c === 'string') return { name: c, slug: c.toLowerCase().replace(/\s+/g, '-') };
      const name = String(c?.name || c?.title || c?.slug || '').trim();
      const slug = String(c?.slug || c?.id || name.toLowerCase().replace(/\s+/g, '-')).trim();
      return name ? { name, slug } : null;
    })
    .filter(Boolean);
  return mapped.length > 0 ? mapped : FALLBACK_CATEGORIES;
}

function parsePornstarNames(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.pornstars)
      ? raw.pornstars
      : Array.isArray(raw?.stars)
        ? raw.stars
        : Array.isArray(raw?.performers)
          ? raw.performers
          : [];
  return arr
    .map((p) => (typeof p === 'string' ? p : String(p?.name || p?.title || p?.star || p?.pornstar || '').trim()))
    .filter(Boolean);
}

export default function EpornerHeader({ initialSearch = '' }) {
  const router = useRouter();
  const pathname = usePathname() || '/gs-eporner';
  const headerRef = useRef(null);

  const [query, setQuery] = useState(initialSearch);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileHomeSearchOpen, setMobileHomeSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contentType, setContentType] = useState('straight');
  const [desktopTypeOpen, setDesktopTypeOpen] = useState(false);

  const [desktopMenu, setDesktopMenu] = useState(null); // 'categories' | 'pornstars' | null
  const [mobileExpanded, setMobileExpanded] = useState(null); // 'explore' | 'categories' | 'pornstars' | null

  const [categoryList, setCategoryList] = useState(FALLBACK_CATEGORIES);
  const [pornstarList, setPornstarList] = useState([]);
  const [loadingStars, setLoadingStars] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearchesLocal());

  const isHome = pathname === '/gs-eporner';
  const isExplore = pathname.startsWith('/eporner-search');
  const isCategories = pathname.startsWith('/eporner-category');
  const isPornstars = pathname.startsWith('/pornstars');
  const isSaved = pathname.startsWith('/saved');
  const isHistory = pathname.startsWith('/history');

  useEffect(() => {
    setQuery(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    setDrawerOpen(false);
    setDesktopMenu(null);
    setDesktopTypeOpen(false);
    setSearchFocused(false);
    setMobileHomeSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    setContentType(getEpornerTypePref());
    const onTypeSync = (e) => setContentType(e?.detail || getEpornerTypePref());
    window.addEventListener('gs_eporner_type_changed', onTypeSync);

    void loadRecentSearches().then((list) => setRecentSearches(list));
    const onSearchesSync = () => setRecentSearches(getRecentSearchesLocal());
    window.addEventListener('gs_eporner_searches_updated', onSearchesSync);

    const stopSync = startPeriodicEpornerSync();

    return () => {
      window.removeEventListener('gs_eporner_type_changed', onTypeSync);
      window.removeEventListener('gs_eporner_searches_updated', onSearchesSync);
      stopSync();
    };
  }, []);

  useEffect(() => {
    if (!desktopMenu && !desktopTypeOpen && !searchFocused) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDesktopMenu(null);
        setDesktopTypeOpen(false);
        setSearchFocused(false);
      }
    };
    const onMouseDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setDesktopMenu(null);
        setDesktopTypeOpen(false);
        setSearchFocused(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [desktopMenu, desktopTypeOpen, searchFocused]);

  const ensureCategoriesLoaded = async () => {
    const cached = getCachedFeed('gs_eporner_nav_categories_v1');
    if (Array.isArray(cached) && cached.length > 0) {
      setCategoryList(cached);
      return;
    }
    try {
      const raw = await fetchEporner('/categories/', {});
      const list = parseCategoryNames(raw);
      setCachedFeed('gs_eporner_nav_categories_v1', list);
      setCategoryList(list);
    } catch {}
  };

  const ensurePornstarsLoaded = async () => {
    if (pornstarList.length > 0) return;
    const cached = getCachedFeed('gs_eporner_nav_pornstars_v1');
    if (Array.isArray(cached) && cached.length > 0) {
      setPornstarList(cached);
      return;
    }
    setLoadingStars(true);
    try {
      const raw = await fetchEporner('/pornstars/', { page: 1 });
      const list = parsePornstarNames(raw);
      if (list.length > 0) {
        setCachedFeed('gs_eporner_nav_pornstars_v1', list);
        setPornstarList(list);
      }
    } catch {
    } finally {
      setLoadingStars(false);
    }
  };

  const toggleDesktopMenu = (menuName) => {
    setDesktopTypeOpen(false);
    setDesktopMenu((prev) => {
      const next = prev === menuName ? null : menuName;
      if (next === 'categories') ensureCategoriesLoaded();
      if (next === 'pornstars') ensurePornstarsLoaded();
      return next;
    });
  };

  const toggleMobileSection = (secName) => {
    setMobileExpanded((prev) => {
      const next = prev === secName ? null : secName;
      if (next === 'categories') ensureCategoriesLoaded();
      if (next === 'pornstars') ensurePornstarsLoaded();
      return next;
    });
  };

  const handleSelectType = (typeId) => {
    const next = setEpornerTypePref(typeId);
    setContentType(next);
    setDesktopTypeOpen(false);
  };

  const executeSearch = (text) => {
    const clean = String(text ?? query).trim();
    setSearchFocused(false);
    setMobileHomeSearchOpen(false);
    if (!clean) {
      router.push('/eporner-search');
      return;
    }
    void recordRecentSearch(clean);
    router.push(`/eporner-search?search=${encodeURIComponent(clean)}&page=1`);
  };

  const filteredRecentSearches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recentSearches.slice(0, 10);
    return recentSearches.filter((item) => item.query.toLowerCase().includes(q)).slice(0, 10);
  }, [recentSearches, query]);

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/gs-eporner');
    }
  };

  const renderSearchBar = ({ fullWidthMobile = false, autoFocus = false } = {}) => (
    <div className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch();
        }}
        className="relative flex items-center"
      >
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300 pointer-events-none"
        />
        <input
          type="text"
          autoFocus={autoFocus}
          value={query}
          onFocus={() => setSearchFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchFocused(true);
          }}
          placeholder="Search videos, tags, pornstars..."
          className="w-full pl-9 pr-16 py-1.5 rounded-sm bg-white/[0.07] hover:bg-white/[0.1] focus:bg-black/45 border border-white/15 focus:border-red-500/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] text-xs sm:text-sm text-white placeholder-neutral-400 focus:outline-none transition-colors"
        />

        {fullWidthMobile ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSearchFocused(false);
              setMobileHomeSearchOpen(false);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-300 hover:text-white cursor-pointer"
            aria-label="Close Search"
            title="Close Search"
          >
            <X size={16} />
          </button>
        ) : (
          <>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-11 top-1/2 -translate-y-1/2 p-1 text-neutral-300 hover:text-white cursor-pointer"
                title="Clear"
              >
                <X size={13} />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1 top-1 bottom-1 px-2.5 rounded-sm bg-red-600/90 hover:bg-red-500 text-[11px] font-bold text-white transition-colors cursor-pointer"
            >
              Go
            </button>
          </>
        )}
      </form>

      {/* Recent Searches Recommendation Modal/Dropdown (Liquid Glass, No Container Box, No Pills) */}
      {searchFocused && filteredRecentSearches.length > 0 && (
        <div
          className="absolute top-full left-0 right-0 mt-1.5 z-50 backdrop-blur-2xl backdrop-saturate-150 border border-white/15 rounded-sm shadow-[0_20px_50px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 45%, rgba(10,11,14,0.9) 100%), rgba(10,11,14,0.82)',
          }}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Recent Searches
            </span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                void clearAllRecentSearches();
              }}
              className="text-[10px] font-semibold text-neutral-400 hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={11} />
              <span>Clear</span>
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.07]">
            {filteredRecentSearches.map((item) => (
              <div
                key={item.queryKey}
                className="flex items-center justify-between gap-2 hover:bg-white/[0.07] transition-colors"
              >
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setQuery(item.query);
                    executeSearch(item.query);
                  }}
                  className="flex-1 flex items-center gap-2.5 px-3 py-2 text-left text-xs text-neutral-200 hover:text-white min-w-0 cursor-pointer"
                >
                  <History size={13} className="text-neutral-400 shrink-0" />
                  <span className="truncate">{item.query}</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void removeRecentSearch(item.queryKey);
                  }}
                  className="px-2.5 py-2 text-neutral-500 hover:text-red-400 cursor-pointer shrink-0"
                  title="Remove search"
                  aria-label={`Remove ${item.query}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const activeTypeObj = EPORNER_TYPES.find((t) => t.id === contentType) || EPORNER_TYPES[0];

  return (
    <div ref={headerRef} className="sticky top-0 z-40 w-full">
      <header
        className="relative w-full backdrop-blur-2xl backdrop-saturate-150 border-b border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)]"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 45%, rgba(10,11,14,0.78) 100%), rgba(10,11,14,0.58)',
        }}
      >
        {/* MOBILE HOME NAVBAR ONLY: Search icon (left), The পাnu Hub logo (center), Hamburger (right); Search opens full-width with right close X */}
        {isHome && (
          <div className="lg:hidden px-3 h-14 flex items-center justify-between gap-2 relative">
            {mobileHomeSearchOpen ? (
              <div className="w-full">{renderSearchBar({ fullWidthMobile: true, autoFocus: true })}</div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMobileHomeSearchOpen(true)}
                  className="p-2 rounded-sm bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-neutral-100 hover:text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Open Search"
                  title="Search"
                >
                  <Search size={16} />
                </button>

                <Link
                  href="/gs-eporner"
                  className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 shrink-0"
                >
                  <span className="w-6 h-6 bg-red-600 rounded-sm inline-flex items-center justify-center text-xs font-black text-white leading-none shrink-0">
                    পা
                  </span>
                  <span className="text-sm font-black tracking-tight text-white whitespace-nowrap">
                    The <span className="text-red-500">পাnu</span> Hub
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="p-2 rounded-sm bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-neutral-100 hover:text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Open Navigation Menu"
                  title="Menu"
                >
                  <Menu size={16} />
                </button>
              </>
            )}
          </div>
        )}

        {/* DESKTOP NAVBAR (all pages) + MOBILE NON-HOME NAVBAR */}
        <div
          className={`${
            isHome ? 'hidden lg:flex' : 'flex'
          } max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-14 items-center justify-between gap-2 sm:gap-4`}
        >
          {/* Left: Home Brand (only on /gs-eporner) or Back Button + Desktop Nav */}
          <div className="flex items-center gap-5 shrink-0">
            {isHome ? (
              <Link href="/gs-eporner" className="flex items-center gap-2 shrink-0">
                <span className="w-6 h-6 bg-red-600 rounded-sm inline-flex items-center justify-center text-xs font-black text-white leading-none shrink-0">
                  পা
                </span>
                <span className="text-sm sm:text-base font-black tracking-tight text-white whitespace-nowrap">
                  The <span className="text-red-500">পাnu</span> Hub
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleBack}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-sm bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                title="Go Back"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            )}

            <nav aria-label="Eporner Navigation" className="hidden lg:flex items-center gap-5 h-14">
              <Link
                href="/gs-eporner"
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  isHome ? 'border-red-500 text-white' : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <Home size={14} />
                <span>Home</span>
              </Link>

              <Link
                href="/eporner-search"
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  isExplore ? 'border-red-500 text-white' : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <Compass size={14} />
                <span>Explore</span>
              </Link>

              <button
                type="button"
                onClick={() => toggleDesktopMenu('categories')}
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isCategories || desktopMenu === 'categories'
                    ? 'border-red-500 text-white'
                    : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <Grid size={14} />
                <span>Categories</span>
                <ChevronDown
                  size={12}
                  className={`transition-transform duration-150 ${desktopMenu === 'categories' ? 'rotate-180' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() => toggleDesktopMenu('pornstars')}
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isPornstars || desktopMenu === 'pornstars'
                    ? 'border-red-500 text-white'
                    : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <Users size={14} />
                <span>Pornstars</span>
                <ChevronDown
                  size={12}
                  className={`transition-transform duration-150 ${desktopMenu === 'pornstars' ? 'rotate-180' : ''}`}
                />
              </button>

              <Link
                href="/saved"
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  isSaved ? 'border-red-500 text-white' : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <Bookmark size={14} />
                <span>Saved</span>
              </Link>

              <Link
                href="/history"
                className={`h-full flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  isHistory ? 'border-red-500 text-white' : 'border-transparent text-neutral-300 hover:text-white'
                }`}
              >
                <History size={14} />
                <span>History</span>
              </Link>
            </nav>
          </div>

          {/* Center: Search Form */}
          <div className="flex-1 max-w-lg min-w-0">{renderSearchBar()}</div>

          {/* Right: Desktop Type SVG Selector + Mobile Hamburger (No Dashboard Button in Top Navbar) */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <div className="hidden lg:block relative">
              <button
                type="button"
                onClick={() => {
                  setDesktopMenu(null);
                  setDesktopTypeOpen((o) => !o);
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-sm bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-xs font-semibold text-white transition-colors cursor-pointer"
                title="Content Preference"
              >
                <EpornerTypeIcon typeId={activeTypeObj.id} size={14} className="text-red-400" />
                <span>{activeTypeObj.label}</span>
                <ChevronDown size={12} className={`transition-transform ${desktopTypeOpen ? 'rotate-180' : ''}`} />
              </button>

              {desktopTypeOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-44 z-50 backdrop-blur-2xl backdrop-saturate-150 border border-white/15 rounded-sm shadow-[0_16px_40px_rgba(0,0,0,0.75)] divide-y divide-white/[0.07]"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 45%, rgba(10,11,14,0.92) 100%), rgba(10,11,14,0.85)',
                  }}
                >
                  {EPORNER_TYPES.map((t) => {
                    const active = contentType === t.id;
                    return (
                      <button
                        key={`desk-type-${t.id}`}
                        type="button"
                        onClick={() => handleSelectType(t.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                          active ? 'bg-red-600/20 text-white' : 'text-neutral-300 hover:bg-white/[0.08] hover:text-white'
                        }`}
                      >
                        <EpornerTypeIcon
                          typeId={t.id}
                          size={14}
                          className={active ? 'text-red-400' : 'text-neutral-400'}
                        />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-sm bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] text-neutral-100 hover:text-white transition-colors cursor-pointer"
              aria-label="Open Navigation Menu"
              title="Menu"
            >
              <Menu size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Liquid-Glass Floating Section Below Navbar */}
      {desktopMenu && (
        <div
          className="hidden lg:block absolute left-0 right-0 top-14 z-50 backdrop-blur-2xl backdrop-saturate-150 border-b border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.14)]"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 45%, rgba(10,11,14,0.88) 100%), rgba(10,11,14,0.78)',
          }}
        >
          <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                {desktopMenu === 'categories' ? 'Browse Categories' : 'Top Pornstars'}
              </span>
              <div className="flex items-center gap-4">
                <Link
                  href={desktopMenu === 'categories' ? '/eporner-category' : '/pornstars'}
                  onClick={() => setDesktopMenu(null)}
                  className="text-xs font-bold text-red-400 hover:text-red-300 transition-colors"
                >
                  {desktopMenu === 'categories' ? 'View All Categories →' : 'View All Pornstars →'}
                </Link>
                <button
                  type="button"
                  onClick={() => setDesktopMenu(null)}
                  className="p-1 rounded-sm text-neutral-400 hover:text-white cursor-pointer"
                  aria-label="Close dropdown"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {desktopMenu === 'categories' ? (
              <div className="grid grid-cols-4 xl:grid-cols-6 gap-2 max-h-72 overflow-y-auto pr-1">
                {categoryList.slice(0, 36).map((cat) => (
                  <Link
                    key={`drop-cat-${cat.slug}`}
                    href={`/eporner-search?tag=${encodeURIComponent(cat.slug)}&page=1`}
                    onClick={() => setDesktopMenu(null)}
                    className="px-3 py-1.5 rounded-sm bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 hover:border-red-500/50 text-xs text-neutral-200 hover:text-white truncate capitalize transition-colors"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            ) : loadingStars ? (
              <div className="grid grid-cols-4 xl:grid-cols-6 gap-2">
                {Array.from({ length: 18 }).map((_, i) => (
                  <div key={i} className="h-8 rounded-sm bg-white/10 animate-pulse" />
                ))}
              </div>
            ) : pornstarList.length === 0 ? (
              <p className="text-xs text-neutral-400 py-2">
                Unable to load performer list right now.{' '}
                <Link href="/pornstars" onClick={() => setDesktopMenu(null)} className="text-red-400 underline">
                  Open Pornstars page
                </Link>
              </p>
            ) : (
              <div className="grid grid-cols-4 xl:grid-cols-6 gap-2 max-h-72 overflow-y-auto pr-1">
                {pornstarList.slice(0, 36).map((name) => (
                  <Link
                    key={`drop-star-${name}`}
                    href={`/eporner-search?pornstar=${encodeURIComponent(name)}&page=1`}
                    onClick={() => setDesktopMenu(null)}
                    className="px-3 py-1.5 rounded-sm bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 hover:border-red-500/50 text-xs text-neutral-200 hover:text-white truncate transition-colors"
                  >
                    {name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile / Tablet Hamburger Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setDrawerOpen(false)} />
          <aside className="relative ml-auto w-80 max-w-[88vw] h-full bg-[#0a0b0e] border-l border-white/10 flex flex-col justify-between p-4 z-10 overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 bg-red-600 rounded-sm inline-flex items-center justify-center text-xs font-black text-white leading-none shrink-0">
                    পা
                  </span>
                  <span className="text-sm font-black tracking-tight text-white">
                    The <span className="text-red-500">পাnu</span> Hub
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-sm bg-[#14161d] border border-white/10 text-neutral-300 hover:text-white cursor-pointer"
                  aria-label="Close Menu"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Content Type Preference with SVG Icons (Saved in localStorage, Default: Straight) */}
              <div className="space-y-2 border-b border-white/10 pb-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                  Content Preference
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {EPORNER_TYPES.map((t) => {
                    const active = contentType === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectType(t.id)}
                        className={`px-3 py-2 rounded-sm border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'bg-[#14161d] hover:bg-[#1d202b] border-white/10 text-neutral-300 hover:text-white'
                        }`}
                      >
                        <EpornerTypeIcon
                          typeId={t.id}
                          size={14}
                          className={active ? 'text-white' : 'text-neutral-400'}
                        />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Navigation & Expandable Lists */}
              <nav className="flex flex-col gap-1">
                <Link
                  href="/gs-eporner"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors ${
                    isHome
                      ? 'bg-red-600/15 border-red-500/50 text-white'
                      : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                  }`}
                >
                  <Home size={15} className={isHome ? 'text-red-400' : 'text-neutral-400'} />
                  <span>Home</span>
                </Link>

                {/* Expandable Explore List */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleMobileSection('explore')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors cursor-pointer ${
                      isExplore || mobileExpanded === 'explore'
                        ? 'bg-[#14161d] border-white/15 text-white'
                        : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Compass size={15} className="text-neutral-400" />
                      <span>Explore</span>
                    </span>
                    <ChevronRight
                      size={14}
                      className={`text-neutral-400 transition-transform ${
                        mobileExpanded === 'explore' ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {mobileExpanded === 'explore' && (
                    <div className="pl-4 pr-1 py-1.5 space-y-1 border-l border-white/10 ml-4">
                      {EXPLORE_PRESETS.map((p) => (
                        <Link
                          key={p.href}
                          href={p.href}
                          onClick={() => setDrawerOpen(false)}
                          className="block px-2.5 py-1.5 rounded-sm text-xs text-neutral-300 hover:text-white hover:bg-[#14161d]"
                        >
                          {p.label}
                        </Link>
                      ))}
                      <Link
                        href="/eporner-search"
                        onClick={() => setDrawerOpen(false)}
                        className="block px-2.5 py-1.5 rounded-sm text-xs font-bold text-red-400 hover:text-red-300"
                      >
                        View All Explore →
                      </Link>
                    </div>
                  )}
                </div>

                {/* Expandable Categories List */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleMobileSection('categories')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors cursor-pointer ${
                      isCategories || mobileExpanded === 'categories'
                        ? 'bg-[#14161d] border-white/15 text-white'
                        : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Grid size={15} className="text-neutral-400" />
                      <span>Categories</span>
                    </span>
                    <ChevronRight
                      size={14}
                      className={`text-neutral-400 transition-transform ${
                        mobileExpanded === 'categories' ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {mobileExpanded === 'categories' && (
                    <div className="pl-4 pr-1 py-1.5 space-y-1 border-l border-white/10 ml-4 max-h-56 overflow-y-auto">
                      {categoryList.slice(0, 20).map((cat) => (
                        <Link
                          key={`mob-cat-${cat.slug}`}
                          href={`/eporner-search?tag=${encodeURIComponent(cat.slug)}&page=1`}
                          onClick={() => setDrawerOpen(false)}
                          className="block px-2.5 py-1.5 rounded-sm text-xs text-neutral-300 hover:text-white hover:bg-[#14161d] capitalize"
                        >
                          {cat.name}
                        </Link>
                      ))}
                      <Link
                        href="/eporner-category"
                        onClick={() => setDrawerOpen(false)}
                        className="block px-2.5 py-1.5 rounded-sm text-xs font-bold text-red-400 hover:text-red-300"
                      >
                        View All Categories →
                      </Link>
                    </div>
                  )}
                </div>

                {/* Expandable Pornstars List */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleMobileSection('pornstars')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors cursor-pointer ${
                      isPornstars || mobileExpanded === 'pornstars'
                        ? 'bg-[#14161d] border-white/15 text-white'
                        : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Users size={15} className="text-neutral-400" />
                      <span>Pornstars</span>
                    </span>
                    <ChevronRight
                      size={14}
                      className={`text-neutral-400 transition-transform ${
                        mobileExpanded === 'pornstars' ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {mobileExpanded === 'pornstars' && (
                    <div className="pl-4 pr-1 py-1.5 space-y-1 border-l border-white/10 ml-4 max-h-56 overflow-y-auto">
                      {loadingStars ? (
                        <p className="px-2.5 py-1.5 text-xs text-neutral-400">Loading performers...</p>
                      ) : pornstarList.length === 0 ? (
                        <p className="px-2.5 py-1.5 text-xs text-neutral-400">List unavailable right now.</p>
                      ) : (
                        pornstarList.slice(0, 20).map((name) => (
                          <Link
                            key={`mob-star-${name}`}
                            href={`/eporner-search?pornstar=${encodeURIComponent(name)}&page=1`}
                            onClick={() => setDrawerOpen(false)}
                            className="block px-2.5 py-1.5 rounded-sm text-xs text-neutral-300 hover:text-white hover:bg-[#14161d]"
                          >
                            {name}
                          </Link>
                        ))
                      )}
                      <Link
                        href="/pornstars"
                        onClick={() => setDrawerOpen(false)}
                        className="block px-2.5 py-1.5 rounded-sm text-xs font-bold text-red-400 hover:text-red-300"
                      >
                        View All Pornstars →
                      </Link>
                    </div>
                  )}
                </div>

                <Link
                  href="/saved"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors ${
                    isSaved
                      ? 'bg-red-600/15 border-red-500/50 text-white'
                      : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                  }`}
                >
                  <Bookmark size={15} className={isSaved ? 'text-red-400' : 'text-neutral-400'} />
                  <span>Saved Videos</span>
                </Link>

                <Link
                  href="/history"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-sm border text-xs font-semibold transition-colors ${
                    isHistory
                      ? 'bg-red-600/15 border-red-500/50 text-white'
                      : 'bg-transparent border-transparent text-neutral-300 hover:bg-[#14161d] hover:text-white'
                  }`}
                >
                  <History size={15} className={isHistory ? 'text-red-400' : 'text-neutral-400'} />
                  <span>Watch History</span>
                </Link>
              </nav>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
