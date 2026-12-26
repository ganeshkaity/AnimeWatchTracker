"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { collection, query, onSnapshot, writeBatch, doc, deleteDoc, updateDoc, setDoc, getDocs, getDoc, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { parseEpisode, sortEpisodes, NAMING_PATTERNS, processScannedFiles } from '../utils/parser';
import {
  getLocalAnimes, setLocalAnimes, upsertLocalAnime, deleteLocalAnime,
  getLocalEpisodes, setLocalEpisodes,
  getLocalMangas, setLocalMangas, upsertLocalManga, deleteLocalManga,
  getLocalChapters, setLocalChapters,
  getLocalAudioStories, setLocalAudioStories, upsertLocalAudioStory, deleteLocalAudioStory,
  getLocalAudioTracks, setLocalAudioTracks,
  getLocalMovies, setLocalMovies, upsertLocalMovie, deleteLocalMovie,
  getLocalWebseries, setLocalWebseries, upsertLocalWebseries, deleteLocalWebseries, getLocalWebseriesEpisodes, setLocalWebseriesEpisodes,
  getLocalWatchlist, setLocalWatchlist, upsertLocalWatchlist, deleteLocalWatchlist,
  addToDirtyQueue, getUserId, getVaultIdSet, isVaultReady
} from '../utils/localStore';
import {
  Plus, Search, Settings, FolderOpen, Loader2, Play,
  Trash2, SlidersHorizontal, FileVideo, CheckCircle2, ImagePlus,
  StickyNote, Download, Wifi, WifiOff, RefreshCw, ChevronLeft, ChevronRight, ChevronDown,
  Star, Flame, TrendingUp, Clock, Sparkles, Film, Bookmark, Bell, Menu, X,
  Tv, Eye, ShieldCheck, Heart, User, Filter, Compass, Calendar, AlertTriangle,
  Youtube, Video, CheckSquare, Square, ExternalLink, Globe, Trophy, Award,
  BookOpen, HardDrive, Headphones, Music, Disc, Edit3, Check, Image as ImageIcon,
  MoreVertical
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
const AnimeCoverSearch = dynamic(() => import('../components/AnimeCoverSearch'), { ssr: false });
const MangaCoverSearch = dynamic(() => import('../components/MangaCoverSearch'), { ssr: false });
const AddMovieModal = dynamic(() => import('../components/AddMovieModal'), { ssr: false });
const EditMovieModal = dynamic(() => import('../components/EditMovieModal'), { ssr: false });
const AddWebseriesModal = dynamic(() => import('../components/AddWebseriesModal'), { ssr: false });
const EditWebseriesModal = dynamic(() => import('../components/EditWebseriesModal'), { ssr: false });
const AddWatchlistModal = dynamic(() => import('../components/AddWatchlistModal'), { ssr: false });
const EditWatchlistModal = dynamic(() => import('../components/EditWatchlistModal'), { ssr: false });
const TransferWatchlistModal = dynamic(() => import('../components/TransferWatchlistModal'), { ssr: false });
const MediaPreviewModal = dynamic(() => import('../components/MediaPreviewModal'), { ssr: false });
import CachedImage from '../utils/imageCache';
import { toFanartPreview, toFanartBigPreview, toFanartFull } from '../lib/fanartUtils';
import { getEffectiveRating } from '../utils/ratingUtils';

import {
  GRADIENTS,
  YoutubeLogo,
  slugify,
  getInitials,
  getDeterministicRating,
  getAnimeProgressPercent,
  resolveHeroImg,
  getAnimeFolderCover,
  getMangaFolderCover,
  GENRES_LIST,
  getHeroSlides,
  isPlaceholderHeroDescription,
} from '../components/dashboard/utils/dashboardHelpers';

// Re-export getAnimeProgressPercent for external compatibility
export { getAnimeProgressPercent } from '../components/dashboard/utils/dashboardHelpers';

// Extracted Layout Components
import DashboardNavbar from '../components/dashboard/layout/DashboardNavbar';
import DashboardMobileMenu from '../components/dashboard/layout/DashboardMobileMenu';
import DashboardHero from '../components/dashboard/layout/DashboardHero';
import MediaCategoriesBar from '../components/dashboard/layout/MediaCategoriesBar';
import ThisWeekSection from '../components/dashboard/sections/ThisWeekSection';
import DashboardFooter from '../components/dashboard/layout/DashboardFooter';
import DashboardMoeCounter from '../components/dashboard/layout/DashboardMoeCounter';

// Extracted Section Components
import ContinueWatchingSection from '../components/dashboard/sections/ContinueWatchingSection';
import MoviesSection from '../components/dashboard/sections/MoviesSection';
import AnimeSection from '../components/dashboard/sections/AnimeSection';
import WebseriesSection from '../components/dashboard/sections/WebseriesSection';
import MangaSection from '../components/dashboard/sections/MangaSection';
import AudioStoriesSection from '../components/dashboard/sections/AudioStoriesSection';
import WatchlistSection from '../components/dashboard/sections/WatchlistSection';
import TopRatedMasterpiecesSection from '../components/dashboard/sections/TopRatedMasterpiecesSection';
import TopRatedMoviesSection from '../components/dashboard/sections/TopRatedMoviesSection';
import PopularLanguagesSection from '../components/dashboard/sections/PopularLanguagesSection';
import PopularGenresSection from '../components/dashboard/sections/PopularGenresSection';
import DashboardMusicDiscoverySections from '../components/dashboard/sections/DashboardMusicDiscoverySections';
import UpcomingMoviesSection from '../components/dashboard/sections/UpcomingMoviesSection';
import UpcomingAnimesSection from '../components/dashboard/sections/UpcomingAnimesSection';
import EndlessGenreSections from '../components/dashboard/sections/EndlessGenreSections';

// Lazy-loaded Modal Components for Faster Initial Load & Lighter Memory Footprint
const AddAnimeModal = dynamic(() => import('../components/dashboard/modals/AddAnimeModal'), { ssr: false });
const EditAnimeModal = dynamic(() => import('../components/dashboard/modals/EditAnimeModal'), { ssr: false });
const AddMangaModal = dynamic(() => import('../components/dashboard/modals/AddMangaModal'), { ssr: false });
const AddAudioStoryModal = dynamic(() => import('../components/dashboard/modals/AddAudioStoryModal'), { ssr: false });
const SettingsModal = dynamic(() => import('../components/dashboard/modals/SettingsModal'), { ssr: false });
const CustomAlertModal = dynamic(() => import('../components/dashboard/modals/CustomAlertModal'), { ssr: false });
const MediaCompleteConfirmModal = dynamic(() => import('../components/dashboard/modals/MediaCompleteConfirmModal'), { ssr: false });
const MobileMediaActionSheet = dynamic(() => import('../components/dashboard/modals/MobileMediaActionSheet'), { ssr: false });
const HiddenVaultView = dynamic(() => import('../components/vault/HiddenVaultView'), { ssr: false });
const AchievementsModal = dynamic(() => import('../components/AchievementsModal'), { ssr: false });
const HelpShortcutsModal = dynamic(() => import('../components/HelpShortcutsModal'), { ssr: false });

const DASHBOARD_UI_STORAGE_KEY = 'gs_dashboard_ui_state_v1';
const DASHBOARD_EP_COUNTS_STORAGE_KEY = 'gs_dashboard_hero_ep_counts_v1';
const DASHBOARD_EP_COUNTS_TTL_MS = 10 * 60 * 1000;
let DASHBOARD_UI_MEMORY_STATE = null;
let DASHBOARD_EP_COUNTS_MEMORY = null;

function readDashboardUiState() {
  if (DASHBOARD_UI_MEMORY_STATE) return DASHBOARD_UI_MEMORY_STATE;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(DASHBOARD_UI_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          DASHBOARD_UI_MEMORY_STATE = parsed;
          return parsed;
        }
      }
    } catch {}
  }
  return {};
}

function saveDashboardUiState(patch) {
  const next = { ...readDashboardUiState(), ...patch };
  DASHBOARD_UI_MEMORY_STATE = next;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(DASHBOARD_UI_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
}

function readCachedHeroEpCounts() {
  const now = Date.now();
  if (DASHBOARD_EP_COUNTS_MEMORY && now - DASHBOARD_EP_COUNTS_MEMORY.cachedAt < DASHBOARD_EP_COUNTS_TTL_MS) {
    return DASHBOARD_EP_COUNTS_MEMORY;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(DASHBOARD_EP_COUNTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data && now - parsed.cachedAt < DASHBOARD_EP_COUNTS_TTL_MS) {
          DASHBOARD_EP_COUNTS_MEMORY = parsed;
          return parsed;
        }
      }
    } catch {}
  }
  return null;
}

function writeCachedHeroEpCounts(data, slidesKey) {
  const entry = { data, slidesKey, cachedAt: Date.now() };
  DASHBOARD_EP_COUNTS_MEMORY = entry;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(DASHBOARD_EP_COUNTS_STORAGE_KEY, JSON.stringify(entry));
    } catch {}
  }
}

export default function Dashboard({ onSelectAnime }) {
  const router = useRouter();
  const { currentUser, updateVlcPath, updateDefaultPlayer, requireWrite, requireWatch } = useAuth();
  const { isOffline, isManualOffline, isSyncing, lastSyncedAt, setManualOffline, syncNow } = useOffline();

  const initialSavedUiRef = useRef(readDashboardUiState());

  const [animes, setAnimes] = useState(() => (typeof window !== 'undefined' ? getLocalAnimes() || [] : []));
  const [mangas, setMangas] = useState(() => (typeof window !== 'undefined' ? getLocalMangas() || [] : []));
  const [audioStories, setAudioStories] = useState(() => (typeof window !== 'undefined' ? getLocalAudioStories() || [] : []));
  const [movies, setMovies] = useState(() => (typeof window !== 'undefined' ? getLocalMovies() || [] : []));
  const [watchlist, setWatchlist] = useState(() => (typeof window !== 'undefined' ? getLocalWatchlist() || [] : []));
  const [loading, setLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalAnimes();
      return !(local && local.length > 0);
    }
    return true;
  });
  const [loadingMovies, setLoadingMovies] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalMovies();
      return !(local && local.length > 0);
    }
    return true;
  });
  const [loadingManga, setLoadingManga] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalMangas();
      return !(local && local.length > 0);
    }
    return true;
  });
  const [loadingAudioStories, setLoadingAudioStories] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalAudioStories();
      return !(local && local.length > 0);
    }
    return true;
  });
  const [loadingWatchlist, setLoadingWatchlist] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalWatchlist();
      return !(local && local.length > 0);
    }
    return true;
  });

  // Dynamic Document Title
  useEffect(() => {
    document.title = "Ganeshspace - Anime, Movies & Web Series";
  }, []);

  // Secret Vault, Achievements & Shortcuts Modal States
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [vaultVersion, setVaultVersion] = useState(0);
  const [vaultReady, setVaultReady] = useState(() => (typeof window !== 'undefined' ? isVaultReady() : false));
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  useEffect(() => {
    const syncVaultState = () => {
      setVaultVersion((v) => v + 1);
      setVaultReady(isVaultReady());
    };
    // Run once on mount in case initial sync state changed before listener attached
    syncVaultState();
    window.addEventListener('vault_items_updated', syncVaultState);
    window.addEventListener('watchanime_store_hydrated', syncVaultState);
    return () => {
      window.removeEventListener('vault_items_updated', syncVaultState);
      window.removeEventListener('watchanime_store_hydrated', syncVaultState);
    };
  }, []);

  const effectiveVaultReady = vaultReady || isOffline || !currentUser?.uid;

  const vaultIdSet = useMemo(() => {
    void vaultVersion;
    return typeof window !== 'undefined' ? getVaultIdSet() : new Set();
  }, [vaultVersion]);

  const isVisibleNonVaultItem = useCallback(
    (it) => Boolean(it && !vaultIdSet.has(it.id) && !it.isLocked && !it.isHidden && !it.inVault),
    [vaultIdSet]
  );

  const visibleAnimes = useMemo(() => (effectiveVaultReady ? (animes || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, animes, isVisibleNonVaultItem]);
  const visibleMovies = useMemo(() => (effectiveVaultReady ? (movies || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, movies, isVisibleNonVaultItem]);
  const visibleMangas = useMemo(() => (effectiveVaultReady ? (mangas || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, mangas, isVisibleNonVaultItem]);
  const visibleAudioStories = useMemo(() => (effectiveVaultReady ? (audioStories || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, audioStories, isVisibleNonVaultItem]);
  const visibleWatchlist = useMemo(() => (effectiveVaultReady ? (watchlist || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, watchlist, isVisibleNonVaultItem]);

  // Global Keyboard Shortcuts (Ctrl+N, Ctrl+M, Ctrl+W, Ctrl+L, Ctrl+H, Esc)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey) {
        const key = (e.key || '').toLowerCase();
        if (key === 'n') {
          e.preventDefault();
          setShowAddModal(true);
        } else if (key === 'm') {
          e.preventDefault();
          setShowAddMovieModal(true);
        } else if (key === 'w') {
          e.preventDefault();
          setShowAddWebseriesModal(true);
        } else if (key === 'l') {
          e.preventDefault();
          setShowAddWatchlistModal(true);
        } else if (key === 'h') {
          e.preventDefault();
          setShowShortcutsModal((prev) => !prev);
        }
      } else if (e.key === 'Escape') {
        setShowAddModal(false);
        setShowAddMovieModal(false);
        setShowAddWebseriesModal(false);
        setShowAddWatchlistModal(false);
        setShowAddMangaModal(false);
        setShowAddAudioStoryModal(false);
        setShowSettings(false);
        setShowAchievementsModal(false);
        setShowShortcutsModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  const [search, setSearch] = useState(() => initialSavedUiRef.current.search || '');
  const [effectiveSearch, setEffectiveSearch] = useState(() => initialSavedUiRef.current.search || '');
  const searchThrottleTimerRef = useRef(null);
  const searchDebounceTimerRef = useRef(null);
  const searchLatestRef = useRef(search);
  const searchLastEmitRef = useRef(0);

  // Combined Throttle (180ms) + Debounce (250ms) for home search filtering & persistence
  useEffect(() => {
    const THROTTLE_MS = 180;
    const DEBOUNCE_MS = 250;
    searchLatestRef.current = search;

    const clearSearchTimers = () => {
      if (searchThrottleTimerRef.current) {
        clearTimeout(searchThrottleTimerRef.current);
        searchThrottleTimerRef.current = null;
      }
      if (searchDebounceTimerRef.current) {
        clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
    };

    // Immediate reset when input is cleared
    if (!search || !search.trim()) {
      clearSearchTimers();
      searchLastEmitRef.current = 0;
      setEffectiveSearch('');
      return undefined;
    }

    const emitLatest = () => {
      searchLastEmitRef.current = Date.now();
      setEffectiveSearch(searchLatestRef.current);
    };

    // Throttle: emit at most once per THROTTLE_MS during continuous typing
    if (!searchThrottleTimerRef.current) {
      const elapsed = Date.now() - searchLastEmitRef.current;
      const delay = elapsed >= THROTTLE_MS ? THROTTLE_MS : THROTTLE_MS - elapsed;
      searchThrottleTimerRef.current = setTimeout(() => {
        searchThrottleTimerRef.current = null;
        emitLatest();
      }, delay);
    }

    // Debounce: guarantee the final query settles DEBOUNCE_MS after typing pauses
    if (searchDebounceTimerRef.current) {
      clearTimeout(searchDebounceTimerRef.current);
    }
    searchDebounceTimerRef.current = setTimeout(() => {
      searchDebounceTimerRef.current = null;
      if (searchThrottleTimerRef.current) {
        clearTimeout(searchThrottleTimerRef.current);
        searchThrottleTimerRef.current = null;
      }
      emitLatest();
    }, DEBOUNCE_MS);

    return () => {
      if (searchDebounceTimerRef.current) {
        clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
    };
  }, [search]);

  useEffect(() => {
    return () => {
      if (searchThrottleTimerRef.current) clearTimeout(searchThrottleTimerRef.current);
      if (searchDebounceTimerRef.current) clearTimeout(searchDebounceTimerRef.current);
    };
  }, []);

  const isSearchPending = search.trim() !== effectiveSearch.trim();
  const [sortBy, setSortBy] = useState(() => initialSavedUiRef.current.sortBy || 'recent'); // recent, alpha, progress
  const [filterBy, setFilterBy] = useState(() => initialSavedUiRef.current.filterBy || 'all'); // all, active, completed
  const [selectedGenre, setSelectedGenre] = useState(() => initialSavedUiRef.current.selectedGenre || 'All');
  const [isScrolled, setIsScrolled] = useState(false);
  const heroSentinelRef = useRef(null);

  // Passive IntersectionObserver for Glassy Navbar (Zero scroll events, zero forced layout recalculations)
  useEffect(() => {
    const sentinel = heroSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsScrolled(!entry.isIntersecting);
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // Manga Modal & Form States
  const [showAddMangaModal, setShowAddMangaModal] = useState(false);
  const [mangaCompleteConfirm, setMangaCompleteConfirm] = useState(null);
  const [mangaFolderPath, setMangaFolderPath] = useState('');
  const [mangaTitle, setMangaTitle] = useState('');
  const [mangaScanning, setMangaScanning] = useState(false);
  const [mangaScanResult, setMangaScanResult] = useState([]);
  const [mangaCoverUrl, setMangaCoverUrl] = useState('');
  const [uploadingMangaCover, setUploadingMangaCover] = useState(false);
  const [mangaGenres, setMangaGenres] = useState([]);
  const [showMangaCoverSearch, setShowMangaCoverSearch] = useState(false);
  const [mangaDescription, setMangaDescription] = useState('');
  const [mangaTotalVolumes, setMangaTotalVolumes] = useState('');
  const [mangaTotalChapters, setMangaTotalChapters] = useState('');
  const [fetchingMangaOnline, setFetchingMangaOnline] = useState(false);
  const [mangaOnlineMessage, setMangaOnlineMessage] = useState('');
  // Manga Online Search & Artwork State (AniList, Fanart.tv, TMDB)
  const [mangaSearchQuery, setMangaSearchQuery] = useState('');
  const [mangaSearchResults, setMangaSearchResults] = useState([]);
  const [mangaSearching, setMangaSearching] = useState(false);
  const [mangaSearchError, setMangaSearchError] = useState('');
  const [mangaFetchingDetails, setMangaFetchingDetails] = useState(false);
  const [hasSearchedManga, setHasSearchedManga] = useState(false);
  const [selectedMangaOnline, setSelectedMangaOnline] = useState(null);
  const [mangaBannerUrl, setMangaBannerUrl] = useState('');
  const [mangaLogoUrl, setMangaLogoUrl] = useState('');
  const [enableMangaLogo, setEnableMangaLogo] = useState(false);
  const [mangaImages, setMangaImages] = useState({ covers: [], banners: [], logos: [] });
  const [mangaRomajiTitle, setMangaRomajiTitle] = useState('');
  const [mangaYear, setMangaYear] = useState('');

  // Audio Story Modal & Form States
  const [showAddAudioStoryModal, setShowAddAudioStoryModal] = useState(false);
  const [audioStoryCompleteConfirm, setAudioStoryCompleteConfirm] = useState(null);
  const [audioStoryFolderPath, setAudioStoryFolderPath] = useState('');
  const [audioStoryTitle, setAudioStoryTitle] = useState('');
  const [audioStoryScanning, setAudioStoryScanning] = useState(false);
  const [audioStoryScanResult, setAudioStoryScanResult] = useState([]);
  const [audioStoryCoverUrl, setAudioStoryCoverUrl] = useState('');
  const [uploadingAudioCover, setUploadingAudioCover] = useState(false);
  const [audioStoryGenres, setAudioStoryGenres] = useState([]);
  const [showAudioCoverSearch, setShowAudioCoverSearch] = useState(false);
  const [audioStoryDescription, setAudioStoryDescription] = useState('');
  const [audioStoryTotalTracks, setAudioStoryTotalTracks] = useState('');
  const [fetchingAudioOnline, setFetchingAudioOnline] = useState(false);
  const [audioStoryOnlineMessage, setAudioStoryOnlineMessage] = useState('');

  // Movie Modal & Action States
  const [showAddMovieModal, setShowAddMovieModal] = useState(false);
  const [prefillUpcomingMovie, setPrefillUpcomingMovie] = useState(null);
  const [movieEditing, setMovieEditing] = useState(null);
  const [movieCompleteConfirm, setMovieCompleteConfirm] = useState(null);
  const movieScrollRef = useRef(null);
  const continueScrollRef = useRef(null);

  // Webseries Modal & Action States
  const [webseriesList, setWebseriesList] = useState(() => {
    if (typeof window !== 'undefined') {
      return getLocalWebseries() || [];
    }
    return [];
  });
  const [loadingWebseries, setLoadingWebseries] = useState(() => {
    if (typeof window !== 'undefined') {
      const local = getLocalWebseries();
      return !(local && local.length > 0);
    }
    return false;
  });
  const [showAddWebseriesModal, setShowAddWebseriesModal] = useState(false);
  const [webseriesEditing, setWebseriesEditing] = useState(null);
  const [webseriesCompleteConfirm, setWebseriesCompleteConfirm] = useState(null);
  const webseriesScrollRef = useRef(null);

  useEffect(() => {
    const handleWebseriesUpdate = () => {
      const local = getLocalWebseries() || [];
      setWebseriesList(local);
      setLoadingWebseries(false);
    };
    window.addEventListener('webseries_store_updated', handleWebseriesUpdate);
    return () => window.removeEventListener('webseries_store_updated', handleWebseriesUpdate);
  }, []);

  // Watchlist Modal & Action States
  const [showAddWatchlistModal, setShowAddWatchlistModal] = useState(false);
  const [editingWatchlistItem, setEditingWatchlistItem] = useState(null);
  const [watchlistCompleteConfirm, setWatchlistCompleteConfirm] = useState(null);
  const [transferringWatchlistItem, setTransferringWatchlistItem] = useState(null);
  const watchlistScrollRef = useRef(null);
  const isWatchlistDraggingRef = useRef(false);
  const watchlistStartXRef = useRef(0);
  const watchlistScrollLeftRef = useRef(0);

  // Card Hover Preview Modal & Mobile Menu States
  const [activePreview, setActivePreview] = useState(null); // { item, type, rect }
  const [activeMobileMenu, setActiveMobileMenu] = useState(null); // { type, id, item }
  const hoverTimeoutRef = useRef(null);
  const closeTimeoutRef = useRef(null);
  const activePreviewRef = useRef(activePreview);

  // Desktop scroll lock to prevent layout thrashing & hovering preview jitter during scrolling
  const isScrollingRef = useRef(false);
  const scrollDebounceRef = useRef(null);

  useEffect(() => {
    activePreviewRef.current = activePreview;
  }, [activePreview]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth < 768) return;

    const handleScroll = () => {
      isScrollingRef.current = true;
      if (activePreviewRef.current) {
        setActivePreview(null);
      }
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
      scrollDebounceRef.current = setTimeout(() => {
        isScrollingRef.current = false;
      }, 150);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
    };
  }, []);

  const handleCardMouseEnter = useCallback((item, type, e) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    if (isScrollingRef.current) return;
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    if (activePreviewRef.current?.item?.id === item.id) return;
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    // Fast switch (80ms) if already previewing another card, else 500ms initial hover
    const delay = activePreviewRef.current ? 80 : 500;
    hoverTimeoutRef.current = setTimeout(() => {
      if (!isScrollingRef.current) {
        setActivePreview({ item, type, rect });
      }
    }, delay);
  }, []);

  const handleCardMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    closeTimeoutRef.current = setTimeout(() => {
      setActivePreview(null);
    }, 140);
  }, []);

  const handleModalMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleModalMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setActivePreview(null);
  };

  useEffect(() => {
    const handleDismissOnScroll = () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      if (activePreview) {
        setActivePreview(null);
      }
    };
    window.addEventListener('scroll', handleDismissOnScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleDismissOnScroll);
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, [activePreview]);



  const scrollWebseries = (direction) => {
    if (webseriesScrollRef.current) {
      const { scrollLeft, clientWidth } = webseriesScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.75 : scrollLeft + clientWidth * 0.75;
      webseriesScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollWatchlist = (direction) => {
    if (watchlistScrollRef.current) {
      const { scrollLeft, clientWidth } = watchlistScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.75 : scrollLeft + clientWidth * 0.75;
      watchlistScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleWatchlistMouseDown = (e) => {
    isWatchlistDraggingRef.current = true;
    watchlistStartXRef.current = e.pageX - (watchlistScrollRef.current?.offsetLeft || 0);
    watchlistScrollLeftRef.current = watchlistScrollRef.current?.scrollLeft || 0;
  };

  const handleWatchlistMouseMove = (e) => {
    if (!isWatchlistDraggingRef.current || !watchlistScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - (watchlistScrollRef.current?.offsetLeft || 0);
    const walk = (x - watchlistStartXRef.current) * 1.5;
    watchlistScrollRef.current.scrollLeft = watchlistScrollLeftRef.current - walk;
  };

  const handleWatchlistMouseUpOrLeave = () => {
    isWatchlistDraggingRef.current = false;
  };

  // Hero Carousel State
  const [currentSlide, setCurrentSlide] = useState(() => Number(initialSavedUiRef.current.currentSlide) || 0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const actionModalTimerRef = useRef(null);
  const actionModalRef = useRef(null);

  // Add Anime Form State
  const [folderPath, setFolderPath] = useState('');
  const [animeTitle, setAnimeTitle] = useState('');
  const [scanning, setScanning] = useState(false);
  const [parsedEpsCount, setParsedEpsCount] = useState(0);
  const [scanResult, setScanResult] = useState([]);
  const [namingPattern, setNamingPattern] = useState('auto');
  const [customVlc, setCustomVlc] = useState(currentUser?.vlcPath || '');
  const [defaultPlayer, setDefaultPlayer] = useState(currentUser?.defaultPlayer || 'ask');
  const [exportFormat, setExportFormat] = useState('csv');

  const [coverUrl, setCoverUrl] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [addGenres, setAddGenres] = useState([]);
  const [showOnlineSearchAdd, setShowOnlineSearchAdd] = useState(false);
  const [addTotalSeasons, setAddTotalSeasons] = useState('1');
  const [addTotalEpisodes, setAddTotalEpisodes] = useState('');
  // Anime Online Search & Artwork State (AniList, Fanart.tv, TMDB)
  const [animeSearchQuery, setAnimeSearchQuery] = useState('');
  const [animeSearchResults, setAnimeSearchResults] = useState([]);
  const [animeSearching, setAnimeSearching] = useState(false);
  const [animeSearchError, setAnimeSearchError] = useState('');
  const [animeFetchingDetails, setAnimeFetchingDetails] = useState(false);
  const [hasSearchedAnime, setHasSearchedAnime] = useState(false);
  const [selectedAnimeOnline, setSelectedAnimeOnline] = useState(null);
  const [animeBannerUrl, setAnimeBannerUrl] = useState('');
  const [animeLogoUrl, setAnimeLogoUrl] = useState('');
  const [enableAnimeLogo, setEnableAnimeLogo] = useState(false);
  const [animeImages, setAnimeImages] = useState({ covers: [], banners: [], logos: [] });
  const [animeRomajiTitle, setAnimeRomajiTitle] = useState('');
  const [animeOverview, setAnimeOverview] = useState('');
  const [animeYear, setAnimeYear] = useState('');

  // YouTube Playlist tab state
  const [addModalTab, setAddModalTab] = useState('local'); // 'local' | 'youtube'
  const [ytPlaylistUrl, setYtPlaylistUrl] = useState('');
  const [ytFetching, setYtFetching] = useState(false);
  const [ytPlaylistData, setYtPlaylistData] = useState(null);
  const [ytSelectedVideoIds, setYtSelectedVideoIds] = useState(new Set());
  const [ytQualitiesFetching, setYtQualitiesFetching] = useState(false);
  const [ytAvailableQualities, setYtAvailableQualities] = useState([]);
  const [ytSelectedQuality, setYtSelectedQuality] = useState('best');
  const [ytError, setYtError] = useState('');

  // Edit Anime Modal State
  const [editingAnime, setEditingAnime] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editGenres, setEditGenres] = useState([]);
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [editLogoUrl, setEditLogoUrl] = useState('');
  const [enableEditAnimeLogo, setEnableEditAnimeLogo] = useState(false);
  const [editAnimeImages, setEditAnimeImages] = useState({ covers: [], banners: [], logos: [] });
  const [searchingEditArtwork, setSearchingEditArtwork] = useState(false);
  const [editArtworkSearchQuery, setEditArtworkSearchQuery] = useState('');
  const [uploadingEditCover, setUploadingEditCover] = useState(false);
  const [showOnlineSearchEdit, setShowOnlineSearchEdit] = useState(false);
  const [editTotalSeasons, setEditTotalSeasons] = useState('1');
  const [editTotalEpisodes, setEditTotalEpisodes] = useState('');
  const [alertMessage, setAlertMessage] = useState('');

  // Ref for manga horizontal scroll
  const mangaScrollRef = useRef(null);
  // Ref for audio story horizontal scroll
  const audioStoryScrollRef = useRef(null);
  // Ref for local anime library horizontal scroll
  const animeScrollRef = useRef(null);

  const handleOpenExternalAnime = (e, item) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const title = item.animeTitle || item.title || '';
    const url = item.siteUrl || (item.rawId ? `https://anilist.co/anime/${item.rawId}` : `https://anilist.co/search/anime?search=${encodeURIComponent(title)}`);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleOpenMalSearch = (e, item) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const title = item.animeTitle || item.title || '';
    const url = `https://myanimelist.net/anime.php?q=${encodeURIComponent(title)}&cat=anime`;
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleAddAnimeToLibrary = (e, item) => {
    if (!requireWrite('add an anime to library')) return;
    if (e && e.stopPropagation) e.stopPropagation();
    setAnimeTitle(item.animeTitle || item.title || '');
    setCoverUrl(item.banner || item.image || '');
    setShowAddModal(true);
  };

  const handleSelectUpcomingMovie = useCallback((movie) => {
    setPrefillUpcomingMovie(movie);
    setShowAddMovieModal(true);
  }, []);

  const handleSelectUpcomingAnime = useCallback((anime) => {
    setAnimeTitle(anime.title || '');
    setAnimeSearchQuery(anime.title || '');
    setCoverUrl(anime.poster || '');
    setAnimeBannerUrl(anime.banner || '');
    setAnimeRomajiTitle(anime.romajiTitle || '');
    setAnimeOverview(anime.overview || '');
    setAnimeYear(anime.year || '');
    setAddGenres(Array.isArray(anime.genres) ? anime.genres : []);
    setAddTotalEpisodes(anime.episodes ? String(anime.episodes) : '');
    setShowAddModal(true);
  }, []);

  // ── Top 20 Top Rated Anime from AniList/Jikan with 1-Day Firestore & LocalStorage Cache ──
  const [topRatedAnime, setTopRatedAnime] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('watchanime_top_rated_v1');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed?.data) && parsed.data.length > 0) {
            return parsed.data;
          }
        }
      } catch (e) {}
    }
    return [];
  });
  const [loadingTopRated, setLoadingTopRated] = useState(false);
  const [hasScrolledToTopRated, setHasScrolledToTopRated] = useState(false);
  const lazyTopRatedRef = useRef(null);

  // Lazy-load sentinel: only triggers when user scrolls near the Top Rated section
  useEffect(() => {
    if (hasScrolledToTopRated || !lazyTopRatedRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setHasScrolledToTopRated(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px' }
    );
    observer.observe(lazyTopRatedRef.current);
    return () => observer.disconnect();
  }, [hasScrolledToTopRated]);

  // Daily fetch / sync logic (executes once daily only after user scrolls to section)
  useEffect(() => {
    if (!hasScrolledToTopRated) return;

    let isMounted = true;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    const loadTopRated = async () => {
      // 1. Check local storage cache timestamp (update only 1 time daily)
      if (typeof window !== 'undefined') {
        try {
          const localCacheStr = localStorage.getItem('watchanime_top_rated_v1');
          if (localCacheStr) {
            const parsed = JSON.parse(localCacheStr);
            if (parsed?.timestamp && (Date.now() - parsed.timestamp < ONE_DAY_MS) && Array.isArray(parsed?.data) && parsed.data.length > 0) {
              setTopRatedAnime(parsed.data);
              return;
            }
          }
        } catch (e) {}
      }

      // 2. Check Firestore cache document (system_cache/top_rated_episodes)
      try {
        if (db) {
          const docRef = doc(db, 'system_cache', 'top_rated_episodes');
          const cachedDoc = await getDoc(docRef).catch(() => null);
          if (cachedDoc && cachedDoc.exists()) {
            const firestoreData = cachedDoc.data();
            if (firestoreData?.timestamp && (Date.now() - firestoreData.timestamp < ONE_DAY_MS) && Array.isArray(firestoreData?.items) && firestoreData.items.length > 0) {
              if (isMounted) {
                setTopRatedAnime(firestoreData.items);
              }
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem('watchanime_top_rated_v1', JSON.stringify({ timestamp: firestoreData.timestamp, data: firestoreData.items }));
                  const photos = {};
                  firestoreData.items.forEach(it => { if (it.id && it.image) photos[it.id] = it.image; });
                  localStorage.setItem('watchanime_top_rated_photos', JSON.stringify(photos));
                } catch (e) {}
              }
              return;
            }
          }
        }
      } catch (firestoreErr) {
        console.warn('[Dashboard] Firestore top-rated cache read fallback:', firestoreErr);
      }

      // 3. Fetch fresh from /api/top-rated
      if (topRatedAnime.length === 0) setLoadingTopRated(true);
      try {
        const res = await fetch('/api/top-rated');
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.anime) && data.anime.length > 0) {
          const items = data.anime;
          setTopRatedAnime(items);

          const now = Date.now();
          // Store in LocalStorage (photos & data)
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('watchanime_top_rated_v1', JSON.stringify({ timestamp: now, data: items }));
              const photos = {};
              items.forEach(it => { if (it.id && it.image) photos[it.id] = it.image; });
              localStorage.setItem('watchanime_top_rated_photos', JSON.stringify(photos));
            } catch (e) {}
          }

          // Store other data in Firestore (updated daily for only 1 time)
          if (db) {
            try {
              const docRef = doc(db, 'system_cache', 'top_rated_episodes');
              await setDoc(docRef, {
                items: items,
                timestamp: now,
                dateStr: new Date().toISOString().split('T')[0],
                totalCount: items.length
              }, { merge: true });
            } catch (fsWriteErr) {
              console.warn('[Dashboard] Firestore top-rated cache write error:', fsWriteErr);
            }
          }
        }
      } catch (err) {
        console.error('[Dashboard] Failed to fetch top rated anime:', err);
      } finally {
        if (isMounted) setLoadingTopRated(false);
      }
    };

    loadTopRated();
    return () => { isMounted = false; };
  }, [hasScrolledToTopRated]);

  // Top Rated Anime - only personal library animes
  const topRatedWithLibrary = useMemo(() => {
    if (!animes || animes.length === 0) return [];

    const scored = animes.map((local) => {
      // Prioritize the current set poster of the anime from personal library:
      const localCover =
        local.posterUrl ||
        local.coverUrl ||
        local.posterPath ||
        (local.thumbnailBase64 && (local.thumbnailBase64.startsWith('http') || local.thumbnailBase64.startsWith('data:')) ? local.thumbnailBase64 : null) ||
        (local.thumbnailPath ? `/api/image?path=${encodeURIComponent(local.thumbnailPath)}` : null) ||
        getAnimeFolderCover(local) ||
        local.coverImage ||
        '';
      const resolvedRating = getEffectiveRating(local);
      const userRating = resolvedRating?.source === 'manual' ? resolvedRating.numeric : (local.rating ? parseFloat(local.rating) : null);
      const numericRating = (userRating !== null && !isNaN(userRating) && userRating > 0)
        ? userRating
        : (resolvedRating ? resolvedRating.numeric : (parseFloat(local.rating) || 0));
      const displayRating = (userRating !== null && !isNaN(userRating) && userRating > 0)
        ? userRating.toFixed(1)
        : (resolvedRating ? resolvedRating.value : (numericRating > 0 ? numericRating.toFixed(1) : null));

      return {
        ...local,
        id: local.id,
        rawId: local.id,
        title: local.title || 'Untitled Anime',
        episodeName: local.title || 'Untitled Anime',
        seriesTitle: local.title || 'Untitled Anime',
        animeTitle: local.title || 'Untitled Anime',
        subTitle: local.folderPath || '',
        image: localCover || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=600&auto=format&fit=crop',
        banner: localCover || '',
        rating: displayRating,
        numericRating: numericRating,
        episodes: local.episodeCount ? `${local.episodeCount} Ep` : 'Series',
        type: 'Local',
        year: local.year || '',
        genres: Array.isArray(local.genres) ? local.genres.slice(0, 3) : [],
        isUploaded: true,
        uploadedAnimeId: local.id,
        userCustomRating: userRating !== null && !isNaN(userRating) && userRating > 0 ? userRating.toFixed(1) : null,
      };
    });

    // Sort descending by rating
    scored.sort((a, b) => (b.numericRating || 0) - (a.numericRating || 0));

    return scored.slice(0, 20).map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }, [animes]);

  // Get dynamic lists from database animes, mangas, audio stories, movies and web series (excluding vault items)
  const visibleWebseries = useMemo(() => (effectiveVaultReady ? (webseriesList || []).filter(isVisibleNonVaultItem) : []), [effectiveVaultReady, webseriesList, isVisibleNonVaultItem]);
  const [heroDbEpCounts, setHeroDbEpCounts] = useState(() => {
    const cached = readCachedHeroEpCounts();
    return cached?.data || {};
  });
  const [heroDbDescriptions, setHeroDbDescriptions] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('watchanime_hero_descriptions_v1');
        if (cached) return JSON.parse(cached);
      } catch (_) {}
    }
    return {};
  });
  const fetchedHeroDescRef = useRef(new Set());

  const baseHeroSlides = useMemo(
    () => getHeroSlides(visibleAnimes, visibleMangas, visibleAudioStories, visibleMovies, visibleWebseries),
    [visibleAnimes, visibleMangas, visibleAudioStories, visibleMovies, visibleWebseries]
  );
  const baseHeroSlidesRef = useRef(baseHeroSlides);
  baseHeroSlidesRef.current = baseHeroSlides;

  const heroSlidesKey = useMemo(
    () => baseHeroSlides.map((s) => `${s.mediaType}:${s.id}`).join('|'),
    [baseHeroSlides]
  );

  useEffect(() => {
    if (!heroSlidesKey) return;
    const slidesToCheck = heroSlidesKey
      .split('|')
      .filter(Boolean)
      .map((entry) => {
        const sepIdx = entry.indexOf(':');
        return sepIdx > -1
          ? { mediaType: entry.slice(0, sepIdx), id: entry.slice(sepIdx + 1) }
          : null;
      })
      .filter((s) => s && s.id && s.id !== 'placeholder' && s.mediaType !== 'movie');

    if (slidesToCheck.length === 0) return;

    let cancelled = false;

    // 1. Seed immediately from local episode/chapter stores
    const localCounts = {};
    for (const slide of slidesToCheck) {
      const key = `${slide.mediaType}:${slide.id}`;
      try {
        if (slide.mediaType === 'anime') {
          const eps = getLocalEpisodes(slide.id);
          if (Array.isArray(eps) && eps.length > 0) localCounts[key] = eps.length;
        } else if (slide.mediaType === 'webseries') {
          const eps = getLocalWebseriesEpisodes(slide.id);
          if (Array.isArray(eps) && eps.length > 0) localCounts[key] = eps.length;
        } else if (slide.mediaType === 'manga') {
          const chaps = getLocalChapters(slide.id);
          if (Array.isArray(chaps) && chaps.length > 0) localCounts[key] = chaps.length;
        } else if (slide.mediaType === 'audioStory') {
          const tracks = getLocalAudioTracks(slide.id);
          if (Array.isArray(tracks) && tracks.length > 0) localCounts[key] = tracks.length;
        }
      } catch (_) {}
    }

    if (Object.keys(localCounts).length > 0) {
      setHeroDbEpCounts((prev) => ({ ...prev, ...localCounts }));
    }

    if (isOffline || !db) return;

    const uid = currentUser?.uid || getUserId();
    if (!uid) return;

    const cachedCountsEntry = readCachedHeroEpCounts();
    if (cachedCountsEntry && cachedCountsEntry.slidesKey === heroSlidesKey) {
      return;
    }

    // 2. Fetch authoritative subcollection counts directly from Firestore DB (cached in sessionStorage for 10 min)
    (async () => {
      const dbCounts = {};
      await Promise.all(
        slidesToCheck.map(async (slide) => {
          const key = `${slide.mediaType}:${slide.id}`;
          let colName = null;
          let subColName = null;
          if (slide.mediaType === 'anime') {
            colName = 'anime';
            subColName = 'episodes';
          } else if (slide.mediaType === 'webseries') {
            colName = 'webseries';
            subColName = 'episodes';
          } else if (slide.mediaType === 'manga') {
            colName = 'mangas';
            subColName = 'chapters';
          } else if (slide.mediaType === 'audioStory') {
            colName = 'audioStories';
            subColName = 'tracks';
          }
          if (!colName || !subColName) return;

          try {
            const subRef = collection(db, 'users', uid, colName, slide.id, subColName);
            let count = 0;
            try {
              const countSnap = await getCountFromServer(subRef);
              count = Number(countSnap.data()?.count || 0);
            } catch (_) {
              const docsSnap = await getDocs(subRef);
              count = docsSnap.size;
            }
            if (count > 0) {
              dbCounts[key] = count;
            }
          } catch (_) {}
        })
      );

      if (!cancelled && Object.keys(dbCounts).length > 0) {
        const mergedCounts = { ...localCounts, ...dbCounts };
        writeCachedHeroEpCounts(mergedCounts, heroSlidesKey);
        setHeroDbEpCounts((prev) => ({ ...prev, ...dbCounts }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [heroSlidesKey, currentUser?.uid, isOffline]);

  // Enrich missing or placeholder hero banner descriptions from AniList/TMDB & persist back to DB
  useEffect(() => {
    if (isOffline || !heroSlidesKey) return;
    const slides = baseHeroSlidesRef.current || [];
    const uid = currentUser?.uid || getUserId();

    const missing = slides.filter((s) => {
      if (!s || !s.id || s.id === 'placeholder' || s.mediaType === 'audioStory') return false;
      const key = `${s.mediaType}:${s.id}`;
      if (fetchedHeroDescRef.current.has(key)) return false;
      return isPlaceholderHeroDescription(s.description) && !heroDbDescriptions[key];
    });

    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((s) => fetchedHeroDescRef.current.add(`${s.mediaType}:${s.id}`));

    (async () => {
      const updates = {};
      await Promise.all(
        missing.map(async (slide) => {
          const key = `${slide.mediaType}:${slide.id}`;
          const queryTitle = (slide.title || '').trim();
          if (!queryTitle) return;

          let fetchedDesc = '';
          let firestoreCol = null;

          try {
            if (slide.mediaType === 'anime') {
              firestoreCol = 'anime';
              const res = await fetch(`/api/anime/details?q=${encodeURIComponent(queryTitle)}`);
              const data = await res.json();
              fetchedDesc = data?.anime?.overview || data?.anime?.synopsis || '';
              if (!fetchedDesc) {
                const res2 = await fetch(`/api/watchlist/details?q=${encodeURIComponent(queryTitle)}&type=tv`);
                const data2 = await res2.json();
                fetchedDesc = data2?.details?.overview || '';
              }
            } else if (slide.mediaType === 'webseries') {
              firestoreCol = 'webseries';
              const res = await fetch(`/api/watchlist/details?q=${encodeURIComponent(queryTitle)}&type=tv`);
              const data = await res.json();
              fetchedDesc = data?.details?.overview || '';
            } else if (slide.mediaType === 'manga') {
              firestoreCol = 'mangas';
              const res = await fetch(`/api/manga/details?q=${encodeURIComponent(queryTitle)}`);
              const data = await res.json();
              fetchedDesc = data?.manga?.overview || '';
            } else if (slide.mediaType === 'movie') {
              firestoreCol = 'movies';
              const res = await fetch(`/api/movies/search?q=${encodeURIComponent(queryTitle)}`);
              const data = await res.json();
              fetchedDesc = data?.results?.[0]?.overview || '';
            }
          } catch (_) {}

          const clean = typeof fetchedDesc === 'string'
            ? fetchedDesc.replace(/<[^>]*>?/gm, '').trim()
            : '';

          if (clean && !isPlaceholderHeroDescription(clean)) {
            updates[key] = clean;
            if (db && uid && firestoreCol) {
              updateDoc(doc(db, 'users', uid, firestoreCol, slide.id), {
                description: clean,
                overview: clean,
              }).catch(() => {});
            }
          }
        })
      );

      if (!cancelled && Object.keys(updates).length > 0) {
        setHeroDbDescriptions((prev) => {
          const merged = { ...prev, ...updates };
          try {
            localStorage.setItem('watchanime_hero_descriptions_v1', JSON.stringify(merged));
          } catch (_) {}
          return merged;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [heroSlidesKey, currentUser?.uid, isOffline, heroDbDescriptions]);

  const heroSlides = useMemo(
    () => getHeroSlides(visibleAnimes, visibleMangas, visibleAudioStories, visibleMovies, visibleWebseries, heroDbEpCounts, heroDbDescriptions),
    [visibleAnimes, visibleMangas, visibleAudioStories, visibleMovies, visibleWebseries, heroDbEpCounts, heroDbDescriptions]
  );

  const legacyLocalTopRated = useMemo(() => {
    return [...visibleAnimes]
      .sort((a, b) => parseFloat(b.rating || 0) - parseFloat(a.rating || 0))
      .slice(0, 5)
      .map(anime => ({
        id: anime.id,
        title: anime.title || 'Untitled Anime',
        rating: getDeterministicRating(anime.id, anime.rating),
        episode: anime.lastWatchedEpisode ? `Ep ${anime.lastWatchedEpisode}` : 'EP 0',
        image: anime.thumbnailBase64 || (anime.thumbnailPath ? `/api/image?path=${encodeURIComponent(anime.thumbnailPath)}` : null) || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=600&auto=format&fit=crop',
      }));
  }, [visibleAnimes]);

  const autocompleteMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleAnimes.filter(anime => (anime.title || '').toLowerCase().includes(q));
  }, [visibleAnimes, effectiveSearch]);

  const autocompleteMangaMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleMangas.filter(m => (m?.title || '').toLowerCase().includes(q));
  }, [visibleMangas, effectiveSearch]);

  const autocompleteAudioStoryMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleAudioStories.filter(a => (a?.title || '').toLowerCase().includes(q));
  }, [visibleAudioStories, effectiveSearch]);

  const autocompleteMovieMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleMovies.filter(m =>
      (m?.title || '').toLowerCase().includes(q) ||
      (m?.originalTitle || '').toLowerCase().includes(q)
    );
  }, [visibleMovies, effectiveSearch]);

  const autocompleteWebseriesMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleWebseries.filter(w =>
      (w?.title || '').toLowerCase().includes(q) ||
      (w?.originalTitle || '').toLowerCase().includes(q)
    );
  }, [visibleWebseries, effectiveSearch]);

  const autocompleteWatchlistMatches = useMemo(() => {
    if (!effectiveSearch || !effectiveSearch.trim()) return [];
    const q = effectiveSearch.trim().toLowerCase();
    return visibleWatchlist.filter(item =>
      (item?.title || '').toLowerCase().includes(q) ||
      (item?.originalTitle || '').toLowerCase().includes(q) ||
      (item?.englishTitle || '').toLowerCase().includes(q) ||
      (item?.romajiTitle || '').toLowerCase().includes(q) ||
      (item?.name || '').toLowerCase().includes(q)
    );
  }, [visibleWatchlist, effectiveSearch]);



  // Sync state with currentUser when it updates
  useEffect(() => {
    if (currentUser) {
      setCustomVlc(currentUser.vlcPath || '');
      setDefaultPlayer(currentUser.defaultPlayer || 'ask');
    }
  }, [currentUser]);

  // Close top action modal on outside click or escape
  useEffect(() => {
    if (!showActionModal) return;
    const handleOutsideClick = (e) => {
      if (actionModalRef.current && !actionModalRef.current.contains(e.target)) {
        setShowActionModal(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowActionModal(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showActionModal]);

  // Open Add Anime Modal if redirected with ?addAnime=true
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('addAnime') === 'true') {
          setShowAddModal(true);
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch (e) {}
    }
  }, []);

  // Load animes & mangas: localStorage first, then Firestore
  useEffect(() => {
    if (!currentUser) return;

    const localAnimes = getLocalAnimes();
    if (localAnimes.length > 0) {
      setAnimes(localAnimes);
      setLoading(false);
    }

    const localMangas = getLocalMangas();
    if (localMangas.length > 0) {
      setMangas(localMangas);
      setLoadingManga(false);
    }

    const localAudioStories = getLocalAudioStories();
    if (localAudioStories.length > 0) {
      setAudioStories(localAudioStories);
      setLoadingAudioStories(false);
    }

    const localMovies = getLocalMovies();
    if (localMovies.length > 0) {
      setMovies(localMovies);
      setLoadingMovies(false);
    }

    const localWebseries = getLocalWebseries();
    if (localWebseries.length > 0) {
      setWebseriesList(localWebseries);
      setLoadingWebseries(false);
    }

    const localWatchlist = getLocalWatchlist();
    if (localWatchlist.length > 0) {
      setWatchlist(localWatchlist);
      setLoadingWatchlist(false);
    }

    if (isOffline || !db) {
      setLoading(false);
      setLoadingMovies(false);
      setLoadingWebseries(false);
      setLoadingManga(false);
      setLoadingAudioStories(false);
      setLoadingWatchlist(false);
      return;
    }

    const targetUserId = currentUser?.uid || getUserId();
    const animeRef = collection(db, 'users', targetUserId, 'anime');
    const mangaRef = collection(db, 'users', targetUserId, 'mangas');
    const audioStoriesRef = collection(db, 'users', targetUserId, 'audioStories');
    const moviesRef = collection(db, 'users', targetUserId, 'movies');
    const webseriesRef = collection(db, 'users', targetUserId, 'webseries');
    const watchlistRef = collection(db, 'users', targetUserId, 'watchlist');

    const unsubscribeAnime = onSnapshot(query(animeRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, userId: targetUserId, ...d.data() });
      });
      setAnimes(list);
      setLocalAnimes(list);
      setLoading(false);
    }, (err) => {
      console.error('Firestore anime subscription error:', err);
      setAnimes(getLocalAnimes());
      setLoading(false);
    });

    const unsubscribeManga = onSnapshot(query(mangaRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        const mData = d.data();
        const isWatched = Boolean(mData.isWatched || mData.progressPercent === 100 || mData.status === 'completed');
        list.push({ id: d.id, userId: targetUserId, ...mData, isWatched });
      });
      setMangas(list);
      setLocalMangas(list);
      setLoadingManga(false);
    }, (err) => {
      console.warn('Firestore manga subscription error:', err);
      setMangas(getLocalMangas());
      setLoadingManga(false);
    });

    const unsubscribeAudioStories = onSnapshot(query(audioStoriesRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        const aData = d.data();
        const isWatched = Boolean(aData.isWatched || aData.progressPercent === 100 || aData.status === 'completed');
        list.push({ id: d.id, userId: targetUserId, ...aData, isWatched });
      });
      setAudioStories(list);
      setLocalAudioStories(list);
      setLoadingAudioStories(false);
    }, (err) => {
      console.warn('Firestore audioStories subscription error:', err);
      setAudioStories(getLocalAudioStories());
      setLoadingAudioStories(false);
    });

    const unsubscribeMovies = onSnapshot(query(moviesRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        const mData = d.data();
        const isWatched = Boolean(mData.watched || mData.isWatched || mData.watchStatus === 'Completed' || (mData.watchProgress && mData.watchProgress >= 95));
        list.push({ id: d.id, userId: targetUserId, ...mData, watched: isWatched, isWatched });
      });
      setMovies(list);
      setLocalMovies(list);
      setLoadingMovies(false);
    }, (err) => {
      console.warn('Firestore movies subscription error:', err);
      setMovies(getLocalMovies());
      setLoadingMovies(false);
    });

    const unsubscribeWebseries = onSnapshot(query(webseriesRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        const sData = d.data();
        const isWatched = Boolean(sData.watched || sData.isWatched || sData.watchStatus === 'Completed' || (sData.progressPercent && sData.progressPercent >= 100));
        list.push({ id: d.id, userId: targetUserId, ...sData, watched: isWatched, isWatched });
      });
      const local = getLocalWebseries() || [];
      const merged = [...list];
      local.forEach((locItem) => {
        if (!merged.some((m) => m.id === locItem.id || (locItem.tmdbId && m.tmdbId === locItem.tmdbId))) {
          merged.unshift(locItem);
        }
      });

      if (merged.length > 0) {
        setWebseriesList(merged);
        setLocalWebseries(merged);
        setLoadingWebseries(false);
      } else {
        setWebseriesList([]);
        setLocalWebseries([]);
        setLoadingWebseries(false);
      }
    }, (err) => {
      console.warn('Firestore webseries subscription error:', err);
      setWebseriesList(getLocalWebseries() || []);
      setLoadingWebseries(false);
    });

    const unsubscribeWatchlist = onSnapshot(query(watchlistRef), (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, userId: targetUserId, ...d.data() });
      });
      const local = getLocalWatchlist() || [];
      if (list.length > 0) {
        setWatchlist(list);
        setLocalWatchlist(list);
      } else if (local.length > 0) {
        setWatchlist(local);
        local.forEach((item) => {
          setDoc(doc(db, 'users', targetUserId, 'watchlist', item.id), item, { merge: true }).catch(console.warn);
        });
      } else {
        setWatchlist([]);
        setLocalWatchlist([]);
      }
      setLoadingWatchlist(false);
    }, (err) => {
      console.warn('Firestore watchlist subscription error:', err);
      setWatchlist(getLocalWatchlist() || []);
      setLoadingWatchlist(false);
    });

    return () => {
      unsubscribeAnime();
      unsubscribeManga();
      unsubscribeAudioStories();
      unsubscribeMovies();
      unsubscribeWebseries();
      unsubscribeWatchlist();
    };
  }, [currentUser, isOffline]);

  // YouTube Playlist Handlers
  const handleFetchYouTubePlaylist = async () => {
    if (!requireWrite('import a YouTube playlist')) return;
    if (!ytPlaylistUrl || !ytPlaylistUrl.trim()) {
      setYtError('Please enter a YouTube Playlist URL.');
      return;
    }
    setYtError('');
    setYtFetching(true);
    setYtPlaylistData(null);
    try {
      const res = await fetch('/api/youtube/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: ytPlaylistUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch playlist');
      }
      setYtPlaylistData(data.playlist);
      const allIds = new Set(data.playlist.videos.map(v => v.id));
      setYtSelectedVideoIds(allIds);

      if (data.playlist.videos.length > 0) {
        fetchYouTubeQualities(data.playlist.videos[0].id);
      }
    } catch (err) {
      setYtError(err.message || 'Error fetching YouTube playlist');
    } finally {
      setYtFetching(false);
    }
  };

  const fetchYouTubeQualities = async (sampleVideoId) => {
    setYtQualitiesFetching(true);
    try {
      const res = await fetch('/api/youtube/qualities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId: sampleVideoId }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.qualities)) {
        setYtAvailableQualities(data.qualities);
        if (!ytSelectedQuality && data.qualities.length > 0) {
          setYtSelectedQuality(data.qualities[0].id);
        }
      }
    } catch (err) {
      console.error('[fetchQualities error]', err);
    } finally {
      setYtQualitiesFetching(false);
    }
  };

  const toggleSelectAllYt = () => {
    if (!ytPlaylistData) return;
    if (ytSelectedVideoIds.size === ytPlaylistData.videos.length) {
      setYtSelectedVideoIds(new Set());
    } else {
      setYtSelectedVideoIds(new Set(ytPlaylistData.videos.map(v => v.id)));
    }
  };

  const toggleVideoSelection = (vId) => {
    const updated = new Set(ytSelectedVideoIds);
    if (updated.has(vId)) {
      updated.delete(vId);
    } else {
      updated.add(vId);
    }
    setYtSelectedVideoIds(updated);
  };

  const handleImportYouTubePlaylist = async () => {
    if (!requireWrite('import a YouTube playlist')) return;
    if (!ytPlaylistData || ytSelectedVideoIds.size === 0) {
      setYtError('Please select at least one video to import.');
      return;
    }
    setScanning(true);
    try {
      const selectedVideos = ytPlaylistData.videos.filter(v => ytSelectedVideoIds.has(v.id));
      const animeId = slugify(ytPlaylistData.title) || `yt_${ytPlaylistData.id}_${Date.now()}`;
      const randomGradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];

      const totalSeasonsVal = addTotalSeasons ? parseInt(addTotalSeasons, 10) : 1;
      const totalEpisodesVal = addTotalEpisodes ? parseInt(addTotalEpisodes, 10) : selectedVideos.length;

      const animeData = {
        title: ytPlaylistData.title,
        folderPath: ytPlaylistUrl.trim(),
        isYouTube: true,
        playlistId: ytPlaylistData.id,
        episodeCount: selectedVideos.length,
        totalSeasons: totalSeasonsVal,
        totalEpisodes: totalEpisodesVal,
        progressPercent: 0,
        coverGradient: randomGradient,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastWatchedEpisode: '',
        lastOpenedAt: new Date().toISOString(),
        userId: getUserId(),
        thumbnailBase64: ytPlaylistData.thumbnail || '',
        thumbnailPath: '',
        genres: ['YouTube', 'Playlist'],
        description: ytPlaylistData.description || ''
      };

      const parsedEps = selectedVideos.map((v, idx) => ({
        episodeNumber: idx + 1,
        fileName: v.title,
        filePath: `youtube://${v.id}`,
        youtubeId: v.id,
        selectedQuality: ytSelectedQuality || 'best',
        durationSeconds: v.durationSeconds || 0,
        durationFormatted: v.durationFormatted || '0:00',
        thumbnailUrl: v.thumbnail,
        isYouTube: true,
        createdAt: Date.now(),
        watchedSeconds: 0,
        lastPositionSeconds: 0,
        isWatched: false,
        isFlagged: false,
        flags: [],
        note: '',
        updatedAt: new Date().toISOString(),
        docId: `ep_yt_${v.id}`
      }));

      upsertLocalAnime({ id: animeId, ...animeData });
      const epObjs = parsedEps.map(({ docId, ...rest }) => ({ id: docId, ...rest }));
      setLocalEpisodes(animeId, epObjs);

      if (!isOffline && db) {
        const batch = writeBatch(db);
        const animeDocRef = doc(db, 'users', getUserId(), 'anime', animeId);
        batch.set(animeDocRef, animeData);
        parsedEps.forEach(({ docId, ...dbData }) => {
          const epDocRef = doc(db, 'users', getUserId(), 'anime', animeId, 'episodes', docId);
          batch.set(epDocRef, dbData);
        });
        await batch.commit();
      }

      setShowAddModal(false);
      setYtPlaylistUrl('');
      setYtPlaylistData(null);
      setYtSelectedVideoIds(new Set());
      setYtError('');
    } catch (err) {
      console.error(err);
      setYtError('Failed to import YouTube Playlist');
    } finally {
      setScanning(false);
    }
  };

  // Browse Directory using API
  const handleBrowseFolder = async () => {
    if (!requireWrite('browse local folders')) return;
    setScanning(true);
    try {
      const response = await fetch('/api/select-folder');
      const data = await response.json();

      if (data.success && data.path) {
        const path = data.path;
        setFolderPath(path);
        const folderName = path.split(/[\\/]/).pop();
        setAnimeTitle(folderName || '');

        const scanRes = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderPath: path })
        });
        const scanData = await scanRes.json();

        if (scanData.success) {
          setScanResult(scanData.episodes);
          setParsedEpsCount(scanData.episodes.length);
          if (!addTotalEpisodes) {
            setAddTotalEpisodes(String(scanData.episodes.length));
          }
          if (!addTotalSeasons) {
            setAddTotalSeasons('1');
          }
        } else {
          alert("Error scanning folder: " + scanData.error);
        }
      } else if (!data.success) {
        alert("Failed to open dialog window automatically. Please type/paste directory path manually.");
      }
    } catch (err) {
      console.error(err);
      alert("Folder dialog error. Please paste the directory path directly.");
    } finally {
      setScanning(false);
    }
  };

  // Scan folder manually
  const handleScan = async () => {
    if (!requireWrite('scan local folders')) return;
    if (!folderPath) return;
    setScanning(true);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: folderPath.trim() })
      });
      const data = await res.json();

      if (data.success) {
        setScanResult(data.episodes);
        setParsedEpsCount(data.episodes.length);
        if (!addTotalEpisodes) {
          setAddTotalEpisodes(String(data.episodes.length));
        }
        if (!addTotalSeasons) {
          setAddTotalSeasons('1');
        }

        if (!animeTitle) {
          const folderName = folderPath.trim().split(/[\\/]/).pop();
          setAnimeTitle(folderName || '');
        }
      } else {
        alert("Error scanning folder: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("Scan request failed: " + err.message);
    } finally {
      setScanning(false);
    }
  };

  // ── Anime Online Search & Details Handlers ──────────────────────────────────
  const handleSearchAnimeOnline = async (e) => {
    if (e) e.preventDefault();
    const q = (animeSearchQuery || animeTitle).trim();
    if (!q) return;

    setAnimeSearching(true);
    setAnimeSearchError('');
    setHasSearchedAnime(true);

    try {
      const res = await fetch(`/api/anime/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.results)) {
        setAnimeSearchResults(data.results);
        if (data.results.length === 0) {
          setAnimeSearchError(`No anime found matching "${q}".`);
        }
      } else {
        setAnimeSearchError(data.error || 'Failed to search anime.');
      }
    } catch (err) {
      console.error('[handleSearchAnimeOnline error]:', err);
      setAnimeSearchError('Network error while searching online.');
    } finally {
      setAnimeSearching(false);
    }
  };

  const handleSelectAnimeOnline = async (item) => {
    setSelectedAnimeOnline(item);
    setAnimeFetchingDetails(true);
    setAnimeSearchError('');

    try {
      const res = await fetch(
        `/api/anime/details?id=${encodeURIComponent(item.id || item.aniListId || '')}&q=${encodeURIComponent(item.title || '')}`
      );
      const data = await res.json();

      if (data.success && data.anime) {
        const a = data.anime;
        setAnimeTitle(a.title || item.title || '');
        setAnimeRomajiTitle(a.romajiTitle || item.romajiTitle || '');
        if (a.overview) setAnimeOverview(a.overview);
        if (a.year) setAnimeYear(a.year);
        if (a.episodes) setAddTotalEpisodes(String(a.episodes));
        if (a.totalSeasons) setAddTotalSeasons(String(a.totalSeasons));

        // Auto-match and select genres (Item 4)
        if (Array.isArray(a.genres) && a.genres.length > 0) {
          const matched = a.genres
            .map((g) =>
              GENRES_LIST.find(
                (gl) =>
                  gl.toLowerCase() === g.toLowerCase() ||
                  gl.toLowerCase().includes(g.toLowerCase()) ||
                  g.toLowerCase().includes(gl.toLowerCase())
              )
            )
            .filter(Boolean);
          const uniqueMatched = Array.from(new Set(matched))
            .filter((g) => g !== 'All')
            .slice(0, 5);
          if (uniqueMatched.length > 0) {
            setAddGenres(uniqueMatched);
          }
        }

        // Cover picture (Item 1 & 3: direct AniList cover picture)
        if (a.coverUrl || a.posterUrl || item.posterUrl) {
          setCoverUrl(a.coverUrl || a.posterUrl || item.posterUrl);
        }

        // Banner picture (Item 2 & 3: AniList and Fanart.tv wide banner)
        if (a.bannerUrl || item.backdropUrl) {
          setAnimeBannerUrl(a.bannerUrl || item.backdropUrl);
        }

        // Title art / Logo (Item 1: Fanart.tv logo)
        if (a.logoUrl) {
          setAnimeLogoUrl(a.logoUrl);
          setEnableAnimeLogo(true);
        }

        setAnimeImages(a.images || { covers: [], banners: [], logos: [] });
      } else {
        setAnimeTitle(item.title || '');
        if (item.posterUrl) setCoverUrl(item.posterUrl);
        if (item.backdropUrl) setAnimeBannerUrl(item.backdropUrl);
        if (item.episodes) setAddTotalEpisodes(String(item.episodes));
        if (Array.isArray(item.genres) && item.genres.length > 0) {
          const matched = item.genres
            .map((g) =>
              GENRES_LIST.find(
                (gl) =>
                  gl.toLowerCase() === g.toLowerCase() ||
                  gl.toLowerCase().includes(g.toLowerCase()) ||
                  g.toLowerCase().includes(gl.toLowerCase())
              )
            )
            .filter(Boolean);
          const uniqueMatched = Array.from(new Set(matched))
            .filter((g) => g !== 'All')
            .slice(0, 5);
          if (uniqueMatched.length > 0) {
            setAddGenres(uniqueMatched);
          }
        }
      }
    } catch (err) {
      console.error('[handleSelectAnimeOnline error]:', err);
      setAnimeTitle(item.title || '');
      if (item.posterUrl) setCoverUrl(item.posterUrl);
      if (item.backdropUrl) setAnimeBannerUrl(item.backdropUrl);
    } finally {
      setAnimeFetchingDetails(false);
    }
  };

  const handleAnimeCoverUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCoverUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAnimeBannerUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAnimeBannerUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAnimeLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAnimeLogoUrl(ev.target.result);
      setEnableAnimeLogo(true);
    };
    reader.readAsDataURL(file);
  };

  // Add Anime
  const handleAddAnime = async (e) => {
    if (e?.preventDefault) e.preventDefault(); if (!requireWrite('add an anime')) return;
    e.preventDefault();
    const cleanPath = folderPath.trim();
    if (!cleanPath || !animeTitle.trim() || scanResult.length === 0) {
      alert('Please select/enter a valid folder, input a title, and scan files first.');
      return;
    }

    setScanning(true);
    try {
      let animeId = slugify(animeTitle.trim());
      if (!animeId) {
        animeId = `anime_${Date.now()}`;
      } else {
        const isDuplicate = animes.some(a => a.id === animeId);
        if (isDuplicate) {
          animeId = `${animeId}-${Math.floor(Math.random() * 1000)}`;
        }
      }
      const randomGradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];

      const totalSeasonsVal = addTotalSeasons ? parseInt(addTotalSeasons, 10) : 1;
      const totalEpisodesVal = addTotalEpisodes ? parseInt(addTotalEpisodes, 10) : scanResult.length;

      const animeData = {
        title: animeTitle.trim(),
        romajiTitle: animeRomajiTitle || '',
        japaneseTitle: animeRomajiTitle || '',
        folderPath: cleanPath,
        episodeCount: scanResult.length,
        totalSeasons: totalSeasonsVal,
        totalEpisodes: totalEpisodesVal,
        year: animeYear || new Date().getFullYear().toString(),
        description: animeOverview || '',
        progressPercent: 0,
        coverGradient: randomGradient,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastWatchedEpisode: '',
        lastOpenedAt: new Date().toISOString(),
        userId: getUserId(),
        thumbnailBase64: coverUrl || '',
        coverUrl: coverUrl || '',
        posterUrl: coverUrl || '',
        bannerUrl: animeBannerUrl || '',
        backdropUrl: animeBannerUrl || '',
        logoUrl: enableAnimeLogo ? (animeLogoUrl || '') : '',
        genres: addGenres,
      };

      const processedEps = processScannedFiles(scanResult, cleanPath, namingPattern);
      const parsedEps = processedEps.map((ep) => ({
        episodeNumber: ep.episodeNumber,
        fileName: ep.fileName,
        filePath: ep.filePath,
        createdAt: ep.createdAt || Date.now(),
        watchedSeconds: 0,
        durationSeconds: 0,
        lastPositionSeconds: 0,
        isWatched: false,
        isFlagged: false,
        flags: [],
        note: '',
        updatedAt: new Date().toISOString(),
        docId: ep.docId,
        isOffPattern: ep.isOffPattern || false,
      }));

      const sortedEps = sortEpisodes(parsedEps);

      upsertLocalAnime({ id: animeId, ...animeData });
      const epObjs = sortedEps.map(({ docId, ...rest }) => ({ id: docId, ...rest }));
      setLocalEpisodes(animeId, epObjs);

      if (!isOffline && db) {
        const batch = writeBatch(db);
        const animeDocRef = doc(db, 'users', getUserId(), 'anime', animeId);
        batch.set(animeDocRef, animeData);
        sortedEps.forEach(({ docId, ...dbData }) => {
          const epDocRef = doc(db, 'users', getUserId(), 'anime', animeId, 'episodes', docId);
          batch.set(epDocRef, dbData);
        });
        await batch.commit();
      } else {
        addToDirtyQueue({
          type: 'SET_ANIME',
          dedupeKey: `SET_ANIME_${animeId}`,
          payload: { id: animeId, ...animeData },
        });
        addToDirtyQueue({
          type: 'SET_EPISODES_BATCH',
          dedupeKey: `SET_EPISODES_BATCH_${animeId}`,
          payload: { animeId, animeUserId: getUserId(), episodes: epObjs },
        });
      }

      // Trigger notification for added anime with cinematic banner
      if (typeof window !== 'undefined') {
        const notifAnimeTitle = animeTitle.trim();
        const notifAnimeId = animeId;
        const notifBackdrop = animeBannerUrl || coverUrl || '';
        const notifPoster = coverUrl || '';
        const notifLogo = enableAnimeLogo ? (animeLogoUrl || null) : null;
        const notifGenres = addGenres || [];
        const notifYear = animeYear || new Date().getFullYear().toString();
        const notifDuration = sortedEps.length ? `${sortedEps.length} Episodes` : '';
        const notifOverview = animeOverview || '';

        import('../utils/notifications').then(({ triggerAppEventNotification }) => {
          triggerAppEventNotification('anime_added', {
            title: notifAnimeTitle,
            id: notifAnimeId,
            url: `/anime/${notifAnimeId}`,
            backdropUrl: notifBackdrop,
            posterUrl: notifPoster,
            logoUrl: notifLogo,
            genres: notifGenres,
            year: notifYear,
            duration: notifDuration,
            overview: notifOverview,
          });
        }).catch((err) => console.warn('[Notification] Anime notify error:', err));
      }

      setShowAddModal(false);
      setFolderPath('');
      setAnimeTitle('');
      setAnimeRomajiTitle('');
      setAnimeOverview('');
      setAnimeYear('');
      setCoverUrl('');
      setAnimeBannerUrl('');
      setAnimeLogoUrl('');
      setEnableAnimeLogo(false);
      setAnimeImages({ covers: [], banners: [], logos: [] });
      setSelectedAnimeOnline(null);
      setAnimeSearchQuery('');
      setAnimeSearchResults([]);
      setAnimeSearchError('');
      setAddGenres([]);
      setAddTotalSeasons('1');
      setAddTotalEpisodes('');
      setScanResult([]);
      setNamingPattern('auto');
      setParsedEpsCount(0);
    } catch (err) {
      console.error(err);
      alert('Failed to track anime: ' + err.message);
    } finally {
      setScanning(false);
    }
  };

  // Delete Anime
  const handleDeleteAnime = async (anime, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete an anime')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm('Are you sure you want to stop tracking this anime? Progress and notes will be deleted.')) return;
    try {
      const animeId = anime.id;
      const targetUserId = anime.userId || currentUser?.uid || getUserId();
      deleteLocalAnime(animeId);
      setAnimes(prev => prev.filter(a => a.id !== animeId));
      if (!isOffline && db && targetUserId) {
        await deleteDoc(doc(db, 'users', targetUserId, 'anime', animeId));
      } else {
        addToDirtyQueue({ type: 'DELETE_ANIME', dedupeKey: `DELETE_ANIME_${animeId}`, payload: { id: animeId, userId: targetUserId } });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Toggle Anime Completed / Incomplete
  const handleToggleAnimeComplete = async (animeItem) => {
    if (!requireWrite('update anime watch status')) return;
    if (!animeItem) return;
    const currentPct = getAnimeProgressPercent(animeItem);
    const shouldMarkComplete = currentPct < 100;

    const eps = getLocalEpisodes(animeItem.id) || [];
    if (eps.length > 0) {
      const updatedEps = eps.map(e => ({
        ...e,
        isWatched: shouldMarkComplete,
        watchedSeconds: shouldMarkComplete ? (e.durationSeconds || 1440) : 0,
        lastPositionSeconds: shouldMarkComplete ? (e.durationSeconds || 1440) : 0,
        updatedAt: new Date().toISOString()
      }));
      setLocalEpisodes(animeItem.id, updatedEps);
    }

    const updatedAnime = {
      ...animeItem,
      progressPercent: shouldMarkComplete ? 100 : 0,
      watchStatus: shouldMarkComplete ? 'Completed' : 'Watching',
      completed: shouldMarkComplete,
      isWatched: shouldMarkComplete,
      updatedAt: new Date().toISOString()
    };

    upsertLocalAnime(updatedAnime);
    setAnimes(prev => prev.map(a => a.id === animeItem.id ? updatedAnime : a));

    const targetUserId = animeItem.userId || currentUser?.uid || getUserId();
    if (targetUserId && db && !isOffline) {
      try {
        await setDoc(doc(db, 'users', targetUserId, 'anime', animeItem.id), {
          progressPercent: shouldMarkComplete ? 100 : 0,
          watchStatus: shouldMarkComplete ? 'Completed' : 'Watching',
          completed: shouldMarkComplete,
          isWatched: shouldMarkComplete,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.warn('Failed to sync anime status to firestore:', err);
      }
    }
  };

  // ── Manga Actions ───────────────────────────────────────────────────────────
  const handleBrowseMangaFolder = async () => {
    if (!requireWrite('browse manga folders')) return;
    setMangaScanning(true);
    try {
      const response = await fetch('/api/select-folder');
      const data = await response.json();
      if (data.success && data.path) {
        const path = data.path;
        setMangaFolderPath(path);
        const folderName = path.split(/[\\/]/).pop();
        setMangaTitle(folderName || '');

        const scanRes = await fetch('/api/manga/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderPath: path }),
        });
        const scanData = await scanRes.json();
        if (scanData.success) {
          setMangaScanResult(scanData.chapters);
        } else {
          alert("Error scanning folder: " + scanData.error);
        }
      }
    } catch (err) {
      console.error(err);
      alert("Folder dialog error. Please paste the directory path directly.");
    } finally {
      setMangaScanning(false);
    }
  };

  const handleScanManga = async () => {
    if (!requireWrite('scan manga folders')) return;
    if (!mangaFolderPath) return;
    setMangaScanning(true);
    try {
      const res = await fetch('/api/manga/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: mangaFolderPath.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setMangaScanResult(data.chapters);
        if (!mangaTitle) {
          const folderName = mangaFolderPath.trim().split(/[\\/]/).pop();
          setMangaTitle(folderName || '');
        }
      } else {
        alert("Error scanning manga folder: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("Scan request failed: " + err.message);
    } finally {
      setMangaScanning(false);
    }
  };

  // ── Manga Online Search & Details Handlers ──────────────────────────────────
  const handleSearchMangaOnline = async (e) => {
    if (e) e.preventDefault();
    const q = (mangaSearchQuery || mangaTitle || '').trim();
    if (!q) return;

    setMangaSearching(true);
    setMangaSearchError('');
    setHasSearchedManga(true);

    try {
      const res = await fetch(`/api/manga/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.results)) {
        setMangaSearchResults(data.results);
        if (data.results.length === 0) {
          setMangaSearchError(`No manga found matching "${q}".`);
        }
      } else {
        setMangaSearchError(data.error || 'Failed to search manga.');
      }
    } catch (err) {
      console.error('[handleSearchMangaOnline error]:', err);
      setMangaSearchError('Network error while searching online.');
    } finally {
      setMangaSearching(false);
    }
  };

  const handleSelectMangaOnline = async (item) => {
    setSelectedMangaOnline(item);
    setMangaFetchingDetails(true);
    setMangaSearchError('');

    try {
      const res = await fetch(
        `/api/manga/details?id=${encodeURIComponent(item.id || item.aniListId || '')}&q=${encodeURIComponent(item.title || '')}`
      );
      const data = await res.json();

      if (data.success && data.manga) {
        const m = data.manga;
        setMangaTitle(m.title || item.title || '');
        setMangaRomajiTitle(m.romajiTitle || item.romajiTitle || '');
        if (m.synopsis || m.overview) setMangaDescription(m.synopsis || m.overview);
        if (m.year) setMangaYear(String(m.year));
        if (m.chapters) setMangaTotalChapters(String(m.chapters));
        if (m.volumes) setMangaTotalVolumes(String(m.volumes));

        // Auto-match and select genres (Requirement 4)
        if (Array.isArray(m.genres) && m.genres.length > 0) {
          const matched = m.genres
            .map((g) =>
              GENRES_LIST.find(
                (gl) =>
                  gl.toLowerCase() === g.toLowerCase() ||
                  gl.toLowerCase().includes(g.toLowerCase()) ||
                  g.toLowerCase().includes(gl.toLowerCase())
              )
            )
            .filter(Boolean);
          const uniqueMatched = Array.from(new Set(matched))
            .filter((g) => g !== 'All')
            .slice(0, 5);
          if (uniqueMatched.length > 0) {
            setMangaGenres(uniqueMatched);
          }
        }

        // Cover picture (Item 1 & 3: direct AniList cover picture)
        if (m.coverUrl || m.posterUrl || item.posterUrl) {
          setMangaCoverUrl(m.coverUrl || m.posterUrl || item.posterUrl);
        }

        // Banner picture (Item 2 & 3: AniList and Fanart.tv wide banner)
        if (m.bannerUrl || item.backdropUrl) {
          setMangaBannerUrl(m.bannerUrl || item.backdropUrl);
        }

        // Title art / Logo (Item 1: Fanart.tv logo)
        if (m.logoUrl) {
          setMangaLogoUrl(m.logoUrl);
          setEnableMangaLogo(true);
        }

        setMangaImages(m.images || { covers: [], banners: [], logos: [] });
      } else {
        setMangaTitle(item.title || '');
        if (item.posterUrl) setMangaCoverUrl(item.posterUrl);
        if (item.backdropUrl) setMangaBannerUrl(item.backdropUrl);
        if (item.chapters) setMangaTotalChapters(String(item.chapters));
        if (item.volumes) setMangaTotalVolumes(String(item.volumes));
        if (Array.isArray(item.genres) && item.genres.length > 0) {
          const matched = item.genres
            .map((g) =>
              GENRES_LIST.find(
                (gl) =>
                  gl.toLowerCase() === g.toLowerCase() ||
                  gl.toLowerCase().includes(g.toLowerCase()) ||
                  g.toLowerCase().includes(gl.toLowerCase())
              )
            )
            .filter(Boolean);
          const uniqueMatched = Array.from(new Set(matched))
            .filter((g) => g !== 'All')
            .slice(0, 5);
          if (uniqueMatched.length > 0) {
            setMangaGenres(uniqueMatched);
          }
        }
      }
    } catch (err) {
      console.error('[handleSelectMangaOnline error]:', err);
      setMangaTitle(item.title || '');
      if (item.posterUrl) setMangaCoverUrl(item.posterUrl);
      if (item.backdropUrl) setMangaBannerUrl(item.backdropUrl);
    } finally {
      setMangaFetchingDetails(false);
    }
  };

  const handleMangaCoverUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setMangaCoverUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleMangaBannerUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setMangaBannerUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleMangaLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setMangaLogoUrl(ev.target.result);
      setEnableMangaLogo(true);
    };
    reader.readAsDataURL(file);
  };

  const handleFetchMangaOnline = async () => {
    const query = (mangaTitle || '').trim();
    if (!query) {
      setMangaOnlineMessage('Please enter a manga title first.');
      setTimeout(() => setMangaOnlineMessage(''), 3000);
      return;
    }
    setFetchingMangaOnline(true);
    setMangaOnlineMessage('Searching online for manga info...');
    try {
      const res = await fetch(`/api/manga-rating?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (data.success) {
        if (data.synopsis) {
          setMangaDescription(data.synopsis);
        }
        if (data.volumes) {
          setMangaTotalVolumes(String(data.volumes));
        }
        if (data.chapters) {
          setMangaTotalChapters(String(data.chapters));
        }
        if (data.imageUrl && !mangaCoverUrl) {
          setMangaCoverUrl(data.imageUrl);
        }
        if (Array.isArray(data.genres) && data.genres.length > 0) {
          setMangaGenres(prev => {
            const set = new Set(prev);
            data.genres.forEach(g => {
              const matched = GENRES_LIST.find(gl => gl.toLowerCase() === g.toLowerCase());
              if (matched && matched !== 'All') set.add(matched);
            });
            return Array.from(set);
          });
        }
        const infoParts = [];
        if (data.volumes) infoParts.push(`${data.volumes} vols`);
        if (data.chapters) infoParts.push(`${data.chapters} chs`);
        const infoStr = infoParts.length > 0 ? ` (${infoParts.join(', ')})` : '';
        setMangaOnlineMessage(`✓ Auto-filled details from ${data.source || 'Online'}${infoStr}`);
      } else {
        setMangaOnlineMessage(data.error || 'No manga found online.');
      }
    } catch (err) {
      setMangaOnlineMessage('Fetch failed: ' + err.message);
    } finally {
      setFetchingMangaOnline(false);
      setTimeout(() => setMangaOnlineMessage(''), 5000);
    }
  };

  const handleAddManga = async (e) => {
    if (e?.preventDefault) e.preventDefault(); if (!requireWrite('add a manga')) return;
    e.preventDefault();
    const cleanPath = mangaFolderPath.trim();
    if (!cleanPath || !mangaTitle.trim() || mangaScanResult.length === 0) {
      alert('Please select/enter a valid folder, input a title, and scan PDF files first.');
      return;
    }

    setMangaScanning(true);
    try {
      let mangaId = slugify(mangaTitle.trim());
      if (!mangaId) {
        mangaId = `manga_${Date.now()}`;
      } else {
        const isDuplicate = mangas.some(m => m.id === mangaId);
        if (isDuplicate) {
          mangaId = `${mangaId}-${Math.floor(Math.random() * 1000)}`;
        }
      }
      const randomGradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];

      const totalChs = mangaTotalChapters ? parseInt(mangaTotalChapters, 10) : mangaScanResult.length;
      const totalVols = mangaTotalVolumes ? parseInt(mangaTotalVolumes, 10) : null;
      const mangaData = {
        title: mangaTitle.trim(),
        romajiTitle: mangaRomajiTitle || '',
        year: mangaYear || '',
        folderPath: cleanPath,
        chapterCount: mangaScanResult.length,
        totalChapters: totalChs,
        volumes: totalVols,
        totalVolumes: totalVols,
        description: mangaDescription.trim(),
        synopsis: mangaDescription.trim(),
        progressPercent: 0,
        coverGradient: randomGradient,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastReadChapter: '',
        lastReadPage: 1,
        lastOpenedAt: new Date().toISOString(),
        userId: getUserId(),
        thumbnailBase64: mangaCoverUrl || '',
        coverUrl: mangaCoverUrl || '',
        posterUrl: mangaCoverUrl || '',
        bannerUrl: mangaBannerUrl || '',
        backdropUrl: mangaBannerUrl || '',
        logoUrl: enableMangaLogo ? (mangaLogoUrl || '') : '',
        genres: mangaGenres,
        type: 'manga',
      };

      const parsedChapters = mangaScanResult.map((ch, idx) => ({
        id: `chap_${idx + 1}_${encodeURIComponent(ch.name || ch.fileName)}`,
        chapterNumber: ch.chapterNumber !== undefined ? ch.chapterNumber : idx + 1,
        name: ch.name || ch.fileName,
        fileName: ch.fileName || ch.name,
        filePath: ch.filePath,
        size: ch.size || 0,
        createdAt: ch.createdAt || Date.now(),
        lastPage: 1,
        progress: 0,
        isRead: false,
        isFlagged: false,
        flags: [],
        note: '',
        updatedAt: new Date().toISOString(),
      }));

      upsertLocalManga({ id: mangaId, ...mangaData });
      setLocalChapters(mangaId, parsedChapters);
      setMangas(prev => [{ id: mangaId, ...mangaData }, ...prev]);

      if (!isOffline && db) {
        const batch = writeBatch(db);
        const mangaDocRef = doc(db, 'users', getUserId(), 'mangas', mangaId);
        batch.set(mangaDocRef, mangaData);
        parsedChapters.forEach((ch) => {
          const chDocRef = doc(db, 'users', getUserId(), 'mangas', mangaId, 'chapters', ch.id);
          batch.set(chDocRef, ch);
        });
        await batch.commit();
      } else {
        addToDirtyQueue({
          type: 'SET_MANGA',
          dedupeKey: `SET_MANGA_${mangaId}`,
          payload: { id: mangaId, ...mangaData },
        });
        addToDirtyQueue({
          type: 'SET_CHAPTERS_BATCH',
          dedupeKey: `SET_CHAPTERS_BATCH_${mangaId}`,
          payload: { mangaId, mangaUserId: getUserId(), chapters: parsedChapters },
        });
      }

      // Trigger notification for added manga with cinematic banner
      if (typeof window !== 'undefined') {
        const notifMangaTitle = mangaTitle.trim();
        const notifMangaId = mangaId;
        const notifBackdrop = mangaBannerUrl || mangaCoverUrl || '';
        const notifPoster = mangaCoverUrl || '';
        const notifLogo = enableMangaLogo ? (mangaLogoUrl || null) : null;
        const notifGenres = mangaGenres || [];
        const notifYear = mangaYear || '';
        const notifDuration = parsedChapters.length ? `${parsedChapters.length} Chapters` : '';
        const notifOverview = mangaDescription || '';

        import('../utils/notifications').then(({ triggerAppEventNotification }) => {
          triggerAppEventNotification('manga_added', {
            title: notifMangaTitle,
            id: notifMangaId,
            url: `/manga/${notifMangaId}`,
            backdropUrl: notifBackdrop,
            posterUrl: notifPoster,
            logoUrl: notifLogo,
            genres: notifGenres,
            year: notifYear,
            duration: notifDuration,
            overview: notifOverview,
          });
        }).catch((err) => console.warn('[Notification] Manga notify error:', err));
      }

      setShowAddModal(false);
      setShowAddMangaModal(false);
      setMangaFolderPath('');
      setMangaTitle('');
      setMangaRomajiTitle('');
      setMangaYear('');
      setMangaCoverUrl('');
      setMangaBannerUrl('');
      setMangaLogoUrl('');
      setEnableMangaLogo(false);
      setMangaImages({ covers: [], banners: [], logos: [] });
      setSelectedMangaOnline(null);
      setMangaSearchQuery('');
      setMangaSearchResults([]);
      setMangaSearchError('');
      setHasSearchedManga(false);
      setMangaGenres([]);
      setMangaScanResult([]);
      setMangaDescription('');
      setMangaTotalVolumes('');
      setMangaTotalChapters('');
      setMangaOnlineMessage('');
    } catch (err) {
      console.error(err);
      alert('Error adding manga: ' + err.message);
    } finally {
      setMangaScanning(false);
    }
  };

  const handleDeleteManga = async (mangaItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete a manga')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm('Are you sure you want to stop tracking this manga?')) return;
    try {
      const mangaId = mangaItem.id;
      const targetUserId = mangaItem.userId || currentUser.uid;
      deleteLocalManga(mangaId);
      setMangas(prev => prev.filter(m => m.id !== mangaId));
      if (!isOffline && db) {
        await deleteDoc(doc(db, 'users', targetUserId, 'mangas', mangaId));
      } else {
        addToDirtyQueue({ type: 'DELETE_MANGA', dedupeKey: `DELETE_MANGA_${mangaId}`, payload: { id: mangaId, userId: targetUserId } });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleMangaWatched = async (mangaItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('update manga read status')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    try {
      const isCurrentlyWatched = Boolean(mangaItem.isWatched || mangaItem.progressPercent === 100);
      const shouldComplete = !isCurrentlyWatched;
      const mangaId = mangaItem.id;
      const targetUserId = mangaItem.userId || currentUser?.uid || getUserId();

      const localChs = getLocalChapters(mangaId);
      const updatedChapters = (localChs || []).map(ch => ({
        ...ch,
        isRead: shouldComplete,
        isWatched: shouldComplete,
        progress: shouldComplete ? 100 : 0,
        lastPage: shouldComplete ? (ch.totalPages || 1) : 1,
        updatedAt: new Date().toISOString(),
      }));
      setLocalChapters(mangaId, updatedChapters);

      const updatedManga = {
        ...mangaItem,
        isWatched: shouldComplete,
        isCompleted: shouldComplete,
        progressPercent: shouldComplete ? 100 : 0,
        completedChapters: shouldComplete ? updatedChapters.length : 0,
        status: shouldComplete ? 'completed' : 'ready',
        updatedAt: new Date().toISOString(),
      };
      upsertLocalManga(updatedManga);
      setMangas(prev => prev.map(m => m.id === mangaId ? updatedManga : m));

      if (!isOffline && db && targetUserId) {
        let batch = writeBatch(db);
        let bCount = 0;

        for (const ch of updatedChapters) {
          const chId = ch.id || `manga_${mangaId}_${encodeURIComponent(ch.name || ch.fileName || '')}`;
          const chRef = doc(db, 'users', targetUserId, 'mangas', mangaId, 'chapters', chId);
          batch.set(chRef, {
            ...ch,
            isRead: shouldComplete,
            isWatched: shouldComplete,
            progress: shouldComplete ? 100 : 0,
            lastPage: shouldComplete ? (ch.totalPages || 1) : 1,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          bCount++;
          if (bCount >= 450) {
            await batch.commit();
            batch = writeBatch(db);
            bCount = 0;
          }
        }

        const mRef = doc(db, 'users', targetUserId, 'mangas', mangaId);
        batch.set(mRef, {
          progressPercent: shouldComplete ? 100 : 0,
          completedChapters: shouldComplete ? updatedChapters.length : 0,
          isWatched: shouldComplete,
          isCompleted: shouldComplete,
          status: updatedManga.status,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
        await batch.commit();
      } else {
        addToDirtyQueue({
          type: 'SET_CHAPTERS_BATCH',
          dedupeKey: `SET_CHAPTERS_BATCH_${mangaId}`,
          payload: { mangaId, mangaUserId: targetUserId, chapters: updatedChapters },
        });
        addToDirtyQueue({
          type: 'SET_MANGA',
          dedupeKey: `SET_MANGA_${mangaId}`,
          payload: { id: mangaId, userId: targetUserId, ...updatedManga },
        });
      }
    } catch (err) {
      console.error('Error toggling manga watched:', err);
    }
  };

  const handleNewMangaCoverUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingMangaCover(true);
    try {
      const url = await uploadToImgBB(file);
      setMangaCoverUrl(url);
    } catch (err) {
      console.error(err);
      alert('Failed to upload image: ' + err.message);
    } finally {
      setUploadingMangaCover(false);
    }
  };

  const handleMangaCoverBrowse = async () => {
    try {
      const pickRes = await fetch('/api/select-image');
      const pickData = await pickRes.json();
      if (pickData.success && pickData.path) {
        setMangaCoverUrl(pickData.path);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // ── Audio Stories Actions ──────────────────────────────────────────────────
  const handleBrowseAudioStoryFolder = async () => {
    if (!requireWrite('browse audio folders')) return;
    setAudioStoryScanning(true);
    try {
      const response = await fetch('/api/select-folder');
      const data = await response.json();
      if (data.success && data.path) {
        const path = data.path;
        setAudioStoryFolderPath(path);
        const folderName = path.split(/[\\/]/).pop();
        setAudioStoryTitle(folderName || '');

        const scanRes = await fetch('/api/audio-story/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderPath: path }),
        });
        const scanData = await scanRes.json();
        if (scanData.success) {
          setAudioStoryScanResult(scanData.tracks || []);
        } else {
          alert("Error scanning folder: " + scanData.error);
        }
      }
    } catch (err) {
      console.error(err);
      alert("Folder dialog error. Please paste the directory path directly.");
    } finally {
      setAudioStoryScanning(false);
    }
  };

  const handleScanAudioStory = async () => {
    if (!requireWrite('scan audio folders')) return;
    if (!audioStoryFolderPath) return;
    setAudioStoryScanning(true);
    try {
      const res = await fetch('/api/audio-story/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: audioStoryFolderPath.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setAudioStoryScanResult(data.tracks || []);
        if (!audioStoryTitle) {
          const folderName = audioStoryFolderPath.trim().split(/[\\/]/).pop();
          setAudioStoryTitle(folderName || '');
        }
      } else {
        alert("Error scanning folder: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("Scan request failed: " + err.message);
    } finally {
      setAudioStoryScanning(false);
    }
  };

  const handleFetchAudioStoryOnline = async () => {
    const query = (audioStoryTitle || '').trim();
    if (!query) {
      setAudioStoryOnlineMessage('Please enter a story title first.');
      setTimeout(() => setAudioStoryOnlineMessage(''), 3000);
      return;
    }
    setFetchingAudioOnline(true);
    setAudioStoryOnlineMessage('Searching online for story details...');
    try {
      const res = await fetch(`/api/anime-rating?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (data.success) {
        if (data.synopsis) setAudioStoryDescription(data.synopsis);
        if (data.imageUrl && !audioStoryCoverUrl) setAudioStoryCoverUrl(data.imageUrl);
        if (Array.isArray(data.genres) && data.genres.length > 0) {
          setAudioStoryGenres(prev => {
            const set = new Set(prev);
            data.genres.forEach(g => {
              const matched = GENRES_LIST.find(gl => gl.toLowerCase() === g.toLowerCase());
              if (matched && matched !== 'All') set.add(matched);
            });
            return Array.from(set);
          });
        }
        setAudioStoryOnlineMessage(`✓ Auto-filled details from ${data.source || 'Online'}`);
      } else {
        const mRes = await fetch(`/api/manga-rating?q=${encodeURIComponent(query)}`);
        const mData = await mRes.json();
        if (mData.success) {
          if (mData.synopsis) setAudioStoryDescription(mData.synopsis);
          if (mData.imageUrl && !audioStoryCoverUrl) setAudioStoryCoverUrl(mData.imageUrl);
          setAudioStoryOnlineMessage(`✓ Auto-filled details from ${mData.source || 'Online'}`);
        } else {
          setAudioStoryOnlineMessage('No story found online. You can enter details manually.');
        }
      }
    } catch (err) {
      setAudioStoryOnlineMessage('Fetch failed: ' + err.message);
    } finally {
      setFetchingAudioOnline(false);
      setTimeout(() => setAudioStoryOnlineMessage(''), 5000);
    }
  };

  const handleAddAudioStory = async (e) => {
    if (e?.preventDefault) e.preventDefault(); if (!requireWrite('add an audio story')) return;
    e.preventDefault();
    const cleanPath = audioStoryFolderPath.trim();
    if (!cleanPath || !audioStoryTitle.trim() || audioStoryScanResult.length === 0) {
      alert('Please select a valid folder, input a title, and scan audio/video files first.');
      return;
    }

    setAudioStoryScanning(true);
    try {
      let storyId = slugify(audioStoryTitle.trim());
      if (!storyId) {
        storyId = `audio_${Date.now()}`;
      } else {
        const isDuplicate = audioStories.some(s => s.id === storyId);
        if (isDuplicate) {
          storyId = `${storyId}-${Math.floor(Math.random() * 1000)}`;
        }
      }
      const randomGradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];
      const totalTrks = audioStoryTotalTracks ? parseInt(audioStoryTotalTracks, 10) : audioStoryScanResult.length;

      const storyData = {
        title: audioStoryTitle.trim(),
        folderPath: cleanPath,
        trackCount: audioStoryScanResult.length,
        totalTracks: totalTrks,
        description: audioStoryDescription.trim(),
        synopsis: audioStoryDescription.trim(),
        progressPercent: 0,
        coverGradient: randomGradient,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastPlayedTrack: '',
        lastOpenedAt: new Date().toISOString(),
        userId: getUserId(),
        thumbnailBase64: audioStoryCoverUrl || '',
        genres: audioStoryGenres,
        type: 'audio-story',
      };

      const parsedTracks = audioStoryScanResult.map((tr, idx) => ({
        id: `track_${idx + 1}_${encodeURIComponent(tr.name || tr.fileName)}`,
        trackNumber: tr.trackNumber !== undefined ? tr.trackNumber : idx + 1,
        episodeNumber: tr.trackNumber !== undefined ? tr.trackNumber : idx + 1,
        name: tr.name || tr.fileName,
        fileName: tr.fileName || tr.name,
        filePath: tr.filePath,
        size: tr.size || 0,
        isVideo: Boolean(tr.isVideo),
        fileType: tr.fileType || (tr.isVideo ? 'video' : 'audio'),
        ext: tr.ext || '',
        createdAt: tr.createdAt || Date.now(),
        progress: 0,
        progressPercent: 0,
        isWatched: false,
        flags: [],
        note: '',
        updatedAt: new Date().toISOString(),
      }));

      upsertLocalAudioStory({ id: storyId, ...storyData });
      setLocalAudioTracks(storyId, parsedTracks);
      setAudioStories(prev => [{ id: storyId, ...storyData }, ...prev]);

      if (!isOffline && db) {
        const batch = writeBatch(db);
        const storyDocRef = doc(db, 'users', getUserId(), 'audioStories', storyId);
        batch.set(storyDocRef, storyData);
        parsedTracks.forEach((tr) => {
          const trDocRef = doc(db, 'users', getUserId(), 'audioStories', storyId, 'tracks', tr.id);
          batch.set(trDocRef, tr);
        });
        await batch.commit();
      } else {
        addToDirtyQueue({
          type: 'SET_AUDIO_STORY',
          dedupeKey: `SET_AUDIO_STORY_${storyId}`,
          payload: { id: storyId, ...storyData },
        });
        addToDirtyQueue({
          type: 'SET_AUDIO_TRACKS_BATCH',
          dedupeKey: `SET_AUDIO_TRACKS_BATCH_${storyId}`,
          payload: { storyId, storyUserId: getUserId(), tracks: parsedTracks },
        });
      }

      // Trigger notification for added audio story / audiobook with banner
      if (typeof window !== 'undefined') {
        const notifStoryTitle = storyTitle.trim();
        const notifStoryId = storyId;
        const notifCover = audioStoryCoverUrl || '';
        const notifGenres = audioStoryGenres || [];
        const notifDuration = parsedTracks.length ? `${parsedTracks.length} Tracks` : '';
        const notifOverview = audioStoryDescription || '';

        import('../utils/notifications').then(({ triggerAppEventNotification }) => {
          triggerAppEventNotification('audio_story_added', {
            title: notifStoryTitle,
            id: notifStoryId,
            url: `/audio-story/${notifStoryId}`,
            backdropUrl: notifCover,
            posterUrl: notifCover,
            genres: notifGenres,
            duration: notifDuration,
            overview: notifOverview,
          });
        }).catch((err) => console.warn('[Notification] Audio story notify error:', err));
      }

      setShowAddAudioStoryModal(false);
      setAudioStoryFolderPath('');
      setAudioStoryTitle('');
      setAudioStoryCoverUrl('');
      setAudioStoryGenres([]);
      setAudioStoryScanResult([]);
      setAudioStoryDescription('');
      setAudioStoryTotalTracks('');
      setAudioStoryOnlineMessage('');
    } catch (err) {
      console.error(err);
      alert('Error adding audio story: ' + err.message);
    } finally {
      setAudioStoryScanning(false);
    }
  };

  const handleDeleteAudioStory = async (storyItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete an audio story')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm('Are you sure you want to stop tracking this audio story?')) return;
    try {
      const storyId = storyItem.id;
      const targetUserId = storyItem.userId || currentUser?.uid || getUserId();
      deleteLocalAudioStory(storyId);
      setAudioStories(prev => prev.filter(s => s.id !== storyId));
      if (!isOffline && db) {
        await deleteDoc(doc(db, 'users', targetUserId, 'audioStories', storyId));
      } else {
        addToDirtyQueue({
          type: 'DELETE_AUDIO_STORY',
          dedupeKey: `DELETE_AUDIO_STORY_${storyId}`,
          payload: { id: storyId, userId: targetUserId }
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleAudioStoryWatched = async (storyItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('update audio story status')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    try {
      const isCurrentlyWatched = Boolean(storyItem.isWatched || storyItem.progressPercent === 100);
      const shouldComplete = !isCurrentlyWatched;
      const storyId = storyItem.id;
      const targetUserId = storyItem.userId || currentUser?.uid || getUserId();

      const localTrks = getLocalAudioTracks(storyId);
      const updatedTracks = (localTrks || []).map(tr => ({
        ...tr,
        isWatched: shouldComplete,
        progressPercent: shouldComplete ? 100 : 0,
        updatedAt: new Date().toISOString(),
      }));
      setLocalAudioTracks(storyId, updatedTracks);

      const updatedStory = {
        ...storyItem,
        isWatched: shouldComplete,
        isCompleted: shouldComplete,
        progressPercent: shouldComplete ? 100 : 0,
        completedTracks: shouldComplete ? updatedTracks.length : 0,
        status: shouldComplete ? 'completed' : 'ready',
        updatedAt: new Date().toISOString(),
      };
      upsertLocalAudioStory(updatedStory);
      setAudioStories(prev => prev.map(s => s.id === storyId ? updatedStory : s));

      if (!isOffline && db && targetUserId) {
        let batch = writeBatch(db);
        let bCount = 0;

        for (const tr of updatedTracks) {
          const trDocRef = doc(db, 'users', targetUserId, 'audioStories', storyId, 'tracks', tr.id);
          batch.set(trDocRef, {
            ...tr,
            isWatched: shouldComplete,
            progressPercent: shouldComplete ? 100 : 0,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          bCount++;
          if (bCount >= 450) {
            await batch.commit();
            batch = writeBatch(db);
            bCount = 0;
          }
        }

        const sRef = doc(db, 'users', targetUserId, 'audioStories', storyId);
        batch.set(sRef, {
          progressPercent: shouldComplete ? 100 : 0,
          completedTracks: shouldComplete ? updatedTracks.length : 0,
          isWatched: shouldComplete,
          isCompleted: shouldComplete,
          status: updatedStory.status,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
        await batch.commit();
      } else {
        addToDirtyQueue({
          type: 'SET_AUDIO_TRACKS_BATCH',
          dedupeKey: `SET_AUDIO_TRACKS_BATCH_${storyId}`,
          payload: { storyId, storyUserId: targetUserId, tracks: updatedTracks },
        });
        addToDirtyQueue({
          type: 'SET_AUDIO_STORY',
          dedupeKey: `SET_AUDIO_STORY_${storyId}`,
          payload: { id: storyId, userId: targetUserId, ...updatedStory },
        });
      }
    } catch (err) {
      console.error('Error toggling audio story watched:', err);
    }
  };

  const handleNewAudioCoverUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingAudioCover(true);
    try {
      const url = await uploadToImgBB(file);
      setAudioStoryCoverUrl(url);
    } catch (err) {
      console.error(err);
      alert('Failed to upload image: ' + err.message);
    } finally {
      setUploadingAudioCover(false);
    }
  };

  const handleAudioCoverBrowse = async () => {
    try {
      const pickRes = await fetch('/api/select-image');
      const pickData = await pickRes.json();
      if (pickData.success && pickData.path) {
        setAudioStoryCoverUrl(pickData.path);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // ── Movies Actions ──────────────────────────────────────────────────────────
  const handleAddMovie = async (movieData) => {
    if (!requireWrite('add a movie')) return;
    upsertLocalMovie(movieData);
    setMovies(prev => [movieData, ...prev]);

    const targetUserId = getUserId();
    if (!isOffline && db && targetUserId) {
      try {
        const movieDocRef = doc(db, 'users', targetUserId, 'movies', movieData.id);
        await setDoc(movieDocRef, movieData, { merge: true });
      } catch (err) {
        console.warn('Firestore add movie error, fallback to dirty queue:', err);
        addToDirtyQueue({
          type: 'SET_MOVIE',
          dedupeKey: `SET_MOVIE_${movieData.id}`,
          payload: { id: movieData.id, userId: targetUserId, ...movieData },
        });
      }
    } else {
      addToDirtyQueue({
        type: 'SET_MOVIE',
        dedupeKey: `SET_MOVIE_${movieData.id}`,
        payload: { id: movieData.id, userId: targetUserId, ...movieData },
      });
    }
  };

  const handleSaveMovieEdit = async (updatedMovie) => {
    if (!requireWrite('edit a movie')) return;
    upsertLocalMovie(updatedMovie);
    setMovies(prev => prev.map(m => m.id === updatedMovie.id ? updatedMovie : m));

    const targetUserId = getUserId();
    if (!isOffline && db && targetUserId) {
      try {
        const movieDocRef = doc(db, 'users', targetUserId, 'movies', updatedMovie.id);
        await setDoc(movieDocRef, updatedMovie, { merge: true });
      } catch (err) {
        console.warn('Firestore update movie error, fallback to dirty queue:', err);
        addToDirtyQueue({
          type: 'SET_MOVIE',
          dedupeKey: `SET_MOVIE_${updatedMovie.id}`,
          payload: { id: updatedMovie.id, userId: targetUserId, ...updatedMovie },
        });
      }
    } else {
      addToDirtyQueue({
        type: 'SET_MOVIE',
        dedupeKey: `SET_MOVIE_${updatedMovie.id}`,
        payload: { id: updatedMovie.id, userId: targetUserId, ...updatedMovie },
      });
    }
  };

  const handleDeleteMovie = async (movieItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete a movie')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm(`Are you sure you want to stop tracking "${movieItem.title}"?`)) return;
    try {
      const movieId = movieItem.id;
      const targetUserId = movieItem.userId || currentUser?.uid || getUserId();
      deleteLocalMovie(movieId);
      setMovies(prev => prev.filter(m => m.id !== movieId));
      if (!isOffline && db && targetUserId) {
        await deleteDoc(doc(db, 'users', targetUserId, 'movies', movieId));
      } else {
        addToDirtyQueue({
          type: 'DELETE_MOVIE',
          dedupeKey: `DELETE_MOVIE_${movieId}`,
          payload: { id: movieId, userId: targetUserId }
        });
      }
    } catch (err) {
      console.error('Delete movie error:', err);
    }
  };

  const handleToggleMovieWatched = async (movieItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('update movie watch status')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    try {
      const isCurrentlyWatched = Boolean(movieItem.watched || movieItem.watchStatus === 'Completed' || (movieItem.watchProgress && movieItem.watchProgress >= 95));
      const shouldComplete = !isCurrentlyWatched;
      const movieId = movieItem.id;
      const targetUserId = movieItem.userId || currentUser?.uid || getUserId();

      const updatedMovie = {
        ...movieItem,
        watched: shouldComplete,
        completed: shouldComplete,
        watchStatus: shouldComplete ? 'Completed' : 'Not Started',
        watchProgress: shouldComplete ? 100 : 0,
        progressPercentage: shouldComplete ? 100 : 0,
        currentTime: shouldComplete ? (movieItem.duration || 0) : 0,
        updatedAt: new Date().toISOString(),
      };

      upsertLocalMovie(updatedMovie);
      setMovies(prev => prev.map(m => m.id === movieId ? updatedMovie : m));

      if (!isOffline && db && targetUserId) {
        const movieDocRef = doc(db, 'users', targetUserId, 'movies', movieId);
        await setDoc(movieDocRef, updatedMovie, { merge: true });
      } else {
        addToDirtyQueue({
          type: 'SET_MOVIE',
          dedupeKey: `SET_MOVIE_${movieId}`,
          payload: { id: movieId, userId: targetUserId, ...updatedMovie },
        });
      }
    } catch (err) {
      console.error('Toggle movie watched error:', err);
    }
  };

  // ── Webseries Actions ──────────────────────────────────────────────────────
  const handleAddWebseries = async (seriesData, episodesList = []) => {
    if (!requireWrite('add a web series')) return;
    upsertLocalWebseries(seriesData);
    if (episodesList && episodesList.length > 0) {
      setLocalWebseriesEpisodes(seriesData.id, episodesList);
    }
    setWebseriesList(prev => [seriesData, ...prev.filter(w => w.id !== seriesData.id)]);

    const targetUserId = getUserId();
    if (!isOffline && db && targetUserId) {
      try {
        const wsDocRef = doc(db, 'users', targetUserId, 'webseries', seriesData.id);
        await setDoc(wsDocRef, seriesData, { merge: true });
        if (episodesList && episodesList.length > 0) {
          const epBatch = writeBatch(db);
          episodesList.forEach((ep) => {
            const epRef = doc(db, 'users', targetUserId, 'webseries', seriesData.id, 'episodes', ep.id);
            epBatch.set(epRef, ep, { merge: true });
          });
          await epBatch.commit();
        }
      } catch (err) {
        console.warn('Firestore add webseries error, fallback to dirty queue:', err);
        addToDirtyQueue({
          type: 'SET_WEBSERIES',
          dedupeKey: `SET_WEBSERIES_${seriesData.id}`,
          payload: { id: seriesData.id, userId: targetUserId, ...seriesData },
        });
      }
    } else {
      addToDirtyQueue({
        type: 'SET_WEBSERIES',
        dedupeKey: `SET_WEBSERIES_${seriesData.id}`,
        payload: { id: seriesData.id, userId: targetUserId, ...seriesData },
      });
    }
  };

  const handleSaveWebseriesEdit = async (updatedSeries, updatedEpisodes = null) => {
    if (!requireWrite('edit a web series')) return;
    upsertLocalWebseries(updatedSeries);
    if (updatedEpisodes && updatedEpisodes.length > 0) {
      setLocalWebseriesEpisodes(updatedSeries.id, updatedEpisodes);
    }
    setWebseriesList(prev => prev.map(w => w.id === updatedSeries.id ? updatedSeries : w));

    const targetUserId = getUserId();
    if (!isOffline && db && targetUserId) {
      try {
        const wsDocRef = doc(db, 'users', targetUserId, 'webseries', updatedSeries.id);
        await setDoc(wsDocRef, updatedSeries, { merge: true });
        if (updatedEpisodes && updatedEpisodes.length > 0) {
          const epBatch = writeBatch(db);
          updatedEpisodes.forEach((ep) => {
            const epRef = doc(db, 'users', targetUserId, 'webseries', updatedSeries.id, 'episodes', ep.id);
            epBatch.set(epRef, ep, { merge: true });
          });
          await epBatch.commit();
        }
      } catch (err) {
        console.warn('Firestore update webseries error, fallback to dirty queue:', err);
        addToDirtyQueue({
          type: 'SET_WEBSERIES',
          dedupeKey: `SET_WEBSERIES_${updatedSeries.id}`,
          payload: { id: updatedSeries.id, userId: targetUserId, ...updatedSeries },
        });
      }
    } else {
      addToDirtyQueue({
        type: 'SET_WEBSERIES',
        dedupeKey: `SET_WEBSERIES_${updatedSeries.id}`,
        payload: { id: updatedSeries.id, userId: targetUserId, ...updatedSeries },
      });
    }
  };

  const handleDeleteWebseries = async (webseriesItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete a web series')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm(`Are you sure you want to stop tracking "${webseriesItem.title}"?`)) return;
    try {
      const wsId = webseriesItem.id;
      const targetUserId = webseriesItem.userId || currentUser?.uid || getUserId();
      deleteLocalWebseries(wsId);
      setWebseriesList(prev => prev.filter(w => w.id !== wsId));
      if (!isOffline && db && targetUserId) {
        await deleteDoc(doc(db, 'users', targetUserId, 'webseries', wsId));
      } else {
        addToDirtyQueue({
          type: 'DELETE_WEBSERIES',
          dedupeKey: `DELETE_WEBSERIES_${wsId}`,
          payload: { id: wsId, userId: targetUserId }
        });
      }
    } catch (err) {
      console.error('Delete webseries error:', err);
    }
  };

  const handleToggleWebseriesWatched = async (webseriesItem, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('update web series status')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    try {
      const isCurrentlyWatched = Boolean(webseriesItem.watched || webseriesItem.isWatched || webseriesItem.watchStatus === 'Completed' || (webseriesItem.progressPercent && webseriesItem.progressPercent >= 100));
      const shouldComplete = !isCurrentlyWatched;
      const wsId = webseriesItem.id;
      const targetUserId = webseriesItem.userId || currentUser?.uid || getUserId();

      const updatedWebseries = {
        ...webseriesItem,
        watched: shouldComplete,
        isWatched: shouldComplete,
        watchStatus: shouldComplete ? 'Completed' : 'Watching',
        progressPercent: shouldComplete ? 100 : 0,
        updatedAt: new Date().toISOString(),
      };

      upsertLocalWebseries(updatedWebseries);
      setWebseriesList(prev => prev.map(w => w.id === wsId ? updatedWebseries : w));

      if (!isOffline && db && targetUserId) {
        const wsDocRef = doc(db, 'users', targetUserId, 'webseries', wsId);
        await setDoc(wsDocRef, updatedWebseries, { merge: true });
      } else {
        addToDirtyQueue({
          type: 'SET_WEBSERIES',
          dedupeKey: `SET_WEBSERIES_${wsId}`,
          payload: { id: wsId, userId: targetUserId, ...updatedWebseries },
        });
      }
    } catch (err) {
      console.error('Toggle webseries watched error:', err);
    }
  };

  const handleToggleWatchlistStatus = async (item) => {
    if (!requireWrite('update watchlist status')) return;
    try {
      const isCompleted = item.status === 'Completed';
      const newStatus = isCompleted ? 'Plan to Watch' : 'Completed';
      const updated = {
        ...item,
        status: newStatus,
        completed: !isCompleted,
        updatedAt: new Date().toISOString()
      };
      upsertLocalWatchlist(updated);
      setWatchlist(prev => prev.map(w => w.id === item.id ? updated : w));
      const uid = currentUser?.uid || getUserId();
      if (!isOffline && db && uid) {
        await setDoc(doc(db, 'users', uid, 'watchlist', item.id), updated, { merge: true });
      }
    } catch (err) {
      console.error('Toggle watchlist status error:', err);
    }
  };

  const handleSaveWatchlistEdit = async (updatedItem) => {
    if (!requireWrite('edit a watchlist item')) return;
    setWatchlist(prev => prev.map(i => i.id === updatedItem.id ? updatedItem : i));
    upsertLocalWatchlist(updatedItem);
    const uid = currentUser?.uid || getUserId();
    if (!isOffline && db && uid) {
      try {
        await setDoc(doc(db, 'users', uid, 'watchlist', updatedItem.id), updatedItem, { merge: true });
      } catch (err) {
        console.warn('Dashboard save watchlist edit error:', err);
      }
    }
  };

  const handleDeleteWatchlist = async (item, e) => {
    if (e?.stopPropagation) e.stopPropagation(); if (!requireWrite('delete a watchlist item')) return;
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!confirm(`Are you sure you want to remove "${item.title}" from your watchlist?`)) return;
    try {
      const itemId = item.id;
      const targetUserId = currentUser?.uid || getUserId();
      deleteLocalWatchlist(itemId);
      setWatchlist(prev => prev.filter(i => i.id !== itemId));
      if (!isOffline && db && targetUserId) {
        await deleteDoc(doc(db, 'users', targetUserId, 'watchlist', itemId));
      }
    } catch (err) {
      console.error('Delete watchlist error:', err);
    }
  };

  const scrollMovie = (direction) => {
    if (activePreview) setActivePreview(null);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (movieScrollRef.current) {
      const { scrollLeft, clientWidth } = movieScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7;
      movieScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollContinue = (direction) => {
    if (activePreview) setActivePreview(null);
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (continueScrollRef.current) {
      const { scrollLeft, clientWidth } = continueScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7;
      continueScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Compress Canvas
  const compressImageToBase64 = (dataUri, maxPx = 400, quality = 0.45) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = dataUri;
    });
  };

  const uploadToImgBB = async (fileOrBase64) => {
    // 1. Try via our Next.js server-side proxy route (bypasses browser CORS & ad-blockers)
    try {
      let payload = fileOrBase64;
      if (typeof fileOrBase64 !== 'string') {
        payload = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(fileOrBase64);
        });
      }

      const serverRes = await fetch('/api/upload-imgbb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: payload })
      });

      if (serverRes.ok) {
        const serverData = await serverRes.json();
        if (serverData.success && serverData.url) {
          return serverData.url;
        }
      }
    } catch (proxyErr) {
      console.warn('[uploadToImgBB] Server proxy attempt failed, trying direct:', proxyErr);
    }

    // 2. Direct client-side ImgBB upload attempt
    try {
      const formData = new FormData();
      if (typeof fileOrBase64 === 'string') {
        const cleanBase64 = fileOrBase64.split(',')[1] || fileOrBase64;
        formData.append('image', cleanBase64);
      } else {
        formData.append('image', fileOrBase64);
      }

      const res = await fetch('https://api.imgbb.com/1/upload?key=f836d90a7d863714c3ebfd67412a5cbf', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success && data.data?.url) {
        return data.data.url;
      }
    } catch (directErr) {
      console.warn('[uploadToImgBB] Direct ImgBB upload failed:', directErr);
    }

    // 3. Resilient fallback: If it's already an online HTTP image URL, use it directly!
    if (typeof fileOrBase64 === 'string' && (fileOrBase64.startsWith('http://') || fileOrBase64.startsWith('https://'))) {
      return fileOrBase64;
    }

    // 4. Return base64 as final fallback if file data
    if (typeof fileOrBase64 === 'string' && fileOrBase64.startsWith('data:')) {
      return fileOrBase64;
    }

    throw new Error('Image upload failed. Please try another image or local file.');
  };

  const handleNewCoverUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingCover(true);
    try {
      const url = await uploadToImgBB(file);
      setCoverUrl(url);
    } catch (err) {
      console.error(err);
      alert('Failed to upload image: ' + err.message);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleEditCoverUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingEditCover(true);
    try {
      const url = await uploadToImgBB(file);
      setEditCoverUrl(url);
    } catch (err) {
      console.error(err);
      alert('Failed to upload image: ' + err.message);
    } finally {
      setUploadingEditCover(false);
    }
  };

  const handleEditCoverBrowse = async () => {
    try {
      const pickRes = await fetch('/api/select-image');
      const pickData = await pickRes.json();
      if (pickData.success && pickData.path) {
        setEditCoverUrl(pickData.path);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditBannerUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setEditBannerUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleEditLogoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setEditLogoUrl(ev.target.result);
      setEnableEditAnimeLogo(true);
    };
    reader.readAsDataURL(file);
  };

  const handleEditBannerBrowse = async () => {
    try {
      const pickRes = await fetch('/api/select-image');
      const pickData = await pickRes.json();
      if (pickData.success && pickData.path) {
        setEditBannerUrl(pickData.path);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditLogoBrowse = async () => {
    try {
      const pickRes = await fetch('/api/select-image');
      const pickData = await pickRes.json();
      if (pickData.success && pickData.path) {
        setEditLogoUrl(pickData.path);
        setEnableEditAnimeLogo(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEditAnimeArtwork = async (term) => {
    const q = (term || editArtworkSearchQuery || editTitle || '').trim();
    if (!q) return;
    setSearchingEditArtwork(true);
    try {
      const res = await fetch(`/api/anime/details?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.success && data.anime) {
        const imgs = data.anime.images || { covers: [], banners: [], logos: [] };
        const banners = [...(imgs.banners || [])];
        if (data.anime.bannerUrl && !banners.some(b => b.url === data.anime.bannerUrl)) {
          banners.unshift({ url: data.anime.bannerUrl, source: 'AniList' });
        }
        const logos = [...(imgs.logos || [])];
        if (data.anime.logoUrl && !logos.some(l => l.url === data.anime.logoUrl)) {
          logos.unshift({ url: data.anime.logoUrl, source: 'Fanart.tv' });
        }
        const covers = [...(imgs.covers || [])];
        if (data.anime.coverUrl && !covers.some(c => c.url === data.anime.coverUrl)) {
          covers.unshift({ url: data.anime.coverUrl, source: 'AniList' });
        }
        setEditAnimeImages({ covers, banners, logos });
      }
    } catch (err) {
      console.error('Failed to fetch anime artwork for edit:', err);
    } finally {
      setSearchingEditArtwork(false);
    }
  };

  const handleOpenEditModal = (anime, e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setEditingAnime(anime);
    const initialTitle = anime.title || '';
    setEditTitle(initialTitle);
    setEditTotalSeasons(anime.totalSeasons ? String(anime.totalSeasons) : '1');
    setEditTotalEpisodes(anime.totalEpisodes ? String(anime.totalEpisodes) : String(anime.episodeCount || ''));
    setShowOnlineSearchEdit(false);

    let rawGenres = [];
    if (Array.isArray(anime.genres)) {
      rawGenres = [...anime.genres];
    } else if (typeof anime.genres === 'string' && anime.genres.trim()) {
      rawGenres = anime.genres.split(',').map(g => g.trim());
    }
    const validGenres = rawGenres.filter(g => GENRES_LIST.includes(g) && g !== 'All');
    setEditGenres(validGenres);

    setEditCoverUrl(anime.thumbnailBase64 || anime.thumbnailPath || '');
    setEditBannerUrl(anime.bannerUrl || anime.backdropUrl || '');
    setEditLogoUrl(anime.logoUrl || '');
    setEnableEditAnimeLogo(Boolean(anime.logoUrl));
    setEditArtworkSearchQuery(initialTitle);
    setEditAnimeImages({ covers: [], banners: [], logos: [] });

    if (initialTitle) {
      fetchEditAnimeArtwork(initialTitle);
    }
  };

  const handleSaveEdit = async (e) => {
    if (e?.preventDefault) e.preventDefault(); if (!requireWrite('save changes')) return;
    e.preventDefault();
    if (!editingAnime) return;

    const targetUserId = editingAnime.userId || getUserId();
    const totalSeasonsVal = editTotalSeasons ? parseInt(editTotalSeasons, 10) : (editingAnime.totalSeasons || 1);
    const totalEpisodesVal = editTotalEpisodes ? parseInt(editTotalEpisodes, 10) : (editingAnime.totalEpisodes || editingAnime.episodeCount || 0);

    const update = {
      id: editingAnime.id,
      title: editTitle.trim(),
      genres: editGenres,
      totalSeasons: totalSeasonsVal,
      totalEpisodes: totalEpisodesVal,
      bannerUrl: editBannerUrl || '',
      backdropUrl: editBannerUrl || '',
      logoUrl: enableEditAnimeLogo ? (editLogoUrl || '') : '',
      updatedAt: new Date().toISOString(),
    };

    if (editCoverUrl && (editCoverUrl.startsWith('http') || editCoverUrl.startsWith('data:'))) {
      update.thumbnailBase64 = editCoverUrl;
      update.thumbnailPath = '';
    } else {
      update.thumbnailPath = editCoverUrl || '';
      update.thumbnailBase64 = '';
    }

    // Save locally
    upsertLocalAnime(update);

    // Update state
    setAnimes(prev => prev.map(a => a.id === editingAnime.id ? { ...a, ...update } : a));

    // Update in Firestore
    if (!isOffline && db) {
      try {
        await setDoc(doc(db, 'users', targetUserId, 'anime', editingAnime.id), {
          title: editTitle.trim(),
          genres: editGenres,
          totalSeasons: totalSeasonsVal,
          totalEpisodes: totalEpisodesVal,
          thumbnailBase64: update.thumbnailBase64 || '',
          thumbnailPath: update.thumbnailPath || '',
          bannerUrl: editBannerUrl || '',
          backdropUrl: editBannerUrl || '',
          logoUrl: enableEditAnimeLogo ? (editLogoUrl || '') : '',
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.error(err);
        addToDirtyQueue({
          type: 'SET_ANIME',
          dedupeKey: `SET_ANIME_${editingAnime.id}`,
          payload: { id: editingAnime.id, ...update }
        });
      }
    } else {
      addToDirtyQueue({
        type: 'SET_ANIME',
        dedupeKey: `SET_ANIME_${editingAnime.id}`,
        payload: { id: editingAnime.id, ...update }
      });
    }

    setEditingAnime(null);
    setEditTotalSeasons('1');
    setEditTotalEpisodes('');
    setEditBannerUrl('');
    setEditLogoUrl('');
    setEnableEditAnimeLogo(false);
    setEditAnimeImages({ covers: [], banners: [], logos: [] });
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    if (e?.preventDefault) e.preventDefault(); if (!requireWrite('save settings')) return;
    e.preventDefault();
    await updateVlcPath(customVlc.trim());
    await updateDefaultPlayer(defaultPlayer);
    setShowSettings(false);
  };

  // Export Data (All DB Collections & History)
  const [exporting, setExporting] = useState(false);
  const handleExportData = async () => {
    if (!requireWrite('export library data')) return;
    if (!currentUser) return;
    setExporting(true);

    try {
      const uid = currentUser.uid;
      const dateStr = new Date().toISOString().slice(0, 10);

      const fetchSubcollectionDocs = async (parentCol, parentId, subCol) => {
        try {
          const snap = await getDocs(collection(db, 'users', uid, parentCol, parentId, subCol));
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          return list;
        } catch {
          return [];
        }
      };

      const fetchCollection = async (colName) => {
        try {
          const snap = await getDocs(collection(db, 'users', uid, colName));
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          return list;
        } catch {
          return [];
        }
      };

      const [
        userProfileSnap,
        animeDocs,
        moviesDocs,
        webseriesDocs,
        watchlistDocs,
        mangasDocs,
        audioStoriesDocs,
        notesDocs,
        movieGroupsDocs,
        weeklyScheduleDocs,
        settingsDocs,
      ] = await Promise.all([
        getDoc(doc(db, 'users', uid)).catch(() => null),
        fetchCollection('anime'),
        fetchCollection('movies'),
        fetchCollection('webseries'),
        fetchCollection('watchlist'),
        fetchCollection('mangas'),
        fetchCollection('audioStories'),
        fetchCollection('notes'),
        fetchCollection('movieGroups'),
        fetchCollection('weeklySchedule'),
        fetchCollection('settings'),
      ]);

      // Fetch nested subcollections in parallel
      const [animeWithEps, webseriesWithEps, mangasWithChapters, audiosWithTracks] = await Promise.all([
        Promise.all(
          animeDocs.map(async (anime) => ({
            ...anime,
            episodes: await fetchSubcollectionDocs('anime', anime.id, 'episodes'),
          }))
        ),
        Promise.all(
          webseriesDocs.map(async (ws) => ({
            ...ws,
            episodes: await fetchSubcollectionDocs('webseries', ws.id, 'episodes'),
          }))
        ),
        Promise.all(
          mangasDocs.map(async (mg) => ({
            ...mg,
            chapters: await fetchSubcollectionDocs('mangas', mg.id, 'chapters'),
          }))
        ),
        Promise.all(
          audioStoriesDocs.map(async (au) => ({
            ...au,
            tracks: await fetchSubcollectionDocs('audioStories', au.id, 'tracks'),
          }))
        ),
      ]);

      if (exportFormat === 'json') {
        const fullBackup = {
          exportedAt: new Date().toISOString(),
          userId: uid,
          profile: userProfileSnap?.exists() ? userProfileSnap.data() : null,
          anime: animeWithEps,
          movies: moviesDocs,
          webseries: webseriesWithEps,
          watchlist: watchlistDocs,
          mangas: mangasWithChapters,
          audioStories: audiosWithTracks,
          notes: notesDocs,
          movieGroups: movieGroupsDocs,
          weeklySchedule: weeklyScheduleDocs,
          settings: settingsDocs,
        };
        const jsonContent = JSON.stringify(fullBackup, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ganeshspace_full_backup_${dateStr}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        const esc = (val) => {
          if (val === null || val === undefined) return '';
          const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
          if (str.includes(',') || str.includes('"') || str.includes('\n')) {
            return '"' + str.replace(/"/g, '""') + '"';
          }
          return str;
        };
        const rows = [['Category', 'ID', 'Title', 'Status', 'ProgressPercent', 'Rating', 'Year', 'ItemCount', 'UpdatedAt']];

        for (const a of animeWithEps) {
          rows.push([esc('Anime'), esc(a.id), esc(a.title), esc(a.status || ''), esc(a.progressPercent || 0), esc(a.rating || ''), esc(a.year || ''), esc(a.episodes?.length || a.episodeCount || 0), esc(a.updatedAt || a.lastOpenedAt || '')]);
        }
        for (const m of moviesDocs) {
          rows.push([esc('Movie'), esc(m.id), esc(m.title), esc(m.watchStatus || (m.watched ? 'Completed' : '')), esc(m.watchProgress || (m.watched ? 100 : 0)), esc(m.rating || ''), esc(m.year || ''), esc(1), esc(m.updatedAt || m.lastWatchedAt || '')]);
        }
        for (const w of webseriesWithEps) {
          rows.push([esc('WebSeries'), esc(w.id), esc(w.title), esc(w.watchStatus || ''), esc(w.progressPercent || 0), esc(w.rating || ''), esc(w.year || ''), esc(w.episodes?.length || w.episodeCount || 0), esc(w.updatedAt || w.lastWatchedAt || '')]);
        }
        for (const wl of watchlistDocs) {
          rows.push([esc('Watchlist'), esc(wl.id), esc(wl.title || wl.name), esc(wl.status || ''), esc(wl.progressPercent || 0), esc(wl.rating || ''), esc(wl.year || ''), esc(1), esc(wl.updatedAt || wl.addedAt || '')]);
        }
        for (const mg of mangasWithChapters) {
          rows.push([esc('Manga'), esc(mg.id), esc(mg.title), esc(mg.status || ''), esc(mg.progressPercent || 0), esc(mg.rating || ''), esc(mg.year || ''), esc(mg.chapters?.length || mg.totalChapters || 0), esc(mg.updatedAt || mg.createdAt || '')]);
        }
        for (const au of audiosWithTracks) {
          rows.push([esc('AudioStory'), esc(au.id), esc(au.title), esc(au.status || ''), esc(au.progressPercent || 0), esc(''), esc(''), esc(au.tracks?.length || au.totalTracks || 0), esc(au.updatedAt || au.createdAt || '')]);
        }
        for (const nt of notesDocs) {
          rows.push([esc('Note'), esc(nt.id), esc(nt.title || 'Note'), esc(''), esc(''), esc(''), esc(''), esc(1), esc(nt.updatedAt || nt.createdAt || '')]);
        }
        for (const gr of movieGroupsDocs) {
          rows.push([esc('MovieGroup'), esc(gr.id), esc(gr.name || gr.title), esc(''), esc(''), esc(''), esc(''), esc(gr.movieIds?.length || 0), esc(gr.updatedAt || gr.createdAt || '')]);
        }
        for (const sch of weeklyScheduleDocs) {
          rows.push([esc('WeeklySchedule'), esc(sch.id), esc(sch.id), esc(''), esc(''), esc(''), esc(''), esc(sch.slots ? Object.values(sch.slots).flat().length : 0), esc(sch.updatedAt || '')]);
        }

        const csvContent = rows.map(r => r.join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ganeshspace_full_backup_${dateStr}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error(err);
      alert('Export failed: ' + err.message);
    } finally {
      setExporting(false);
    }
  };

  // Process sorting & filtering (search does not filter the page sections; search only shows in navbar dropdown)
  const filteredAnimes = useMemo(() => {
    return visibleAnimes
      .filter(anime => {
        if (selectedGenre !== 'All') {
          let genres = [];
          if (Array.isArray(anime?.genres)) {
            genres = anime.genres;
          } else if (typeof anime?.genres === 'string' && anime.genres.trim()) {
            genres = anime.genres.split(',').map(g => g.trim());
          } else {
            genres = [];
          }
          if (!genres.includes(selectedGenre)) return false;
        }

        const pct = getAnimeProgressPercent(anime);
        if (filterBy === 'active') return pct > 0 && pct < 100;
        if (filterBy === 'completed') return pct === 100;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'alpha') return (a?.title || '').localeCompare(b?.title || '');
        if (sortBy === 'progress') return getAnimeProgressPercent(b) - getAnimeProgressPercent(a);
        return new Date(b.lastOpenedAt || 0) - new Date(a.lastOpenedAt || 0);
      });
  }, [visibleAnimes, selectedGenre, filterBy, sortBy]);

  // Tracked anime prioritized by recently watched first, then latest added (Max 10 for horizontal slider)
  const sortedTrackedAnimes = useMemo(() => {
    return [...visibleAnimes]
      .filter((anime) => {
        if (!anime) return false;
        if (selectedGenre !== 'All') {
          let genres = [];
          if (Array.isArray(anime.genres)) {
            genres = anime.genres;
          } else if (typeof anime.genres === 'string' && anime.genres.trim()) {
            genres = anime.genres.split(',').map((g) => g.trim());
          }
          if (!genres.includes(selectedGenre)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aWatch = new Date(a.lastOpenedAt || a.lastWatchedAt || 0).getTime();
        const bWatch = new Date(b.lastOpenedAt || b.lastWatchedAt || 0).getTime();
        if (aWatch > 0 && bWatch > 0) return bWatch - aWatch;
        if (aWatch > 0 && bWatch <= 0) return -1;
        if (bWatch > 0 && aWatch <= 0) return 1;

        const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
        return timeB - timeA;
      });
  }, [visibleAnimes, selectedGenre]);

  const topTrackedAnimes = useMemo(() => {
    return sortedTrackedAnimes.slice(0, 10);
  }, [sortedTrackedAnimes]);

  // Continue Watching, Reading & Listening items (user's active tracked anime, manga & audio)
  const continueWatchingList = useMemo(() => {
    const activeAnimes = (visibleAnimes || [])
      .filter(a => {
        const pct = getAnimeProgressPercent(a);
        return pct > 0 && pct < 100;
      })
      .map(a => ({
        ...a,
        mediaType: 'anime',
        progressPct: getAnimeProgressPercent(a),
        lastActivity: new Date(a.lastOpenedAt || a.updatedAt || a.createdAt || 0).getTime(),
      }));

    const activeMangas = (visibleMangas || [])
      .filter(m => {
        const pct = Number(m.progressPercent || 0);
        const isCompleted = Boolean(m.isWatched || m.isCompleted || pct === 100);
        if (isCompleted) return false;
        return (pct > 0 && pct < 100) || m.status === 'reading' || (m.completedChapters > 0);
      })
      .map(m => {
        const pct = Number(m.progressPercent || 0);
        return {
          ...m,
          mediaType: 'manga',
          progressPct: pct,
          lastActivity: new Date(m.lastOpenedAt || m.updatedAt || m.createdAt || 0).getTime(),
        };
      });

    const activeAudioStories = (visibleAudioStories || [])
      .filter(a => {
        const pct = Number(a.progressPercent || 0);
        const isCompleted = Boolean(a.isWatched || a.isCompleted || pct === 100);
        if (isCompleted) return false;
        // Include if there is ANY indicator of listening activity
        return (
          (pct > 0 && pct < 100) ||
          a.status === 'listening' ||
          Number(a.completedTracks || 0) > 0 ||
          Number(a.lastPositionSeconds || 0) > 0 ||
          Boolean(a.lastWatchedTrack) ||
          Boolean(a.lastOpenedAt) ||
          Boolean(a.lastPlayedTrackId)
        );
      })
      .map(a => {
        const pct = Number(a.progressPercent || 0);
        return {
          ...a,
          mediaType: 'audioStory',
          progressPct: pct,
          lastActivity: new Date(a.lastOpenedAt || a.updatedAt || a.createdAt || 0).getTime(),
        };
      });

    const activeMovies = (visibleMovies || [])
      .filter(m => {
        const pct = Number(m.watchProgress || 0);
        const isCompleted = Boolean(m.watched || m.completed || m.watchStatus === 'Completed' || pct >= 95);
        if (isCompleted) return false;
        return (pct > 0 && pct < 95) || m.watchStatus === 'Watching' || Number(m.currentTime || 0) > 0;
      })
      .map(m => {
        const pct = Number(m.watchProgress || 0);
        return {
          ...m,
          mediaType: 'movie',
          progressPct: pct,
          lastActivity: new Date(m.lastWatchedAt || m.lastOpenedAt || m.updatedAt || m.addedAt || 0).getTime(),
        };
      });

    const activeWebseries = (visibleWebseries || [])
      .filter(w => {
        const pct = Number(w.progressPercent || 0);
        const isCompleted = Boolean(w.watched || w.isWatched || w.watchStatus === 'Completed' || pct >= 100);
        if (isCompleted) return false;
        return (pct > 0 && pct < 100) || w.watchStatus === 'Watching' || Boolean(w.lastWatchedAt) || Boolean(w.lastWatchedEpisode);
      })
      .map(w => {
        const pct = Number(w.progressPercent || 0);
        return {
          ...w,
          mediaType: 'webseries',
          progressPct: pct,
          lastActivity: new Date(w.lastWatchedAt || w.lastOpenedAt || w.updatedAt || w.addedAt || w.createdAt || 0).getTime(),
        };
      });

    return [...activeAnimes, ...activeMangas, ...activeAudioStories, ...activeMovies, ...activeWebseries]
      .sort((a, b) => b.lastActivity - a.lastActivity)
      .slice(0, 25);
  }, [visibleAnimes, visibleMangas, visibleAudioStories, visibleMovies, visibleWebseries]);

  // ── Manga List (Sorted new to old) ──────────────────────
  const sortedMangas = useMemo(() => {
    return (visibleMangas || []).slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [visibleMangas]);

  // ── Audio Stories List (Sorted new to old) ──────────────
  const sortedAudioStories = useMemo(() => {
    return (visibleAudioStories || []).slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [visibleAudioStories]);

  // ── Movies List (Filtered by genre & status; recently watched first priority, then latest added) ──────
  const sortedMovies = useMemo(() => {
    return (visibleMovies || [])
      .filter((m) => {
        const matchGenre = selectedGenre === 'All' || (Array.isArray(m?.genres) && m.genres.some(g => (typeof g === 'string' ? g : g?.name || '').toLowerCase() === selectedGenre.toLowerCase()));
        const isWatched = Boolean(m.watched || m.completed || m.watchStatus === 'Completed' || (m.watchProgress && m.watchProgress >= 95));
        const matchFilter = filterBy === 'all' || (filterBy === 'completed' ? isWatched : !isWatched);
        return matchGenre && matchFilter;
      })
      .sort((a, b) => {
        if (sortBy === 'alpha') return (a.title || '').localeCompare(b.title || '');
        if (sortBy === 'progress') return (b.watchProgress || 0) - (a.watchProgress || 0);

        // Priority 1: Recently watched movies first
        const aWatch = new Date(a.lastWatchedAt || a.lastOpenedAt || ((a.currentTime > 0 || a.watchProgress > 0) ? (a.updatedAt || 0) : 0)).getTime();
        const bWatch = new Date(b.lastWatchedAt || b.lastOpenedAt || ((b.currentTime > 0 || b.watchProgress > 0) ? (b.updatedAt || 0) : 0)).getTime();

        if (aWatch > 0 && bWatch > 0) {
          return bWatch - aWatch;
        }
        if (aWatch > 0 && bWatch <= 0) {
          return -1;
        }
        if (bWatch > 0 && aWatch <= 0) {
          return 1;
        }

        // Priority 2: Latest added movies
        const aAdded = new Date(a.addedAt || a.createdAt || a.updatedAt || 0).getTime();
        const bAdded = new Date(b.addedAt || b.createdAt || b.updatedAt || 0).getTime();
        return bAdded - aAdded;
      });
  }, [visibleMovies, selectedGenre, filterBy, sortBy]);

  // ── Webseries List (Filtered by genre & status; recently watched first priority, then latest added) ──────
  const sortedWebseries = useMemo(() => {
    return (visibleWebseries || [])
      .filter((w) => {
        const matchGenre = selectedGenre === 'All' || (Array.isArray(w?.genres) && w.genres.some(g => (typeof g === 'string' ? g : g?.name || '').toLowerCase() === selectedGenre.toLowerCase()));
        const isWatched = Boolean(w.watched || w.isWatched || w.watchStatus === 'Completed' || (w.progressPercent && w.progressPercent >= 100));
        const matchFilter = filterBy === 'all' || (filterBy === 'completed' ? isWatched : !isWatched);
        return matchGenre && matchFilter;
      })
      .sort((a, b) => {
        if (sortBy === 'alpha') return (a.title || '').localeCompare(b.title || '');
        if (sortBy === 'progress') return (b.progressPercent || b.watchProgress || 0) - (a.progressPercent || a.watchProgress || 0);

        // Priority 1: Recently watched/opened
        const aWatch = new Date(wLastActivity(a)).getTime();
        const bWatch = new Date(wLastActivity(b)).getTime();

        function wLastActivity(item) {
          return item.lastWatchedAt || item.lastOpenedAt || ((item.currentTime > 0 || item.progressPercent > 0) ? (item.updatedAt || 0) : 0);
        }

        if (aWatch > 0 && bWatch > 0) return bWatch - aWatch;
        if (aWatch > 0 && bWatch <= 0) return -1;
        if (bWatch > 0 && aWatch <= 0) return 1;

        // Priority 2: Latest added
        const aAdded = new Date(a.addedAt || a.createdAt || a.updatedAt || 0).getTime();
        const bAdded = new Date(b.addedAt || b.createdAt || b.updatedAt || 0).getTime();
        return bAdded - aAdded;
      });
  }, [visibleWebseries, selectedGenre, filterBy, sortBy]);

  // ── Watchlist List (Sorted new to old) ──────────────────
  const sortedWatchlist = useMemo(() => {
    return (visibleWatchlist || [])
      .slice()
      .sort((a, b) => new Date(b.addedAt || b.createdAt || b.updatedAt || 0) - new Date(a.addedAt || a.createdAt || a.updatedAt || 0));
  }, [visibleWatchlist]);

  // ── Lazy-Load Chunking for Anime Catalog (Initial 24, +24 on scroll, persisted across navigation) ───────
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = Number(initialSavedUiRef.current.visibleCount);
    return Number.isFinite(saved) && saved >= 24 ? saved : 24;
  });
  const loadMoreRef = useRef(null);
  const prevFilterTupleRef = useRef(`${sortBy}::${filterBy}::${selectedGenre}`);

  // Reset pagination count ONLY when filter or sort actively changes after mount
  useEffect(() => {
    const nextTuple = `${sortBy}::${filterBy}::${selectedGenre}`;
    if (prevFilterTupleRef.current !== nextTuple) {
      prevFilterTupleRef.current = nextTuple;
      setVisibleCount(24);
    }
  }, [sortBy, filterBy, selectedGenre]);

  // Persist Dashboard filter, hero slide, and catalog pagination state across navigation
  useEffect(() => {
    saveDashboardUiState({
      search: effectiveSearch,
      sortBy,
      filterBy,
      selectedGenre,
      currentSlide,
      visibleCount,
    });
  }, [effectiveSearch, sortBy, filterBy, selectedGenre, currentSlide, visibleCount]);

  // Scroll tracking & instant scroll restoration when returning to Dashboard
  const dashboardScrollRestoredRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    if (!dashboardScrollRestoredRef.current) {
      const targetY = Number(initialSavedUiRef.current.scrollY || 0);
      const hasHash = Boolean(window.location.hash && window.location.hash.length > 1);
      if (!hasHash && targetY > 0) {
        dashboardScrollRestoredRef.current = true;
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: 'auto' });
          setTimeout(() => {
            if (Math.abs(window.scrollY - targetY) > 60) {
              window.scrollTo({ top: targetY, behavior: 'auto' });
            }
          }, 120);
        });
      } else {
        dashboardScrollRestoredRef.current = true;
      }
    }

    let rafId = null;
    const onScrollSave = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        saveDashboardUiState({ scrollY: window.scrollY });
      });
    };
    window.addEventListener('scroll', onScrollSave, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollSave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // IntersectionObserver to lazily load next batch when scrolling near bottom
  useEffect(() => {
    if (!loadMoreRef.current || visibleCount >= filteredAnimes.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 24, filteredAnimes.length));
        }
      },
      { rootMargin: '350px' }
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [visibleCount, filteredAnimes.length]);

  const displayedAnimes = useMemo(() => {
    return filteredAnimes.slice(0, visibleCount);
  }, [filteredAnimes, visibleCount]);

  const genresScrollRef = useRef(null);

  const scrollManga = (direction) => {
    if (mangaScrollRef.current) {
      const { scrollLeft, clientWidth } = mangaScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7;
      mangaScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollAudioStory = (direction) => {
    if (audioStoryScrollRef.current) {
      const { scrollLeft, clientWidth } = audioStoryScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7;
      audioStoryScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollAnime = (direction) => {
    if (animeScrollRef.current) {
      const { scrollLeft, clientWidth } = animeScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.7 : scrollLeft + clientWidth * 0.7;
      animeScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollGenres = (direction) => {
    if (genresScrollRef.current) {
      const { scrollLeft, clientWidth } = genresScrollRef.current;
      const scrollAmount = direction === 'left' ? scrollLeft - clientWidth * 0.75 : scrollLeft + clientWidth * 0.75;
      genresScrollRef.current.scrollTo({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleSectionJump = (sectionId) => {
    if (typeof window === 'undefined') return;
    try {
      window.history.pushState(null, '', `#${sectionId}`);
    } catch (e) {}

    const targetElement = document.getElementById(sectionId) ||
      (sectionId === 'watchlist' ? document.getElementById('watchlist') : null) ||
      (sectionId === 'manga' ? document.getElementById('manga-webtoons') : null) ||
      (sectionId === 'audios' ? document.getElementById('audio-stories') : null) ||
      (sectionId === 'anime' ? document.getElementById('catalog') : null);

    if (targetElement) {
      const headerOffset = 80;
      const elementPosition = targetElement.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initialHash = window.location.hash.replace('#', '');
    if (['anime', 'movies', 'watchlist', 'manga', 'audios', 'manga-webtoons', 'audio-stories', 'catalog'].includes(initialHash)) {
      setTimeout(() => {
        handleSectionJump(initialHash);
      }, 400);
    }
    const handleHash = () => {
      const h = window.location.hash.replace('#', '');
      if (h) handleSectionJump(h);
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const currentHero = heroSlides[currentSlide] || heroSlides[0];
  const isHeroLoading = !effectiveVaultReady || (loading && loadingMovies && loadingWebseries && loadingManga);
  const isContinueLoading = !effectiveVaultReady || (loading && loadingMovies && loadingWebseries && loadingManga && loadingAudioStories);

  // Secret Vault Full View on Home Page (No URL change, cannot redirect via /hidden)
  if (isVaultOpen) {
    return (
      <HiddenVaultView
        onExitVault={() => setIsVaultOpen(false)}
        onSelectAnime={onSelectAnime}
      />
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col selection:bg-[#7c5cff] selection:text-white pb-20 md:pb-0">

      {/* 1. TOP NAVBAR */}
      <DashboardNavbar
        isScrolled={isScrolled}
        search={search}
        setSearch={setSearch}
        isSearchPending={isSearchPending}
        autocompleteMatches={autocompleteMatches}
        autocompleteMangaMatches={autocompleteMangaMatches}
        autocompleteAudioStoryMatches={autocompleteAudioStoryMatches}
        autocompleteMovieMatches={autocompleteMovieMatches}
        autocompleteWebseriesMatches={autocompleteWebseriesMatches}
        autocompleteWatchlistMatches={autocompleteWatchlistMatches}
        isOffline={isOffline}
        isManualOffline={isManualOffline}
        setManualOffline={setManualOffline}
        showActionModal={showActionModal}
        setShowActionModal={setShowActionModal}
        quickActionsOpen={quickActionsOpen}
        setQuickActionsOpen={setQuickActionsOpen}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        onSelectAnime={onSelectAnime}
        setShowAddModal={setShowAddModal}
        setShowAddMangaModal={setShowAddMangaModal}
        setShowAddAudioStoryModal={setShowAddAudioStoryModal}
        setShowAddMovieModal={setShowAddMovieModal}
        setShowAddWebseriesModal={setShowAddWebseriesModal}
        setShowAddWatchlistModal={setShowAddWatchlistModal}
        setShowSettings={setShowSettings}
        onOpenAchievements={() => setShowAchievementsModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenVault={() => { if (requireWrite('access the secret vault')) setIsVaultOpen(true); }}
      />

      {/* 2. MOBILE MENU & QUICK ACTIONS */}
      <DashboardMobileMenu
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        search={search}
        setSearch={setSearch}
        autocompleteMatches={autocompleteMatches}
        autocompleteMangaMatches={autocompleteMangaMatches}
        autocompleteAudioStoryMatches={autocompleteAudioStoryMatches}
        autocompleteMovieMatches={autocompleteMovieMatches}
        autocompleteWebseriesMatches={autocompleteWebseriesMatches}
        autocompleteWatchlistMatches={autocompleteWatchlistMatches}
        onSelectAnime={onSelectAnime}
        sortBy={sortBy}
        setSortBy={setSortBy}
        filterBy={filterBy}
        setFilterBy={setFilterBy}
        selectedGenre={selectedGenre}
        setSelectedGenre={setSelectedGenre}
        handleSectionJump={handleSectionJump}
        setShowAddModal={setShowAddModal}
        setShowAddMangaModal={setShowAddMangaModal}
        setShowAddAudioStoryModal={setShowAddAudioStoryModal}
        setShowAddMovieModal={setShowAddMovieModal}
        setShowAddWebseriesModal={setShowAddWebseriesModal}
        setShowSettings={setShowSettings}
        onOpenVault={() => { if (requireWrite('access the secret vault')) setIsVaultOpen(true); }}
        onOpenAchievements={() => setShowAchievementsModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        isOffline={isOffline}
        isSyncing={isSyncing}
      />

      {/* Passive Sentinel for Glassy Navbar (Zero forced reflows) */}
      <div ref={heroSentinelRef} className="absolute top-28 left-0 w-full h-1 pointer-events-none opacity-0" aria-hidden="true" />

      {/* 3. HERO SPOTLIGHT BANNER */}
      <DashboardHero
        heroSlides={heroSlides}
        animesCount={animes.length}
        onSelectAnime={onSelectAnime}
        setShowAddModal={setShowAddModal}
        isLoading={!effectiveVaultReady || (isHeroLoading && (heroSlides.length === 0 || heroSlides[0]?.id === 'placeholder'))}
      />

      {/* MAIN BODY LAYOUT */}
      <main className="relative flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-7 md:space-y-8">
        {/* Category Jump Cards */}
        <MediaCategoriesBar
          animesCount={animes.length}
          moviesCount={movies.length}
          webseriesCount={webseriesList.length}
          mangasCount={mangas.length}
          audioStoriesCount={audioStories.length}
          watchlistCount={watchlist.length}
          onSectionJump={handleSectionJump}
        />

        {/* This Week Schedule Preview */}
        <ThisWeekSection />

        {/* Continue Watching */}
        <ContinueWatchingSection
          continueWatchingList={continueWatchingList}
          isLoading={isContinueLoading}
          onSelectAnime={onSelectAnime}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Movies */}
        <MoviesSection
          sortedMovies={sortedMovies}
          moviesCount={movies.length}
          loadingMovies={loadingMovies}
          setShowAddMovieModal={setShowAddMovieModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Anime */}
        <AnimeSection
          topTrackedAnimes={topTrackedAnimes}
          animesCount={animes.length}
          loading={loading}
          isOffline={isOffline}
          onSelectAnime={onSelectAnime}
          setShowAddModal={setShowAddModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Webseries */}
        <WebseriesSection
          sortedWebseries={sortedWebseries}
          webseriesCount={webseriesList.length}
          loadingWebseries={loadingWebseries}
          setShowAddWebseriesModal={setShowAddWebseriesModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Manga */}
        <MangaSection
          sortedMangas={sortedMangas}
          loadingManga={loadingManga}
          setShowAddMangaModal={setShowAddMangaModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Audio Stories */}
        <AudioStoriesSection
          sortedAudioStories={sortedAudioStories}
          loadingAudioStories={loadingAudioStories}
          setShowAddAudioStoryModal={setShowAddAudioStoryModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Watchlist */}
        <WatchlistSection
          sortedWatchlist={sortedWatchlist}
          watchlistCount={watchlist.length}
          loadingWatchlist={loadingWatchlist}
          setShowAddWatchlistModal={setShowAddWatchlistModal}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Top Rated Anime */}
        <TopRatedMasterpiecesSection
          lazyTopRatedRef={lazyTopRatedRef}
          loadingTopRated={loading && animes.length === 0}
          hasScrolledToTopRated={hasScrolledToTopRated}
          topRatedWithLibrary={topRatedWithLibrary}
          onSelectAnime={onSelectAnime}
          handleAddAnimeToLibrary={handleAddAnimeToLibrary}
        />

        {/* Top Rated Movies (Image 2 style) */}
        <TopRatedMoviesSection
          movies={movies}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />

        {/* Popular Languages (Image 1 & 2) */}
        <PopularLanguagesSection />

        {/* Popular Genres (Image 1 & 3) */}
        <PopularGenresSection />

        {/* You May Like & Hot Playlists (20 Music Items Each) */}
        <DashboardMusicDiscoverySections />

        {/* Upcoming Movies & Animes (10 items each, refreshed daily) */}
        <UpcomingMoviesSection
          onSelectUpcomingMovie={handleSelectUpcomingMovie}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
        />
        <UpcomingAnimesSection
          onSelectUpcomingAnime={handleSelectUpcomingAnime}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
        />

        {/* Endless Scroll Genre Sections (Requirement 5 & Image 4) */}
        <EndlessGenreSections
          movies={visibleMovies}
          animes={visibleAnimes}
          webseriesList={visibleWebseries}
          onSelectAnime={onSelectAnime}
          handleCardMouseEnter={handleCardMouseEnter}
          handleCardMouseLeave={handleCardMouseLeave}
          activeMobileMenu={activeMobileMenu}
          setActiveMobileMenu={setActiveMobileMenu}
        />
      </main>

      {/* Footer */}
      <DashboardFooter
        setShowSettings={setShowSettings}
        setShowAddModal={setShowAddModal}
        onOpenAchievements={() => setShowAchievementsModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
      />

      {/* MoeCounter (After Footer) */}
      <DashboardMoeCounter />

      {/* Desktop Card Hover Preview Modal */}
      {Boolean(activePreview) && (
        <MediaPreviewModal
          isOpen={Boolean(activePreview)}
          item={activePreview?.item}
          type={activePreview?.type}
          cardRect={activePreview?.rect}
          onClose={() => setActivePreview(null)}
          onMouseEnter={handleModalMouseEnter}
          onMouseLeave={handleModalMouseLeave}
          onOpenDetails={(item) => {
            setActivePreview(null);
            if (item?.isUpcoming) {
              if (activePreview?.type === 'movie') {
                handleSelectUpcomingMovie(item);
              } else if (activePreview?.type === 'anime') {
                handleSelectUpcomingAnime(item);
              }
              return;
            }
            if (activePreview?.type === 'movie') {
              router.push(`/movies/${item.id}`);
            } else if (activePreview?.type === 'webseries') {
              router.push(`/webseries/${item.id}`);
            } else if (activePreview?.type === 'anime') {
              onSelectAnime(item.id);
            } else if (activePreview?.type === 'manga') {
              router.push(`/manga/${item.id}`);
            } else if (activePreview?.type === 'audioStory') {
              router.push(`/audio-story/${item.id}`);
            } else {
              router.push(`/watchlist/${item.id}`);
            }
          }}
          onAskComplete={(item) => {
            if (activePreview?.type === 'movie') {
              setMovieCompleteConfirm(item);
            } else if (activePreview?.type === 'webseries') {
              setWebseriesCompleteConfirm(item);
            } else if (activePreview?.type === 'anime') {
              handleToggleAnimeComplete(item);
            } else if (activePreview?.type === 'manga') {
              setMangaCompleteConfirm(item);
            } else if (activePreview?.type === 'audioStory') {
              setAudioStoryCompleteConfirm(item);
            } else {
              setWatchlistCompleteConfirm(item);
            }
          }}
          onEdit={(item) => {
            setActivePreview(null);
            if (activePreview?.type === 'movie') {
              setMovieEditing(item);
            } else if (activePreview?.type === 'webseries') {
              setWebseriesEditing(item);
            } else if (activePreview?.type === 'anime') {
              handleOpenEditModal(item);
            } else {
              setEditingWatchlistItem(item);
            }
          }}
          onDelete={(item) => {
            setActivePreview(null);
            if (activePreview?.type === 'movie') {
              handleDeleteMovie(item);
            } else if (activePreview?.type === 'webseries') {
              handleDeleteWebseries(item);
            } else if (activePreview?.type === 'anime') {
              handleDeleteAnime(item);
            } else if (activePreview?.type === 'manga') {
              handleDeleteManga(item);
            } else if (activePreview?.type === 'audioStory') {
              handleDeleteAudioStory(item);
            } else {
              handleDeleteWatchlist(item);
            }
          }}
          onTransfer={(item) => {
            setActivePreview(null);
            setTransferringWatchlistItem(item);
          }}
        />
      )}

      {/* Add Anime Modal */}
      {showAddModal && (
        <AddAnimeModal
          showAddModal={showAddModal}
          setShowAddModal={setShowAddModal}
          addModalTab={addModalTab}
          setAddModalTab={setAddModalTab}
          handleAddAnime={handleAddAnime}
          animeSearchQuery={animeSearchQuery}
          setAnimeSearchQuery={setAnimeSearchQuery}
          handleSearchAnimeOnline={handleSearchAnimeOnline}
          animeSearching={animeSearching}
          animeFetchingDetails={animeFetchingDetails}
          animeSearchError={animeSearchError}
          selectedAnimeOnline={selectedAnimeOnline}
          setSelectedAnimeOnline={setSelectedAnimeOnline}
          animeSearchResults={animeSearchResults}
          handleSelectAnimeOnline={handleSelectAnimeOnline}
          folderPath={folderPath}
          setFolderPath={setFolderPath}
          handleBrowseFolder={handleBrowseFolder}
          handleScan={handleScan}
          scanResult={scanResult}
          parsedEpsCount={parsedEpsCount}
          namingPattern={namingPattern}
          setNamingPattern={setNamingPattern}
          animeTitle={animeTitle}
          setAnimeTitle={setAnimeTitle}
          animeRomajiTitle={animeRomajiTitle}
          setAnimeRomajiTitle={setAnimeRomajiTitle}
          addTotalSeasons={addTotalSeasons}
          setAddTotalSeasons={setAddTotalSeasons}
          addTotalEpisodes={addTotalEpisodes}
          setAddTotalEpisodes={setAddTotalEpisodes}
          animeYear={animeYear}
          setAnimeYear={setAnimeYear}
          animeOverview={animeOverview}
          setAnimeOverview={setAnimeOverview}
          showOnlineSearchAdd={showOnlineSearchAdd}
          setShowOnlineSearchAdd={setShowOnlineSearchAdd}
          handleAnimeCoverUpload={handleAnimeCoverUpload}
          coverUrl={coverUrl}
          setCoverUrl={setCoverUrl}
          animeImages={animeImages}
          handleAnimeBannerUpload={handleAnimeBannerUpload}
          animeBannerUrl={animeBannerUrl}
          setAnimeBannerUrl={setAnimeBannerUrl}
          enableAnimeLogo={enableAnimeLogo}
          setEnableAnimeLogo={setEnableAnimeLogo}
          handleAnimeLogoUpload={handleAnimeLogoUpload}
          animeLogoUrl={animeLogoUrl}
          setAnimeLogoUrl={setAnimeLogoUrl}
          addGenres={addGenres}
          setAddGenres={setAddGenres}
          setAlertMessage={setAlertMessage}
          scanning={scanning}
          ytPlaylistUrl={ytPlaylistUrl}
          setYtPlaylistUrl={setYtPlaylistUrl}
          handleFetchYouTubePlaylist={handleFetchYouTubePlaylist}
          ytFetching={ytFetching}
          ytError={ytError}
          ytPlaylistData={ytPlaylistData}
          ytQualitiesFetching={ytQualitiesFetching}
          ytSelectedQuality={ytSelectedQuality}
          setYtSelectedQuality={setYtSelectedQuality}
          ytAvailableQualities={ytAvailableQualities}
          fetchYouTubeQualities={fetchYouTubeQualities}
          ytSelectedVideoIds={ytSelectedVideoIds}
          toggleSelectAllYt={toggleSelectAllYt}
          toggleVideoSelection={toggleVideoSelection}
          handleImportYouTubePlaylist={handleImportYouTubePlaylist}
        />
      )}

      {/* Edit Anime Modal */}
      {Boolean(editingAnime) && (
        <EditAnimeModal
          editingAnime={editingAnime}
          setEditingAnime={setEditingAnime}
          handleSaveEdit={handleSaveEdit}
          editTitle={editTitle}
          setEditTitle={setEditTitle}
          editTotalSeasons={editTotalSeasons}
          setEditTotalSeasons={setEditTotalSeasons}
          editTotalEpisodes={editTotalEpisodes}
          setEditTotalEpisodes={setEditTotalEpisodes}
          editGenres={editGenres}
          setEditGenres={setEditGenres}
          setAlertMessage={setAlertMessage}
          showOnlineSearchEdit={showOnlineSearchEdit}
          setShowOnlineSearchEdit={setShowOnlineSearchEdit}
          handleEditCoverUpload={handleEditCoverUpload}
          handleEditCoverBrowse={handleEditCoverBrowse}
          editCoverUrl={editCoverUrl}
          setEditCoverUrl={setEditCoverUrl}
          uploadingEditCover={uploadingEditCover}
          uploadToImgBB={uploadToImgBB}
          searchingEditArtwork={searchingEditArtwork}
          editArtworkSearchQuery={editArtworkSearchQuery}
          setEditArtworkSearchQuery={setEditArtworkSearchQuery}
          fetchEditAnimeArtwork={fetchEditAnimeArtwork}
          handleEditBannerUpload={handleEditBannerUpload}
          handleEditBannerBrowse={handleEditBannerBrowse}
          editBannerUrl={editBannerUrl}
          setEditBannerUrl={setEditBannerUrl}
          editAnimeImages={editAnimeImages}
          enableEditAnimeLogo={enableEditAnimeLogo}
          setEnableEditAnimeLogo={setEnableEditAnimeLogo}
          handleEditLogoUpload={handleEditLogoUpload}
          handleEditLogoBrowse={handleEditLogoBrowse}
          editLogoUrl={editLogoUrl}
          setEditLogoUrl={setEditLogoUrl}
        />
      )}

      {/* Add Manga Modal */}
      {showAddMangaModal && (
        <AddMangaModal
          showAddMangaModal={showAddMangaModal}
          setShowAddMangaModal={setShowAddMangaModal}
          handleAddManga={handleAddManga}
          mangaSearchQuery={mangaSearchQuery}
          setMangaSearchQuery={setMangaSearchQuery}
          handleSearchMangaOnline={handleSearchMangaOnline}
          mangaSearching={mangaSearching}
          mangaFetchingDetails={mangaFetchingDetails}
          mangaSearchError={mangaSearchError}
          selectedMangaOnline={selectedMangaOnline}
          setSelectedMangaOnline={setSelectedMangaOnline}
          mangaSearchResults={mangaSearchResults}
          handleSelectMangaOnline={handleSelectMangaOnline}
          mangaFolderPath={mangaFolderPath}
          setMangaFolderPath={setMangaFolderPath}
          handleBrowseMangaFolder={handleBrowseMangaFolder}
          handleScanManga={handleScanManga}
          mangaScanning={mangaScanning}
          mangaScanResult={mangaScanResult}
          mangaTitle={mangaTitle}
          setMangaTitle={setMangaTitle}
          mangaRomajiTitle={mangaRomajiTitle}
          setMangaRomajiTitle={setMangaRomajiTitle}
          mangaTotalVolumes={mangaTotalVolumes}
          setMangaTotalVolumes={setMangaTotalVolumes}
          mangaTotalChapters={mangaTotalChapters}
          setMangaTotalChapters={setMangaTotalChapters}
          mangaYear={mangaYear}
          setMangaYear={setMangaYear}
          mangaDescription={mangaDescription}
          setMangaDescription={setMangaDescription}
          showMangaCoverSearch={showMangaCoverSearch}
          setShowMangaCoverSearch={setShowMangaCoverSearch}
          handleMangaCoverUpload={handleMangaCoverUpload}
          mangaCoverUrl={mangaCoverUrl}
          setMangaCoverUrl={setMangaCoverUrl}
          mangaImages={mangaImages}
          handleMangaBannerUpload={handleMangaBannerUpload}
          mangaBannerUrl={mangaBannerUrl}
          setMangaBannerUrl={setMangaBannerUrl}
          enableMangaLogo={enableMangaLogo}
          setEnableMangaLogo={setEnableMangaLogo}
          handleMangaLogoUpload={handleMangaLogoUpload}
          mangaLogoUrl={mangaLogoUrl}
          setMangaLogoUrl={setMangaLogoUrl}
          mangaGenres={mangaGenres}
          setMangaGenres={setMangaGenres}
          uploadToImgBB={uploadToImgBB}
        />
      )}

      {/* Add Audio Story Modal */}
      {showAddAudioStoryModal && (
        <AddAudioStoryModal
          showAddAudioStoryModal={showAddAudioStoryModal}
          setShowAddAudioStoryModal={setShowAddAudioStoryModal}
          handleAddAudioStory={handleAddAudioStory}
          audioStoryFolderPath={audioStoryFolderPath}
          setAudioStoryFolderPath={setAudioStoryFolderPath}
          handleBrowseAudioStoryFolder={handleBrowseAudioStoryFolder}
          handleScanAudioStory={handleScanAudioStory}
          audioStoryScanning={audioStoryScanning}
          audioStoryScanResult={audioStoryScanResult}
          audioStoryTitle={audioStoryTitle}
          setAudioStoryTitle={setAudioStoryTitle}
          handleFetchAudioStoryOnline={handleFetchAudioStoryOnline}
          fetchingAudioOnline={fetchingAudioOnline}
          audioStoryOnlineMessage={audioStoryOnlineMessage}
          audioStoryTotalTracks={audioStoryTotalTracks}
          setAudioStoryTotalTracks={setAudioStoryTotalTracks}
          audioStoryDescription={audioStoryDescription}
          setAudioStoryDescription={setAudioStoryDescription}
          showAudioCoverSearch={showAudioCoverSearch}
          setShowAudioCoverSearch={setShowAudioCoverSearch}
          handleNewAudioCoverUpload={handleNewAudioCoverUpload}
          handleAudioCoverBrowse={handleAudioCoverBrowse}
          audioStoryCoverUrl={audioStoryCoverUrl}
          setAudioStoryCoverUrl={setAudioStoryCoverUrl}
          audioStoryGenres={audioStoryGenres}
          setAudioStoryGenres={setAudioStoryGenres}
          uploadToImgBB={uploadToImgBB}
        />
      )}

      {/* Add/Edit Movie Modals */}
      {showAddMovieModal && (
        <AddMovieModal
          isOpen={showAddMovieModal}
          initialMovie={prefillUpcomingMovie}
          onClose={() => {
            setShowAddMovieModal(false);
            setPrefillUpcomingMovie(null);
          }}
          onAddMovie={handleAddMovie}
          existingMovies={movies}
        />
      )}
      {Boolean(movieEditing) && (
        <EditMovieModal
          isOpen={Boolean(movieEditing)}
          movie={movieEditing}
          onClose={() => setMovieEditing(null)}
          onSaveMovie={handleSaveMovieEdit}
        />
      )}

      {/* Add/Edit Web-series Modals */}
      {showAddWebseriesModal && (
        <AddWebseriesModal
          isOpen={showAddWebseriesModal}
          onClose={() => setShowAddWebseriesModal(false)}
          onAddWebseries={handleAddWebseries}
          existingSeries={webseriesList}
        />
      )}
      {Boolean(webseriesEditing) && (
        <EditWebseriesModal
          isOpen={Boolean(webseriesEditing)}
          series={webseriesEditing}
          onClose={() => setWebseriesEditing(null)}
          onSaveWebseries={handleSaveWebseriesEdit}
        />
      )}

      {/* Watchlist Modals */}
      {showAddWatchlistModal && (
        <AddWatchlistModal
          isOpen={showAddWatchlistModal}
          onClose={() => setShowAddWatchlistModal(false)}
          onAddWatchlist={async (item) => {
            setWatchlist(prev => [item, ...prev.filter(i => i.id !== item.id)]);
            upsertLocalWatchlist(item);
            if (db) {
              const uid = currentUser?.uid || getUserId();
              if (uid) {
                try {
                  await setDoc(doc(db, 'users', uid, 'watchlist', item.id), item, { merge: true });
                } catch (err) {
                  console.warn('Dashboard save to watchlist error:', err);
                }
              }
            }
          }}
        />
      )}
      {Boolean(editingWatchlistItem) && (
        <EditWatchlistModal
          isOpen={Boolean(editingWatchlistItem)}
          onClose={() => setEditingWatchlistItem(null)}
          item={editingWatchlistItem}
          onSave={handleSaveWatchlistEdit}
        />
      )}
      {Boolean(transferringWatchlistItem) && (
        <TransferWatchlistModal
          isOpen={Boolean(transferringWatchlistItem)}
          onClose={() => setTransferringWatchlistItem(null)}
          item={transferringWatchlistItem}
          onTransferred={(deletedId) => {
            setWatchlist(prev => prev.filter(i => i.id !== deletedId));
            setTransferringWatchlistItem(null);
            setWebseriesList(getLocalWebseries() || []);
            setMovies(getLocalMovies() || []);
            setAnimes(getLocalAnimes() || []);
            setMangas(getLocalMangas() || []);
            setAudioStories(getLocalAudioStories() || []);
          }}
        />
      )}

      {/* Consolidated Confirmation Dialog for Complete/Incomplete */}
      {Boolean(mangaCompleteConfirm || audioStoryCompleteConfirm || movieCompleteConfirm || webseriesCompleteConfirm || watchlistCompleteConfirm) && (
        <MediaCompleteConfirmModal
          item={mangaCompleteConfirm || audioStoryCompleteConfirm || movieCompleteConfirm || webseriesCompleteConfirm || watchlistCompleteConfirm}
          type={mangaCompleteConfirm ? 'manga' : audioStoryCompleteConfirm ? 'audioStory' : movieCompleteConfirm ? 'movie' : webseriesCompleteConfirm ? 'webseries' : 'watchlist'}
          onClose={() => {
            setMangaCompleteConfirm(null);
            setAudioStoryCompleteConfirm(null);
            setMovieCompleteConfirm(null);
            setWebseriesCompleteConfirm(null);
            setWatchlistCompleteConfirm(null);
          }}
          onConfirm={(target) => {
            if (mangaCompleteConfirm) handleToggleMangaComplete(target);
            else if (audioStoryCompleteConfirm) handleToggleAudioStoryComplete(target);
            else if (movieCompleteConfirm) handleToggleMovieWatched(target);
            else if (webseriesCompleteConfirm) handleToggleWebseriesWatched(target);
            else if (watchlistCompleteConfirm) handleToggleWatchlistStatus(target);
            setMangaCompleteConfirm(null);
            setAudioStoryCompleteConfirm(null);
            setMovieCompleteConfirm(null);
            setWebseriesCompleteConfirm(null);
            setWatchlistCompleteConfirm(null);
          }}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          showSettings={showSettings}
          setShowSettings={setShowSettings}
          handleSaveSettings={handleSaveSettings}
          customVlc={customVlc}
          setCustomVlc={setCustomVlc}
          defaultPlayer={defaultPlayer}
          setDefaultPlayer={setDefaultPlayer}
          exportFormat={exportFormat}
          setExportFormat={setExportFormat}
          handleExportData={handleExportData}
          exporting={exporting}
          isOffline={isOffline}
          onOpenVault={() => { if (requireWrite('access the secret vault')) setIsVaultOpen(true); }}
          onOpenAchievements={() => setShowAchievementsModal(true)}
        />
      )}

      {/* Action Blocked Custom Alert Modal */}
      {Boolean(alertMessage) && (
        <CustomAlertModal
          alertMessage={alertMessage}
          onClose={() => setAlertMessage('')}
        />
      )}

      {/* Achievements Modal */}
      {showAchievementsModal && (
        <AchievementsModal
          isOpen={showAchievementsModal}
          onClose={() => setShowAchievementsModal(false)}
        />
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showShortcutsModal && (
        <HelpShortcutsModal
          isOpen={showShortcutsModal}
          onClose={() => setShowShortcutsModal(false)}
        />
      )}

      {/* Mobile 3-Dot Options Bottom Sheet */}
      {Boolean(activeMobileMenu) && (
        <MobileMediaActionSheet
          activeMobileMenu={activeMobileMenu}
          onClose={() => setActiveMobileMenu(null)}
          router={router}
          onSelectAnime={onSelectAnime}
          handleOpenEditModal={handleOpenEditModal}
          handleDeleteAnime={handleDeleteAnime}
          handleDeleteMovie={handleDeleteMovie}
          handleDeleteWebseries={handleDeleteWebseries}
          handleDeleteManga={handleDeleteManga}
          handleDeleteAudioStory={handleDeleteAudioStory}
          handleDeleteWatchlist={handleDeleteWatchlist}
          handleToggleAnimeComplete={handleToggleAnimeComplete}
          setMovieCompleteConfirm={setMovieCompleteConfirm}
          setWebseriesCompleteConfirm={setWebseriesCompleteConfirm}
          setMangaCompleteConfirm={setMangaCompleteConfirm}
          setAudioStoryCompleteConfirm={setAudioStoryCompleteConfirm}
          setWatchlistCompleteConfirm={setWatchlistCompleteConfirm}
          setMovieEditing={setMovieEditing}
          setWebseriesEditing={setWebseriesEditing}
          setEditingWatchlistItem={setEditingWatchlistItem}
          setTransferringWatchlistItem={setTransferringWatchlistItem}
        />
      )}

    </div>
  );
}
