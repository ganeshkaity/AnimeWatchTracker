"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  ListMusic,
  Mic2,
  ChevronDown,
  X,
  Disc3,
  PlusCircle,
  CheckCircle2,
  Trash2,
  SlidersHorizontal,
  GripHorizontal,
  Youtube,
  ExternalLink,
  Radio,
  MoreVertical,
  Timer,
  Share2,
  MonitorSpeaker,
  Check,
  Download,
  Languages,
  RefreshCw,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatDurationCompact } from '../../../lib/music/matchers';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import PlaylistModal from './PlaylistModal';
import MusicSettingsModal from './MusicSettingsModal';
import YouTubeOfficialEmbed from './YouTubeOfficialEmbed';

export default function GlobalMusicPlayer() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const {
    queue,
    queueIndex,
    currentTrack,
    effectiveSource,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isExpanded,
    setIsExpanded,
    isLyricsFullscreen,
    setIsLyricsFullscreen,
    playbackError,
    youtubeMode,
    setYoutubeMode,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    setSleepTimer,
    playSong,
    removeFromQueue,
    clearQueue,
    playNext,
    playPrevious,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
    settings,
    saveSettings,
    setSettingsModalOpen,
  } = useMusicPlayer();

  const palette = useDominantColor(currentTrack?.image || '');

  // Overlay popovers / drawers
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showTimerMenu, setShowTimerMenu] = useState(false);
  const [showVolumePopover, setShowVolumePopover] = useState(false);
  const [showQueueSheet, setShowQueueSheet] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [downloadingSong, setDownloadingSong] = useState(false);

  // Lyrics state (automatically fetched as soon as song playback starts)
  const [lyricsData, setLyricsData] = useState(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [lyricsRetryNonce, setLyricsRetryNonce] = useState(0);
  const fullLyricsActiveLineRef = useRef(null);
  const fullLyricsScrollRef = useRef(null);
  const expandedScrollRef = useRef(null);

  // Swipe / Drag gesture tracking on Expanded Player (touch + desktop pointer)
  const [gestureOffset, setGestureOffset] = useState({ x: 0, y: 0 });
  const [isGestureDragging, setIsGestureDragging] = useState(false);
  const gestureRef = useRef({ active: false, startX: 0, startY: 0, startTime: 0, mode: null });

  // Floating mini-player drag coordinates
  const [floatingPos, setFloatingPos] = useState({ x: 16, y: 120 });
  const dragStateRef = useRef({ dragging: false, offsetX: 0, offsetY: 0 });

  const hidesBottomNav =
    pathname.startsWith('/musics') ||
    pathname.startsWith('/music') ||
    pathname.startsWith('/player') ||
    pathname.startsWith('/reader') ||
    pathname.startsWith('/audio-player');

  const navigateFromPlayer = (href) => {
    setShowMoreMenu(false);
    setShowQueueSheet(false);
    setIsExpanded(false, { skipHistory: true });
    router.push(href);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setFloatingPos({
      x: Math.max(12, window.innerWidth - 332),
      y: Math.max(76, window.innerHeight - (hidesBottomNav ? 96 : 148)),
    });
  }, [hidesBottomNav]);

  // Lock background page scroll & disable mobile pull-to-refresh whenever expanded player or fullscreen lyrics is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const locked = Boolean(currentTrack && (isExpanded || isLyricsFullscreen));
    if (!locked) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehaviorY;
    const prevBodyOverscroll = document.body.style.overscrollBehaviorY;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehaviorY = 'none';
    document.body.style.overscrollBehaviorY = 'none';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overscrollBehaviorY = prevHtmlOverscroll;
      document.body.style.overscrollBehaviorY = prevBodyOverscroll;
    };
  }, [currentTrack, isExpanded, isLyricsFullscreen]);

  // Reset expanded scroll position whenever track changes or player opens
  useEffect(() => {
    if (expandedScrollRef.current) {
      expandedScrollRef.current.scrollTop = 0;
    }
  }, [currentTrack?.id, isExpanded]);

  // Fetch lyrics automatically when the song starts playing
  useEffect(() => {
    if (!currentTrack?.title) {
      setLyricsData(null);
      setLyricsError(false);
      setLyricsLoading(false);
      return;
    }
    let active = true;
    setLyricsLoading(true);
    setLyricsError(false);
    const params = new URLSearchParams({
      id: currentTrack.id || '',
      title: currentTrack.title || '',
      artist: currentTrack.primaryArtistsText || '',
      album: currentTrack.albumName || '',
      duration: String(currentTrack.durationSec || 0),
    });
    if (lyricsRetryNonce > 0) params.set('refresh', 'true');
    fetch(`/api/music/lyrics?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Lyrics request failed');
        return r.json();
      })
      .then((d) => {
        if (active) setLyricsData(d?.lyrics || null);
      })
      .catch(() => {
        if (active) {
          setLyricsData(null);
          setLyricsError(true);
        }
      })
      .finally(() => {
        if (active) setLyricsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    lyricsRetryNonce,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.primaryArtistsText,
    currentTrack?.albumName,
    currentTrack?.durationSec,
  ]);

  const parsedLines = lyricsData?.parsedLines || [];
  const activeLyricIndex = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i += 1) {
      if (currentTime >= parsedLines[i].timeSec - 0.25) idx = i;
      else break;
    }
    return idx;
  }, [parsedLines, currentTime]);

  useEffect(() => {
    if (
      isLyricsFullscreen &&
      settings.lyricsAutoScroll &&
      activeLyricIndex >= 0 &&
      fullLyricsActiveLineRef.current &&
      fullLyricsScrollRef.current
    ) {
      const container = fullLyricsScrollRef.current;
      const el = fullLyricsActiveLineRef.current;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const delta = eRect.top - cRect.top - (cRect.height / 2 - eRect.height / 2);
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: 'smooth',
      });
    }
  }, [isLyricsFullscreen, activeLyricIndex, settings.lyricsAutoScroll]);

  const activeLyricText = useMemo(() => {
    if (activeLyricIndex >= 0 && parsedLines[activeLyricIndex]) {
      return parsedLines[activeLyricIndex].text;
    }
    if (parsedLines[0]?.text) return parsedLines[0].text;
    if (lyricsData?.plainLyrics) {
      return (
        lyricsData.plainLyrics
          .split(/\r?\n/)
          .map((s) => s.trim())
          .find(Boolean) || ''
      );
    }
    return '';
  }, [activeLyricIndex, parsedLines, lyricsData]);

  const previewLyricsSnippet = useMemo(() => {
    if (parsedLines.length > 0) {
      const start = Math.max(0, activeLyricIndex >= 0 ? activeLyricIndex : 0);
      return parsedLines.slice(start, start + 6);
    }
    if (lyricsData?.plainLyrics) {
      return lyricsData.plainLyrics
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((text, idx) => ({ timeSec: -1, text, key: idx }));
    }
    return [];
  }, [parsedLines, activeLyricIndex, lyricsData]);

  // Non-passive touch gestures on mobile expanded player: stops browser pull-to-refresh & smoothly drags down to minimize
  useEffect(() => {
    const scroller = expandedScrollRef.current;
    if (!currentTrack || !isExpanded || isLyricsFullscreen || !scroller) return undefined;

    let touchState = {
      active: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      startedAtTop: false,
      mode: null,
    };

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      const tag = (target?.tagName || '').toLowerCase();
      if (['input', 'button', 'a', 'select', 'textarea', 'iframe'].includes(tag)) return;
      if (target?.closest?.('button, a, input, select, textarea, iframe, [data-no-gesture="true"]')) {
        return;
      }
      const t = e.touches[0];
      touchState = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        startTime: Date.now(),
        startedAtTop: scroller.scrollTop <= 2,
        mode: null,
      };
    };

    const onTouchMove = (e) => {
      if (!touchState.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      touchState.lastX = t.clientX;
      touchState.lastY = t.clientY;
      const dx = t.clientX - touchState.startX;
      const dy = t.clientY - touchState.startY;

      if (!touchState.mode) {
        if (touchState.startedAtTop && dy > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          touchState.mode = 'vertical-down';
          setIsGestureDragging(true);
        } else if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          touchState.mode = 'horizontal';
          setIsGestureDragging(true);
        } else if (dy < -10) {
          // Swiping up to scroll down to Lyrics preview: hand straight back to native scroll
          touchState.active = false;
          setIsGestureDragging(false);
          setGestureOffset({ x: 0, y: 0 });
          return;
        }
      }

      if (touchState.mode === 'vertical-down') {
        if (e.cancelable) e.preventDefault();
        setGestureOffset({ x: 0, y: Math.max(0, dy * 0.78) });
      } else if (touchState.mode === 'horizontal') {
        if (e.cancelable) e.preventDefault();
        setGestureOffset({ x: dx * 0.45, y: 0 });
      }
    };

    const onTouchEnd = () => {
      if (!touchState.active) return;
      const dx = touchState.lastX - touchState.startX;
      const dy = touchState.lastY - touchState.startY;
      const elapsed = Date.now() - touchState.startTime;
      const mode = touchState.mode;
      touchState.active = false;
      touchState.mode = null;
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });

      if (mode === 'vertical-down') {
        if (dy >= 75 || (dy >= 38 && elapsed < 260)) {
          setIsExpanded(false);
        }
      } else if (mode === 'horizontal') {
        if (dx <= -60) playNext();
        else if (dx >= 60) playPrevious();
      }
    };

    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });
    };
  }, [currentTrack, isExpanded, isLyricsFullscreen, playNext, playPrevious, setIsExpanded]);

  // Desktop mouse click-and-drag swipe / minimize handlers (touch handled natively above)
  const onGestureStart = (e) => {
    if (e.pointerType === 'touch') return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (['input', 'button', 'a', 'select', 'textarea', 'iframe'].includes(tag)) return;
    if (e.target?.closest?.('button, a, input, [data-no-gesture="true"]')) return;
    if (e.button && e.button !== 0) return;
    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      mode: null,
    };
  };

  const onGestureMove = (e) => {
    if (e.pointerType === 'touch' || !gestureRef.current.active) return;
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    const scrollTop = expandedScrollRef.current?.scrollTop || 0;

    if (!gestureRef.current.mode) {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        gestureRef.current.mode = 'horizontal';
        setIsGestureDragging(true);
      } else if (dy > 14 && Math.abs(dy) > Math.abs(dx) * 1.2 && scrollTop <= 2) {
        gestureRef.current.mode = 'vertical-down';
        setIsGestureDragging(true);
      } else if (Math.abs(dy) > 18 && dy < 0) {
        gestureRef.current.active = false;
        setIsGestureDragging(false);
        setGestureOffset({ x: 0, y: 0 });
        return;
      }
    }

    if (gestureRef.current.mode === 'horizontal') {
      setGestureOffset({ x: dx * 0.45, y: 0 });
    } else if (gestureRef.current.mode === 'vertical-down' && dy > 0) {
      setGestureOffset({ x: 0, y: dy * 0.72 });
    }
  };

  const onGestureEnd = (e) => {
    if (e.pointerType === 'touch') return;
    if (!gestureRef.current.active) {
      setIsGestureDragging(false);
      setGestureOffset({ x: 0, y: 0 });
      return;
    }
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    const elapsed = Date.now() - (gestureRef.current.startTime || Date.now());
    const mode = gestureRef.current.mode;
    gestureRef.current = { active: false, startX: 0, startY: 0, startTime: 0, mode: null };
    setIsGestureDragging(false);
    setGestureOffset({ x: 0, y: 0 });

    if (mode === 'horizontal') {
      if (dx <= -60) playNext();
      else if (dx >= 60) playPrevious();
    } else if (mode === 'vertical-down' && (dy >= 75 || (dy >= 40 && elapsed < 260))) {
      setIsExpanded(false);
    }
  };

  // Floating mini-player drag handlers
  const handleFloatingPointerDown = (e) => {
    if (typeof window === 'undefined') return;
    dragStateRef.current = {
      dragging: true,
      offsetX: e.clientX - floatingPos.x,
      offsetY: e.clientY - floatingPos.y,
    };
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!dragStateRef.current.dragging) return;
      const maxX = Math.max(12, window.innerWidth - 300);
      const maxY = Math.max(64, window.innerHeight - 90);
      setFloatingPos({
        x: Math.min(maxX, Math.max(8, e.clientX - dragStateRef.current.offsetX)),
        y: Math.min(maxY, Math.max(56, e.clientY - dragStateRef.current.offsetY)),
      });
    };
    const onUp = () => {
      dragStateRef.current.dragging = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleShareTrack = async () => {
    if (!currentTrack || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/musics/song/${encodeURIComponent(currentTrack.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: currentTrack.title,
          text: `Listen to ${currentTrack.title} by ${currentTrack.primaryArtistsText} on GaneshSpace Music`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 1800);
      }
    } catch {}
  };

  const handleDownloadSong = async () => {
    if (!currentTrack || !effectiveSource?.url || downloadingSong) return;
    setDownloadingSong(true);
    try {
      const res = await fetch('/api/music/song-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl: effectiveSource.url,
          title: currentTrack.title || 'Song',
          album: currentTrack.albumName || '',
          releaseDate: currentTrack.releaseDate || currentTrack.year || '',
          artists: currentTrack.primaryArtistsText || '',
          imageUrl: currentTrack.image || '',
        }),
      });
      if (!res.ok) throw new Error('Download failed');

      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const utfMatch = disp.match(/filename\*=UTF-8''([^;]+)/i);
      const fallbackMatch = disp.match(/filename="([^"]+)"/i);
      const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
      const defaultName = `${clean(currentTrack.title || 'Song')}_${clean(
        currentTrack.albumName || currentTrack.releaseDate || currentTrack.year || 'Single'
      )}_${clean(currentTrack.primaryArtistsText || 'Artist')}_GaneshSpace.m4a`;

      const fileName = utfMatch?.[1]
        ? decodeURIComponent(utfMatch[1])
        : fallbackMatch?.[1] || defaultName;

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch {
      // Fallback: open stream directly if blob download fails
      window.open(effectiveSource.url, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingSong(false);
      setShowMoreMenu(false);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const isFav = currentTrack ? favoriteIds.has(currentTrack.id) : false;

  const isImmersiveVideo =
    pathname.startsWith('/player') ||
    pathname.startsWith('/reader') ||
    pathname.startsWith('/audio-player');

  const fullLyricsSizeClass =
    settings.lyricsFontSize === 'lg'
      ? 'text-2xl sm:text-3xl leading-snug'
      : settings.lyricsFontSize === 'sm'
        ? 'text-base sm:text-lg leading-relaxed'
        : 'text-xl sm:text-2xl leading-snug';

  return (
    <>
      <PlaylistModal />
      <MusicSettingsModal />

      {/* ========================================================================
          DEDICATED FULLSCREEN LYRICS PAGE VIEW (?lyrics_fullsc=true, NOT a modal)
      ======================================================================== */}
      {currentTrack && isLyricsFullscreen && (
        <div
          className="fixed inset-0 z-[130] text-white flex flex-col overflow-hidden transition-colors duration-700"
          style={{
            background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 65%, ${palette.bottomColor} 100%)`,
            overscrollBehaviorY: 'contain',
          }}
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/10 shrink-0 max-w-5xl w-full mx-auto">
            <button
              type="button"
              onClick={() => setIsLyricsFullscreen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
              title="Back to Player"
            >
              <ChevronDown size={22} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="text-sm sm:text-base font-black text-white truncate">{currentTrack.title}</p>
              <p className="text-xs text-white/75 truncate">{currentTrack.primaryArtistsText}</p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {['sm', 'md', 'lg'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => saveSettings({ lyricsFontSize: sz })}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase cursor-pointer ${
                    settings.lyricsFontSize === sz
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-white/80 hover:text-white'
                  }`}
                >
                  A{sz === 'lg' ? '+' : sz === 'sm' ? '-' : ''}
                </button>
              ))}
            </div>
          </header>

          {/* Scrollable Fullscreen Lyrics Body (scrollbar hidden cleanly) */}
          <div ref={fullLyricsScrollRef} className="flex-1 overflow-y-auto no-scrollbar px-5 sm:px-10 py-6 max-w-4xl w-full mx-auto">
            {lyricsLoading ? (
              <div className="space-y-4 py-8">
                {[80, 65, 90, 72, 85, 60].map((w, i) => (
                  <div key={i} style={{ width: `${w}%` }} className="h-6 rounded-lg bg-white/15 animate-pulse" />
                ))}
              </div>
            ) : parsedLines.length > 0 ? (
              <div className="space-y-4 pb-16">
                {parsedLines.map((line, i) => {
                  const isActive = i === activeLyricIndex;
                  return (
                    <button
                      key={`${line.timeSec}-${i}`}
                      ref={isActive ? fullLyricsActiveLineRef : null}
                      type="button"
                      onClick={() => seekTo(line.timeSec)}
                      className={`block w-full text-left font-black transition-all duration-200 rounded-xl px-2 py-1 cursor-pointer hover:bg-white/5 ${fullLyricsSizeClass} ${
                        isActive
                          ? 'text-white scale-[1.01] origin-left'
                          : i < activeLyricIndex
                            ? 'text-white/40'
                            : 'text-white/70'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : lyricsData?.plainLyrics ? (
              <pre className={`whitespace-pre-wrap font-sans font-bold text-white/90 pb-16 ${fullLyricsSizeClass}`}>
                {lyricsData.plainLyrics}
              </pre>
            ) : (
              <div className="py-16 text-center space-y-3">
                <Mic2 size={34} className="text-white/50 mx-auto" />
                <p className="text-sm font-bold text-white/80">
                  {lyricsError ? 'Failed to load lyrics.' : 'No lyrics found for this song.'}
                </p>
                <button
                  type="button"
                  onClick={() => setLyricsRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-extrabold text-white transition cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Load Again</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Persistent Controls Strip inside Fullscreen Lyrics */}
          <footer className="px-5 sm:px-8 py-4 border-t border-white/10 bg-black/25 backdrop-blur-md shrink-0">
            <div className="max-w-3xl mx-auto space-y-2.5">
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(duration || 1, 1)}
                  step={0.25}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="w-full h-1 rounded-full appearance-none cursor-pointer bg-white/25 accent-white"
                  style={{
                    background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.24) ${progressPct}%)`,
                  }}
                />
                <div className="flex justify-between text-[11px] font-medium text-white/65 tabular-nums">
                  <span>{formatDurationCompact(currentTime)}</span>
                  <span>{formatDurationCompact(duration)}</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-6">
                <button type="button" onClick={playPrevious} className="p-2 text-white cursor-pointer">
                  <SkipBack size={22} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-lg cursor-pointer"
                >
                  {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
                </button>
                <button type="button" onClick={playNext} className="p-2 text-white cursor-pointer">
                  <SkipForward size={22} fill="currentColor" />
                </button>
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* ========================================================================
          EXPANDED FULLSCREEN PLAYER (Mobile Stacked + Desktop 2-Column Responsive)
      ======================================================================== */}
      {currentTrack && isExpanded && !isLyricsFullscreen && (
        <div
          ref={expandedScrollRef}
          onPointerDown={onGestureStart}
          onPointerMove={onGestureMove}
          onPointerUp={onGestureEnd}
          onPointerCancel={onGestureEnd}
          className="fixed inset-0 z-[110] text-white flex flex-col overflow-y-auto no-scrollbar transition-colors duration-700 select-none md:select-auto"
          style={{
            background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 58%, ${palette.bottomColor} 100%)`,
            overflowAnchor: 'none',
            overscrollBehaviorY: 'contain',
          }}
        >
          {/* Gesture visual translation wrapper */}
          <div
            className={`w-full max-w-[460px] md:max-w-5xl mx-auto px-5 md:px-10 pt-3 md:pt-6 pb-0 md:pb-8 flex flex-col min-h-full ${
              isGestureDragging ? 'transition-none' : 'transition-all duration-200 ease-out'
            }`}
            style={{
              transform: `translate3d(${gestureOffset.x}px, ${gestureOffset.y}px, 0)`,
              opacity: gestureOffset.y > 0 ? Math.max(0.45, 1 - gestureOffset.y / 420) : 1,
            }}
          >
            {/* TOP HEADER BAR */}
            <header className="flex items-center justify-between gap-3 py-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-2 -ml-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer shrink-0"
                title="Minimize Player"
                aria-label="Minimize Player"
              >
                <ChevronDown size={24} />
              </button>

              <div className="min-w-0 flex-1 text-center leading-tight">
                <span className="text-[11px] font-medium text-white/75 block tracking-wide">
                  {queue.length > 1 ? 'Playing from Queue' : 'Playing from Library'}
                </span>
                <span className="text-xs font-extrabold text-white truncate block mt-0.5">
                  {currentTrack.albumName || currentTrack.title}
                </span>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((m) => !m)}
                  className="p-2 -mr-2 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                  title="More Options"
                  aria-label="More Options"
                >
                  <MoreVertical size={20} />
                </button>

                {showMoreMenu && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowMoreMenu(false)}
                  />
                )}
                {showMoreMenu && (
                  <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-[#181b22]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 z-50 text-xs">
                    <button
                      type="button"
                      onClick={handleDownloadSong}
                      disabled={!effectiveSource?.url || downloadingSong}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-bold text-[#1ed760] text-left cursor-pointer disabled:opacity-40"
                    >
                      <Download size={14} />
                      <span>{downloadingSong ? 'Preparing Download...' : 'Download Song'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateFromPlayer(`/musics/song/${encodeURIComponent(currentTrack.id)}`)}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <Disc3 size={14} className="text-sky-400" />
                      <span>Song Details</span>
                    </button>

                    {currentTrack.albumId && (
                      <button
                        type="button"
                        onClick={() => navigateFromPlayer(`/musics/album/${encodeURIComponent(currentTrack.albumId)}`)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                      >
                        <ListMusic size={14} className="text-sky-400" />
                        <span>View Album</span>
                      </button>
                    )}

                    {(currentTrack.artists?.[0]?.id || currentTrack.primaryArtistsText) && (
                      <button
                        type="button"
                        onClick={() =>
                          navigateFromPlayer(
                            `/musics/artist/${encodeURIComponent(
                              currentTrack.artists?.[0]?.id ||
                                currentTrack.primaryArtistsText.split(',')[0].trim()
                            )}`
                          )
                        }
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                      >
                        <Radio size={14} className="text-sky-400" />
                        <span>View Artist</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        cycleRepeat();
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        {repeatMode === 'one' ? <Repeat1 size={14} className="text-[#1ed760]" /> : <Repeat size={14} />}
                        <span>Repeat Mode</span>
                      </span>
                      <span className="text-[10px] uppercase text-[#1ed760] font-bold">{repeatMode}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setYoutubeMode((m) => !m);
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <Youtube size={14} className="text-rose-500" />
                      <span>{youtubeMode ? 'Switch to Audio Stream' : 'Play via YouTube Embed'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setSettingsModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-white text-left cursor-pointer"
                    >
                      <SlidersHorizontal size={14} className="text-sky-400" />
                      <span>Music Settings</span>
                    </button>

                    {currentTrack.permaUrl && (
                      <a
                        href={currentTrack.permaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 font-semibold text-gray-300"
                      >
                        <ExternalLink size={14} />
                        <span>Official Source</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        clearQueue();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-rose-500/20 font-semibold text-rose-300 text-left cursor-pointer"
                    >
                      <X size={14} />
                      <span>Stop &amp; Clear Player</span>
                    </button>
                  </div>
                )}
              </div>
            </header>

            {/* MAIN CONTENT: First Screen Mobile + 2-Column Split on Desktop */}
            <div className="min-h-[calc(100dvh-132px)] md:min-h-0 shrink-0 md:shrink md:flex-1 flex flex-col justify-between md:grid md:grid-cols-12 md:gap-10 md:items-center py-2 md:py-6">
              {/* LEFT SIDE (Mobile Top / Desktop Left Column): Cover Art + Desktop 1-Line Lyric */}
              <div className="md:col-span-5 flex flex-col items-center justify-center gap-4 my-auto md:my-0">
                {youtubeMode ? (
                  <div className="w-full max-w-[380px]">
                    <YouTubeOfficialEmbed
                      title={currentTrack.title}
                      artist={currentTrack.primaryArtistsText}
                      autoLoad
                    />
                  </div>
                ) : (
                  <div
                    className="relative w-full max-w-[min(340px,40dvh)] sm:max-w-[min(360px,42dvh)] md:max-w-[390px] aspect-square rounded-2xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.65)] bg-black/40 border border-white/10 touch-pan-y cursor-grab active:cursor-grabbing"
                    title="Swipe left/right to change track, drag down to minimize"
                  >
                    {currentTrack.image ? (
                      <img
                        src={currentTrack.image}
                        alt={currentTrack.title}
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 size={76} className="text-white/40 animate-spin" style={{ animationDuration: '6s' }} />
                      </div>
                    )}

                    {effectiveSource.isPreview && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider shadow">
                        Preview
                      </span>
                    )}
                  </div>
                )}

                {/* Live 1-line lyric ONLY on Desktop (md+), intentionally hidden below cover on mobile */}
                <div className="hidden md:flex w-full max-w-[390px] min-h-[28px] items-center justify-center text-center px-2">
                  {activeLyricText ? (
                    <p className="text-sm lg:text-base font-bold text-white/90 truncate tracking-tight">
                      {activeLyricText}
                    </p>
                  ) : (
                    <p className="text-xs font-medium text-white/45 truncate">
                      {effectiveSource.sourceLabel}
                    </p>
                  )}
                </div>
              </div>

              {/* RIGHT SIDE (Mobile Bottom Half / Desktop Right Column): Info + Controls + Bottom Sheet Preview */}
              <div className="md:col-span-7 flex flex-col justify-end md:justify-center gap-4 pt-4 md:pt-0">
                {/* SONG TITLE + ARTIST + FAVOURITE (Heart) & ADD TO PLAYLIST (+) */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => navigateFromPlayer(`/musics/song/${encodeURIComponent(currentTrack.id)}`)}
                      className="text-lg sm:text-[22px] font-black text-white hover:underline truncate block leading-snug text-left w-full cursor-pointer"
                    >
                      {currentTrack.title}
                    </button>
                    <p className="text-xs sm:text-sm text-white/75 truncate mt-0.5">
                      {currentTrack.artists?.length > 0
                        ? currentTrack.artists.map((a, idx) => (
                            <React.Fragment key={a.id || a.name}>
                              {idx > 0 && ', '}
                              <button
                                type="button"
                                onClick={() =>
                                  navigateFromPlayer(`/musics/artist/${encodeURIComponent(a.id || a.name)}`)
                                }
                                className="hover:text-white hover:underline cursor-pointer inline"
                              >
                                {a.name}
                              </button>
                            </React.Fragment>
                          ))
                        : String(currentTrack.primaryArtistsText || '')
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((artistName, idx) => (
                              <React.Fragment key={artistName}>
                                {idx > 0 && ', '}
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateFromPlayer(`/musics/artist/${encodeURIComponent(artistName)}`)
                                  }
                                  className="hover:text-white hover:underline cursor-pointer inline"
                                >
                                  {artistName}
                                </button>
                              </React.Fragment>
                            ))}
                    </p>
                  </div>

                  {/* Favorite Heart + Add to Playlist */}
                  <div className="flex items-center gap-3.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentTrack)}
                      className={`p-1.5 transition active:scale-90 cursor-pointer ${
                        isFav ? 'text-rose-500' : 'text-white/85 hover:text-white'
                      }`}
                      title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                    >
                      <Heart size={24} fill={isFav ? 'currentColor' : 'none'} strokeWidth={2.2} />
                    </button>

                    <button
                      type="button"
                      onClick={() => openPlaylistPicker(currentTrack)}
                      className={`p-1 transition active:scale-90 cursor-pointer ${
                        isFav ? 'text-[#1ed760]' : 'text-white/90 hover:text-white'
                      }`}
                      title="Add to Playlist"
                    >
                      {isFav ? <CheckCircle2 size={26} strokeWidth={2.2} /> : <PlusCircle size={26} strokeWidth={2} />}
                    </button>
                  </div>
                </div>

                {playbackError && (
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-[11px] flex items-center justify-between gap-2">
                    <span className="truncate">{playbackError}</span>
                    <button
                      type="button"
                      onClick={() => setYoutubeMode(true)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0 cursor-pointer"
                    >
                      YouTube
                    </button>
                  </div>
                )}

                {/* SLIM WHITE PROGRESS BAR + TIMESTAMPS */}
                <div className="space-y-1.5 pt-1" data-no-gesture="true">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(duration || 1, 1)}
                    step={0.25}
                    value={Math.min(currentTime, duration || 1)}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    aria-label="Seek Track"
                    className="w-full h-1 rounded-full appearance-none cursor-pointer bg-white/25 accent-white"
                    style={{
                      background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.24) ${progressPct}%)`,
                    }}
                  />
                  <div className="flex justify-between text-[11px] font-medium text-white/65 tabular-nums">
                    <span>{formatDurationCompact(currentTime)}</span>
                    <span>{formatDurationCompact(duration)}</span>
                  </div>
                </div>

                {/* 5-BUTTON TRANSPORT CONTROLS */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className={`relative p-2 transition cursor-pointer ${
                      shuffle ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                    }`}
                    title="Shuffle"
                  >
                    <Shuffle size={22} />
                    {shuffle && (
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1ed760]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={playPrevious}
                    className="p-2 text-white hover:scale-105 active:scale-95 transition cursor-pointer"
                    title="Previous Track"
                  >
                    <SkipBack size={30} fill="currentColor" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:scale-105 active:scale-95 transition cursor-pointer"
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isBuffering ? (
                      <div className="w-6 h-6 border-[3px] border-black border-t-transparent rounded-full animate-spin" />
                    ) : isPlaying ? (
                      <Pause size={28} fill="currentColor" />
                    ) : (
                      <Play size={28} fill="currentColor" className="ml-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={playNext}
                    className="p-2 text-white hover:scale-105 active:scale-95 transition cursor-pointer"
                    title="Next Track"
                  >
                    <SkipForward size={30} fill="currentColor" />
                  </button>

                  {/* Sleep Timer */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowTimerMenu((t) => !t)}
                      className={`relative p-2 transition cursor-pointer ${
                        sleepTimerRemainingSec > 0 ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
                      }`}
                      title={
                        sleepTimerRemainingSec > 0
                          ? `Sleep Timer: ${Math.ceil(sleepTimerRemainingSec / 60)}m left`
                          : 'Sleep Timer'
                      }
                    >
                      <Timer size={22} />
                      {sleepTimerRemainingSec > 0 && (
                        <span className="absolute -top-1 -right-1 px-1 rounded-full bg-[#1ed760] text-black text-[8px] font-black leading-tight">
                          {Math.ceil(sleepTimerRemainingSec / 60)}m
                        </span>
                      )}
                    </button>

                    {showTimerMenu && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowTimerMenu(false)} />
                        <div className="absolute right-0 bottom-full mb-2 w-44 rounded-2xl bg-[#181b22]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 z-50 text-xs">
                          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Sleep Timer
                          </p>
                          {[0, 5, 15, 30, 45, 60].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                setSleepTimer(mins);
                                setShowTimerMenu(false);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 font-semibold text-white cursor-pointer"
                            >
                              <span>{mins === 0 ? 'Turn Off' : `${mins} Minutes`}</span>
                              {sleepTimerMinutes === mins && mins > 0 && (
                                <Check size={13} className="text-[#1ed760]" />
                              )}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* SECONDARY UTILITY ROW (Device/Volume | Share | Queue) */}
                <div className="flex items-center justify-between pt-1 relative">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowVolumePopover((v) => !v)}
                      className="p-2 -ml-2 text-white/80 hover:text-white transition cursor-pointer"
                      title="Audio Output & Volume"
                    >
                      <MonitorSpeaker size={19} />
                    </button>

                    {showVolumePopover && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowVolumePopover(false)} />
                        <div className="absolute left-0 bottom-full mb-2 w-60 rounded-2xl bg-[#181b22]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-3.5 z-50 space-y-3" data-no-gesture="true">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>Playback Volume</span>
                            <button
                              type="button"
                              onClick={toggleMute}
                              className="text-gray-300 hover:text-white cursor-pointer"
                            >
                              {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                            </button>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={isMuted ? 0 : volume}
                            onChange={(e) => setVolume(Number(e.target.value))}
                            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 accent-[#1ed760]"
                          />
                          <p className="text-[10px] text-gray-400">
                            Stream: {effectiveSource.sourceLabel} ({settings.audioQuality})
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleShareTrack}
                      className="p-2 text-white/80 hover:text-white transition cursor-pointer relative"
                      title="Share Track"
                    >
                      <Share2 size={19} />
                      {shareCopied && (
                        <span className="absolute -top-7 right-0 px-2 py-0.5 rounded bg-white text-black text-[10px] font-bold whitespace-nowrap shadow">
                          Copied!
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowQueueSheet(true)}
                      className="p-2 -mr-2 text-white/80 hover:text-white transition cursor-pointer"
                      title={`Open Queue (${queue.length})`}
                    >
                      <ListMusic size={20} />
                    </button>
                  </div>
                </div>

                {/* Desktop Lyrics Preview header card inside right column */}
                <div
                  onClick={() => setIsLyricsFullscreen(true)}
                  className="hidden md:flex items-center justify-between rounded-2xl px-4 py-3.5 bg-white/[0.12] hover:bg-white/[0.18] backdrop-blur-md border border-white/15 cursor-pointer transition"
                >
                  <span className="text-sm font-extrabold text-white">Lyrics preview</span>
                  <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold uppercase tracking-wider text-white">
                    Expand
                  </span>
                </div>
              </div>
            </div>

            {/* MOBILE LYRICS PREVIEW (Loaded immediately with song playback; tapping expands fullscreen ?lyrics_fullsc=true) */}
            <section
              className="md:hidden mt-4 mb-6 p-4 rounded-2xl border border-white/15 space-y-3 backdrop-blur-md shadow-xl shrink-0"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.13)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-extrabold text-white tracking-tight">
                  Lyrics preview
                </span>
                <button
                  type="button"
                  onClick={() => setIsLyricsFullscreen(true)}
                  className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 text-white flex items-center justify-center cursor-pointer transition"
                  title="Expand Fullscreen Lyrics"
                  aria-label="Expand Fullscreen Lyrics"
                >
                  <Languages size={16} />
                </button>
              </div>

              <div
                onClick={() => setIsLyricsFullscreen(true)}
                className="space-y-2 pt-2 border-t border-white/10 cursor-pointer"
              >
                {lyricsLoading ? (
                  <div className="space-y-2 py-2">
                    <div className="h-3.5 w-3/4 rounded bg-white/20 animate-pulse" />
                    <div className="h-3.5 w-2/3 rounded bg-white/15 animate-pulse" />
                  </div>
                ) : previewLyricsSnippet.length > 0 ? (
                  <div className="h-[164px] overflow-hidden space-y-2">
                    {previewLyricsSnippet.map((line, i) => (
                      <p
                        key={`${line.timeSec}-${i}`}
                        className={`text-sm font-bold leading-snug ${
                          i === 0 ? 'text-white' : 'text-white/75'
                        }`}
                      >
                        {line.text}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-xs text-white/75 font-medium">
                      {lyricsError ? 'Failed to load lyrics.' : 'No lyrics found for this song.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setLyricsRetryNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-xs font-extrabold text-white transition cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>Load Again</span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* QUEUE SHEET OVERLAY */}
          {showQueueSheet && (
            <div
              className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-md flex flex-col justify-end sm:justify-center sm:p-6"
              onClick={() => setShowQueueSheet(false)}
            >
              <div
                className="w-full max-w-xl mx-auto bg-[#141720] rounded-t-3xl sm:rounded-3xl border border-white/15 p-5 max-h-[80vh] flex flex-col shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <h4 className="text-sm font-extrabold flex items-center gap-2">
                    <ListMusic size={16} className="text-[#1ed760]" />
                    Up Next Queue ({queue.length})
                  </h4>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        clearQueue();
                        setShowQueueSheet(false);
                      }}
                      className="text-xs text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQueueSheet(false)}
                      className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-white/5 mt-2">
                  {queue.map((track, idx) => {
                    const active = idx === queueIndex;
                    return (
                      <div
                        key={`${track.id}-${idx}`}
                        className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl transition ${
                          active ? 'bg-white/10' : 'hover:bg-white/5'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => playSong(track, queue)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="text-xs font-mono text-gray-400 w-5 text-center shrink-0">
                            {active ? <Radio size={13} className="text-[#1ed760] mx-auto animate-pulse" /> : idx + 1}
                          </span>
                          <img
                            src={track.image || '/logo.png'}
                            alt={track.title}
                            className="w-10 h-10 rounded-lg object-cover shrink-0 bg-black/40"
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-bold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                              {track.title}
                            </p>
                            <p className="text-[11px] text-gray-400 truncate">
                              {track.primaryArtistsText}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromQueue(idx)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-rose-400 hover:bg-white/5 cursor-pointer"
                          title="Remove from queue"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          PERSISTENT MINI-PLAYER (Compact Bottom Dock Bar or Movable Floating Pill)
      ======================================================================== */}
      {currentTrack && !isExpanded && !isLyricsFullscreen && !isImmersiveVideo && (
        settings.miniPlayerMode === 'floating' ? (
          <div
            style={{ left: `${floatingPos.x}px`, top: `${floatingPos.y}px` }}
            className="fixed z-[95] w-[292px] rounded-2xl bg-[#111520]/95 backdrop-blur-2xl border border-sky-400/35 shadow-[0_18px_50px_rgba(0,0,0,0.85)] overflow-hidden text-white select-none"
          >
            <div
              onPointerDown={handleFloatingPointerDown}
              className="flex items-center justify-between px-3 py-1 bg-white/[0.04] border-b border-white/10 cursor-grab active:cursor-grabbing"
              title="Drag to move mini-player"
            >
              <span className="text-[9px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1">
                <GripHorizontal size={12} /> Drag Player
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => saveSettings({ miniPlayerMode: 'bar' })}
                  className="text-[9px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-white/5 cursor-pointer"
                >
                  Dock
                </button>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="text-gray-400 hover:text-rose-400 p-0.5 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            <div className="h-[2px] w-full bg-white/10">
              <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="flex items-center gap-2.5 p-2.5">
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 cursor-pointer bg-black/50"
              >
                <img
                  src={currentTrack.image || '/logo.png'}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover"
                />
              </button>

              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold text-white truncate">{currentTrack.title}</p>
                  {effectiveSource.isPreview && (
                    <span className="px-1 py-0.2 rounded bg-amber-400 text-black text-[8px] font-black uppercase shrink-0">
                      Preview
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-gray-400 truncate">{currentTrack.primaryArtistsText}</p>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={playPrevious}
                  className="p-1 rounded-full text-gray-300 hover:text-white cursor-pointer"
                >
                  <SkipBack size={14} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center cursor-pointer"
                >
                  {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  className="p-1 rounded-full text-gray-300 hover:text-white cursor-pointer"
                >
                  <SkipForward size={14} fill="currentColor" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`fixed left-0 right-0 z-[48] ${
              hidesBottomNav ? 'bottom-0' : 'bottom-[52px] md:bottom-0'
            } backdrop-blur-2xl border-t border-white/15 shadow-[0_-10px_35px_rgba(0,0,0,0.75)] text-white transition-colors duration-500`}
            style={{ backgroundColor: palette.topColor }}
          >
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = (e.clientX - rect.left) / rect.width;
                seekTo(ratio * (duration || 1));
              }}
              className="h-1 w-full bg-white/15 cursor-pointer group"
              title="Click to seek"
            >
              <div
                className="h-full bg-white group-hover:h-1.5 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
              {/* Clickable Artwork + Title opens player */}
              <div
                onClick={() => setIsExpanded(true)}
                className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 cursor-pointer group"
              >
                <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-black/30 shrink-0 border border-white/15">
                  {currentTrack.image ? (
                    <img
                      src={currentTrack.image}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <Disc3 size={18} className="m-auto mt-2 text-white/70" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-extrabold text-white truncate">
                      {currentTrack.title}
                    </p>
                    {effectiveSource.isPreview && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-400 text-black text-[8px] font-black uppercase shrink-0">
                        Preview
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-white/70 truncate">
                    {currentTrack.primaryArtistsText}
                  </p>
                </div>
              </div>

              {/* Center Playback Controls (Prev + Play/Pause + Next always visible on mobile & desktop) */}
              <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`hidden md:inline-flex p-1 rounded-full cursor-pointer ${
                    shuffle ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
                  }`}
                  title="Shuffle"
                >
                  <Shuffle size={14} />
                </button>
                <button
                  type="button"
                  onClick={playPrevious}
                  className="p-1 rounded-full text-white/90 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Previous Track"
                >
                  <SkipBack size={15} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow transition active:scale-95 cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isBuffering ? (
                    <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : isPlaying ? (
                    <Pause size={15} fill="currentColor" />
                  ) : (
                    <Play size={15} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  className="p-1 rounded-full text-white/90 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Next Track"
                >
                  <SkipForward size={15} fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`hidden md:inline-flex p-1.5 rounded-full cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
                  }`}
                  title="Repeat"
                >
                  {repeatMode === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
                </button>
              </div>

              {/* Right Utility Buttons (Time, Lyrics fullscreen shortcut, Floating toggle, Close — NO Heart & NO Fullscreen Maximize icon) */}
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <span className="hidden lg:inline text-[11px] font-mono text-white/70 mr-1">
                  {formatDurationCompact(currentTime)} / {formatDurationCompact(duration)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsLyricsFullscreen(true)}
                  className="hidden sm:inline-flex p-1.5 rounded-full text-white/75 hover:text-white cursor-pointer"
                  title="Fullscreen Lyrics"
                >
                  <Mic2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => saveSettings({ miniPlayerMode: 'floating' })}
                  className="hidden md:inline-flex p-1.5 rounded-full text-white/75 hover:text-white cursor-pointer"
                  title="Switch to Movable Floating Player"
                >
                  <GripHorizontal size={16} />
                </button>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="p-1.5 rounded-full text-white/70 hover:text-rose-300 cursor-pointer"
                  title="Close Mini-Player"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          </div>
        )
      )}
    </>
  );
}
