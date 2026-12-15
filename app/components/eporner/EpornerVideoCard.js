"use client";

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Play, Star, Clock, Bookmark, Eye, EyeOff } from 'lucide-react';
import { fetchEporner, formatViewsCompact, normalizeEpornerVideo } from '../../lib/eporner/epornerStore';
import { getSavedVideoIds, toggleSavedVideo } from '../../lib/eporner/epornerDbSync';

export default function EpornerVideoCard({ video, isWatched = false, className = '' }) {
  const cardInstanceId = useId();
  const [frameIndex, setFrameIndex] = useState(0);
  const [hoverPending, setHoverPending] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [manualPreview, setManualPreview] = useState(false);
  const [extraThumbs, setExtraThumbs] = useState([]);
  const [isSaved, setIsSaved] = useState(false);
  const startTimerRef = useRef(null);
  const cycleTimerRef = useRef(null);

  useEffect(() => {
    if (!video?.id) return undefined;
    const syncSaved = () => setIsSaved(getSavedVideoIds().has(video.id));
    syncSaved();
    window.addEventListener('gs_eporner_saved_updated', syncSaved);
    return () => window.removeEventListener('gs_eporner_saved_updated', syncSaved);
  }, [video?.id]);

  useEffect(() => {
    const onOtherPreviewStart = (e) => {
      if (e?.detail && e.detail !== cardInstanceId) {
        stopAllPreviews();
      }
    };
    window.addEventListener('gs_card_preview_started', onOtherPreviewStart);
    return () => {
      window.removeEventListener('gs_card_preview_started', onOtherPreviewStart);
      if (startTimerRef.current) clearTimeout(startTimerRef.current);
      if (cycleTimerRef.current) clearInterval(cycleTimerRef.current);
    };
  }, [cardInstanceId]);

  if (!video?.id) return null;

  const thumbs =
    extraThumbs.length > 1
      ? extraThumbs
      : Array.isArray(video.thumbs) && video.thumbs.length > 0
        ? video.thumbs
        : [];
  const activeSrc = hovering && thumbs.length > 1 ? thumbs[frameIndex % thumbs.length] : video.thumb;

  const startFrameCycling = (thumbList) => {
    if (cycleTimerRef.current) clearInterval(cycleTimerRef.current);
    setHovering(true);
    setFrameIndex(1);
    cycleTimerRef.current = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % thumbList.length);
    }, 650);
  };

  const stopAllPreviews = () => {
    setHoverPending(false);
    setHovering(false);
    setManualPreview(false);
    setFrameIndex(0);
    if (startTimerRef.current) {
      clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (cycleTimerRef.current) {
      clearInterval(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    if (manualPreview || thumbs.length <= 1) return;
    window.dispatchEvent(new CustomEvent('gs_card_preview_started', { detail: cardInstanceId }));
    setHoverPending(true);
    startTimerRef.current = setTimeout(() => {
      setHoverPending(false);
      startFrameCycling(thumbs);
    }, 950);
  };

  const handleMouseLeave = () => {
    if (manualPreview) return;
    stopAllPreviews();
  };

  const handleMobilePreviewToggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (manualPreview || hovering || hoverPending) {
      stopAllPreviews();
      return;
    }

    window.dispatchEvent(new CustomEvent('gs_card_preview_started', { detail: cardInstanceId }));
    setManualPreview(true);
    setHoverPending(true);

    let list = thumbs;
    if (list.length <= 1) {
      try {
        const raw = await fetchEporner('/video/id/', { id: video.id, thumbsize: 'big' });
        const norm = normalizeEpornerVideo(raw);
        if (norm?.thumbs?.length > 1) {
          setExtraThumbs(norm.thumbs);
          list = norm.thumbs;
        }
      } catch {}
    }

    startTimerRef.current = setTimeout(() => {
      setHoverPending(false);
      if (list.length > 1) {
        startFrameCycling(list);
      } else {
        setManualPreview(false);
      }
    }, 450);
  };

  const handleToggleSave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSaved((prev) => !prev);
    void toggleSavedVideo(video);
  };

  return (
    <Link
      href={`/gs-eporner/watch/${encodeURIComponent(video.id)}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group flex flex-col cursor-pointer select-none ${className}`}
    >
      {/* Bare 16:9 Thumbnail — No outer container box */}
      <div className="relative aspect-video w-full rounded-sm overflow-hidden bg-[#14161d] mb-2">
        {activeSrc ? (
          <img
            src={activeSrc}
            alt={video.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#14161d]">
            <Play size={26} className="text-neutral-600" />
          </div>
        )}

        {/* Centered Bigger Hover/Tap Loading Dots */}
        {hoverPending && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 pointer-events-none"
          >
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-sm bg-black/75 border border-white/10">
              <span className="w-2.5 h-2.5 rounded-sm bg-white/95 animate-bounce [animation-duration:900ms] [animation-delay:-300ms]" />
              <span className="w-2.5 h-2.5 rounded-sm bg-white/95 animate-bounce [animation-duration:900ms] [animation-delay:-150ms]" />
              <span className="w-2.5 h-2.5 rounded-sm bg-white/95 animate-bounce [animation-duration:900ms]" />
            </div>
          </div>
        )}

        {isWatched && (
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            Watched
          </span>
        )}

        {video.rate && (
          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 text-[10px] font-bold text-neutral-100 inline-flex items-center gap-1">
            <Star size={10} className="text-amber-400 fill-amber-400 shrink-0" />
            <span>{video.rate}</span>
          </span>
        )}

        {/* Mobile Preview Toggle Eye Button (Bottom-Left) */}
        <button
          type="button"
          onClick={handleMobilePreviewToggle}
          className={`md:hidden absolute bottom-1.5 left-1.5 z-30 p-1.5 rounded-sm border transition-colors cursor-pointer ${
            manualPreview || hovering
              ? 'bg-red-600/90 border-red-500 text-white'
              : 'bg-black/80 hover:bg-black border-white/15 text-neutral-100'
          }`}
          title={manualPreview || hovering ? 'Stop preview' : 'Preview video'}
          aria-label={manualPreview || hovering ? 'Stop preview' : 'Preview video'}
        >
          {manualPreview || hovering ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>

        {video.length_min && (
          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 text-[11px] font-mono font-semibold text-white inline-flex items-center gap-1">
            <Clock size={10} className="text-neutral-300 shrink-0" />
            <span>{video.length_min}</span>
          </span>
        )}
      </div>

      {/* Crisp Typography Below Thumbnail + Save Icon */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3
            className="text-[13px] sm:text-sm font-semibold text-neutral-100 group-hover:text-red-400 line-clamp-2 leading-snug transition-colors"
            title={video.title}
          >
            {video.title}
          </h3>

          <div className="flex items-center gap-2 mt-1 text-[11px] text-neutral-400">
            {video.views > 0 && <span>{formatViewsCompact(video.views)} views</span>}
            {video.views > 0 && video.tags?.[0] && <span>·</span>}
            {video.tags?.[0] && <span className="truncate capitalize">{video.tags[0]}</span>}
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleSave}
          className={`p-1 -mr-1 rounded-sm transition-colors cursor-pointer shrink-0 ${
            isSaved ? 'text-red-500' : 'text-neutral-500 hover:text-white'
          }`}
          title={isSaved ? 'Remove from Saved' : 'Save Video'}
          aria-label={isSaved ? 'Remove from Saved' : 'Save Video'}
        >
          <Bookmark size={15} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>
    </Link>
  );
}
