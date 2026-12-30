"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize, Maximize2, Minimize2,
  RotateCcw, RotateCw, SkipForward, SkipBack, Settings,
  AlertTriangle, RefreshCw, Subtitles, Check, Server,
  Sliders, Info, Activity, Radio, ChevronRight, ChevronLeft, ChevronDown, X,
  Search, Menu, Lightbulb, CheckCircle2, Plus, FolderTree,
  Bookmark, Star, Sparkles, SlidersHorizontal, Clock,
  FileVideo, Percent, StickyNote, Zap, Gauge, FastForward, ListEnd, ArrowRightToLine,
  Image as ImageIcon, Scissors
} from 'lucide-react';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import {
  upsertLocalAnime, getLocalEpisodes, setLocalEpisodes, getLocalAnime,
  getLocalMovie, upsertLocalMovie,
  getLocalWebseriesItem, getLocalWebseriesEpisodes, setLocalWebseriesEpisodes, upsertLocalWebseries,
  getUserId, addToDirtyQueue
} from '../../utils/localStore';
import ManageFolderTools from '../ManageFolderTools';

// ── HTMLMediaElement Prototype Patch for Piped Remux Duration ────────────────
let _protoPatched = false;
const patchPrototype = () => {
  if (typeof window === 'undefined' || _protoPatched) return;
  try {
    const proto = window.HTMLMediaElement?.prototype;
    if (!proto) return;
    const dDesc = Object.getOwnPropertyDescriptor(proto, 'duration');
    if (dDesc?.get) {
      const origGet = dDesc.get;
      Object.defineProperty(proto, 'duration', {
        configurable: true,
        enumerable: true,
        get() {
          return (this._fakeDuration > 0) ? this._fakeDuration : origGet.call(this);
        },
      });
    }
    _protoPatched = true;
  } catch (e) {
    console.error('[proto patch error]', e);
  }
};
if (typeof window !== 'undefined') patchPrototype();

/**
 * Robust WebVTT / Subtitle timestamp parser
 * Handles HH:MM:SS.mmm, MM:SS.mmm, comma decimals, and trailing align tags
 */
function parseVttTimestamp(rawStr) {
  if (!rawStr) return 0;
  const s = rawStr.trim().replace(',', '.').split(' ')[0];
  const parts = s.split(':').map(p => parseFloat(p) || 0);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

/**
 * Format seconds to MM:SS or HH:MM:SS
 */
function formatTime(seconds) {
  if (isNaN(seconds) || seconds === null || seconds < 0) return '00:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

/**
 * Extract subfolder name from file path
 */
function getFolderForEp(ep, rootPath) {
  if (ep.folderName) return ep.folderName;
  if (!ep.filePath) return 'Main Episodes';

  const normFile = String(ep.filePath).replace(/\\/g, '/');
  if (rootPath) {
    const normRoot = String(rootPath).replace(/\\/g, '/');
    if (normFile.startsWith(normRoot)) {
      const rel = normFile.slice(normRoot.length).replace(/^\//, '');
      const parts = rel.split('/');
      if (parts.length > 1) return parts[0];
    }
  }

  // Fallback: parent directory name
  const parts = normFile.split('/');
  if (parts.length >= 2) {
    const parent = parts[parts.length - 2];
    if (parent && !parent.includes(':')) return parent;
  }
  return 'Main Episodes';
}

/**
 * Extract natural episode number from filename / path for natural sorting
 */
function extractEpNumber(ep) {
  if (!ep) return null;
  const name = String(ep.fileName || ep.name || ep.title || ep.filePath || '');
  // Match patterns: E05, EP 05, EP-05, Episode 5, S01E05, #05, - 05, [05]
  const m = name.match(/(?:[Ee][Pp][Ii][Ss][Oo][Dd][Ee]|[Ee][Pp]|[Ss]\d{1,2}[Ee]|\b[Ee]|\b#)\s*(\d+(?:\.\d+)?)/i)
    || name.match(/\[(\d+(?:\.\d+)?)\]/)
    || name.match(/(?:^|\s|-|_|v\d)(\d{1,4})(?:\s|-|_|\.|\))/);
  if (m && m[1]) {
    const p = parseFloat(m[1]);
    if (!isNaN(p)) return p;
  }
  const rawNum = typeof ep.episodeNumber === 'number' ? ep.episodeNumber : parseFloat(ep.episodeNumber);
  if (!isNaN(rawNum)) return rawNum;
  return null;
}

export default function MediaServerPlayer({
  animeId,
  episode,
  episodes = [],
  parentItem = null,
  onBack,
  onEpisodeChange,
  initialSpeed = 1,
  initialVolume = 1,
  theatreMode: externalTheatreMode,
  onTheatreModeChange,
}) {
  const { currentUser, canWrite, requireWrite } = useAuth();

  // ── State Machine ──────────────────────────────────────────────────────────
  const [playerState, setPlayerState] = useState('idle');

  // ── Core Playback States ───────────────────────────────────────────────────
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => episode?.durationSeconds || 0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [bufferAhead, setBufferAhead] = useState(0);
  const [streamStartOffset, setStreamStartOffset] = useState(0);
  const [playbackMode, setPlaybackMode] = useState('auto'); // 'auto' | 'remux' | 'transcode'
  const fallbackAttemptedRef = useRef({ remux: false, transcode: false });

  const [volume, setVolume] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_media_player_volume');
      if (saved !== null) return parseFloat(saved);
    }
    return initialVolume;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_media_player_speed');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= 0.25 && parsed <= 10.0) return parsed;
      }
    }
    return initialSpeed;
  });
  const [customSpeedInput, setCustomSpeedInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_media_player_speed');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= 0.25 && parsed <= 10.0) return String(parsed);
      }
    }
    return String(initialSpeed);
  });
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [mobileEpisodesOpen, setMobileEpisodesOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorDetails, setErrorDetails] = useState('');
  const [serverHealth, setServerHealth] = useState('unknown');
  const lastTapRef = useRef({ time: 0, side: null });
  const singleTapTimeoutRef = useRef(null);

  // ── In-Memory Synced Episodes State ────────────────────────────────────────
  const [localEpisodes, setLocalEpisodesState] = useState(() => {
    if (typeof window !== 'undefined' && animeId) {
      const stored = getLocalEpisodes(animeId);
      if (stored && stored.length > 0) {
        return episodes.map((ep) => {
          const s = stored.find((x) => x.id === ep.id);
          return s ? { ...ep, ...s } : ep;
        });
      }
    }
    return episodes;
  });

  useEffect(() => {
    if (episodes && episodes.length > 0) {
      if (typeof window !== 'undefined' && animeId) {
        const stored = getLocalEpisodes(animeId);
        if (stored && stored.length > 0) {
          const merged = episodes.map((ep) => {
            const s = stored.find((x) => x.id === ep.id);
            return s ? { ...ep, ...s } : ep;
          });
          setLocalEpisodesState(merged);
          return;
        }
      }
      setLocalEpisodesState(episodes);
    }
  }, [episodes, animeId]);

  // ── Active Episode Refs for Robust Tracking ─────────────────────────────────
  const activeEpisodeIdRef = useRef(episode?.id);
  const activeEpisodeRef = useRef(episode);

  useEffect(() => {
    activeEpisodeIdRef.current = episode?.id;
    activeEpisodeRef.current = episode;
  }, [episode?.id, episode]);

  // ── Watched Marker State ───────────────────────────────────────────────────
  const [isCurrentWatched, setIsCurrentWatched] = useState(() => !!episode?.isWatched);

  // Sync watched state when episode prop changes
  useEffect(() => {
    setIsCurrentWatched(!!episode?.isWatched);
  }, [episode?.id, episode?.isWatched]);

  // ── Quick Controls ─────────────────────────────────────────────────────────
  const [lightOn, setLightOn] = useState(true);
  const [ambientMode, setAmbientMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_ambient_mode');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  const [autoPlay, setAutoPlay] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [autoSkipIntro, setAutoSkipIntro] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_auto_skip_intro');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  const [autoSkipOutro, setAutoSkipOutro] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_auto_skip_outro');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  const [showSkipIntro, setShowSkipIntro] = useState(false);
  const [skipIntroCountdown, setSkipIntroCountdown] = useState(3);
  const skipIntroDismissedRef = useRef(false);
  const [showSkipOutro, setShowSkipOutro] = useState(false);
  const [skipOutroCountdown, setSkipOutroCountdown] = useState(3);
  const skipOutroDismissedRef = useRef(false);
  const [activeCustomSkip, setActiveCustomSkip] = useState(null);
  const [customSkipCountdown, setCustomSkipCountdown] = useState(3);
  const dismissedCustomSkipsRef = useRef(new Set());
  const [showUpNext, setShowUpNext] = useState(false);
  const [upNextCountdown, setUpNextCountdown] = useState(10);
  const [upNextMaxCountdown, setUpNextMaxCountdown] = useState(10);
  const upNextDismissedRef = useRef(false);
  const [vttCues, setVttCues] = useState([]);
  const [vttMeta, setVttMeta] = useState(null);
  const [vttChecked, setVttChecked] = useState(false);
  const [hasCurrentVtt, setHasCurrentVtt] = useState(false);
  const [vttRefreshKey, setVttRefreshKey] = useState(0);
  const [showPlayerVttModal, setShowPlayerVttModal] = useState(false);
  const [showPlayerIoModal, setShowPlayerIoModal] = useState(false);
  const [ioOverrides, setIoOverrides] = useState({});
  const [upNextTimingSeconds, setUpNextTimingSeconds] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_up_next_timing');
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    }
    return 60; // Default 60s before video ends
  });
  const [customUpNextTimingInput, setCustomUpNextTimingInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_up_next_timing');
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed > 0) return String(parsed);
      }
    }
    return '60';
  });

  const handleUpNextTimingChange = useCallback((secs) => {
    const val = Math.max(5, Math.min(600, parseInt(secs, 10) || 60));
    setUpNextTimingSeconds(val);
    setCustomUpNextTimingInput(String(val));
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('watchanime_up_next_timing', String(val));
      } catch (_) {}
    }
  }, []);
  const [internalTheatreMode, setInternalTheatreMode] = useState(false);
  const theatreMode = externalTheatreMode !== undefined ? externalTheatreMode : internalTheatreMode;
  const theatreModeRef = useRef(theatreMode);
  useEffect(() => {
    theatreModeRef.current = theatreMode;
  }, [theatreMode]);

  const toggleTheatreMode = useCallback((desiredState) => {
    const next = typeof desiredState === 'boolean' ? desiredState : !theatreModeRef.current;

    if (onTheatreModeChange) {
      onTheatreModeChange(next);
    } else {
      setInternalTheatreMode(next);
    }

    if (typeof document !== 'undefined') {
      if (next) {
        // Request fullscreen on documentElement (like F11 browser full screen)
        if (!document.fullscreenElement) {
          const docEl = document.documentElement;
          const requestFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
          if (requestFs) {
            requestFs.call(docEl).catch((err) => {
              console.warn('Native fullscreen request ignored/failed:', err);
            });
          }
        }
      } else {
        // Exit native fullscreen if active
        if (document.fullscreenElement) {
          const exitFs = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
          if (exitFs) {
            exitFs.call(document).catch((err) => {
              console.warn('Native exit fullscreen failed:', err);
            });
          }
        }
      }
    }
  }, [theatreMode, onTheatreModeChange]);

  const [videoAspectRatio, setVideoAspectRatio] = useState(16 / 9);

  const updateVideoAspectRatio = useCallback((width, height) => {
    if (width && height && height > 0) {
      const ratio = width / height;
      if (isFinite(ratio) && ratio > 0.3 && ratio < 4) {
        setVideoAspectRatio((prev) => (Math.abs(prev - ratio) > 0.005 ? ratio : prev));
      }
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video && video.videoWidth && video.videoHeight) {
      updateVideoAspectRatio(video.videoWidth, video.videoHeight);
    }
  }, [theatreMode, updateVideoAspectRatio]);

  const [mobilePlayerSettingsOpen, setMobilePlayerSettingsOpen] = useState(false);
  const lastActiveSubIndexRef = useRef(-1);
  const [scrubTime, setScrubTime] = useState(null);
  const [hoverSeekTime, setHoverSeekTime] = useState(null);
  const [hoverSeekPos, setHoverSeekPos] = useState(null);
  const isDraggingSeekRef = useRef(false);

  const toggleAmbientMode = () => {
    setAmbientMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('watchanime_ambient_mode', String(next));
      }
      return next;
    });
  };

  // ── Resolved Media Info ────────────────────────────────────────────────────
  const [mediaId, setMediaId] = useState('');
  const [metadata, setMetadata] = useState(null);
  const [audioTracks, setAudioTracks] = useState([]);
  const [subtitleTracks, setSubtitleTracks] = useState([]);
  const [selectedAudioIndex, setSelectedAudioIndex] = useState(null); // null = default
  const [selectedSubtitleIndex, setSelectedSubtitleIndex] = useState(-1); // will default to English
  const [subtitleCues, setSubtitleCues] = useState([]);
  const [currentSubtitleText, setCurrentSubtitleText] = useState('');

  // ── Subtitle Customization Appearance Options ─────────────────────────────
  const [subSettingsOpen, setSubSettingsOpen] = useState(false);
  const [subFontSize, setSubFontSize] = useState(() => {
    if (typeof window !== 'undefined') {
      return parseInt(localStorage.getItem('watchanime_sub_fontsize') || '18', 10);
    }
    return 18;
  });
  const [subTextColor, setSubTextColor] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('watchanime_sub_textcolor') || '#facc15';
    }
    return '#facc15';
  });
  const [subBgColor, setSubBgColor] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('watchanime_sub_bgcolor') || '#000000';
    }
    return '#000000';
  });
  const [subBgOpacity, setSubBgOpacity] = useState(() => {
    if (typeof window !== 'undefined') {
      return parseFloat(localStorage.getItem('watchanime_sub_bgopacity') || '0.25');
    }
    return 0.25;
  });
  const [subOutline, setSubOutline] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('watchanime_sub_outline') || 'heavy';
    }
    return 'heavy';
  });
  const [subBoxBorder, setSubBoxBorder] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('watchanime_sub_box_border');
      return saved !== null ? saved === 'true' : false;
    }
    return false;
  });
  const [subDelay, setSubDelay] = useState(0); // in seconds, +/- 5s

  // Save subtitle customization to localStorage
  const updateSubSetting = (key, val) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(`watchanime_sub_${key}`, String(val));
    }
  };

  // ── Folder-Wise Episode Grouping ───────────────────────────────────────────
  const [selectedFolderKey, setSelectedFolderKey] = useState('');
  const [epSearch, setEpSearch] = useState('');

  // ── Hover Tooltip State for Episode Details ────────────────────────────────
  const [hoveredEp, setHoveredEp] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  // ── Scrubbing & Seeking ────────────────────────────────────────────────────
  const [isScrubbing, setIsScrubbing] = useState(false);

  // ── Overlay Feedback Animations (Seek, Play/Pause, Speed) ──────────────────
  const [seekFeedback, setSeekFeedback] = useState(null); // { side: 'left' | 'right', text: '10s', key: number }
  const [playPauseFeedback, setPlayPauseFeedback] = useState(null); // { isPlaying: boolean, key: number }
  const [speedToast, setSpeedToast] = useState(null); // { speed: number, key: number }

  const seekFeedbackTimeoutRef = useRef(null);
  const playPauseFeedbackTimeoutRef = useRef(null);
  const speedToastTimeoutRef = useRef(null);

  // ── Refs ───────────────────────────────────────────────────────────────────
  const videoRef = useRef(null);
  const videoWrapperRef = useRef(null); // Reference for fullscreen of the anime video only!
  const ambientCanvasA = useRef(null);
  const ambientCanvasB = useRef(null);
  const activeAmbientLayerRef = useRef('A');
  const ambientTransitionTimeoutRef = useRef(null);
  const lastUiTimeUpdateRef = useRef(0);
  const lastBufferUpdateRef = useRef(0);
  const progressBarRef = useRef(null);
  const controlsTimeoutRef = useRef(null);
  const lastSavedTimeRef = useRef(0);
  const metadataDurationRef = useRef(episode?.durationSeconds || 0);
  const isWatchedMarkedRef = useRef(false);
  const savedPositionRestoredRef = useRef(false);
  const lastEpisodeIdRef = useRef(null);

  // ── Derived Values & Callbacks ─────────────────────────────────────────────
  const effectiveDuration = duration > 4 ? duration : (metadataDurationRef.current || episode?.durationSeconds || 0);

  const calcEpPercentage = useCallback((ep) => {
    if (!ep) return 0;
    const isCurrent = ep.id === episode?.id;
    const isWatched = isCurrent ? (isCurrentWatched || ep.isWatched) : ep.isWatched;
    if (isWatched) return 100;

    const dur = (isCurrent ? (effectiveDuration > 4 ? effectiveDuration : (metadataDurationRef.current || ep.durationSeconds)) : ep.durationSeconds) || 0;
    const pos = (isCurrent ? currentTime : (ep.lastPositionSeconds || ep.watchedSeconds)) || 0;

    if (!dur || dur <= 0) {
      return pos > 5 ? 10 : 0;
    }
    return Math.min(100, Math.max(0, Math.round((pos / dur) * 100)));
  }, [episode?.id, isCurrentWatched, effectiveDuration, currentTime]);

  const updateTooltipPos = useCallback((e) => {
    if (typeof window === 'undefined') return;
    const cardWidth = 270;
    const cardHeight = 220;
    let x = e.clientX + 14;
    let y = e.clientY + 18;

    if (x + cardWidth > window.innerWidth - 12) {
      x = e.clientX - cardWidth - 14;
    }
    if (y + cardHeight > window.innerHeight - 12) {
      y = e.clientY - cardHeight - 14;
    }
    setTooltipPos({ x: Math.max(10, x), y: Math.max(10, y) });
  }, []);

  const handleEpMouseEnter = useCallback((ep, e) => {
    setHoveredEp(ep);
    updateTooltipPos(e);
  }, [updateTooltipPos]);

  const handleEpMouseMove = useCallback((e) => {
    updateTooltipPos(e);
  }, [updateTooltipPos]);

  const handleEpMouseLeave = useCallback(() => {
    setHoveredEp(null);
  }, []);

  // ── YouTube-Style Two-Layer Ambient Crossfade (Optimized: zero forced reflow) ────
  useEffect(() => {
    if (!ambientMode || isFullscreen) return;

    const cA = ambientCanvasA.current;
    const cB = ambientCanvasB.current;
    const video = videoRef.current;
    if (!cA || !cB || !video) return;

    const ctxA = cA.getContext('2d', { alpha: false, willReadFrequently: false });
    const ctxB = cB.getContext('2d', { alpha: false, willReadFrequently: false });
    if (!ctxA || !ctxB) return;

    // Reset initial layer states: Layer A visible, Layer B hidden
    cA.style.transition = 'none';
    cB.style.transition = 'none';
    cA.style.opacity = '1';
    cA.style.zIndex = '1';
    cB.style.opacity = '0';
    cB.style.zIndex = '1';
    activeAmbientLayerRef.current = 'A';

    let intervalTimer = null;
    let rafId = null;
    let isTransitioning = false;
    let hasInitialFrame = false;

    const crossfadeToNewFrame = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!video || video.ended || video.readyState < 2 || isTransitioning) return;

      const isCurrentA = activeAmbientLayerRef.current === 'A';
      const hiddenCanvas = isCurrentA ? cB : cA;
      const visibleCanvas = isCurrentA ? cA : cB;
      const hiddenCtx = isCurrentA ? ctxB : ctxA;
      const visibleCtx = isCurrentA ? ctxA : ctxB;

      try {
        if (!hasInitialFrame) {
          // First frame: paint full color immediately on both layers to avoid flash from black
          hiddenCtx.globalAlpha = 1;
          visibleCtx.globalAlpha = 1;
          visibleCtx.drawImage(video, 0, 0, 16, 9);
          hiddenCtx.drawImage(video, 0, 0, 16, 9);
          hasInitialFrame = true;
          return;
        }

        // 1. Temporal color blend: glide smoothly from previous frame toward live video (eliminates harsh cut flashes)
        hiddenCtx.globalAlpha = 1;
        hiddenCtx.drawImage(visibleCanvas, 0, 0, 16, 9);
        hiddenCtx.globalAlpha = 0.52;
        hiddenCtx.drawImage(video, 0, 0, 16, 9);
        hiddenCtx.globalAlpha = 1;

        // 2. Commit opacity:0 on top layer without triggering synchronous layout reflow
        hiddenCanvas.style.transition = 'none';
        hiddenCanvas.style.opacity = '0';
        hiddenCanvas.style.zIndex = '2';
        visibleCanvas.style.zIndex = '1';
        isTransitioning = true;

        // 3. Start silky GPU-composited S-curve crossfade on next frame
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          rafId = window.requestAnimationFrame(() => {
            hiddenCanvas.style.transition = 'opacity 680ms cubic-bezier(0.4, 0, 0.2, 1)';
            hiddenCanvas.style.opacity = '1';
          });
        });

        // 4. Swap active layer ONLY after double-rAF + full 680ms fade finishes (no abrupt cut-off)
        if (ambientTransitionTimeoutRef.current) clearTimeout(ambientTransitionTimeoutRef.current);
        ambientTransitionTimeoutRef.current = setTimeout(() => {
          visibleCanvas.style.transition = 'none';
          visibleCanvas.style.opacity = '0';
          visibleCanvas.style.zIndex = '1';
          hiddenCanvas.style.zIndex = '1';
          activeAmbientLayerRef.current = isCurrentA ? 'B' : 'A';
          isTransitioning = false;
        }, 740);
      } catch {
        hiddenCtx.globalAlpha = 1;
        isTransitioning = false;
      }
    };

    if (playerState === 'playing') {
      crossfadeToNewFrame();
      intervalTimer = setInterval(crossfadeToNewFrame, 700);
    } else if (playerState === 'ready' || playerState === 'paused') {
      crossfadeToNewFrame();
    }

    return () => {
      if (intervalTimer) clearInterval(intervalTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (ambientTransitionTimeoutRef.current) clearTimeout(ambientTransitionTimeoutRef.current);
    };
  }, [ambientMode, playerState, isFullscreen, theatreMode]);

  // Native container check vs remux/transcode
  const isNativeContainer = useMemo(() => {
    const p = String(episode?.filePath || episode?.fileName || '').toLowerCase();
    return p.endsWith('.mp4') || p.endsWith('.m4v') || p.endsWith('.mov') || p.endsWith('.webm');
  }, [episode?.filePath, episode?.fileName]);

  const isRemuxing = useMemo(() => {
    return !!(
      !isNativeContainer ||
      selectedAudioIndex !== null ||
      playbackMode === 'remux' ||
      playbackMode === 'transcode'
    );
  }, [isNativeContainer, selectedAudioIndex, playbackMode]);

  const buildStreamUrl = useCallback((id, { audioIndex = null, mode = 'auto', ss = 0, remuxing = false } = {}) => {
    if (!id) return '';
    const params = [];
    if (audioIndex !== null && audioIndex !== undefined) {
      params.push(`audioIndex=${audioIndex}`);
    }
    if (mode === 'transcode') {
      params.push('transcode=1');
    } else if (mode === 'remux') {
      params.push('remux=1');
    }
    if (remuxing && ss > 0) {
      params.push(`ss=${ss.toFixed(3)}`);
    }
    return `/media/${encodeURIComponent(id)}/stream${params.length ? `?${params.join('&')}` : ''}`;
  }, []);

  // Derive adjacent episodes
  const currentIndex = useMemo(() => {
    return localEpisodes.findIndex((e) => e.id === episode?.id);
  }, [localEpisodes, episode?.id]);

  const prevEpisode = currentIndex > 0 ? localEpisodes[currentIndex - 1] : null;
  const nextEpisode = currentIndex >= 0 && currentIndex < localEpisodes.length - 1 ? localEpisodes[currentIndex + 1] : null;

  // ── Up Next 10s Auto-Play Timer & Controls (Pauses on video pause) ──
  useEffect(() => {
    let timer = null;
    if (showUpNext && upNextCountdown > 0 && playerState === 'playing') {
      timer = setInterval(() => {
        setUpNextCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            if (nextEpisode && onEpisodeChange) {
              onEpisodeChange(nextEpisode);
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [showUpNext, upNextCountdown, playerState, nextEpisode, onEpisodeChange]);

  // Reset Up Next & Skip Intro states on episode switch
  useEffect(() => {
    setShowUpNext(false);
    setUpNextCountdown(10);
    setUpNextMaxCountdown(10);
    upNextDismissedRef.current = false;
    setShowSkipIntro(false);
    setSkipIntroCountdown(3);
    skipIntroDismissedRef.current = false;
    setShowSkipOutro(false);
    setSkipOutroCountdown(3);
    skipOutroDismissedRef.current = false;
    setActiveCustomSkip(null);
    setCustomSkipCountdown(3);
    dismissedCustomSkipsRef.current = new Set();
    setVttCues([]);
    setVttMeta(null);
  }, [episode?.id]);

  // Intro & Outro ranges from live overrides, active episode, or movie parent
  const activeIoOverride = episode?.id ? ioOverrides[episode.id] : null;
  const introRange = useMemo(() => {
    const s = activeIoOverride ? activeIoOverride.introStart : (episode?.introStart ?? parentItem?.introStart);
    const e = activeIoOverride ? activeIoOverride.introEnd : (episode?.introEnd ?? parentItem?.introEnd);
    if (s === null || s === undefined || e === null || e === undefined) return null;
    const sn = Number(s);
    const en = Number(e);
    if (!Number.isFinite(sn) || !Number.isFinite(en) || en <= sn) return null;
    return { start: sn, end: en };
  }, [activeIoOverride, episode?.introStart, episode?.introEnd, parentItem?.introStart, parentItem?.introEnd]);

  const outroRange = useMemo(() => {
    const s = activeIoOverride ? activeIoOverride.outroStart : (episode?.outroStart ?? parentItem?.outroStart);
    const e = activeIoOverride ? activeIoOverride.outroEnd : (episode?.outroEnd ?? parentItem?.outroEnd);
    if (s === null || s === undefined || e === null || e === undefined) return null;
    const sn = Number(s);
    const en = Number(e);
    if (!Number.isFinite(sn) || !Number.isFinite(en) || en <= sn) return null;
    return { start: sn, end: en };
  }, [activeIoOverride, episode?.outroStart, episode?.outroEnd, parentItem?.outroStart, parentItem?.outroEnd]);

  const outroSkipToNext = useMemo(() => {
    const val = activeIoOverride ? activeIoOverride.outroSkipToNext : (episode?.outroSkipToNext ?? parentItem?.outroSkipToNext);
    return val !== false;
  }, [activeIoOverride, episode?.outroSkipToNext, parentItem?.outroSkipToNext]);

  const customSkipRanges = useMemo(() => {
    const movieFallback = (episode?.isMovie && animeId) ? getLocalMovie(animeId)?.customSkips : null;
    const raw = activeIoOverride
      ? activeIoOverride.customSkips
      : (Array.isArray(episode?.customSkips) ? episode.customSkips : (Array.isArray(parentItem?.customSkips) ? parentItem.customSkips : movieFallback));
    if (!Array.isArray(raw)) return [];
    return raw
      .map((sk, idx) => {
        const s = Number(sk?.start);
        const e = Number(sk?.end);
        const name = String(sk?.name || '').trim();
        if (!name || !Number.isFinite(s) || !Number.isFinite(e) || e - s <= 10) return null;
        return {
          id: sk?.id || `cskip_${idx}_${s}_${e}`,
          name,
          start: s,
          end: e,
        };
      })
      .filter(Boolean);
  }, [activeIoOverride, episode?.customSkips, episode?.isMovie, parentItem?.customSkips, animeId]);

  // Persist Auto Skip preferences
  const toggleAutoSkipIntro = useCallback(() => {
    setAutoSkipIntro((prev) => {
      const next = !prev;
      try { localStorage.setItem('watchanime_auto_skip_intro', String(next)); } catch {}
      return next;
    });
  }, []);

  const toggleAutoSkipOutro = useCallback(() => {
    setAutoSkipOutro((prev) => {
      const next = !prev;
      try { localStorage.setItem('watchanime_auto_skip_outro', String(next)); } catch {}
      return next;
    });
  }, []);

  // Load YouTube-style WebVTT timeline preview sprites when available
  useEffect(() => {
    if (!mediaId) {
      setVttCues([]);
      setVttMeta(null);
      setHasCurrentVtt(false);
      setVttChecked(true);
      return undefined;
    }
    let cancelled = false;
    setVttChecked(false);
    setHasCurrentVtt(false);
    (async () => {
      try {
        const res = await fetch(`/api/video/vtt/media?mediaId=${encodeURIComponent(mediaId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.hasVtt || !data?.vttUrl || !data?.key) return;
        const vttRes = await fetch(data.vttUrl);
        if (!vttRes.ok) return;
        const text = await vttRes.text();
        if (cancelled) return;
        const parsed = [];
        const blocks = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split(/\n\n+/);
        for (const block of blocks) {
          const lines = block.trim().split('\n');
          const tIdx = lines.findIndex((l) => l.includes('-->'));
          if (tIdx === -1) continue;
          const [rawStart, rawEnd] = lines[tIdx].split('-->');
          const startSec = parseVttTimestamp(rawStart);
          const endSec = parseVttTimestamp(rawEnd);
          const refLine = lines[tIdx + 1]?.trim();
          if (!refLine) continue;
          const [fileName, frag] = refLine.split('#xywh=');
          if (!fileName || !frag) continue;
          const [x, y, w, h] = frag.split(',').map((n) => Number(n));
          if ([x, y, w, h].some((n) => isNaN(n))) continue;
          parsed.push({
            start: startSec,
            end: endSec,
            url: `/api/video/vtt/file/${data.key}/${fileName.trim()}`,
            x, y, w, h,
          });
        }
        if (!cancelled && parsed.length > 0) {
          setVttCues(parsed);
          setVttMeta(data.meta || null);
          setHasCurrentVtt(true);
        }
      } catch {}
      finally {
        if (!cancelled) setVttChecked(true);
      }
    })();
    return () => { cancelled = true; };
  }, [mediaId, vttRefreshKey]);

  // Save Intro & Outro timestamps directly from the player modal
  const isPlayerMovie = Boolean(episode?.isMovie || (animeId && getLocalMovie(animeId)));
  const isPlayerWebseries = Boolean(
    episode?.isWebseries ||
    episode?.contentType === 'web-series' ||
    (animeId && getLocalWebseriesItem(animeId))
  );
  const playerRootFolderPath = useMemo(() => {
    if (parentItem?.folderPath) return parentItem.folderPath;
    if (!animeId) return '';
    return getLocalAnime(animeId)?.folderPath || getLocalWebseriesItem(animeId)?.folderPath || '';
  }, [parentItem?.folderPath, animeId]);

  const playerToolItems = useMemo(() => {
    const movieRec = isPlayerMovie && animeId ? getLocalMovie(animeId) : null;
    const sourceList = isPlayerMovie
      ? (episode
          ? [{
              ...episode,
              introStart: episode.introStart ?? movieRec?.introStart ?? null,
              introEnd: episode.introEnd ?? movieRec?.introEnd ?? null,
              outroStart: episode.outroStart ?? movieRec?.outroStart ?? null,
              outroEnd: episode.outroEnd ?? movieRec?.outroEnd ?? null,
              outroSkipToNext: episode.outroSkipToNext ?? movieRec?.outroSkipToNext,
              customSkips: Array.isArray(episode.customSkips) ? episode.customSkips : (Array.isArray(movieRec?.customSkips) ? movieRec.customSkips : []),
            }]
          : [])
      : (localEpisodes.length > 0 ? localEpisodes : (episode ? [episode] : []));
    return sourceList.map((it) => {
      const ov = ioOverrides[it.id];
      if (!ov) return it;
      return { ...it, ...ov };
    });
  }, [isPlayerMovie, animeId, episode, localEpisodes, ioOverrides]);

  const handleSaveIntroOutroFromPlayer = useCallback(async (updates) => {
    if (!requireWrite('edit intro and outro timestamps')) return;
    if (!Array.isArray(updates) || updates.length === 0) return;

    const nowIso = new Date().toISOString();
    const map = new Map(updates.map((u) => [u.id, u]));

    setIoOverrides((prev) => {
      const next = { ...prev };
      for (const u of updates) {
        next[u.id] = {
          introStart: u.introStart,
          introEnd: u.introEnd,
          outroStart: u.outroStart,
          outroEnd: u.outroEnd,
          outroSkipToNext: u.outroSkipToNext !== false,
          customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
        };
      }
      return next;
    });

    const targetUid = currentUser?.uid || getUserId();

    if (isPlayerMovie) {
      const u = updates[0];
      const existingMovie = getLocalMovie(animeId) || { id: animeId };
      const nextMovie = {
        ...existingMovie,
        introStart: u.introStart,
        introEnd: u.introEnd,
        outroStart: u.outroStart,
        outroEnd: u.outroEnd,
        outroSkipToNext: u.outroSkipToNext !== false,
        customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
        updatedAt: nowIso,
      };
      upsertLocalMovie(nextMovie);
      if (db && targetUid) {
        await updateDoc(doc(db, 'users', targetUid, 'movies', animeId), {
          introStart: u.introStart,
          introEnd: u.introEnd,
          outroStart: u.outroStart,
          outroEnd: u.outroEnd,
          outroSkipToNext: u.outroSkipToNext !== false,
          customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
          updatedAt: nowIso,
        });
      } else {
        addToDirtyQueue({
          type: 'SET_MOVIE',
          dedupeKey: `movie_${animeId}`,
          payload: { ...nextMovie, userId: targetUid },
        });
      }
      return;
    }

    const baseEps = isPlayerWebseries
      ? (getLocalWebseriesEpisodes(animeId) || localEpisodes)
      : (getLocalEpisodes(animeId) || localEpisodes);
    const nextEps = (baseEps || []).map((ep) => {
      const u = map.get(ep.id);
      if (!u) return ep;
      return {
        ...ep,
        introStart: u.introStart,
        introEnd: u.introEnd,
        outroStart: u.outroStart,
        outroEnd: u.outroEnd,
        outroSkipToNext: u.outroSkipToNext !== false,
        customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
        updatedAt: nowIso,
      };
    });

    if (isPlayerWebseries) {
      setLocalWebseriesEpisodes(animeId, nextEps);
    } else {
      setLocalEpisodes(animeId, nextEps);
    }

    if (db && targetUid) {
      const batch = writeBatch(db);
      const parentCol = isPlayerWebseries ? 'webseries' : 'anime';
      for (const u of updates) {
        batch.update(doc(db, 'users', targetUid, parentCol, animeId, 'episodes', u.id), {
          introStart: u.introStart,
          introEnd: u.introEnd,
          outroStart: u.outroStart,
          outroEnd: u.outroEnd,
          outroSkipToNext: u.outroSkipToNext !== false,
          customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
          updatedAt: nowIso,
        });
      }
      await batch.commit();
    } else if (!isPlayerWebseries) {
      for (const u of updates) {
        addToDirtyQueue({
          type: 'SET_EPISODE',
          dedupeKey: `ep_${animeId}_${u.id}`,
          payload: {
            animeId,
            id: u.id,
            animeUserId: targetUid,
            introStart: u.introStart,
            introEnd: u.introEnd,
            outroStart: u.outroStart,
            outroEnd: u.outroEnd,
            outroSkipToNext: u.outroSkipToNext !== false,
            customSkips: Array.isArray(u.customSkips) ? u.customSkips : [],
            updatedAt: nowIso,
          },
        });
      }
    }
  }, [requireWrite, currentUser?.uid, isPlayerMovie, isPlayerWebseries, animeId, localEpisodes]);

  // Hide Up Next if autoNext is disabled (unless triggered manually by outro)
  useEffect(() => {
    if (!autoNext && !autoSkipOutro) {
      setShowUpNext(false);
    }
  }, [autoNext, autoSkipOutro]);

  useEffect(() => {
    if (!autoSkipIntro) {
      setShowSkipIntro(false);
    }
  }, [autoSkipIntro]);

  // ── 1. Group Episodes Folder-Wise with Sequential Counting & Natural Sort ─
  const folderGroups = useMemo(() => {
    if (!localEpisodes || localEpisodes.length === 0) return [];

    const localAnime = animeId ? getLocalAnime(animeId) : null;
    const rootPath = localAnime?.folderPath || '';

    const groupsMap = new Map();

    localEpisodes.forEach((ep) => {
      const folder = getFolderForEp(ep, rootPath);
      if (!groupsMap.has(folder)) {
        groupsMap.set(folder, []);
      }
      groupsMap.get(folder).push(ep);
    });

    // Natural sort folders (e.g. Main Episodes first, then Season 1, Season 2, Part 1, Part 2, etc.)
    const sortedFolders = Array.from(groupsMap.keys()).sort((a, b) => {
      if (a === 'Main Episodes' && b !== 'Main Episodes') return -1;
      if (b === 'Main Episodes' && a !== 'Main Episodes') return 1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });

    // Compute continuous index across all folders (First folder Ep 1 = 1, Last folder Ep End = Total)
    let runningGlobalIndex = 1;

    return sortedFolders.map((folderName) => {
      const rawFolderEps = groupsMap.get(folderName) || [];

      // Naturally sort episodes within this folder by parsed episode number or filename
      const sortedFolderEps = [...rawFolderEps].sort((a, b) => {
        const numA = extractEpNumber(a);
        const numB = extractEpNumber(b);
        if (numA !== null && numB !== null && numA !== numB) {
          return numA - numB;
        }
        const nameA = String(a.fileName || a.name || a.filePath || a.title || '');
        const nameB = String(b.fileName || b.name || b.filePath || b.title || '');
        return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
      });

      const numberedEps = sortedFolderEps.map((ep, localIdx) => {
        const folderEpNum = localIdx + 1; // 1 to folder end
        const continuousNum = runningGlobalIndex++; // 1 to total anime end
        return {
          ...ep,
          folderEpNum,
          continuousNum,
          folderName,
        };
      });

      return {
        folderName: folderName || 'Main Episodes',
        episodes: numberedEps,
        count: numberedEps.length,
      };
    });
  }, [localEpisodes, animeId]);

  // Determine active folder ONLY when the episode ID actually changes or on initial load
  useEffect(() => {
    if (!episode?.id || folderGroups.length === 0) return;
    if (lastEpisodeIdRef.current !== episode.id) {
      lastEpisodeIdRef.current = episode.id;
      const activeGroup = folderGroups.find(g => g.episodes.some(e => e.id === episode.id));
      if (activeGroup) {
        setSelectedFolderKey(activeGroup.folderName);
      } else if (!selectedFolderKey) {
        setSelectedFolderKey(folderGroups[0].folderName);
      }
    }
  }, [episode?.id]);

  // Fallback initial selection on first render
  useEffect(() => {
    if (!selectedFolderKey && folderGroups.length > 0) {
      const activeGroup = folderGroups.find(g => g.episodes.some(e => e.id === episode?.id));
      setSelectedFolderKey(activeGroup ? activeGroup.folderName : folderGroups[0].folderName);
    }
  }, [folderGroups, episode?.id, selectedFolderKey]);

  // Current active folder's episodes (or all if 'ALL' selected)
  const visibleEpisodes = useMemo(() => {
    let list = [];
    if (selectedFolderKey === 'ALL') {
      list = folderGroups.flatMap(g => g.episodes);
    } else {
      const group = folderGroups.find(g => g.folderName === selectedFolderKey) || folderGroups[0];
      list = group?.episodes || [];
    }

    if (!epSearch.trim()) return list;

    const query = epSearch.trim().toLowerCase();
    return list.filter(ep => {
      const numStr = String(ep.folderEpNum || '');
      const contStr = String(ep.continuousNum || '');
      const rawNum = String(ep.episodeNumber || '');
      const fName = String(ep.fileName || '').toLowerCase();
      return numStr === query || contStr === query || rawNum.includes(query) || fName.includes(query);
    });
  }, [folderGroups, selectedFolderKey, epSearch]);

  // ── 2. Fullscreen Listener on Document (Handles Video & Theatre Fullscreen) ────
  useEffect(() => {
    const handleFsChange = () => {
      const isVideoFs = !!videoWrapperRef.current && document.fullscreenElement === videoWrapperRef.current;
      setIsFullscreen(isVideoFs);

      // If theatre mode was on and native browser fullscreen is exited (e.g. F11 or Esc):
      if (theatreMode && !document.fullscreenElement) {
        if (onTheatreModeChange) {
          onTheatreModeChange(false);
        } else {
          setInternalTheatreMode(false);
        }
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && theatreMode) {
        toggleTheatreMode(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    document.addEventListener('MSFullscreenChange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
      document.removeEventListener('MSFullscreenChange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [theatreMode, onTheatreModeChange, toggleTheatreMode]);

  // ── 3. Resolve Media ID on Windows Server ──────────────────────────────────
  useEffect(() => {
    if (!episode) return;

    activeEpisodeIdRef.current = episode.id;
    activeEpisodeRef.current = episode;

    let isMounted = true;
    setPlayerState('loading');
    setErrorMessage('');
    setErrorDetails('');
    setStreamStartOffset(0);
    setPlaybackMode('auto');
    fallbackAttemptedRef.current = { remux: false, transcode: false };
    setBufferedEnd(0);
    setBufferAhead(0);
    setMediaId('');
    setMetadata(null);
    setAudioTracks([]);
    setSubtitleTracks([]);
    setSubtitleCues([]);
    setCurrentSubtitleText('');

    // Stop and pause previous video immediately to prevent old video tick events from firing
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      } catch {}
    }

    const initPos = episode.lastPositionSeconds || 0;
    setCurrentTime(initPos);
    lastSavedTimeRef.current = initPos;
    isWatchedMarkedRef.current = !!episode.isWatched;
    setIsCurrentWatched(!!episode.isWatched);
    savedPositionRestoredRef.current = false;

    // Use known episode duration while metadata fetches
    if (episode.durationSeconds && episode.durationSeconds > 4) {
      metadataDurationRef.current = episode.durationSeconds;
      setDuration(episode.durationSeconds);
    } else {
      metadataDurationRef.current = 0;
      setDuration(0);
    }

    const resolve = async () => {
      try {
        // Pre-flight health check
        try {
          const healthRes = await fetch('/health', { signal: AbortSignal.timeout(3000) });
          if (healthRes.ok) setServerHealth('online');
          else setServerHealth('offline');
        } catch {
          setServerHealth('offline');
        }

        // Register media file on server to obtain clean media ID
        const res = await fetch('/api/media/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            animeId,
            episodeId: episode.id,
            filePath: episode.filePath,
            fileName: episode.fileName,
          }),
        });

        const data = await res.json();
        if (!isMounted) return;

        if (data.success && data.mediaId) {
          setMediaId(data.mediaId);

          // Fetch metadata non-blocking to get exact duration, audio tracks, and subtitle tracks
          fetch(`/media/${encodeURIComponent(data.mediaId)}/metadata`)
            .then((mRes) => mRes.json())
            .then((mData) => {
              if (!isMounted || !mData.success) return;
              setMetadata(mData.metadata);

              if (mData.metadata.audioTracks?.length) {
                setAudioTracks(mData.metadata.audioTracks);
              }

              // Proactively switch native MP4/MOV/WEBM containers to remux/transcode when codecs aren't browser-safe
              const filePathLower = String(episode?.filePath || episode?.fileName || '').toLowerCase();
              const isNativeExt =
                filePathLower.endsWith('.mp4') ||
                filePathLower.endsWith('.m4v') ||
                filePathLower.endsWith('.mov') ||
                filePathLower.endsWith('.webm');
              const vCodec = String(mData.metadata.videoCodec || '').toLowerCase();
              const vPixFmt = String(mData.metadata.videoPixFmt || '').toLowerCase();
              const unsupportedVideoCodecs = new Set([
                'mpeg4', 'msmpeg4v3', 'msmpeg4v2', 'mpeg2video', 'mpeg1video',
                'wmv1', 'wmv2', 'wmv3', 'vc1', 'rv40', 'rv30', 'vp6', 'flv1', 'h263',
              ]);
              const isTenBitH264 = vCodec === 'h264' && (vPixFmt.includes('10') || vPixFmt.includes('444') || vPixFmt.includes('422'));
              const isHevc = vCodec === 'hevc' || vCodec === 'h265';
              let hevcUnsupported = false;
              if (isHevc && videoRef.current && typeof videoRef.current.canPlayType === 'function') {
                const probe = videoRef.current.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"') ||
                  videoRef.current.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"');
                hevcUnsupported = !probe;
              }

              const firstAudioCodec = String(mData.metadata.audioTracks?.[0]?.codec || '').toLowerCase();
              const unsupportedAudioCodecs = new Set([
                'ac3', 'eac3', 'dts', 'truehd', 'mlp', 'mp2', 'wmav1', 'wmav2', 'pcm_dvd', 'pcm_bluray',
              ]);

              if (unsupportedVideoCodecs.has(vCodec) || isTenBitH264 || hevcUnsupported) {
                fallbackAttemptedRef.current.transcode = true;
                setPlaybackMode('transcode');
              } else if (isNativeExt && unsupportedAudioCodecs.has(firstAudioCodec)) {
                fallbackAttemptedRef.current.remux = true;
                setPlaybackMode((prev) => (prev === 'transcode' ? prev : 'remux'));
              }

              // Subtitle track processing: ALWAYS DEFAULT TO ENGLISH SUBTITLES!
              if (mData.metadata.subtitleTracks?.length) {
                setSubtitleTracks(mData.metadata.subtitleTracks);

                const engTrack = mData.metadata.subtitleTracks.find((t) => {
                  const lang = (t.language || '').toLowerCase();
                  const title = (t.title || '').toLowerCase();
                  return (
                    lang === 'eng' ||
                    lang === 'en' ||
                    lang === 'english' ||
                    title.includes('eng') ||
                    title.includes('english')
                  );
                });

                if (engTrack) {
                  setSelectedSubtitleIndex(engTrack.index);
                } else {
                  // Default to first track if English is not explicitly tagged
                  setSelectedSubtitleIndex(mData.metadata.subtitleTracks[0].index);
                }
              }

              if (mData.metadata.duration && mData.metadata.duration > 4) {
                metadataDurationRef.current = mData.metadata.duration;
                setDuration(mData.metadata.duration);
                if (videoRef.current) {
                  videoRef.current._fakeDuration = mData.metadata.duration;
                }
              }

              if (mData.metadata.videoResolution?.width && mData.metadata.videoResolution?.height) {
                updateVideoAspectRatio(mData.metadata.videoResolution.width, mData.metadata.videoResolution.height);
              } else if (mData.metadata.width && mData.metadata.height) {
                updateVideoAspectRatio(mData.metadata.width, mData.metadata.height);
              }
            })
            .catch((mErr) => {
              console.warn('[MediaServerPlayer] Metadata fetch notice:', mErr);
            });

        } else {
          setPlayerState('error');
          setErrorMessage('Episode Unavailable');
          setErrorDetails(data.error || 'The Windows media server could not resolve this episode file.');
        }
      } catch (err) {
        if (!isMounted) return;
        setPlayerState('error');
        setErrorMessage('Media Server Connection Failed');
        setErrorDetails('Could not communicate with the Windows PC media server. Please verify the host server is active.');
      }
    };

    resolve();

    return () => {
      isMounted = false;
    };
  }, [animeId, episode?.id, episode?.filePath]);

  // ── 4. Handle Video Source & Audio Track Switching ─────────────────────────
  useEffect(() => {
    if (!mediaId || !videoRef.current) return;

    const finalSrc = buildStreamUrl(mediaId, {
      audioIndex: selectedAudioIndex,
      mode: playbackMode,
      ss: streamStartOffset,
      remuxing: isRemuxing,
    });

    const video = videoRef.current;
    const nextAbsUrl = typeof window !== 'undefined' ? new URL(finalSrc, window.location.href).href : finalSrc;
    if (video.src !== nextAbsUrl) {
      video.src = finalSrc;
      video.load();
      if (playerState === 'playing' || autoPlay) {
        video.play().catch(() => {});
      }
    }
  }, [mediaId, selectedAudioIndex, playbackMode, isRemuxing, streamStartOffset, buildStreamUrl]);

  // ── 5. Subtitle Cue Loading with Robust Timestamp Parsing ──────────────────
  useEffect(() => {
    if (!mediaId || selectedSubtitleIndex === -1) {
      setSubtitleCues([]);
      setCurrentSubtitleText('');
      return;
    }

    let isCancelled = false;
    const fetchSubtitles = async () => {
      try {
        const res = await fetch(`/media/${encodeURIComponent(mediaId)}/subtitles?index=${selectedSubtitleIndex}`);
        if (!res.ok) throw new Error('Subtitles not available');
        const vttText = await res.text();
        if (isCancelled) return;

        const cues = [];
        const blocks = vttText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split(/\n\n+/);

        for (const block of blocks) {
          const lines = block.trim().split('\n');
          const tIdx = lines.findIndex((l) => l.includes('-->'));
          if (tIdx === -1) continue;

          const [startRaw, endRaw] = lines[tIdx].split('-->');
          const startSec = parseVttTimestamp(startRaw);
          const endSec = parseVttTimestamp(endRaw);

          const text = lines
            .slice(tIdx + 1)
            .join('\n')
            .replace(/\{[^}]*\}/g, '') // clean ASS formatting tags
            .replace(/<[^>]+>/g, '') // clean html tags
            .trim();

          if (!text || isNaN(startSec) || isNaN(endSec) || endSec <= startSec) continue;

          cues.push({
            start: startSec,
            end: endSec,
            text,
          });
        }

        // Sort cues by start time for consistent binary search
        cues.sort((a, b) => a.start - b.start);
        setSubtitleCues(cues);
      } catch (err) {
        console.warn('[MediaServerPlayer] Subtitle error:', err.message);
        setSubtitleCues([]);
      }
    };

    fetchSubtitles();
    return () => {
      isCancelled = true;
    };
  }, [mediaId, selectedSubtitleIndex]);

  // ── 6. Track Current Subtitle by Time (with sync offset support) ───────────
  useEffect(() => {
    if (subtitleCues.length === 0) {
      if (currentSubtitleText) setCurrentSubtitleText('');
      return;
    }

    const effectiveTime = currentTime + subDelay;
    const activeCue = subtitleCues.find(
      (c) => effectiveTime >= c.start && effectiveTime <= c.end
    );
    setCurrentSubtitleText(activeCue ? activeCue.text : '');
  }, [currentTime, subDelay, subtitleCues]);

  // ── 7. Buffer Monitoring ───────────────────────────────────────────────────
  const updateBufferMetrics = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const cur = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;
    let maxBuf = 0;

    for (let i = 0; i < video.buffered.length; i++) {
      const bStart = (isRemuxing ? streamStartOffset : 0) + video.buffered.start(i);
      const bEnd = (isRemuxing ? streamStartOffset : 0) + video.buffered.end(i);
      if (bStart <= cur && bEnd >= cur) {
        maxBuf = bEnd;
        break;
      }
      if (bEnd > maxBuf) {
        maxBuf = bEnd;
      }
    }

    setBufferedEnd(maxBuf);
    setBufferAhead(Math.max(0, maxBuf - cur));
  }, [isRemuxing, streamStartOffset]);

  // ── 8. Debounced Firestore Progress Sync ──────────────────────────────────
  const syncProgressToStore = useCallback((time, dur, markWatched = false) => {
    const currentEp = activeEpisodeRef.current || episode;
    const currentEpId = activeEpisodeIdRef.current || currentEp?.id;
    if (!animeId || !currentEpId) return;
    if (isNaN(time) || time < 0) return;

    const roundTime = Math.floor(time);
    lastSavedTimeRef.current = roundTime;

    const currentDuration = dur || duration || metadataDurationRef.current || currentEp?.durationSeconds || 1;
    const progressPct = currentDuration > 0 ? Math.min(100, Math.round((roundTime / currentDuration) * 100)) : 0;
    const shouldMarkWatched = markWatched || progressPct >= 90 || isWatchedMarkedRef.current;

    if (shouldMarkWatched) {
      setIsCurrentWatched(true);
      isWatchedMarkedRef.current = true;
    }

    // If this is a movie, sync to Movie LocalStore and Firestore
    const isMovie = Boolean(currentEp?.isMovie || getLocalMovie(animeId));
    if (isMovie) {
      const durInt = Math.floor(currentDuration) > 0 ? Math.floor(currentDuration) : (currentEp?.durationSeconds || 0);
      const movieUpdate = {
        id: animeId,
        currentTime: roundTime,
        duration: durInt,
        watchProgress: progressPct,
        watched: shouldMarkWatched,
        completed: shouldMarkWatched,
        watchStatus: shouldMarkWatched ? 'Completed' : (roundTime > 15 ? 'Watching' : 'Not Started'),
        lastWatchedAt: new Date().toISOString(),
      };
      upsertLocalMovie(movieUpdate);

      if (currentUser && db) {
        try {
          const movieRef = doc(db, 'users', currentUser.uid, 'movies', animeId);
          updateDoc(movieRef, {
            currentTime: roundTime,
            duration: durInt,
            watchProgress: progressPct,
            watched: shouldMarkWatched,
            completed: shouldMarkWatched,
            watchStatus: shouldMarkWatched ? 'Completed' : (roundTime > 15 ? 'Watching' : 'Not Started'),
            lastWatchedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        } catch (err) {
          console.warn('[MediaServerPlayer] Movie Firestore sync error:', err);
        }
      }
      return;
    }

    // Update in-memory localEpisodes state immediately so UI/sidebar/tooltip reflects changes in real-time
    setLocalEpisodesState((prev) =>
      prev.map((e) =>
        e.id === currentEpId
          ? {
            ...e,
            lastPositionSeconds: roundTime,
            durationSeconds: Math.floor(currentDuration) > 0 ? Math.floor(currentDuration) : e.durationSeconds,
            isWatched: shouldMarkWatched,
          }
          : e
      )
    );

    const isWebseries = Boolean(currentEp?.isWebseries || currentEp?.contentType === 'web-series' || getLocalWebseriesItem(animeId));

    // Update Local Storage
    try {
      if (isWebseries) {
        const storedEps = getLocalWebseriesEpisodes(animeId) || [];
        let found = false;
        const updated = storedEps.map((e) => {
          if (e.id === currentEpId) {
            found = true;
            return {
              ...e,
              lastPositionSeconds: roundTime,
              durationSeconds: Math.floor(currentDuration) > 0 ? Math.floor(currentDuration) : e.durationSeconds,
              isWatched: shouldMarkWatched,
            };
          }
          return e;
        });

        if (!found && currentEp) {
          updated.push({
            ...currentEp,
            lastPositionSeconds: roundTime,
            durationSeconds: Math.floor(currentDuration),
            isWatched: shouldMarkWatched,
          });
        }

        setLocalWebseriesEpisodes(animeId, updated);

        const totalEps = updated.length;
        const watchedEps = updated.filter((e) => e.isWatched).length;
        const wsProgress = totalEps > 0 ? Math.round((watchedEps / totalEps) * 100) : 0;

        upsertLocalWebseries({
          id: animeId,
          lastWatchedEpisode: currentEp?.episodeNumber ? `EP-${currentEp.episodeNumber}` : '',
          lastOpenedAt: new Date().toISOString(),
          lastWatchedAt: new Date().toISOString(),
          progressPercent: wsProgress,
          watched: wsProgress >= 100,
          isWatched: wsProgress >= 100,
          watchStatus: wsProgress >= 100 ? 'Completed' : 'Watching',
        });
      } else {
        const storedEps = getLocalEpisodes(animeId) || [];
        let found = false;
        const updated = storedEps.map((e) => {
          if (e.id === currentEpId) {
            found = true;
            return {
              ...e,
              lastPositionSeconds: roundTime,
              durationSeconds: Math.floor(currentDuration) > 0 ? Math.floor(currentDuration) : e.durationSeconds,
              isWatched: shouldMarkWatched,
            };
          }
          return e;
        });

        if (!found && currentEp) {
          updated.push({
            ...currentEp,
            lastPositionSeconds: roundTime,
            durationSeconds: Math.floor(currentDuration),
            isWatched: shouldMarkWatched,
          });
        }

        setLocalEpisodes(animeId, updated);

        const totalAnimeEps = updated.length;
        const watchedAnimeEps = updated.filter((e) => e.isWatched).length;
        const animeProgressPercent = totalAnimeEps > 0 ? Math.round((watchedAnimeEps / totalAnimeEps) * 100) : 0;

        upsertLocalAnime({
          id: animeId,
          lastWatchedEpisode: currentEp?.episodeNumber ? `EP-${currentEp.episodeNumber}` : '',
          lastOpenedAt: new Date().toISOString(),
          progressPercent: animeProgressPercent,
        });
      }
    } catch (e) {
      console.warn('[MediaServerPlayer] LocalStore sync error:', e);
    }

    // Remote Firestore sync
    if (currentUser && db) {
      try {
        if (isWebseries) {
          const epRef = doc(db, 'users', currentUser.uid, 'webseries', animeId, 'episodes', currentEpId);
          updateDoc(epRef, {
            watchedSeconds: roundTime,
            durationSeconds: Math.floor(currentDuration),
            lastPositionSeconds: roundTime,
            isWatched: shouldMarkWatched,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});

          const wsRef = doc(db, 'users', currentUser.uid, 'webseries', animeId);
          const storedEps = getLocalWebseriesEpisodes(animeId) || [];
          const totalEps = storedEps.length;
          const watchedEps = storedEps.filter((e) => e.isWatched).length;
          const wsProgress = totalEps > 0 ? Math.round((watchedEps / totalEps) * 100) : 0;
          updateDoc(wsRef, {
            progressPercent: wsProgress,
            watched: wsProgress >= 100,
            isWatched: wsProgress >= 100,
            watchStatus: wsProgress >= 100 ? 'Completed' : 'Watching',
            lastWatchedEpisode: currentEp?.episodeNumber ? `EP-${currentEp.episodeNumber}` : '',
            lastOpenedAt: new Date().toISOString(),
            lastWatchedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        } else {
          const epRef = doc(db, 'users', currentUser.uid, 'anime', animeId, 'episodes', currentEpId);
          updateDoc(epRef, {
            watchedSeconds: roundTime,
            durationSeconds: Math.floor(currentDuration),
            lastPositionSeconds: roundTime,
            isWatched: shouldMarkWatched,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});

          const animeRef = doc(db, 'users', currentUser.uid, 'anime', animeId);
          const storedEps = getLocalEpisodes(animeId) || [];
          const totalAnimeEps = storedEps.length;
          const watchedAnimeEps = storedEps.filter((e) => e.isWatched).length;
          const animeProgressPercent = totalAnimeEps > 0 ? Math.round((watchedAnimeEps / totalAnimeEps) * 100) : 0;
          updateDoc(animeRef, {
            progressPercent: animeProgressPercent,
            lastWatchedEpisode: currentEp?.episodeNumber ? `EP-${currentEp.episodeNumber}` : '',
            lastOpenedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('[MediaServerPlayer] Firestore sync error:', err);
      }
    }
  }, [animeId, episode, duration, currentUser]);

  // Toggle Watched / Unwatched Handler
  const handleToggleWatched = () => {
    const nextWatched = !isCurrentWatched;
    setIsCurrentWatched(nextWatched);
    isWatchedMarkedRef.current = nextWatched;

    const effDur = duration > 4 ? duration : (metadataDurationRef.current || episode?.durationSeconds || 1);
    const newPos = nextWatched ? Math.floor(effDur) : 0;

    syncProgressToStore(newPos, effDur, nextWatched);
  };

  // Periodic Firestore Progress Save (every 6s)
  useEffect(() => {
    if (playerState !== 'playing' || !mediaId) return;

    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused || video.ended) return;
      const absTime = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;
      if (Math.abs(absTime - lastSavedTimeRef.current) >= 6) {
        syncProgressToStore(absTime, duration);
      }
    }, 6000);

    return () => clearInterval(interval);
  }, [playerState, mediaId, isRemuxing, streamStartOffset, duration, syncProgressToStore]);

  // Page Exit Sync
  useEffect(() => {
    const handleBeforeUnload = () => {
      const video = videoRef.current;
      if (video) {
        const absTime = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;
        if (absTime > 0) {
          syncProgressToStore(absTime, duration);
        }
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isRemuxing, streamStartOffset, duration, syncProgressToStore]);

  // ── 9. Native Media Event Handlers ─────────────────────────────────────────
  const handleLoadStart = () => {
    setPlayerState('loading');
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.videoWidth && video.videoHeight) {
      updateVideoAspectRatio(video.videoWidth, video.videoHeight);
    }

    const vidDuration = video.duration;
    // CRITICAL: Remuxed piped streams return 1s or Infinity. Ignore values <= 4!
    if (!isNaN(vidDuration) && vidDuration > 4 && isFinite(vidDuration)) {
      setDuration(vidDuration);
      video._fakeDuration = vidDuration;
    } else if (metadataDurationRef.current > 4) {
      setDuration(metadataDurationRef.current);
      video._fakeDuration = metadataDurationRef.current;
    } else if (episode?.durationSeconds > 4) {
      setDuration(episode.durationSeconds);
      video._fakeDuration = episode.durationSeconds;
    }

    // Resume saved playback position
    if (!savedPositionRestoredRef.current) {
      savedPositionRestoredRef.current = true;
      const savedPos = episode?.lastPositionSeconds || 0;
      const targetDur = duration || metadataDurationRef.current || episode?.durationSeconds || 0;
      if (savedPos > 5 && targetDur && savedPos < targetDur - 10) {
        if (isRemuxing) {
          setStreamStartOffset(savedPos);
          setCurrentTime(savedPos);
        } else {
          video.currentTime = savedPos;
          setCurrentTime(savedPos);
        }
      }
    }

    video.playbackRate = playbackSpeed;
    video.volume = volume;
    video.muted = isMuted;

    setPlayerState('ready');
  };

  const handleCanPlay = () => {
    const video = videoRef.current;
    if (video && video.videoWidth && video.videoHeight) {
      updateVideoAspectRatio(video.videoWidth, video.videoHeight);
    }
    if (playerState === 'loading' || playerState === 'buffering') {
      setPlayerState('ready');
    }
    if (autoPlay && playerState !== 'playing' && playerState !== 'paused') {
      videoRef.current?.play().catch(() => {});
    }
  };

  const handleWaiting = () => {
    setPlayerState('buffering');
    updateBufferMetrics();
  };

  const handlePlaying = () => {
    setPlayerState('playing');
    updateBufferMetrics();
    const video = videoRef.current;
    if (video && video.videoWidth && video.videoHeight) {
      updateVideoAspectRatio(video.videoWidth, video.videoHeight);
    }
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
      setSpeedMenuOpen(false);
    }, 3000);
  };

  const handlePause = () => {
    if (playerState !== 'ended' && playerState !== 'error') {
      setPlayerState('paused');
    }
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    const video = videoRef.current;
    if (video && mediaId) {
      const absTime = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;
      syncProgressToStore(absTime, duration);
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || isScrubbing) return;

    if (video.videoWidth && video.videoHeight) {
      updateVideoAspectRatio(video.videoWidth, video.videoHeight);
    }

    const absNow = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Throttle React UI state updates to reduce full player + episode grid re-render overhead
    if (nowPerf - lastUiTimeUpdateRef.current >= 400 || absNow < 1 || video.paused) {
      lastUiTimeUpdateRef.current = nowPerf;
      setCurrentTime(absNow);
    }
    if (nowPerf - lastBufferUpdateRef.current >= 1500) {
      lastBufferUpdateRef.current = nowPerf;
      updateBufferMetrics();
    }

    // Watched check >= 90%
    const currentDur = duration || metadataDurationRef.current || episode?.durationSeconds || 0;
    if (currentDur > 10 && absNow >= currentDur * 0.9) {
      if (!isWatchedMarkedRef.current || !isCurrentWatched) {
        isWatchedMarkedRef.current = true;
        setIsCurrentWatched(true);
        syncProgressToStore(absNow, currentDur, true);
      }
    }

    // Intro 3s Skip trigger (corner modal)
    if (introRange && autoSkipIntro && !skipIntroDismissedRef.current) {
      if (absNow >= introRange.start && absNow < introRange.end - 1) {
        if (!showSkipIntro) {
          setShowSkipIntro(true);
          setSkipIntroCountdown(3);
        }
      } else if (showSkipIntro && (absNow < introRange.start || absNow >= introRange.end)) {
        setShowSkipIntro(false);
      }
    } else if (showSkipIntro) {
      setShowSkipIntro(false);
    }

    // Outro trigger:
    // - If outroSkipToNext is true and a nextEpisode exists: open existing Up Next modal (3s countdown)
    // - If outroSkipToNext is false (post-credit scene) or no nextEpisode: open 3s Skip Outro modal to jump to outroEnd
    const inOutroWindow = Boolean(outroRange && absNow >= outroRange.start && absNow < outroRange.end - 0.5);
    if (outroRange && autoSkipOutro) {
      if (outroSkipToNext && nextEpisode && !upNextDismissedRef.current) {
        if (showSkipOutro) setShowSkipOutro(false);
        if (absNow >= outroRange.start && absNow < outroRange.end) {
          if (!showUpNext) {
            setShowUpNext(true);
            setUpNextMaxCountdown(3);
            setUpNextCountdown(3);
          }
        } else if (showUpNext && absNow < outroRange.start - 2) {
          setShowUpNext(false);
          setUpNextMaxCountdown(10);
          setUpNextCountdown(10);
          upNextDismissedRef.current = false;
        }
      } else if ((!outroSkipToNext || !nextEpisode) && !skipOutroDismissedRef.current) {
        if (inOutroWindow) {
          if (showUpNext) setShowUpNext(false);
          if (!showSkipOutro) {
            setShowSkipOutro(true);
            setSkipOutroCountdown(3);
          }
        } else if (showSkipOutro && (absNow < outroRange.start || absNow >= outroRange.end)) {
          setShowSkipOutro(false);
        }
      } else if (showSkipOutro && (!inOutroWindow || skipOutroDismissedRef.current)) {
        setShowSkipOutro(false);
      }
    } else if (showSkipOutro) {
      setShowSkipOutro(false);
    }

    // Custom / Extra Skip Segments (Song, Filler, Flashback, Advertise, etc.)
    if (customSkipRanges.length > 0 && !showSkipIntro && !showSkipOutro && !showUpNext) {
      const matched = customSkipRanges.find(
        (seg) => !dismissedCustomSkipsRef.current.has(seg.id) && absNow >= seg.start && absNow < seg.end - 0.5
      );
      if (matched) {
        if (activeCustomSkip?.id !== matched.id) {
          setActiveCustomSkip(matched);
          setCustomSkipCountdown(3);
        }
      } else if (activeCustomSkip) {
        setActiveCustomSkip(null);
      }
    } else if (activeCustomSkip) {
      setActiveCustomSkip(null);
    }

    // Fallback Up Next trigger (user-configured seconds before end, e.g. 20s, 60s, 120s)
    // Avoid interrupting a post-credit scene before outroEnd when outroSkipToNext is disabled.
    const handlingSkipToNextInOutro = Boolean(outroRange && autoSkipOutro && outroSkipToNext && nextEpisode);
    const waitingPastOutroEnd = Boolean(outroRange && !outroSkipToNext && absNow < outroRange.end);
    if (!handlingSkipToNextInOutro && !waitingPastOutroEnd) {
      const targetTrigger = Math.max(currentDur * 0.5, currentDur - upNextTimingSeconds);
      if (autoNext && nextEpisode && currentDur > 10 && absNow >= targetTrigger && !upNextDismissedRef.current) {
        if (!showUpNext) {
          setShowUpNext(true);
          setUpNextMaxCountdown(10);
          setUpNextCountdown(10);
        }
      } else if (showUpNext && absNow < targetTrigger - 3) {
        // If user rewinds before the trigger time, dismiss and reset so it can trigger again
        setShowUpNext(false);
        setUpNextMaxCountdown(10);
        setUpNextCountdown(10);
        upNextDismissedRef.current = false;
      }
    }
  };

  const handleEnded = () => {
    setPlayerState('ended');
    const currentDur = duration || metadataDurationRef.current || episode?.durationSeconds || 1;
    isWatchedMarkedRef.current = true;
    setIsCurrentWatched(true);
    syncProgressToStore(currentDur, currentDur, true);

    // Auto next transition
    if (autoNext && nextEpisode && onEpisodeChange) {
      onEpisodeChange(nextEpisode);
    }
  };

  const handleError = () => {
    const video = videoRef.current;
    const errCode = video?.error?.code;
    const resumeAt = video ? Math.max(0, isRemuxing ? streamStartOffset + video.currentTime : video.currentTime) : 0;

    // Automatic recovery: Native MP4/MOV/WEBM -> FFmpeg Remux (copy video, AAC audio) -> Transcode (H.264 + AAC)
    if (mediaId && errCode !== 1) {
      if (!isRemuxing && !fallbackAttemptedRef.current.remux) {
        fallbackAttemptedRef.current.remux = true;
        if (resumeAt > 2) setStreamStartOffset(resumeAt);
        setPlayerState('loading');
        setPlaybackMode('remux');
        return;
      }
      if (playbackMode !== 'transcode' && !fallbackAttemptedRef.current.transcode) {
        fallbackAttemptedRef.current.transcode = true;
        if (resumeAt > 2) setStreamStartOffset(resumeAt);
        setPlayerState('loading');
        setPlaybackMode('transcode');
        return;
      }
    }

    const errMap = {
      1: 'Playback aborted.',
      2: 'Network error while reading the video stream.',
      3: 'Video decoding failed (unsupported codec or damaged file).',
      4: 'Video format is not supported by this browser.',
    };
    setPlayerState('error');
    setErrorMessage('Playback Interrupted');
    setErrorDetails(
      errMap[errCode] || 'An error occurred during video decoding or streaming. Click Retry below.'
    );
  };

  // ── Overlay Feedback Triggers ─────────────────────────────────────────────
  const triggerSpeedToast = useCallback((spd) => {
    if (speedToastTimeoutRef.current) clearTimeout(speedToastTimeoutRef.current);
    setSpeedToast({ speed: spd, key: Date.now() });
    speedToastTimeoutRef.current = setTimeout(() => {
      setSpeedToast(null);
    }, 850);
  }, []);

  const triggerSeekAnimation = useCallback((side, text = '10s') => {
    if (seekFeedbackTimeoutRef.current) clearTimeout(seekFeedbackTimeoutRef.current);
    setSeekFeedback({ side, text, key: Date.now() });
    seekFeedbackTimeoutRef.current = setTimeout(() => {
      setSeekFeedback(null);
    }, 700);
  }, []);

  const triggerPlayPauseAnimation = useCallback((isPlaying) => {
    if (playPauseFeedbackTimeoutRef.current) clearTimeout(playPauseFeedbackTimeoutRef.current);
    setPlayPauseFeedback({ isPlaying, key: Date.now() });
    playPauseFeedbackTimeoutRef.current = setTimeout(() => {
      setPlayPauseFeedback(null);
    }, 700);
  }, []);

  // ── 10. Playback & Seeking Controls ────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (playerState === 'playing') {
      video.pause();
      triggerPlayPauseAnimation(false);
    } else {
      video.play().catch(() => {});
      triggerPlayPauseAnimation(true);
    }
  }, [playerState, triggerPlayPauseAnimation]);

  const performSeek = useCallback((targetSeconds) => {
    const video = videoRef.current;
    if (!video) return;

    const dur = duration || metadataDurationRef.current || episode?.durationSeconds || 1;
    const clamped = Math.max(0, Math.min(dur, targetSeconds));

    if (isRemuxing) {
      setStreamStartOffset(clamped);
      setCurrentTime(clamped);
      const finalSrc = buildStreamUrl(mediaId, {
        audioIndex: selectedAudioIndex,
        mode: playbackMode,
        ss: clamped,
        remuxing: true,
      });
      video.src = finalSrc;
      video.load();
      video.play().catch(() => {});
    } else {
      video.currentTime = clamped;
      setCurrentTime(clamped);
    }
  }, [duration, episode?.durationSeconds, isRemuxing, mediaId, selectedAudioIndex, playbackMode, buildStreamUrl]);

  // ── Skip Intro 3s Countdown Timer (Pauses on video pause) ──
  useEffect(() => {
    let timer = null;
    if (showSkipIntro && skipIntroCountdown > 0 && playerState === 'playing' && introRange) {
      timer = setInterval(() => {
        setSkipIntroCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setShowSkipIntro(false);
            skipIntroDismissedRef.current = true;
            performSeek(introRange.end);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [showSkipIntro, skipIntroCountdown, playerState, introRange, performSeek]);

  // ── Skip Outro 3s Countdown Timer (Post-credit scenes / skip-to-end mode) ──
  useEffect(() => {
    let timer = null;
    if (showSkipOutro && skipOutroCountdown > 0 && playerState === 'playing' && outroRange) {
      timer = setInterval(() => {
        setSkipOutroCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setShowSkipOutro(false);
            skipOutroDismissedRef.current = true;
            performSeek(outroRange.end);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [showSkipOutro, skipOutroCountdown, playerState, outroRange, performSeek]);

  // ── Custom Skip 3s Countdown Timer (Song, Filler, Flashback, Advertise, etc.) ──
  useEffect(() => {
    let timer = null;
    if (activeCustomSkip && customSkipCountdown > 0 && playerState === 'playing') {
      timer = setInterval(() => {
        setCustomSkipCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            const target = activeCustomSkip;
            dismissedCustomSkipsRef.current.add(target.id);
            setActiveCustomSkip(null);
            performSeek(target.end);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeCustomSkip, customSkipCountdown, playerState, performSeek]);

  const seekRelative = useCallback((delta) => {
    const video = videoRef.current;
    if (!video) return;
    const absNow = isRemuxing ? (streamStartOffset + video.currentTime) : video.currentTime;

    // Trigger side vignette animation (left for 10s back, right for 10s next) with no box outline
    triggerSeekAnimation(delta > 0 ? 'right' : 'left', `${Math.abs(delta)}s`);

    performSeek(absNow + delta);
  }, [isRemuxing, streamStartOffset, performSeek, triggerSeekAnimation]);

  // Unified click / mobile double-tap handler on the video surface
  useEffect(() => {
    return () => {
      if (singleTapTimeoutRef.current) clearTimeout(singleTapTimeoutRef.current);
    };
  }, []);

  const handleVideoSurfaceClick = useCallback((e) => {
    if (e.target.closest('button, input, select, [role="slider"], [role="menu"], .custom-scrollbar')) return;

    const wrapper = videoWrapperRef.current;
    const isMobileViewport = typeof window !== 'undefined' && (
      window.innerWidth < 1024 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
    );

    if (!isMobileViewport || !wrapper) {
      togglePlay();
      return;
    }

    const rect = wrapper.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    const side = relX < 0.5 ? 'left' : 'right';
    const now = Date.now();

    if (now - lastTapRef.current.time < 300 && lastTapRef.current.side === side) {
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }
      lastTapRef.current = { time: now, side };
      seekRelative(side === 'left' ? -10 : 10);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimeoutRef.current) clearTimeout(singleTapTimeoutRef.current);
    singleTapTimeoutRef.current = setTimeout(() => {
      togglePlay();
      singleTapTimeoutRef.current = null;
    }, 260);
  }, [togglePlay, seekRelative]);

  // Scrubbing on Seekbar with drag and scroll support
  const getSeekTimeFromClientX = useCallback((clientX) => {
    if (!progressBarRef.current) return null;
    const rect = progressBarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetDur = duration || metadataDurationRef.current || episode?.durationSeconds || 1;
    return pos * targetDur;
  }, [duration, episode?.durationSeconds]);

  const handleSeekStart = useCallback((e) => {
    e.preventDefault();
    isDraggingSeekRef.current = true;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const targetTime = getSeekTimeFromClientX(clientX);
    if (targetTime !== null) {
      setScrubTime(targetTime);
      if (progressBarRef.current) {
        const rect = progressBarRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          setHoverSeekTime(targetTime);
          setHoverSeekPos(ratio * 100);
        }
      }
    }

    const onMove = (moveEvent) => {
      if (!isDraggingSeekRef.current) return;
      const moveX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const t = getSeekTimeFromClientX(moveX);
      if (t !== null) {
        setScrubTime(t);
        if (progressBarRef.current) {
          const rect = progressBarRef.current.getBoundingClientRect();
          if (rect.width > 0) {
            const ratio = Math.max(0, Math.min(1, (moveX - rect.left) / rect.width));
            setHoverSeekTime(t);
            setHoverSeekPos(ratio * 100);
          }
        }
      }
    };

    const onEnd = (endEvent) => {
      if (isDraggingSeekRef.current) {
        isDraggingSeekRef.current = false;
        const endX = endEvent.changedTouches
          ? endEvent.changedTouches[0].clientX
          : (endEvent.touches && endEvent.touches[0] ? endEvent.touches[0].clientX : endEvent.clientX);
        const t = endX !== undefined ? getSeekTimeFromClientX(endX) : null;
        setScrubTime((currentScrub) => {
          const finalTime = t !== null ? t : currentScrub;
          if (finalTime !== null) {
            performSeek(finalTime);
          }
          return null;
        });
        setHoverSeekTime(null);
        setHoverSeekPos(null);
      }
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  }, [getSeekTimeFromClientX, performSeek]);

  // Hover preview modal over timeline (Image 2)
  const handleTimelineMouseMove = useCallback((e) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetDur = duration || metadataDurationRef.current || episode?.durationSeconds || 1;
    setHoverSeekTime(ratio * targetDur);
    setHoverSeekPos(ratio * 100);
  }, [duration, episode?.durationSeconds]);

  const handleTimelineMouseLeave = useCallback(() => {
    if (!isDraggingSeekRef.current) {
      setHoverSeekTime(null);
      setHoverSeekPos(null);
    }
  }, []);

  // Volume slider
  const handleVolumeChange = (newVol) => {
    const v = Math.max(0, Math.min(1, newVol));
    setVolume(v);
    setIsMuted(v === 0);
    if (videoRef.current) {
      videoRef.current.volume = v;
      videoRef.current.muted = v === 0;
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('watchanime_media_player_volume', String(v));
    }
  };

  const toggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    if (videoRef.current) {
      videoRef.current.muted = nextMute;
    }
  };

  // Playback Speed Change (Supports up to 10x with optional toast and localStorage persistence)
  const handleSpeedChange = useCallback((spd, showToast = false) => {
    const clamped = Math.max(0.25, Math.min(10.0, Math.round((parseFloat(spd) || 1.0) * 100) / 100));
    setPlaybackSpeed(clamped);
    setCustomSpeedInput(String(clamped));
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('watchanime_media_player_speed', String(clamped));
      } catch (_) {}
    }
    if (videoRef.current) {
      videoRef.current.playbackRate = clamped;
    }
    if (showToast) {
      triggerSpeedToast(clamped);
    }
  }, [triggerSpeedToast]);

  // ── ONLY FULLSCREEN THE VIDEO WRAPPER ───────────────────────────────────────
  const toggleFullscreen = () => {
    const el = videoWrapperRef.current;
    if (!el) return;

    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Picture in Picture
  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP error:', e);
    }
  };

  // Keyboard Shortcuts (Space/K for Play/Pause, ArrowLeft/J for -10s, ArrowRight/L for +10s, Shift+>/Shift+< for 0.5x speed)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

      // Speed Up: Shift + > or > (Shift + . on standard US keyboards)
      const isSpeedUp = (e.shiftKey && (e.key === '>' || e.key === '.' || e.code === 'Period')) || e.key === '>';
      // Speed Down: Shift + < or < (Shift + , on standard US keyboards)
      const isSpeedDown = (e.shiftKey && (e.key === '<' || e.key === ',' || e.code === 'Comma')) || e.key === '<';

      if (isSpeedUp) {
        e.preventDefault();
        const nextSpeed = Math.min(10.0, Math.round((playbackSpeed + 0.5) * 10) / 10);
        handleSpeedChange(nextSpeed, true);
        return;
      }

      if (isSpeedDown) {
        e.preventDefault();
        const nextSpeed = Math.max(0.25, Math.round((playbackSpeed - 0.5) * 10) / 10);
        handleSpeedChange(nextSpeed, true);
        return;
      }

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
        case 'j':
        case 'J':
          e.preventDefault();
          seekRelative(-10);
          break;
        case 'ArrowRight':
        case 'l':
        case 'L':
          e.preventDefault();
          seekRelative(10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          handleVolumeChange(volume + 0.05);
          break;
        case 'ArrowDown':
          e.preventDefault();
          handleVolumeChange(volume - 0.05);
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 't':
        case 'T':
          e.preventDefault();
          toggleTheatreMode();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seekRelative, volume, toggleMute, playbackSpeed, handleSpeedChange, toggleFullscreen, toggleTheatreMode, handleVolumeChange]);

  // Auto-hide controls
  const handleMouseMove = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    const video = videoRef.current;
    const isPlaying = video ? !video.paused : playerState === 'playing';
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
        setSpeedMenuOpen(false);
      }, 3000);
    }
  }, [playerState]);

  const handleRetry = () => {
    setPlayerState('loading');
    setErrorMessage('');
    setErrorDetails('');
    fallbackAttemptedRef.current = { remux: false, transcode: false };
    const video = videoRef.current;
    if (video && mediaId) {
      const nextSrc = buildStreamUrl(mediaId, {
        audioIndex: selectedAudioIndex,
        mode: playbackMode,
        ss: streamStartOffset,
        remuxing: isRemuxing,
      });
      video.src = nextSrc;
      video.load();
      video.play().catch(() => {});
    }
  };

  // Subtitle Outline Styling
  // Subtitle Outline Styling: Simple clean solid black outline (no dotted or jagged shadow)
  const getSubOutlineStyle = () => {
    switch (subOutline) {
      case 'none':
        return {};
      case 'heavy':
      case 'outline':
        return {
          WebkitTextStroke: '1.5px #000000',
          paintOrder: 'stroke fill',
          textShadow: '0 2px 4px rgba(0,0,0,0.85)',
        };
      case 'glow':
        return {
          textShadow: `0 0 8px ${subTextColor}, 0 0 16px rgba(0,0,0,0.95)`,
        };
      case 'shadow':
      default:
        return {
          textShadow: '0 2px 4px rgba(0,0,0,0.95)',
        };
    }
  };

  const displayCurrentTime = scrubTime !== null ? scrubTime : currentTime;
  const progressPercent = effectiveDuration > 0 ? Math.min(100, Math.max(0, (displayCurrentTime / effectiveDuration) * 100)) : 0;
  const bufferPercent = effectiveDuration > 0 ? Math.min(100, (bufferedEnd / effectiveDuration) * 100) : 0;

  return (
    <div
      className={`relative w-full min-h-screen bg-[#06080f] text-white select-none transition-colors duration-300 ${!lightOn ? 'bg-black' : ''
        }`}
    >
      {/* Full-Page Ambient Glow Backdrop (normal mode only — shines through Episodes, toolbar, Now Playing & options) */}
      {ambientMode && !theatreMode && (
        <div
          className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-opacity duration-500 ease-out"
          style={{
            opacity: playerState === 'playing' ? 0.68 : 0.28,
            filter: 'blur(50px) saturate(2.0)',
            transform: 'scale(1.08) translateZ(0)',
            willChange: 'opacity',
          }}
        >
          <canvas
            ref={ambientCanvasA}
            width={16}
            height={9}
            className="absolute inset-0 w-full h-full object-cover will-change-[opacity]"
            style={{ opacity: 1, zIndex: 1 }}
          />
          <canvas
            ref={ambientCanvasB}
            width={16}
            height={9}
            className="absolute inset-0 w-full h-full object-cover will-change-[opacity]"
            style={{ opacity: 0, zIndex: 1 }}
          />
        </div>
      )}

      {/* Light Off theater backdrop overlay */}
      {!lightOn && (
        <div
          onClick={() => setLightOn(true)}
          className="fixed inset-0 bg-black/85 z-20 cursor-pointer pointer-events-auto transition-opacity"
          title="Click anywhere to turn lights back On"
        />
      )}

      {/* Main Layout: Video + Controls on LEFT, Episode Selector on RIGHT (normal mode only) */}
      <div className="max-w-[1680px] mx-auto px-0 pt-0 pb-8 lg:px-6 lg:py-5 flex flex-col lg:flex-row items-start gap-4 lg:gap-5 relative z-10">

        {/* ── RIGHT SIDEBAR: Folder-Wise Episode Selector (translucent so ambient light shines through) ── */}
        <aside className={`order-2 w-full lg:w-72 xl:w-80 shrink-0 px-3 sm:px-4 lg:px-0 ${theatreMode ? 'hidden' : 'block'}`}>
          <div className={`bg-[#0b0f19]/40 backdrop-blur-md border border-white/10 rounded-[4px] flex flex-col overflow-hidden ${mobileEpisodesOpen ? 'h-[440px]' : 'h-auto'} lg:h-[680px]`}>
            {/* Header Title (Collapsible toggle on mobile, always expanded on lg+) */}
            <button
              type="button"
              onClick={() => setMobileEpisodesOpen((prev) => !prev)}
              className="w-full px-3.5 py-3 border-b border-white/10 flex items-center justify-between lg:pointer-events-none cursor-pointer lg:cursor-default"
            >
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-200 flex items-center gap-2">
                <FolderTree size={14} className="text-[#7c5cff]" />
                <span>Episodes</span>
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {visibleEpisodes.length}
                </span>
                <ChevronDown
                  size={15}
                  className={`lg:hidden text-slate-400 transition-transform duration-200 ${mobileEpisodesOpen ? 'rotate-180' : ''}`}
                />
              </div>
            </button>

            {/* Collapsible Body on Mobile, Always Open on Desktop (lg+) */}
            <div className={`${mobileEpisodesOpen ? 'flex' : 'hidden lg:flex'} flex-col flex-1 min-h-0 p-3 space-y-3`}>
              {/* Filter Row: Folder Selector Dropdown & Episode Search */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 h-8 px-2 rounded-[4px] bg-black/30 border border-white/15 text-xs font-medium text-slate-200">
                    <Menu size={12} className="text-slate-400 shrink-0" />
                    <select
                      value={selectedFolderKey}
                      onChange={(e) => {
                        setSelectedFolderKey(e.target.value);
                        setEpSearch('');
                      }}
                      className="bg-transparent text-[11px] font-medium text-white focus:outline-none w-full cursor-pointer truncate"
                    >
                      {folderGroups.map((grp) => (
                        <option key={grp.folderName} value={grp.folderName} className="bg-[#0b0f19] text-white">
                          {grp.folderName} (1-{grp.count})
                        </option>
                      ))}
                      {folderGroups.length > 1 && (
                        <option value="ALL" className="bg-[#0b0f19] text-white">
                          All Folders (1-{episodes.length})
                        </option>
                      )}
                      {folderGroups.length === 0 && (
                        <option value="" className="bg-[#0b0f19] text-white">Episodes (1-{episodes.length})</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="relative w-28 shrink-0">
                  <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Ep #"
                    value={epSearch}
                    onChange={(e) => setEpSearch(e.target.value)}
                    className="w-full h-8 pl-6 pr-5 rounded-[4px] bg-black/30 border border-white/15 text-[11px] text-white placeholder-slate-400 focus:outline-none focus:border-[#7c5cff]"
                  />
                  {epSearch && (
                    <button
                      type="button"
                      onClick={() => setEpSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-[10px] cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* 5-Column Episode Grid with Folder-Relative Numbering & Status Dots */}
              <div className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar">
                {visibleEpisodes.length > 0 ? (
                  <div className="grid grid-cols-5 gap-1.5">
                    {visibleEpisodes.map((ep) => {
                      const isActive = ep.id === episode?.id;
                      const displayNum = selectedFolderKey === 'ALL'
                        ? (ep.continuousNum || ep.folderEpNum || ep.episodeNumber)
                        : (ep.folderEpNum || ep.episodeNumber);
                      const isWatched = isActive ? (isCurrentWatched || !!ep.isWatched) : !!ep.isWatched;
                      const isInProgress = !isWatched && (isActive ? currentTime > 5 : (ep.lastPositionSeconds > 5));
                      const isFlagged = !!(ep.isFlagged || (ep.flags && ep.flags.length > 0));

                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => {
                            if (onEpisodeChange && !isActive) {
                              onEpisodeChange(ep);
                            }
                          }}
                          onMouseEnter={(e) => handleEpMouseEnter(ep, e)}
                          onMouseMove={(e) => handleEpMouseMove(e)}
                          onMouseLeave={handleEpMouseLeave}
                          className={`h-9 rounded-[4px] text-xs font-semibold tabular-nums transition-colors flex items-center justify-center cursor-pointer border relative ${isActive
                            ? 'bg-[#7c5cff] text-white border-[#a78bfa]'
                            : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/30 hover:bg-white/[0.08]'
                            }`}
                        >
                          <span>{displayNum}</span>

                          <div className="absolute top-1 right-1 flex items-center gap-0.5 pointer-events-none">
                            {isFlagged && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Marked / Bookmarked" />
                            )}
                            {isInProgress && !isActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" title="In Progress" />
                            )}
                            {isWatched && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Completed" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-slate-500 text-xs">
                    No episodes matching &quot;{epSearch}&quot;
                  </div>
                )}
              </div>

              {/* Footer Legend & Active Folder Stats */}
              <div className="pt-2.5 border-t border-white/10 space-y-1.5 text-[10px]">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="truncate font-medium text-slate-300">
                    {selectedFolderKey === 'ALL' ? 'All Episodes' : selectedFolderKey}
                  </span>
                  <span className="font-mono tabular-nums">{visibleEpisodes.length} eps</span>
                </div>
                <div className="flex items-center gap-3 text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> Done
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" /> Active
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" /> Marked
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* ── LEFT MAIN COLUMN: Video Player + Controls + Stream Options ────── */}
        <div className="order-1 w-full flex-1 min-w-0 flex flex-col space-y-3">

          {/* 1. Video Player Container with Ambient Light Glow */}
          <div
            className={theatreMode
              ? "fixed inset-0 z-50 bg-black flex items-center justify-center p-4 sm:p-6 md:p-10 overflow-hidden select-none"
              : "relative w-full"
            }
            style={!theatreMode ? {
              aspectRatio: `${Number(videoAspectRatio || 16 / 9).toFixed(5)}`,
            } : undefined}
          >
            <div
              className={theatreMode ? "relative flex items-center justify-center" : "relative w-full h-full"}
              style={theatreMode ? {
                aspectRatio: `${Number(videoAspectRatio || 16 / 9).toFixed(5)}`,
                width: `min(calc(100vw - 5rem), calc((100vh - 5rem) * ${Number(videoAspectRatio || 16 / 9).toFixed(5)}))`,
                height: `min(calc(100vh - 5rem), calc((100vw - 5rem) / ${Number(videoAspectRatio || 16 / 9).toFixed(5)}))`,
                maxWidth: 'calc(100vw - 5rem)',
                maxHeight: 'calc(100vh - 5rem)',
              } : undefined}
            >
              {/* Ambient Glow Canvas Backdrop (Theatre Mode keeps its scoped backdrop untouched) */}
              {ambientMode && theatreMode && (
                <div
                  className="absolute -top-8 lg:-top-12 inset-x-0 lg:-inset-x-6 -bottom-4 lg:-bottom-6 pointer-events-none -z-10 overflow-hidden transition-opacity duration-700 ease-out rounded-none"
                  style={{
                    opacity: playerState === 'playing' ? 0.72 : 0.28,
                    filter: 'blur(42px) saturate(1.85)',
                    transform: 'scale(1.08) translateZ(0)',
                    willChange: 'opacity',
                  }}
                >
                  <canvas
                    ref={ambientCanvasA}
                    width={16}
                    height={9}
                    className="absolute inset-0 w-full h-full object-cover will-change-[opacity]"
                    style={{ opacity: 1, zIndex: 1 }}
                  />
                  <canvas
                    ref={ambientCanvasB}
                    width={16}
                    height={9}
                    className="absolute inset-0 w-full h-full object-cover will-change-[opacity]"
                    style={{ opacity: 0, zIndex: 1 }}
                  />
                </div>
              )}

            <div
              ref={videoWrapperRef}
              onClick={handleVideoSurfaceClick}
              onMouseMove={handleMouseMove}
              onMouseEnter={handleMouseMove}
              onMouseLeave={() => {
                const video = videoRef.current;
                if (video && !video.paused) {
                  if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
                  setShowControls(false);
                  setSpeedMenuOpen(false);
                }
              }}
              className={`relative w-full h-full overflow-hidden shadow-2xl group transition-all duration-200 ${
                theatreMode
                  ? 'bg-black rounded-none border-0'
                  : 'bg-transparent rounded-none lg:rounded-[4px] border-0'
              } ${(!showControls && playerState === 'playing') ? 'cursor-none [&_*]:!cursor-none' : ''}`}
            >

              {/* HTML5 Native Video Tag */}
              <video
                ref={videoRef}
                playsInline
                preload="metadata"
                crossOrigin="anonymous"
                onLoadStart={handleLoadStart}
                onLoadedMetadata={handleLoadedMetadata}
                onCanPlay={handleCanPlay}
                onWaiting={handleWaiting}
                onPlaying={handlePlaying}
                onPause={handlePause}
                onTimeUpdate={handleTimeUpdate}
                onEnded={handleEnded}
                onError={handleError}
                className={`block w-full h-full cursor-pointer ${
                  theatreMode ? 'object-contain' : 'object-cover'
                }`}
              />

              {/* Subtitle Cue Overlay (Customizable size, color, background, opacity, and outline) */}
              {selectedSubtitleIndex !== -1 && currentSubtitleText && (
                <div className="absolute bottom-14 inset-x-0 flex justify-center pointer-events-none z-20 px-4">
                  <div
                    style={{
                      fontSize: `${subFontSize}px`,
                      color: subTextColor,
                      backgroundColor: subBgColor === 'transparent' ? 'transparent' : `${subBgColor}${Math.round(subBgOpacity * 255).toString(16).padStart(2, '0')}`,
                      ...getSubOutlineStyle(),
                    }}
                    className={`font-bold px-4 py-1.5 rounded-xl text-center max-w-2xl leading-relaxed select-none transition-all duration-150 ${subBoxBorder ? 'border border-white/20' : 'border-none'
                      }`}
                  >
                    {currentSubtitleText}
                  </div>
                </div>
              )}

              {/* Buffering Indicator */}
              {playerState === 'buffering' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none z-20">
                  <div className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-black/80 border border-white/10 shadow-2xl">
                    <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold text-gray-300 tracking-wider">Buffering Stream...</span>
                  </div>
                </div>
              )}

              {/* Error Overlay */}
              {playerState === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 p-6 z-30 text-center">
                  <AlertTriangle size={48} className="text-red-500 mb-3" />
                  <h3 className="text-base font-black text-white mb-1">{errorMessage}</h3>
                  <p className="text-xs text-gray-400 max-w-md mb-5 leading-relaxed">{errorDetails}</p>
                  <button
                    onClick={handleRetry}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <RefreshCw size={14} />
                    Retry Stream
                  </button>
                </div>
              )}

              {/* ── Visual Overlays & Animations ─────────────────────────────── */}
              {/* Left-side Rewind 10s Vignette & Chevron Animation (No box outline) */}
              {seekFeedback && seekFeedback.side === 'left' && (
                <div
                  key={`seek-left-${seekFeedback.key}`}
                  className="absolute inset-y-0 left-0 w-2/5 sm:w-1/3 pointer-events-none z-30 flex items-center justify-start pl-6 sm:pl-12 animate-seek-left overflow-hidden"
                  style={{
                    background: 'radial-gradient(ellipse 100% 100% at 0% 50%, rgba(255, 208, 0, 0.22) 0%, rgba(255, 208, 0, 0.06) 50%, transparent 100%)',
                  }}
                >
                  <div className="flex flex-col items-center gap-1 text-white select-none drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                    <div className="flex items-center text-[#ffd000]">
                      <ChevronLeft size={32} strokeWidth={3} className="animate-chevron-left-3 -mr-3.5" />
                      <ChevronLeft size={32} strokeWidth={3} className="animate-chevron-left-2 -mr-3.5" />
                      <ChevronLeft size={32} strokeWidth={3} className="animate-chevron-left-1" />
                    </div>
                    <span className="text-xs sm:text-sm font-black tracking-wider uppercase font-mono text-[#ffd000] drop-shadow-md">
                      {seekFeedback.text}
                    </span>
                  </div>
                </div>
              )}

              {/* Right-side Forward 10s Vignette & Chevron Animation (No box outline) */}
              {seekFeedback && seekFeedback.side === 'right' && (
                <div
                  key={`seek-right-${seekFeedback.key}`}
                  className="absolute inset-y-0 right-0 w-2/5 sm:w-1/3 pointer-events-none z-30 flex items-center justify-end pr-6 sm:pr-12 animate-seek-right overflow-hidden"
                  style={{
                    background: 'radial-gradient(ellipse 100% 100% at 100% 50%, rgba(255, 208, 0, 0.22) 0%, rgba(255, 208, 0, 0.06) 50%, transparent 100%)',
                  }}
                >
                  <div className="flex flex-col items-center gap-1 text-white select-none drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                    <div className="flex items-center text-[#ffd000]">
                      <ChevronRight size={32} strokeWidth={3} className="animate-chevron-right-1 -mr-3.5" />
                      <ChevronRight size={32} strokeWidth={3} className="animate-chevron-right-2 -mr-3.5" />
                      <ChevronRight size={32} strokeWidth={3} className="animate-chevron-right-3" />
                    </div>
                    <span className="text-xs sm:text-sm font-black tracking-wider uppercase font-mono text-[#ffd000] drop-shadow-md">
                      {seekFeedback.text}
                    </span>
                  </div>
                </div>
              )}

              {/* In-Video Center Play / Pause Feedback Badge */}
              {playPauseFeedback && (
                <div
                  key={playPauseFeedback.key}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-30 animate-in fade-in zoom-in-75 duration-200"
                >
                  <div className="p-5 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-white shadow-2xl shadow-black/80 scale-125">
                    {playPauseFeedback.isPlaying ? (
                      <Play size={36} fill="white" className="text-white translate-x-0.5" />
                    ) : (
                      <Pause size={36} fill="white" className="text-white" />
                    )}
                  </div>
                </div>
              )}

              {/* In-Video Speed Feedback Toast */}
              {speedToast && (
                <div
                  key={speedToast.key}
                  className="absolute top-16 right-6 pointer-events-none z-30 animate-in fade-in slide-in-from-top-3 duration-200"
                >
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-black/80 backdrop-blur-md border border-[#f472b6]/40 text-[#f472b6] shadow-xl shadow-black/80">
                    <Gauge size={16} />
                    <span className="text-xs sm:text-sm font-black tracking-wide font-mono">
                      {speedToast.speed}x Speed
                    </span>
                  </div>
                </div>
              )}

              {/* Skip Intro Overlay (3s Corner Modal matching Up Next style) */}
              {showSkipIntro && introRange && autoSkipIntro && !showUpNext && (
                <div
                  className="absolute bottom-20 sm:bottom-24 right-4 sm:right-6 z-40 animate-fade-in pointer-events-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-1.5 px-0.5 gap-4">
                    <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                      Skipping Intro
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSkipIntro(false);
                        skipIntroDismissedRef.current = true;
                      }}
                      className="text-[11px] sm:text-xs font-semibold text-gray-300 hover:text-white transition px-1.5 py-0.5 rounded cursor-pointer drop-shadow-md hover:underline"
                    >
                      Watch
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSkipIntro(false);
                      skipIntroDismissedRef.current = true;
                      performSeek(introRange.end);
                    }}
                    className="relative w-48 sm:w-56 px-4 py-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer shadow-2xl border border-sky-400/40 hover:border-sky-300 transition-all bg-[#0c101b]/95 backdrop-blur-md text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-white">Skip Intro</p>
                      <p className="text-[10px] font-mono text-sky-300">
                        Jump to {formatTime(introRange.end)} ({skipIntroCountdown}s)
                      </p>
                    </div>
                    <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="rgba(56, 189, 248, 0.25)"
                          strokeWidth="2.5"
                          fill="rgba(0, 0, 0, 0.45)"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="#38bdf8"
                          strokeWidth="2.5"
                          fill="transparent"
                          strokeDasharray={2 * Math.PI * 15}
                          strokeDashoffset={2 * Math.PI * 15 * (1 - skipIntroCountdown / 3)}
                          strokeLinecap="round"
                          className="transition-all duration-1000 ease-linear"
                        />
                      </svg>
                      <SkipForward size={13} fill="#38bdf8" className="text-sky-400 absolute" />
                    </div>
                  </button>
                </div>
              )}

              {/* Skip Outro Overlay (3s Corner Modal when outroSkipToNext is off or no next episode) */}
              {showSkipOutro && outroRange && autoSkipOutro && !showUpNext && (
                <div
                  className="absolute bottom-20 sm:bottom-24 right-4 sm:right-6 z-40 animate-fade-in pointer-events-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-1.5 px-0.5 gap-4">
                    <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                      Skipping Outro
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSkipOutro(false);
                        skipOutroDismissedRef.current = true;
                      }}
                      className="text-[11px] sm:text-xs font-semibold text-gray-300 hover:text-white transition px-1.5 py-0.5 rounded cursor-pointer drop-shadow-md hover:underline"
                    >
                      Watch
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSkipOutro(false);
                      skipOutroDismissedRef.current = true;
                      performSeek(outroRange.end);
                    }}
                    className="relative w-48 sm:w-56 px-4 py-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer shadow-2xl border border-pink-400/40 hover:border-pink-300 transition-all bg-[#0c101b]/95 backdrop-blur-md text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-white">Skip Outro</p>
                      <p className="text-[10px] font-mono text-pink-300">
                        Jump to {formatTime(outroRange.end)} ({skipOutroCountdown}s)
                      </p>
                    </div>
                    <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="rgba(244, 114, 182, 0.25)"
                          strokeWidth="2.5"
                          fill="rgba(0, 0, 0, 0.45)"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="#f472b6"
                          strokeWidth="2.5"
                          fill="transparent"
                          strokeDasharray={2 * Math.PI * 15}
                          strokeDashoffset={2 * Math.PI * 15 * (1 - skipOutroCountdown / 3)}
                          strokeLinecap="round"
                          className="transition-all duration-1000 ease-linear"
                        />
                      </svg>
                      <SkipForward size={13} fill="#f472b6" className="text-pink-400 absolute" />
                    </div>
                  </button>
                </div>
              )}

              {/* Custom / Extra Skip Overlay (3s Corner Modal for Song, Filler, Flashback, etc.) */}
              {activeCustomSkip && !showSkipIntro && !showSkipOutro && !showUpNext && (
                <div
                  className="absolute bottom-20 sm:bottom-24 right-4 sm:right-6 z-40 animate-fade-in pointer-events-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-1.5 px-0.5 gap-4">
                    <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate max-w-[160px]">
                      Skipping {activeCustomSkip.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dismissedCustomSkipsRef.current.add(activeCustomSkip.id);
                        setActiveCustomSkip(null);
                      }}
                      className="text-[11px] sm:text-xs font-semibold text-gray-300 hover:text-white transition px-1.5 py-0.5 rounded cursor-pointer drop-shadow-md hover:underline shrink-0"
                    >
                      Watch
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const target = activeCustomSkip;
                      dismissedCustomSkipsRef.current.add(target.id);
                      setActiveCustomSkip(null);
                      performSeek(target.end);
                    }}
                    className="relative w-52 sm:w-60 px-4 py-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer shadow-2xl border border-amber-400/40 hover:border-amber-300 transition-all bg-[#0c101b]/95 backdrop-blur-md text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">Skip {activeCustomSkip.name}</p>
                      <p className="text-[10px] font-mono text-amber-300">
                        Jump to {formatTime(activeCustomSkip.end)} ({customSkipCountdown}s)
                      </p>
                    </div>
                    <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="rgba(245, 158, 11, 0.25)"
                          strokeWidth="2.5"
                          fill="rgba(0, 0, 0, 0.45)"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r="15"
                          stroke="#f59e0b"
                          strokeWidth="2.5"
                          fill="transparent"
                          strokeDasharray={2 * Math.PI * 15}
                          strokeDashoffset={2 * Math.PI * 15 * (1 - customSkipCountdown / 3)}
                          strokeLinecap="round"
                          className="transition-all duration-1000 ease-linear"
                        />
                      </svg>
                      <SkipForward size={13} fill="#f59e0b" className="text-amber-400 absolute" />
                    </div>
                  </button>
                </div>
              )}

              {/* Up Next Overlay (Bottom-Right, fully clear of top Prev/Next/Watched buttons) */}
              {showUpNext && nextEpisode && (autoNext || autoSkipOutro) && (
                <div
                  className="absolute bottom-20 sm:bottom-24 right-4 sm:right-6 z-40 animate-fade-in pointer-events-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-1.5 px-0.5">
                    <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">Next Up</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowUpNext(false);
                        upNextDismissedRef.current = true;
                      }}
                      className="text-[11px] sm:text-xs font-semibold text-gray-300 hover:text-white transition px-1.5 py-0.5 rounded cursor-pointer drop-shadow-md hover:underline"
                    >
                      Hide
                    </button>
                  </div>

                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowUpNext(false);
                      if (nextEpisode && onEpisodeChange) {
                        onEpisodeChange(nextEpisode);
                      }
                    }}
                    className="relative w-48 sm:w-60 md:w-64 aspect-video rounded-xl overflow-hidden cursor-pointer group shadow-2xl border border-white/20 hover:border-pink-500/60 transition-all duration-300 transform hover:scale-[1.02] bg-[#0c101b]"
                    title={`Play Next: Episode ${visibleEpisodes.find(e => e.id === nextEpisode.id)?.folderEpNum || nextEpisode.episodeNumber || (currentIndex + 2)}`}
                  >
                    {/* Thumbnail */}
                    <img
                      src={
                        nextEpisode.stillPath ||
                        nextEpisode.thumbnailUrl ||
                        nextEpisode.thumbnail ||
                        nextEpisode.backdropUrl ||
                        parentItem?.backdropUrl ||
                        parentItem?.posterUrl ||
                        '/placeholder.png'
                      }
                      alt={`Episode ${visibleEpisodes.find(e => e.id === nextEpisode.id)?.folderEpNum || nextEpisode.episodeNumber || (currentIndex + 2)}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85 group-hover:opacity-100"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />

                    {/* Center Circular Countdown + Play Button */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12">
                        <svg className="w-11 h-11 sm:w-12 sm:h-12 -rotate-90">
                          <circle
                            cx="22"
                            cy="22"
                            r="18"
                            stroke="rgba(255, 255, 255, 0.25)"
                            strokeWidth="2.5"
                            fill="rgba(0, 0, 0, 0.55)"
                            className="sm:hidden"
                          />
                          <circle
                            cx="22"
                            cy="22"
                            r="18"
                            stroke="white"
                            strokeWidth="2.5"
                            fill="transparent"
                            strokeDasharray={2 * Math.PI * 18}
                            strokeDashoffset={2 * Math.PI * 18 * (1 - upNextCountdown / (upNextMaxCountdown || 10))}
                            strokeLinecap="round"
                            className="sm:hidden transition-all duration-1000 ease-linear"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r="20"
                            stroke="rgba(255, 255, 255, 0.25)"
                            strokeWidth="3"
                            fill="rgba(0, 0, 0, 0.55)"
                            className="hidden sm:block"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r="20"
                            stroke="white"
                            strokeWidth="3"
                            fill="transparent"
                            strokeDasharray={2 * Math.PI * 20}
                            strokeDashoffset={2 * Math.PI * 20 * (1 - upNextCountdown / (upNextMaxCountdown || 10))}
                            strokeLinecap="round"
                            className="hidden sm:block transition-all duration-1000 ease-linear"
                          />
                        </svg>
                        <Play size={16} fill="white" className="text-white ml-0.5 absolute pointer-events-none sm:hidden" />
                        <Play size={18} fill="white" className="text-white ml-0.5 absolute pointer-events-none hidden sm:block" />
                      </div>
                    </div>

                    {/* Bottom-Left: E {num} */}
                    <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-white font-black text-[11px] sm:text-xs">
                      E {visibleEpisodes.find(e => e.id === nextEpisode.id)?.folderEpNum || nextEpisode.episodeNumber || (currentIndex + 2)}
                    </div>

                    {/* Bottom-Right: Age rating if available */}
                    {(nextEpisode.ageRating || parentItem?.ageRating) && (
                      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md border border-white/20 text-white font-extrabold text-[9px] sm:text-[10px] tracking-wider">
                        {nextEpisode.ageRating || parentItem?.ageRating}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Top Bar Vignette: File Name, Prev/Next Ep, Mark Complete (Hidden on mobile and in Theatre Mode) */}
              <div
                className={`hidden sm:flex absolute top-0 inset-x-0 pt-3 pb-8 px-3 sm:px-5 bg-gradient-to-b from-black/20 via-black/5 to-transparent transition-opacity duration-300 z-30 items-center justify-between gap-3 pointer-events-none ${(showControls || playerState === 'paused' || playerState === 'idle') && !theatreMode
                  ? 'opacity-100'
                  : 'opacity-0'
                  }`}
              >
                {/* Left: Back (if onBack) + Episode Info & File Name */}
                <div className="flex items-center gap-2.5 min-w-0 pointer-events-auto">
                  {onBack && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onBack();
                      }}
                      className="p-1.5 rounded-xl liquid-glass-item text-white transition cursor-pointer flex items-center gap-1 text-xs font-bold shrink-0"
                      title="Back"
                    >
                      <ChevronLeft size={16} />
                      <span className="hidden sm:inline">Back</span>
                    </button>
                  )}

                  <div className="min-w-0 flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-black text-white truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                        Episode {visibleEpisodes.find(e => e.id === episode?.id)?.folderEpNum || episode?.episodeNumber || (currentIndex + 1)}
                      </span>
                      {episode?.folderName && (
                        <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold truncate hidden md:inline-block backdrop-blur-md">
                          {episode.folderName}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-gray-200 truncate max-w-xs sm:max-w-md md:max-w-lg font-mono drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                      {episode?.fileName || episode?.title || `Episode ${episode?.episodeNumber || 1}`}
                    </span>
                  </div>
                </div>

                {/* Right: Prev, Next, Mark Watched */}
                <div className="flex items-center gap-2 pointer-events-auto shrink-0">
                  {/* Prev Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (prevEpisode && onEpisodeChange) onEpisodeChange(prevEpisode);
                    }}
                    disabled={!prevEpisode}
                    className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl liquid-glass-item text-white text-xs font-bold transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    title={prevEpisode ? `Previous Episode (${prevEpisode.episodeNumber || ''})` : 'No Previous Episode'}
                  >
                    <SkipBack size={13} fill="currentColor" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>

                  {/* Next Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (nextEpisode && onEpisodeChange) onEpisodeChange(nextEpisode);
                    }}
                    disabled={!nextEpisode}
                    className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl liquid-glass-item text-white text-xs font-bold transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    title={nextEpisode ? `Next Episode (${nextEpisode.episodeNumber || ''})` : 'No Next Episode'}
                  >
                    <span className="hidden sm:inline">Next</span>
                    <SkipForward size={13} fill="currentColor" />
                  </button>

                  {/* Mark Watched Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleWatched();
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border backdrop-blur-md ${isCurrentWatched
                      ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/35 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                      : 'liquid-glass-item text-gray-300 hover:text-white'
                      }`}
                    title={isCurrentWatched ? 'Mark as Unwatched' : 'Mark as Watched'}
                  >
                    <CheckCircle2 size={14} className={isCurrentWatched ? 'text-emerald-400' : 'text-gray-400'} />
                    <span className="hidden sm:inline">{isCurrentWatched ? 'Watched' : 'Mark Watched'}</span>
                  </button>
                </div>
              </div>

              {/* In-Video Overlay Controls */}
              <div
                className={`absolute inset-0 flex flex-col justify-end transition-opacity duration-300 z-20 pointer-events-none ${showControls || playerState === 'paused' || playerState === 'idle'
                  ? 'opacity-100'
                  : 'opacity-0'
                  }`}
              >
                {/* Dark Gradient Backdrop */}
                <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/95 via-black/60 to-transparent pointer-events-none" />

                {/* Player Bottom Bar */}
                <div className="relative z-10 px-3 sm:px-5 pb-3 pt-1 space-y-2 pointer-events-auto">

                  {/* Yellow Seekbar (with Next Episode icon beside it in Theatre Mode) */}
                  <div className="flex items-center gap-3">
                    <div
                      ref={progressBarRef}
                      onMouseDown={handleSeekStart}
                      onTouchStart={handleSeekStart}
                      onMouseMove={handleTimelineMouseMove}
                      onMouseLeave={handleTimelineMouseLeave}
                      className="relative flex-1 group/timeline py-2.5 -my-2.5 flex items-center cursor-pointer select-none"
                    >
                      {/* YouTube-Style VTT Thumbnail + Time Preview Tooltip */}
                      {hoverSeekTime !== null && hoverSeekPos !== null && (() => {
                        const rawCue = vttCues.length > 0
                          ? vttCues.find((c) => hoverSeekTime >= c.start && hoverSeekTime < c.end) || vttCues[vttCues.length - 1]
                          : null;
                        const cue = rawCue && rawCue.w > 0 && rawCue.h > 0 ? rawCue : null;
                        const barWidth = progressBarRef.current?.clientWidth || 0;
                        const isCompactBar = barWidth > 0
                          ? barWidth < 520
                          : (typeof window !== 'undefined' && window.innerWidth < 640);
                        const baseW = isCompactBar ? 120 : 160;
                        const previewW = barWidth > 0 ? Math.min(baseW, Math.max(72, Math.floor(barWidth - 8))) : baseW;
                        const previewH = Math.round(previewW * (9 / 16));
                        const tileScale = cue ? Math.min(previewW / cue.w, previewH / cue.h) : 1;
                        const tooltipW = cue ? previewW : 52;
                        const halfW = tooltipW / 2;
                        const leftPos = barWidth > 0
                          ? `${barWidth > tooltipW
                              ? Math.max(halfW, Math.min(barWidth - halfW, (hoverSeekPos / 100) * barWidth))
                              : barWidth / 2}px`
                          : `${Math.max(cue ? 18 : 4, Math.min(cue ? 82 : 96, hoverSeekPos))}%`;
                        return (
                          <div
                            className="absolute bottom-full mb-2.5 pointer-events-none z-30 flex flex-col items-center select-none"
                            style={{
                              left: leftPos,
                              transform: 'translateX(-50%)',
                              maxWidth: '100%',
                            }}
                          >
                            {cue && (
                              <div
                                className="mb-1.5 border border-white/25 bg-black shadow-2xl overflow-hidden flex items-center justify-center shrink-0"
                                style={{
                                  width: `${previewW}px`,
                                  height: `${previewH}px`,
                                }}
                              >
                                <div
                                  style={{
                                    width: `${cue.w}px`,
                                    height: `${cue.h}px`,
                                    flexShrink: 0,
                                    backgroundImage: `url(${cue.url})`,
                                    backgroundPosition: `-${cue.x}px -${cue.y}px`,
                                    backgroundRepeat: 'no-repeat',
                                    transform: `scale(${tileScale})`,
                                    transformOrigin: 'center center',
                                  }}
                                />
                              </div>
                            )}
                            <div className="bg-white text-black px-2 py-0.5 rounded shadow-xl text-[11px] font-bold font-mono tracking-tight leading-tight whitespace-nowrap">
                              {formatTime(hoverSeekTime)}
                            </div>
                            {/* Downward triangle/arrow pointing to timeline */}
                            <div className="w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-white -mt-0.5" />
                          </div>
                        );
                      })()}

                      {/* Thin Background Track */}
                      <div className="w-full h-[3px] group-hover/timeline:h-[5px] bg-white/20 rounded-full relative transition-all duration-150 overflow-hidden">
                        {/* Buffer Line */}
                        <div
                          className="absolute left-0 top-0 bottom-0 bg-white/40 rounded-full pointer-events-none"
                          style={{ width: `${bufferPercent}%` }}
                        />
                        {/* Intro Coloured Range (#38bdf8 sky blue) */}
                        {introRange && effectiveDuration > 0 && (
                          <div
                            className="absolute top-0 bottom-0 bg-sky-400/90 pointer-events-none z-[1]"
                            style={{
                              left: `${Math.max(0, Math.min(100, (introRange.start / effectiveDuration) * 100))}%`,
                              width: `${Math.max(0.5, Math.min(100, ((introRange.end - introRange.start) / effectiveDuration) * 100))}%`,
                            }}
                          />
                        )}
                        {/* Outro Coloured Range (#f472b6 pink) */}
                        {outroRange && effectiveDuration > 0 && (
                          <div
                            className="absolute top-0 bottom-0 bg-pink-400/90 pointer-events-none z-[1]"
                            style={{
                              left: `${Math.max(0, Math.min(100, (outroRange.start / effectiveDuration) * 100))}%`,
                              width: `${Math.max(0.5, Math.min(100, ((outroRange.end - outroRange.start) / effectiveDuration) * 100))}%`,
                            }}
                          />
                        )}
                        {/* Custom / Extra Skip Ranges (#f59e0b amber) */}
                        {effectiveDuration > 0 && customSkipRanges.map((seg) => (
                          <div
                            key={seg.id}
                            title={`${seg.name} (${formatTime(seg.start)}–${formatTime(seg.end)})`}
                            className="absolute top-0 bottom-0 bg-amber-400/90 pointer-events-none z-[1]"
                            style={{
                              left: `${Math.max(0, Math.min(100, (seg.start / effectiveDuration) * 100))}%`,
                              width: `${Math.max(0.5, Math.min(100, ((seg.end - seg.start) / effectiveDuration) * 100))}%`,
                            }}
                          />
                        ))}
                        {/* Yellow Active Progress Line (Watched Section) */}
                        <div
                          className="absolute left-0 top-0 bottom-0 bg-[#ffd000] rounded-full pointer-events-none z-[2] shadow-[0_0_8px_rgba(255,208,0,0.85)]"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>

                      {/* Scrubber Knob */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-[#ffd000] rounded-full shadow-[0_0_6px_rgba(255,208,0,0.95)] cursor-grab active:cursor-grabbing hover:scale-125 transition-transform pointer-events-none"
                        style={{ left: `calc(${progressPercent}% - 6px)` }}
                      />
                    </div>

                    {theatreMode && !episode?.isMovie && localEpisodes.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (nextEpisode && onEpisodeChange) onEpisodeChange(nextEpisode);
                        }}
                        disabled={!nextEpisode}
                        className="p-1 text-white hover:text-[#ffd000] transition cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                        title={
                          nextEpisode
                            ? `Next Episode (Ep ${visibleEpisodes.find(e => e.id === nextEpisode.id)?.folderEpNum || nextEpisode.episodeNumber || (currentIndex + 2)})`
                            : 'No Next Episode'
                        }
                        aria-label={nextEpisode ? 'Next Episode' : 'No Next Episode'}
                      >
                        <SkipForward size={15} fill="currentColor" />
                      </button>
                    )}
                  </div>

                  {/* Controls Row */}
                  <div className="flex items-center justify-between text-white">

                    {/* Left Controls: Play/Pause, Volume, Time (01:36 / 23:39) */}
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <button
                        onClick={togglePlay}
                        className="p-1 text-white hover:text-[#ffd000] transition cursor-pointer flex items-center justify-center"
                        title={playerState === 'playing' ? 'Pause' : 'Play'}
                      >
                        {playerState === 'playing' ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                      </button>

                      {/* Vertical Volume with Hover Slider */}
                      <div className="relative group/vol flex items-center justify-center">
                        <button
                          onClick={toggleMute}
                          className="p-1 text-white hover:text-[#ffd000] transition cursor-pointer flex items-center justify-center"
                          title={isMuted ? "Unmute" : "Mute"}
                        >
                          {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                        </button>

                        {/* Vertical Popover Slider appearing on Hover */}
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 pb-3 hidden group-hover/vol:flex group-focus-within/vol:flex flex-col items-center z-50 pointer-events-auto">
                          <div className="bg-[#0b0f19]/95 backdrop-blur-xl border border-white/20 rounded-2xl px-2.5 py-3 shadow-2xl flex flex-col items-center gap-2">
                            <span className="text-[10px] font-mono font-bold text-gray-300">
                              {Math.round((isMuted ? 0 : volume) * 100)}%
                            </span>
                            <div className="relative h-24 w-6 flex items-center justify-center">
                              <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.02"
                                value={isMuted ? 0 : volume}
                                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                                style={{
                                  background: `linear-gradient(to right, #ffd000 ${(isMuted ? 0 : volume) * 100}%, rgba(255, 255, 255, 0.25) ${(isMuted ? 0 : volume) * 100}%)`,
                                }}
                                className="w-24 h-1.5 accent-[#ffd000] rounded-full appearance-none cursor-pointer -rotate-90 origin-center bg-white/20"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Accurate Video Duration */}
                      <div className="font-mono text-[11px] sm:text-xs font-semibold tracking-normal text-gray-300 ml-0.5">
                        <span>{formatTime(displayCurrentTime)}</span>
                        <span className="text-gray-500 mx-1">/</span>
                        <span className="text-gray-400">{formatTime(effectiveDuration)}</span>
                      </div>
                    </div>

                    {/* Right Controls: Rewind 10, Forward 10, Speed Menu, CC, Sub Settings, Theatre, PiP, Settings, Fullscreen */}
                    <div className="flex items-center gap-1.5 sm:gap-2.5">
                      {/* Rewind 10s */}
                      <button
                        onClick={() => seekRelative(-10)}
                        className="hidden sm:flex p-1 text-gray-300 hover:text-[#ffd000] transition cursor-pointer items-center justify-center relative"
                        title="Rewind 10s (ArrowLeft / J)"
                      >
                        <RotateCcw size={14} />
                        <span className="absolute text-[7px] font-black top-[6px]">10</span>
                      </button>

                      {/* Forward 10s */}
                      <button
                        onClick={() => seekRelative(10)}
                        className="hidden sm:flex p-1 text-gray-300 hover:text-[#ffd000] transition cursor-pointer items-center justify-center relative"
                        title="Forward 10s (ArrowRight / L)"
                      >
                        <RotateCw size={14} />
                        <span className="absolute text-[7px] font-black top-[6px]">10</span>
                      </button>

                      {/* Speed Selector (Presets with 0.5 gap + Slider) */}
                      <div className="relative group/speedmenu hidden sm:block">
                        <button
                          onClick={() => setSpeedMenuOpen((prev) => !prev)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border transition cursor-pointer flex items-center gap-1 ${playbackSpeed !== 1.0
                            ? 'bg-amber-400 text-black border-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.5)] font-black'
                            : 'bg-transparent text-gray-300 border-white/20 hover:text-white hover:border-white/40'
                            }`}
                          title="Playback Speed (Presets & Slider)"
                        >
                          <Gauge size={11} className={playbackSpeed !== 1.0 ? 'text-black' : 'text-amber-400'} />
                          <span>{playbackSpeed}x</span>
                        </button>

                        {/* Dropdown Menu Popup for Speed */}
                        {speedMenuOpen && (
                          <div className="absolute bottom-full right-0 mb-3 w-56 bg-[#0c101c]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-3 shadow-2xl z-40 space-y-3 animate-in fade-in zoom-in-95 duration-150 text-xs">
                            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                              <span className="text-[11px] font-black uppercase tracking-wider text-gray-300 flex items-center gap-1">
                                <Gauge size={13} className="text-amber-400" />
                                Playback Speed
                              </span>
                              <span className="font-mono font-bold text-amber-400">
                                {playbackSpeed}x
                              </span>
                            </div>

                            {/* Presets with 0.5x gap: 0.5x, 1x, 1.5x, 2x, 2.5x, 3x */}
                            <div className="space-y-1">
                              <span className="text-[10px] text-gray-400 font-semibold block">Presets (0.5x step)</span>
                              <div className="grid grid-cols-3 gap-1.5">
                                {[0.5, 1.0, 1.5, 2.0, 2.5, 3.0].map((s) => (
                                  <button
                                    key={s}
                                    onClick={() => {
                                      handleSpeedChange(s, true);
                                    }}
                                    className={`py-1 rounded-lg text-xs font-bold transition border cursor-pointer ${playbackSpeed === s
                                      ? 'bg-amber-400 text-black border-amber-400 shadow font-black'
                                      : 'bg-[#181f30] text-gray-300 border-white/10 hover:text-white hover:bg-[#252f48]'
                                      }`}
                                  >
                                    {s}x
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Smooth Speed Slider (0.25x - 4.0x) */}
                            <div className="space-y-1.5 pt-1 border-t border-white/5">
                              <div className="flex justify-between text-[10px] font-bold text-gray-300">
                                <span>Custom Slider</span>
                                <span className="text-amber-400 font-mono">{playbackSpeed.toFixed(2)}x</span>
                              </div>
                              <input
                                type="range"
                                min="0.25"
                                max="4.0"
                                step="0.05"
                                value={playbackSpeed}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  handleSpeedChange(val, true);
                                }}
                                className="w-full accent-amber-400 bg-white/20 h-1 rounded-lg cursor-pointer"
                              />
                              <div className="flex justify-between text-[9px] text-gray-500 font-mono">
                                <span>0.25x</span>
                                <button
                                  onClick={() => handleSpeedChange(1.0, true)}
                                  className="text-amber-400 hover:underline font-bold cursor-pointer"
                                >
                                  Reset (1x)
                                </button>
                                <span>4.0x</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Closed Captions CC */}
                      <button
                        onClick={() => {
                          if (selectedSubtitleIndex !== -1) {
                            lastActiveSubIndexRef.current = selectedSubtitleIndex;
                            setSelectedSubtitleIndex(-1);
                          } else {
                            const fallback = subtitleTracks.length > 0 ? (subtitleTracks[0]?.index ?? 0) : -1;
                            const target = (lastActiveSubIndexRef.current !== -1 && subtitleTracks.some(t => t.index === lastActiveSubIndexRef.current))
                              ? lastActiveSubIndexRef.current
                              : fallback;
                            setSelectedSubtitleIndex(target);
                          }
                        }}
                        className={`hidden sm:inline-flex px-1.5 py-0.5 rounded text-[9.5px] font-black border transition cursor-pointer h-[18px] items-center justify-center leading-none ${selectedSubtitleIndex !== -1
                          ? 'bg-[#ffd000] text-black border-[#ffd000]'
                          : 'bg-transparent text-gray-300 border-white/20 hover:text-white'
                          }`}
                        title={subtitleTracks.length > 0 ? (selectedSubtitleIndex !== -1 ? 'Turn Off Subtitles' : 'Turn On Subtitles') : 'No subtitles found'}
                      >
                        CC
                      </button>

                      {/* Subtitle Appearance Settings Popover */}
                      <div className="relative group/subsettings hidden sm:block">
                        <button
                          onClick={() => {
                            setSubSettingsOpen((prev) => !prev);
                            setSpeedMenuOpen(false);
                          }}
                          className={`p-1 transition cursor-pointer rounded flex items-center justify-center ${subSettingsOpen
                            ? 'text-[#ffd000] bg-white/10'
                            : 'text-gray-300 hover:text-[#ffd000]'
                            }`}
                          title="Subtitle Settings (Size, Colour, Opacity, Outline, Sync)"
                        >
                          <SlidersHorizontal size={14} />
                        </button>

                        {subSettingsOpen && (
                          <div className="absolute bottom-full right-0 mb-3 w-72 sm:w-80 bg-[#0c101c]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-3.5 shadow-2xl z-40 space-y-3 animate-in fade-in zoom-in-95 duration-150 text-xs max-h-[65vh] overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-gray-200 flex items-center gap-1.5">
                                <Subtitles size={14} className="text-[#f472b6]" />
                                Subtitle Appearance & Sync
                              </span>
                              <button
                                onClick={() => setSubSettingsOpen(false)}
                                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
                              >
                                <X size={14} />
                              </button>
                            </div>

                            {/* Live Preview */}
                            <div className="p-3 rounded-xl bg-black/80 border border-white/10 flex items-center justify-center min-h-[50px] relative overflow-hidden">
                              <div
                                style={{
                                  fontSize: `${subFontSize}px`,
                                  color: subTextColor,
                                  backgroundColor: subBgColor === 'transparent' ? 'transparent' : `${subBgColor}${Math.round(subBgOpacity * 255).toString(16).padStart(2, '0')}`,
                                  ...getSubOutlineStyle(),
                                }}
                                className={`font-bold px-3 py-1 rounded-lg text-center max-w-full text-[11px] leading-tight select-none transition-all ${subBoxBorder ? 'border border-white/20' : 'border-none'
                                  }`}
                              >
                                Sample Anime Subtitle
                              </div>
                            </div>

                            {/* Font Size */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-bold text-gray-300">
                                <span>Text Size</span>
                                <span className="text-yellow-400">{subFontSize}px</span>
                              </div>
                              <div className="grid grid-cols-6 gap-1">
                                {[14, 16, 18, 22, 26, 32].map((sz) => (
                                  <button
                                    key={sz}
                                    onClick={() => {
                                      setSubFontSize(sz);
                                      updateSubSetting('fontsize', sz);
                                    }}
                                    className={`py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${subFontSize === sz
                                      ? 'bg-[#f472b6] text-black border-[#f472b6] font-black'
                                      : 'bg-[#181f30] text-gray-300 border-white/10 hover:text-white hover:bg-[#252f48]'
                                      }`}
                                  >
                                    {sz}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Text Colour */}
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold text-gray-300 block">Text Colour</span>
                              <div className="grid grid-cols-5 gap-1">
                                {[
                                  { name: 'Yellow', val: '#facc15' },
                                  { name: 'White', val: '#ffffff' },
                                  { name: 'Cyan', val: '#22d3ee' },
                                  { name: 'Green', val: '#4ade80' },
                                  { name: 'Pink', val: '#f472b6' },
                                ].map((c) => (
                                  <button
                                    key={c.val}
                                    onClick={() => {
                                      setSubTextColor(c.val);
                                      updateSubSetting('textcolor', c.val);
                                    }}
                                    className={`py-1 rounded-lg text-[10px] font-bold transition border flex items-center justify-center gap-1 cursor-pointer ${subTextColor === c.val
                                      ? 'bg-white/20 border-white text-white'
                                      : 'bg-[#181f30] text-gray-300 border-white/10 hover:text-white'
                                      }`}
                                  >
                                    <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ backgroundColor: c.val }} />
                                    <span className="truncate">{c.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Background Colour & Opacity */}
                            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-gray-300 block">Background</span>
                                <select
                                  value={subBgColor}
                                  onChange={(e) => {
                                    setSubBgColor(e.target.value);
                                    updateSubSetting('bgcolor', e.target.value);
                                  }}
                                  className="w-full bg-[#181f30] border border-white/10 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none cursor-pointer"
                                >
                                  <option value="#000000">Black</option>
                                  <option value="#0f172a">Dark Navy</option>
                                  <option value="#1e293b">Slate</option>
                                  <option value="transparent">None (Transparent)</option>
                                </select>
                              </div>

                              <div className="space-y-1">
                                <div className="flex justify-between text-[10px] font-bold text-gray-300">
                                  <span>Opacity</span>
                                  <span className="text-yellow-400">{Math.round(subBgOpacity * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="1"
                                  step="0.05"
                                  value={subBgOpacity}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    setSubBgOpacity(val);
                                    updateSubSetting('bgopacity', val);
                                  }}
                                  className="w-full accent-[#f472b6] cursor-pointer h-1 bg-white/20 rounded"
                                />
                              </div>
                            </div>

                            {/* Outline / Stroke Style */}
                            <div className="space-y-1 pt-1 border-t border-white/5">
                              <span className="text-[10px] font-bold text-gray-300 block">Outline / Stroke</span>
                              <div className="grid grid-cols-4 gap-1">
                                {[
                                  { id: 'none', label: 'None' },
                                  { id: 'shadow', label: 'Shadow' },
                                  { id: 'heavy', label: 'Outline' },
                                  { id: 'glow', label: 'Glow' },
                                ].map((item) => (
                                  <button
                                    key={item.id}
                                    onClick={() => {
                                      setSubOutline(item.id);
                                      updateSubSetting('outline', item.id);
                                    }}
                                    className={`py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${subOutline === item.id
                                      ? 'bg-[#f472b6] text-black border-[#f472b6] font-black'
                                      : 'bg-[#181f30] text-gray-300 border-white/10 hover:text-white'
                                      }`}
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Box Border Toggle */}
                            <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[10px] font-bold text-gray-300">
                              <span>Subtitle Box Border</span>
                              <button
                                onClick={() => {
                                  const next = !subBoxBorder;
                                  setSubBoxBorder(next);
                                  updateSubSetting('box_border', next ? 'true' : 'false');
                                }}
                                className={`px-2.5 py-0.5 rounded-lg font-bold border transition cursor-pointer ${subBoxBorder ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-[#181f30] text-gray-400 border-white/10'
                                  }`}
                              >
                                {subBoxBorder ? 'Enabled' : 'Disabled'}
                              </button>
                            </div>

                            {/* Subtitle Sync Timing Offset */}
                            <div className="p-2 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] font-bold">
                                <span className="text-gray-300">Subtitle Sync Offset</span>
                                <span className={`font-mono ${subDelay !== 0 ? 'text-amber-400' : 'text-gray-400'}`}>
                                  {subDelay > 0 ? `+${subDelay.toFixed(2)}s` : `${subDelay.toFixed(2)}s`}
                                </span>
                              </div>
                              <div className="grid grid-cols-5 gap-1">
                                {[-0.5, -0.1, 0, 0.1, 0.5].map((val) => (
                                  <button
                                    key={val}
                                    onClick={() => {
                                      const next = val === 0 ? 0 : Math.round((subDelay + val) * 10) / 10;
                                      setSubDelay(next);
                                      updateSubSetting('delay', next);
                                    }}
                                    className={`py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${val === 0
                                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                      : 'bg-[#181f30] text-gray-300 border-white/10 hover:text-white'
                                      }`}
                                  >
                                    {val === 0 ? 'Reset' : val > 0 ? `+${val}s` : `${val}s`}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Theatre Mode Toggle (Desktop) */}
                      <button
                        onClick={() => toggleTheatreMode()}
                        className={`hidden sm:flex p-1 transition cursor-pointer items-center justify-center ${theatreMode ? 'text-[#f472b6]' : 'text-gray-300 hover:text-[#ffd000]'}`}
                        title={theatreMode ? "Exit Theatre Mode (T / Esc)" : "Theatre Mode (T)"}
                      >
                        {theatreMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                      </button>

                      {/* Picture-in-Picture (Real PiP SVG Icon) */}
                      <button
                        onClick={togglePiP}
                        className="p-1 text-gray-300 hover:text-[#ffd000] transition cursor-pointer hidden sm:flex items-center justify-center"
                        title="Picture in Picture"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <rect x="12" y="10" width="8" height="7" rx="1" fill="currentColor" fillOpacity="0.35" />
                        </svg>
                      </button>

                      {/* Mobile-Only Settings Button (Requirement 5) */}
                      <button
                        onClick={() => setMobilePlayerSettingsOpen(true)}
                        className="flex sm:hidden p-1 text-gray-300 hover:text-[#ffd000] transition cursor-pointer items-center justify-center"
                        title="Settings"
                      >
                        <Settings size={14} />
                      </button>

                      {/* Fullscreen (Anime video only!) */}
                      <button
                        onClick={toggleFullscreen}
                        className="p-1 text-gray-300 hover:text-[#ffd000] transition cursor-pointer flex items-center justify-center"
                        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen (F)'}
                      >
                        {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
                      </button>
                    </div>

                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>

          {/* 2. Below Video: Utility Controls Bar (Transparent, frameless icon-only toggles, hidden in Theatre Mode) */}
          <div className={`px-3 sm:px-4 lg:px-1 py-1.5 flex flex-wrap items-center justify-between gap-2 ${theatreMode ? 'hidden' : ''}`}>

            {/* Left Toggles: Pure icon-only buttons — no background, no border */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-3.5">
              {/* Light On / Off */}
              <button
                type="button"
                onClick={() => setLightOn(prev => !prev)}
                aria-label={`Light: ${lightOn ? 'On' : 'Off'}`}
                aria-pressed={lightOn}
                title={`Light: ${lightOn ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  lightOn ? 'text-amber-300 hover:text-amber-200' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <Lightbulb size={17} />
              </button>

              {/* Ambient Glow */}
              <button
                type="button"
                onClick={toggleAmbientMode}
                aria-label={`Ambient Glow: ${ambientMode ? 'On' : 'Off'}`}
                aria-pressed={ambientMode}
                title={`Ambient Glow: ${ambientMode ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  ambientMode ? 'text-amber-300 hover:text-amber-200' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <Sparkles size={17} />
              </button>

              {/* Auto Play */}
              <button
                type="button"
                onClick={() => setAutoPlay(prev => !prev)}
                aria-label={`Auto Play: ${autoPlay ? 'On' : 'Off'}`}
                aria-pressed={autoPlay}
                title={`Auto Play: ${autoPlay ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  autoPlay ? 'text-[#c4b5fd] hover:text-white' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <Play size={16} fill={autoPlay ? 'currentColor' : 'none'} />
              </button>

              {/* Auto Next */}
              <button
                type="button"
                onClick={() => setAutoNext(prev => !prev)}
                aria-label={`Auto Next: ${autoNext ? 'On' : 'Off'}`}
                aria-pressed={autoNext}
                title={`Auto Next: ${autoNext ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  autoNext ? 'text-[#c4b5fd] hover:text-white' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <ListEnd size={17} />
              </button>

              {/* Auto Skip Intro */}
              <button
                type="button"
                onClick={toggleAutoSkipIntro}
                aria-label={`Auto Skip Intro: ${autoSkipIntro ? 'On' : 'Off'}`}
                aria-pressed={autoSkipIntro}
                title={`Auto Skip Intro: ${autoSkipIntro ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  autoSkipIntro ? 'text-sky-400 hover:text-sky-300' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <FastForward size={16} />
              </button>

              {/* Auto Skip Outro */}
              <button
                type="button"
                onClick={toggleAutoSkipOutro}
                aria-label={`Auto Skip Outro: ${autoSkipOutro ? 'On' : 'Off'}`}
                aria-pressed={autoSkipOutro}
                title={`Auto Skip Outro: ${autoSkipOutro ? 'On' : 'Off'}`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  autoSkipOutro ? 'text-pink-400 hover:text-pink-300' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <ArrowRightToLine size={16} />
              </button>

              {/* Theatre Mode */}
              <button
                type="button"
                onClick={() => toggleTheatreMode()}
                aria-label={`Theatre Mode: ${theatreMode ? 'On' : 'Off'}`}
                aria-pressed={theatreMode}
                title={`Theatre Mode: ${theatreMode ? 'On' : 'Off'} (T)`}
                className={`p-1 flex items-center justify-center transition-colors cursor-pointer ${
                  theatreMode ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Maximize2 size={16} />
              </button>
            </div>

            {/* Right Buttons: Prev, Next, Watched/Unwatched Marker */}
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => prevEpisode && onEpisodeChange && onEpisodeChange(prevEpisode)}
                disabled={!prevEpisode}
                className="h-8 px-2.5 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/25 text-slate-200 font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SkipBack size={13} fill="currentColor" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={() => nextEpisode && onEpisodeChange && onEpisodeChange(nextEpisode)}
                disabled={!nextEpisode}
                className="h-8 px-2.5 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/25 text-slate-200 font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <SkipForward size={13} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={handleToggleWatched}
                className={`h-8 px-3 rounded-[4px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer border ${isCurrentWatched
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-white/[0.06] border-white/10 text-slate-300 hover:text-white hover:border-white/25 hover:bg-white/[0.12]'
                  }`}
                title={isCurrentWatched ? 'Click to mark as Unwatched' : 'Click to mark as Watched'}
              >
                <CheckCircle2 size={13} className={isCurrentWatched ? 'text-emerald-400' : 'text-slate-400'} />
                <span>{isCurrentWatched ? 'Watched' : 'Mark Watched'}</span>
              </button>
            </div>
          </div>

          {/* 3. Stream Control Deck (translucent so ambient light shines through) */}
          <div className={`mx-3 sm:mx-4 lg:mx-0 bg-[#0b0f19]/40 backdrop-blur-md border border-white/10 rounded-[4px] overflow-hidden divide-y divide-white/[0.08] ${theatreMode ? 'hidden' : ''}`}>
            {/* Now Playing Header Strip */}
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-black/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a78bfa] shrink-0">
                  Now Playing
                </span>
                <span className="text-sm font-semibold text-white whitespace-nowrap">
                  Episode {visibleEpisodes.find(e => e.id === episode?.id)?.folderEpNum || episode?.episodeNumber || (currentIndex + 1)}
                </span>
                {(episode?.title || episode?.fileName) && (
                  <span className="text-xs text-slate-400 truncate max-w-xs sm:max-w-md font-mono hidden sm:inline">
                    {episode.title || episode.fileName}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {canWrite && episode?.filePath && !String(episode.filePath).startsWith('youtube://') && vttChecked && !hasCurrentVtt && (
                  <button
                    type="button"
                    onClick={() => setShowPlayerVttModal(true)}
                    className="h-7 px-2.5 rounded-[4px] border border-[#7c5cff]/40 hover:border-[#a78bfa] bg-[#7c5cff]/15 hover:bg-[#7c5cff]/25 text-[11px] font-medium text-[#ddd6fe] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    title="Generate WebVTT timeline thumbnail previews"
                  >
                    <ImageIcon size={12} className="text-[#a78bfa]" />
                    <span>Create VTT</span>
                  </button>
                )}

                {canWrite && playerToolItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPlayerIoModal(true)}
                    className="h-7 px-2.5 rounded-[4px] border border-white/15 hover:border-sky-400/50 bg-black/30 hover:bg-sky-500/15 text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    title="Configure Intro & Outro timestamps"
                  >
                    <Scissors size={12} className="text-sky-400" />
                    <span>Intro / Outro</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSubSettingsOpen(true)}
                  className="h-7 px-2.5 rounded-[4px] border border-white/15 hover:border-white/30 bg-black/30 text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  title="Subtitle Style & Sync Settings"
                >
                  <SlidersHorizontal size={12} className="text-[#a78bfa]" />
                  <span>Style &amp; Sync</span>
                </button>
              </div>
            </div>

            {canWrite && playerToolItems.length > 0 && (
              <ManageFolderTools
                hideButtons={true}
                openVtt={showPlayerVttModal}
                onOpenVttChange={(open) => {
                  setShowPlayerVttModal(open);
                  if (!open) setVttRefreshKey((k) => k + 1);
                }}
                openIo={showPlayerIoModal}
                onOpenIoChange={setShowPlayerIoModal}
                items={playerToolItems}
                mediaLabel={isPlayerMovie ? 'Movie' : 'Episode'}
                title={parentItem?.title || episode?.title || ''}
                rootFolderPath={playerRootFolderPath}
                onSaveIntroOutro={handleSaveIntroOutroFromPlayer}
              />
            )}

            {/* SUBTITLE Row */}
            <div className="px-4 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="w-20 shrink-0 font-semibold text-slate-400 uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5">
                <Subtitles size={12} className="text-[#a78bfa]" />
                Sub
              </span>

              <button
                type="button"
                onClick={() => setSelectedSubtitleIndex(-1)}
                className={`h-7 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer border ${selectedSubtitleIndex === -1
                  ? 'bg-[#7c5cff] text-white border-[#7c5cff]'
                  : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                  }`}
              >
                Off
              </button>

              {subtitleTracks.map((track) => {
                const isSelected = selectedSubtitleIndex === track.index;
                return (
                  <button
                    key={track.index}
                    type="button"
                    onClick={() => setSelectedSubtitleIndex(track.index)}
                    className={`h-7 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer border ${isSelected
                      ? 'bg-[#7c5cff] text-white border-[#7c5cff]'
                      : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                  >
                    {track.title || `Track ${track.index + 1}`}
                  </button>
                );
              })}

              {subtitleTracks.length === 0 && (
                <span className="text-slate-500 text-[11px]">No embedded subtitles</span>
              )}
            </div>

            {/* AUDIO Row */}
            <div className="px-4 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="w-20 shrink-0 font-semibold text-slate-400 uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5">
                <Volume2 size={12} className="text-sky-400" />
                Audio
              </span>

              <button
                type="button"
                onClick={() => setSelectedAudioIndex(null)}
                className={`h-7 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer border ${selectedAudioIndex === null
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                  }`}
              >
                Default
              </button>

              {audioTracks.map((track) => {
                const isSelected = selectedAudioIndex === track.index;
                return (
                  <button
                    key={track.index}
                    type="button"
                    onClick={() => setSelectedAudioIndex(track.index)}
                    className={`h-7 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer border ${isSelected
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                  >
                    {track.title || `Audio ${track.index}`}
                  </button>
                );
              })}
            </div>

            {/* SPEED Row */}
            <div className="px-4 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="w-20 shrink-0 font-semibold text-slate-400 uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5">
                <RotateCw size={12} className="text-amber-400" />
                Speed
              </span>

              {[0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 5.0, 10.0].map((spd) => {
                const isSelected = playbackSpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => handleSpeedChange(spd, true)}
                    className={`h-7 px-2 rounded-[4px] text-[11px] font-mono transition-colors cursor-pointer border ${isSelected
                      ? 'bg-amber-400/20 text-amber-200 border-amber-400/50 font-semibold'
                      : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                  >
                    {spd === 1 || spd === 2 || spd === 3 || spd === 5 || spd === 10 ? `${spd}x` : `${spd.toFixed(2)}x`}
                  </button>
                );
              })}

              <div className="flex items-center gap-1 h-7 bg-black/30 border border-white/15 rounded-[4px] px-2 ml-1">
                <span className="text-slate-500 text-[10px]">Custom</span>
                <input
                  type="number"
                  min="0.25"
                  max="10.0"
                  step="0.25"
                  value={customSpeedInput}
                  onChange={(e) => {
                    setCustomSpeedInput(e.target.value);
                    const parsed = parseFloat(e.target.value);
                    if (!isNaN(parsed) && parsed >= 0.25 && parsed <= 10.0) {
                      handleSpeedChange(parsed, true);
                    }
                  }}
                  className="w-11 bg-transparent text-white font-mono text-[11px] focus:outline-none text-center"
                  placeholder="1.0"
                />
                <span className="text-slate-500 text-[10px]">x</span>
              </div>
            </div>

            {/* UP NEXT TIMING Row */}
            <div className="px-4 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="w-20 shrink-0 font-semibold text-slate-400 uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5">
                <Clock size={12} className="text-pink-400" />
                Up Next
              </span>

              {[20, 60, 120].map((secs) => {
                const isSelected = upNextTimingSeconds === secs;
                return (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => handleUpNextTimingChange(secs)}
                    className={`h-7 px-2.5 rounded-[4px] text-[11px] font-mono transition-colors cursor-pointer border ${isSelected
                      ? 'bg-pink-500/20 text-pink-200 border-pink-400/50 font-semibold'
                      : 'bg-black/30 text-slate-200 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                    title={`Show Up Next modal ${secs} seconds before the video ends`}
                  >
                    {secs}s before
                  </button>
                );
              })}

              <div className="flex items-center gap-1 h-7 bg-black/30 border border-white/15 rounded-[4px] px-2 ml-1" title="Custom seconds before video end to show Up Next">
                <span className="text-slate-500 text-[10px]">Custom</span>
                <input
                  type="number"
                  min="5"
                  max="600"
                  step="5"
                  value={customUpNextTimingInput}
                  onChange={(e) => {
                    setCustomUpNextTimingInput(e.target.value);
                    const parsed = parseInt(e.target.value, 10);
                    if (!isNaN(parsed) && parsed >= 5 && parsed <= 600) {
                      handleUpNextTimingChange(parsed);
                    }
                  }}
                  className="w-11 bg-transparent text-white font-mono text-[11px] focus:outline-none text-center"
                  placeholder="60"
                />
                <span className="text-slate-500 text-[10px]">s</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* ── Episode Hover Details Floating Card (Follows cursor) ───────────── */}
      {hoveredEp && (() => {
        const isCurrent = hoveredEp.id === episode?.id;
        const isWatched = isCurrent ? (isCurrentWatched || hoveredEp.isWatched) : hoveredEp.isWatched;
        const dur = (isCurrent ? (effectiveDuration > 4 ? effectiveDuration : (metadataDurationRef.current || hoveredEp.durationSeconds)) : hoveredEp.durationSeconds) || 0;
        const pos = isWatched ? (dur || hoveredEp.durationSeconds || hoveredEp.lastPositionSeconds || 0) : (isCurrent ? currentTime : (hoveredEp.lastPositionSeconds || hoveredEp.watchedSeconds || 0));
        const pct = isWatched ? 100 : (dur > 0 ? Math.min(100, Math.round((pos / dur) * 100)) : (pos > 5 ? 10 : 0));
        const isInProgress = !isWatched && pos > 5;

        return (
          <div
            style={{
              position: 'fixed',
              left: `${tooltipPos.x}px`,
              top: `${tooltipPos.y}px`,
              zIndex: 9999,
            }}
            className="w-72 bg-[#0c101c]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] pointer-events-none text-xs text-white space-y-2.5 animate-in fade-in zoom-in-95 duration-100 select-none"
          >
            {/* Header: Ep Number & Watched Status */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="font-black text-sm text-white flex items-center gap-1.5 truncate">
                <span className="text-[#f472b6]">
                  EP {hoveredEp.folderEpNum || hoveredEp.episodeNumber || 1}
                </span>
                {hoveredEp.folderName && (
                  <span className="text-[10px] text-gray-400 font-medium truncate">
                    • {hoveredEp.folderName}
                  </span>
                )}
              </div>

              {isWatched ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <CheckCircle2 size={10} className="text-emerald-400" />
                  Watched
                </span>
              ) : isInProgress ? (
                <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <Clock size={10} className="text-cyan-400 animate-pulse" />
                  In Progress
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-gray-400 text-[10px] font-medium shrink-0">
                  Unwatched
                </span>
              )}
            </div>

            {/* File Name */}
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-gray-400 flex items-center gap-1">
                <FileVideo size={11} className="text-purple-400" />
                File Name
              </span>
              <p className="text-[11px] font-medium text-gray-200 line-clamp-2 break-all bg-black/40 px-2 py-1 rounded-lg border border-white/5 font-mono">
                {hoveredEp.fileName || hoveredEp.title || `Episode ${hoveredEp.episodeNumber}`}
              </p>
            </div>

            {/* Watching Progress & Percentage */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-gray-400 font-medium">
                <span className="flex items-center gap-1">
                  <Percent size={10} className="text-yellow-400" /> Progress:
                </span>
                <span className="font-mono text-gray-300">
                  {pct}% ({formatTime(pos)} / {formatTime(dur)})
                </span>
              </div>
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${isWatched
                    ? 'bg-emerald-400'
                    : isInProgress
                      ? 'bg-gradient-to-r from-cyan-400 to-[#f472b6]'
                      : 'bg-transparent'
                    }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {/* Flags / Bookmarks */}
            {(hoveredEp.flags?.length > 0 || hoveredEp.isFlagged) && (
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold text-amber-400 flex items-center gap-1">
                  <Bookmark size={10} /> Flags & Tags
                </span>
                <div className="flex flex-wrap gap-1">
                  {hoveredEp.flags && hoveredEp.flags.length > 0 ? (
                    hoveredEp.flags.map((flag, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold"
                      >
                        {flag}
                      </span>
                    ))
                  ) : (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold">
                      Marked / Bookmarked
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Notes */}
            {hoveredEp.note && (
              <div className="space-y-0.5 bg-yellow-400/10 border border-yellow-400/20 rounded-lg p-1.5 text-[10px]">
                <span className="font-bold text-yellow-300 flex items-center gap-1">
                  <StickyNote size={10} /> Personal Note:
                </span>
                <p className="text-gray-300 italic line-clamp-2">"{hoveredEp.note}"</p>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Mobile Player Settings Bottom Sheet (Requirement 5) ─────────────── */}
      {mobilePlayerSettingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:hidden pointer-events-auto"
          onClick={() => setMobilePlayerSettingsOpen(false)}
        >
          <div
            className="w-full bg-[#0d121f]/95 backdrop-blur-2xl border-t border-white/20 rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Settings size={18} className="text-[#ffd000]" />
                <h3 className="text-sm font-bold text-white">Playback Settings</h3>
              </div>
              <button
                onClick={() => setMobilePlayerSettingsOpen(false)}
                className="p-1 rounded-full bg-white/10 text-gray-300 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {/* Quick Seek 10s */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => seekRelative(-10)}
                className="flex-1 py-2.5 rounded-xl liquid-glass-item flex items-center justify-center gap-2 text-xs font-bold text-gray-200 active:scale-95"
              >
                <RotateCcw size={16} />
                <span>Rewind 10s</span>
              </button>
              <button
                onClick={() => seekRelative(10)}
                className="flex-1 py-2.5 rounded-xl liquid-glass-item flex items-center justify-center gap-2 text-xs font-bold text-gray-200 active:scale-95"
              >
                <RotateCw size={16} />
                <span>Forward 10s</span>
              </button>
            </div>

            {/* Speed Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-gray-300 flex items-center gap-1.5">
                  <Gauge size={14} className="text-amber-400" />
                  Playback Speed
                </span>
                <span className="font-mono text-amber-400 font-bold">{playbackSpeed}x</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 5.0].map((s) => (
                  <button
                    key={s}
                    onClick={() => handleSpeedChange(s, true)}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${playbackSpeed === s
                      ? 'bg-amber-400 text-black border-amber-400 font-black'
                      : 'liquid-glass-item text-gray-300 border-white/10'
                      }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            {/* Up Next Timing Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-gray-300 flex items-center gap-1.5">
                  <Clock size={14} className="text-pink-400" />
                  Up Next Timing
                </span>
                <span className="font-mono text-pink-400 font-bold">{upNextTimingSeconds}s before</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[20, 60, 120].map((secs) => (
                  <button
                    key={secs}
                    onClick={() => handleUpNextTimingChange(secs)}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${upNextTimingSeconds === secs
                      ? 'bg-[#f472b6] text-black border-[#f472b6] font-black'
                      : 'liquid-glass-item text-gray-300 border-white/10'
                      }`}
                  >
                    {secs}s before
                  </button>
                ))}
              </div>
            </div>

            {/* Subtitles Track Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-gray-300 flex items-center gap-1.5">
                  <Subtitles size={14} className="text-[#f472b6]" />
                  Subtitles
                </span>
                <button
                  onClick={() => {
                    setSubSettingsOpen(true);
                    setMobilePlayerSettingsOpen(false);
                  }}
                  className="text-[11px] text-pink-400 underline font-bold"
                >
                  Style &amp; Sync
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedSubtitleIndex(-1)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${selectedSubtitleIndex === -1
                    ? 'bg-[#f472b6] text-black border-[#f472b6] font-black'
                    : 'liquid-glass-item text-gray-300 border-white/10'
                    }`}
                >
                  Off
                </button>
                {subtitleTracks.map((tr) => (
                  <button
                    key={tr.index}
                    onClick={() => setSelectedSubtitleIndex(tr.index)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${selectedSubtitleIndex === tr.index
                      ? 'bg-[#f472b6] text-black border-[#f472b6] font-black'
                      : 'liquid-glass-item text-gray-300 border-white/10'
                      }`}
                  >
                    {tr.title || `Track ${tr.index + 1}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Audio Track Selection */}
            <div className="space-y-2">
              <span className="font-bold text-gray-300 text-xs flex items-center gap-1.5">
                <Volume2 size={14} className="text-cyan-400" />
                Audio Track
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedAudioIndex(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${selectedAudioIndex === null
                    ? 'bg-cyan-400 text-black border-cyan-400 font-black'
                    : 'liquid-glass-item text-gray-300 border-white/10'
                    }`}
                >
                  Default
                </button>
                {audioTracks.map((tr) => (
                  <button
                    key={tr.index}
                    onClick={() => setSelectedAudioIndex(tr.index)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${selectedAudioIndex === tr.index
                      ? 'bg-cyan-400 text-black border-cyan-400 font-black'
                      : 'liquid-glass-item text-gray-300 border-white/10'
                      }`}
                  >
                    {tr.title || `Audio ${tr.index}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Volume Slider in mobile drawer */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-xs font-bold text-gray-300">
                <span className="flex items-center gap-1.5">
                  {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  Volume
                </span>
                <span className="font-mono text-[#ffd000]">{Math.round((isMuted ? 0 : volume) * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #ffd000 ${(isMuted ? 0 : volume) * 100}%, rgba(255, 255, 255, 0.25) ${(isMuted ? 0 : volume) * 100}%)`,
                }}
                className="w-full h-2 accent-[#ffd000] rounded-full appearance-none cursor-pointer bg-white/20"
              />
            </div>

            {/* Auto Skip Intro / Outro (Mobile) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={toggleAutoSkipIntro}
                className={`py-2.5 px-2 rounded-xl liquid-glass-item text-xs font-bold border ${autoSkipIntro ? 'text-sky-400 border-sky-400/40' : 'text-gray-300 border-white/10'}`}
              >
                Skip Intro: {autoSkipIntro ? 'On' : 'Off'}
              </button>
              <button
                onClick={toggleAutoSkipOutro}
                className={`py-2.5 px-2 rounded-xl liquid-glass-item text-xs font-bold border ${autoSkipOutro ? 'text-pink-400 border-pink-400/40' : 'text-gray-300 border-white/10'}`}
              >
                Skip Outro: {autoSkipOutro ? 'On' : 'Off'}
              </button>
            </div>

            {/* Theatre Mode (F11 Fullscreen) */}
            <button
              onClick={() => {
                toggleTheatreMode();
                setMobilePlayerSettingsOpen(false);
              }}
              className="w-full py-2.5 rounded-xl liquid-glass-item flex items-center justify-center gap-2 text-xs font-bold text-gray-200 active:scale-95"
            >
              {theatreMode ? <Minimize2 size={15} className="text-[#f472b6]" /> : <Maximize2 size={15} className="text-gray-400" />}
              <span className={theatreMode ? 'text-[#f472b6]' : 'text-gray-200'}>
                {theatreMode ? 'Exit Theatre Mode (T)' : 'Theatre Mode (T)'}
              </span>
            </button>

            {/* Picture in Picture */}
            <button
              onClick={() => {
                togglePiP();
                setMobilePlayerSettingsOpen(false);
              }}
              className="w-full py-2.5 rounded-xl liquid-glass-item flex items-center justify-center gap-2 text-xs font-bold text-gray-200 active:scale-95"
            >
              <span>Picture-in-Picture (PiP)</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
