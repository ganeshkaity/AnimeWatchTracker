"use client";

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Play, Eye, EyeOff, Clock, Volume2, VolumeX } from 'lucide-react';

const CLIENT_PREVIEW_CACHE = new Map();

function formatTimeSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function AdultVideoCard({ item }) {
  const cardInstanceId = useId();
  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const abortRef = useRef(null);
  const scrubbingRef = useRef(false);

  const [isHovered, setIsHovered] = useState(false);
  const [manualPreview, setManualPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hoverSeekInfo, setHoverSeekInfo] = useState(null); // { pct, time }

  const stopPreview = () => {
    setManualPreview(false);
    setIsHovered(false);
    setIsFetching(false);
    setVideoReady(false);
    setHoverSeekInfo(null);
    scrubbingRef.current = false;
    setCurrentTime(0);

    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  useEffect(() => {
    const onOtherPreviewStart = (e) => {
      if (e?.detail && e.detail !== cardInstanceId) {
        stopPreview();
      }
    };
    window.addEventListener('gs_card_preview_started', onOtherPreviewStart);
    return () => {
      window.removeEventListener('gs_card_preview_started', onOtherPreviewStart);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [cardInstanceId]);

  if (!item?.video_link) return null;

  const params = new URLSearchParams({
    video_link: item.video_link,
  });
  if (item.title) params.set('title', item.title);
  if (item.thumbnail) params.set('thumbnail', item.thumbnail);
  if (item.duration) params.set('duration', item.duration);
  if (item.views) params.set('views', item.views);

  const handleMouseEnter = () => {
    window.dispatchEvent(new CustomEvent('gs_card_preview_started', { detail: cardInstanceId }));
    setIsHovered(true);
    setVideoReady(false);
    setIsFetching(false);

    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);

    hoverTimerRef.current = setTimeout(async () => {
      const cached = CLIENT_PREVIEW_CACHE.get(item.video_link);
      if (cached) {
        setPreviewUrl(cached);
        return;
      }

      setIsFetching(true);
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch('/api/adult/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ video_link: item.video_link }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!controller.signal.aborted && res.ok && data?.video_low) {
          CLIENT_PREVIEW_CACHE.set(item.video_link, data.video_low);
          setPreviewUrl(data.video_low);
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setPreviewUrl('');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsFetching(false);
        }
      }
    }, 1000);
  };

  const handleMouseLeave = () => {
    if (manualPreview) return;
    stopPreview();
  };

  const handleMobilePreviewToggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (manualPreview || isHovered) {
      stopPreview();
      return;
    }

    window.dispatchEvent(new CustomEvent('gs_card_preview_started', { detail: cardInstanceId }));
    setManualPreview(true);
    setIsHovered(true);
    setVideoReady(false);

    const cached = CLIENT_PREVIEW_CACHE.get(item.video_link);
    if (cached) {
      setPreviewUrl(cached);
      setIsFetching(false);
      return;
    }

    setIsFetching(true);
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/adult/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_link: item.video_link }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!controller.signal.aborted && res.ok && data?.video_low) {
        CLIENT_PREVIEW_CACHE.set(item.video_link, data.video_low);
        setPreviewUrl(data.video_low);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setPreviewUrl('');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsFetching(false);
      }
    }
  };

  const seekFromClientX = (clientX) => {
    const bar = timelineRef.current;
    const vid = videoRef.current;
    if (!bar || !vid || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const nextTime = ratio * duration;
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    setHoverSeekInfo({ pct: ratio * 100, time: nextTime });
  };

  const handleTimelinePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    scrubbingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    seekFromClientX(e.clientX);
  };

  const handleTimelinePointerMove = (e) => {
    const bar = timelineRef.current;
    if (!bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHoverSeekInfo({ pct: ratio * 100, time: ratio * duration });

    if (scrubbingRef.current) {
      e.preventDefault();
      e.stopPropagation();
      seekFromClientX(e.clientX);
    }
  };

  const handleTimelinePointerUp = (e) => {
    if (!scrubbingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    scrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const showDotsLoader = isHovered && (isFetching || (previewUrl && !videoReady));

  return (
    <Link
      href={`/adult-details?${params.toString()}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="group flex flex-col cursor-pointer select-none"
    >
      <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-white/[0.05] mb-2">
        {/* Static Thumbnail */}
        {item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt={item.title || 'Video'}
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-300 ${
              isHovered && videoReady ? 'opacity-0' : 'opacity-100 group-hover:scale-[1.03]'
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#121622]">
            <Play size={28} className="text-gray-600" />
          </div>
        )}

        {/* Low-Quality Hover Preview Video */}
        {isHovered && previewUrl && (
          <video
            ref={videoRef}
            src={previewUrl}
            muted={isMuted}
            autoPlay
            loop
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onCanPlay={() => setVideoReady(true)}
            onTimeUpdate={(e) => {
              if (!scrubbingRef.current) {
                setCurrentTime(e.currentTarget.currentTime || 0);
              }
            }}
            className={`absolute inset-0 w-full h-full object-cover bg-black transition-opacity duration-200 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Simple Dots Loader while fetching / buffering preview */}
        {showDotsLoader && (
          <div className="absolute inset-0 z-20 bg-black/45 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 border border-white/10">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce" />
            </div>
          </div>
        )}

        {/* Mute / Unmute Toggle (top-left on active preview) */}
        {isHovered && videoReady && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsMuted((m) => !m);
            }}
            className="absolute top-2 left-2 z-30 w-7 h-7 rounded-full bg-black/75 hover:bg-black border border-white/15 text-white flex items-center justify-center transition cursor-pointer"
            title={isMuted ? 'Unmute preview' : 'Mute preview'}
            aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
          >
            {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
        )}

        {/* Views Badge (hidden during active timeline hover clutter or kept top-right) */}
        {item.views && (
          <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-gray-200 inline-flex items-center gap-1 pointer-events-none">
            <Eye size={9} />
            {item.views}
          </span>
        )}

        {/* Mobile Preview Toggle Eye Button (Bottom-Left) */}
        <button
          type="button"
          onClick={handleMobilePreviewToggle}
          className={`md:hidden absolute ${
            isHovered && videoReady && duration > 0 ? 'bottom-10' : 'bottom-1.5'
          } left-1.5 z-30 p-1.5 rounded border transition-colors cursor-pointer ${
            manualPreview || isHovered
              ? 'bg-rose-600/90 border-rose-500 text-white'
              : 'bg-black/80 hover:bg-black border-white/15 text-white'
          }`}
          title={manualPreview || isHovered ? 'Stop preview' : 'Preview video'}
          aria-label={manualPreview || isHovered ? 'Stop preview' : 'Preview video'}
        >
          {manualPreview || isHovered ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>

        {/* Duration / Live Time Badge (moves above timeline when preview is playing) */}
        {isHovered && videoReady && duration > 0 ? (
          <span className="absolute bottom-4 left-2 z-20 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono font-bold text-white pointer-events-none">
            {formatTimeSec(currentTime)} / {formatTimeSec(duration)}
          </span>
        ) : (
          item.duration && (
            <span className="absolute bottom-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white inline-flex items-center gap-1 pointer-events-none">
              <Clock size={9} />
              {item.duration}
            </span>
          )
        )}

        {/* Interactive YouTube-style Timeline Scrubber */}
        {isHovered && videoReady && duration > 0 && (
          <div
            ref={timelineRef}
            role="slider"
            aria-label="Preview timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={handleTimelinePointerDown}
            onPointerMove={handleTimelinePointerMove}
            onPointerUp={handleTimelinePointerUp}
            onPointerLeave={() => {
              if (!scrubbingRef.current) setHoverSeekInfo(null);
            }}
            className="group/bar absolute bottom-0 inset-x-0 z-30 h-5 flex items-end px-2 pb-1.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent cursor-pointer touch-none"
          >
            {/* Hover Time Tooltip */}
            {hoverSeekInfo && (
              <div
                style={{ left: `clamp(22px, ${hoverSeekInfo.pct}%, calc(100% - 22px))` }}
                className="absolute bottom-5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/90 border border-white/15 text-[10px] font-mono font-bold text-white pointer-events-none shadow-md"
              >
                {formatTimeSec(hoverSeekInfo.time)}
              </div>
            )}

            {/* Track */}
            <div className="relative w-full h-1 group-hover/bar:h-1.5 rounded-full bg-white/30 transition-all overflow-visible">
              {/* Hover Preview Position Ghost */}
              {hoverSeekInfo && (
                <div
                  style={{ width: `${hoverSeekInfo.pct}%` }}
                  className="absolute inset-y-0 left-0 rounded-full bg-white/35 pointer-events-none"
                />
              )}

              {/* Active Progress */}
              <div
                style={{ width: `${progressPct}%` }}
                className="relative h-full rounded-full bg-rose-500 transition-[width] duration-75"
              >
                <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white/90 opacity-0 group-hover/bar:opacity-100 transition-opacity" />
              </div>
            </div>
          </div>
        )}
      </div>

      <h3
        className="text-xs sm:text-sm font-bold text-white group-hover:text-rose-400 line-clamp-2 leading-snug transition-colors"
        title={item.title}
      >
        {item.title}
      </h3>
    </Link>
  );
}
