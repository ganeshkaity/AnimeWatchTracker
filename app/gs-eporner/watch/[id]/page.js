"use client";

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, Clock, Eye, Star, Calendar, RefreshCw, User, Bookmark, ExternalLink } from 'lucide-react';
import EpornerConsentGate from '../../../components/eporner/EpornerConsentGate';
import AccessRouteGuard from '../../../components/auth/AccessRouteGuard';
import EpornerHeader from '../../../components/eporner/EpornerHeader';
import EpornerVideoCard from '../../../components/eporner/EpornerVideoCard';
import {
  applyTypeToSearchParams,
  applyVideoFilters,
  fetchEporner,
  formatViewsCompact,
  getCachedFeed,
  getEpornerTypePref,
  getWatchedVideoIds,
  normalizeEpornerVideo,
  recordEpornerWatch,
  setCachedFeed,
} from '../../../lib/eporner/epornerStore';
import { getSavedVideoIds, toggleSavedVideo } from '../../../lib/eporner/epornerDbSync';

function EpornerWatchInner() {
  const params = useParams();
  const videoId = decodeURIComponent(String(params?.id || '')).trim();

  const [video, setVideo] = useState(null);
  const [related, setRelated] = useState([]);
  const [watchedIds, setWatchedIds] = useState(new Set());
  const [isSaved, setIsSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!videoId) return undefined;
    const syncSaved = () => setIsSaved(getSavedVideoIds().has(videoId));
    syncSaved();
    window.addEventListener('gs_eporner_saved_updated', syncSaved);
    return () => window.removeEventListener('gs_eporner_saved_updated', syncSaved);
  }, [videoId]);

  const loadVideo = async (force = false) => {
    if (!videoId) return;
    const cacheKey = `gs_watch_v3::${videoId}`;

    if (!force) {
      const cached = getCachedFeed(cacheKey);
      if (cached?.video) {
        setVideo(cached.video);
        setRelated(cached.related || []);
        recordEpornerWatch(cached.video);
        setWatchedIds(getWatchedVideoIds());
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const raw = await fetchEporner('/video/id/', {
        id: videoId,
        thumbsize: 'big',
      });
      const normalized = normalizeEpornerVideo(raw);
      if (!normalized) {
        throw new Error('Video details not found.');
      }

      setVideo(normalized);
      recordEpornerWatch(normalized);
      setWatchedIds(getWatchedVideoIds());

      const relQuery = normalized.pornstars?.[0] || normalized.tags?.[0] || normalized.keywords?.[0] || 'all';
      const mainIsLq = Boolean(normalized.isLowQuality);
      const typedRel = applyTypeToSearchParams(relQuery, getEpornerTypePref());

      const relData = await fetchEporner('/video/search/', {
        query: typedRel.query,
        per_page: 24,
        page: 1,
        thumbsize: 'big',
        order: mainIsLq ? 'most-popular' : 'latest',
        gay: typedRel.gay,
        lq: mainIsLq ? 1 : 0,
      }).catch(() => null);

      const rawRelated = Array.isArray(relData?.videos)
        ? relData.videos
            .map(normalizeEpornerVideo)
            .filter((v) => v && v.id !== normalized.id)
        : [];

      let relList = rawRelated;
      if (!mainIsLq) {
        const freshHd = applyVideoFilters(
          rawRelated.filter((v) => !v.isLowQuality),
          { afterYear: 2018 }
        );
        relList =
          freshHd.length >= 4
            ? freshHd.slice(0, 12)
            : applyVideoFilters(
                rawRelated.filter((v) => !v.isLowQuality),
                { afterYear: 2002 }
              ).slice(0, 12);
      } else {
        relList = rawRelated.slice(0, 12);
      }

      setCachedFeed(cacheKey, { video: normalized, related: relList });
      setRelated(relList);
    } catch (err) {
      setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  const embedSrc = videoId ? `https://www.eporner.com/embed/${encodeURIComponent(videoId)}/` : '';

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-5 space-y-8">
        {error && (
          <div className="p-4 rounded-sm bg-[#14161d] border border-red-500/40 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-red-300 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadVideo(true)}
              className="px-3.5 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* Official Eporner Embed Video Player (Mobile-friendly attributes, no no-referrer blocking) */}
        <section className="space-y-4">
          <div className="relative aspect-video w-full bg-black border border-white/10 rounded-sm overflow-hidden">
            {embedSrc ? (
              <iframe
                src={embedSrc}
                width="640"
                height="360"
                frameBorder="0"
                scrolling="no"
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                title={video?.title || `Video ${videoId}`}
                className="w-full h-full block relative z-10"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-sm text-neutral-400">
                Invalid video ID
              </div>
            )}
          </div>

          {/* Flat Metadata Section (No Container Box, No Pills) */}
          <div className="border-b border-white/10 pb-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <h1 className="text-lg sm:text-2xl font-bold text-white leading-snug">
                {loading && !video ? 'Loading video details...' : video?.title || `Video ${videoId}`}
              </h1>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {video && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSaved((prev) => !prev);
                      void toggleSavedVideo(video);
                    }}
                    className={`px-3 py-1.5 rounded-sm border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-[#14161d] hover:bg-[#1e212b] border-white/15 text-neutral-200'
                    }`}
                  >
                    <Bookmark size={13} fill={isSaved ? 'currentColor' : 'none'} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                )}

                {embedSrc && (
                  <a
                    href={video?.url || embedSrc}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 transition-colors"
                    title="Open player directly if mobile browser blocks inline embed"
                  >
                    <ExternalLink size={13} />
                    <span>Direct Player</span>
                  </a>
                )}
              </div>
            </div>

            {video && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-400">
                {video.views > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <Eye size={13} className="text-neutral-300" />
                    {formatViewsCompact(video.views)} views
                  </span>
                )}
                {video.rate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Star size={13} className="text-amber-400 fill-amber-400" />
                    {video.rate}
                  </span>
                )}
                {video.length_min && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={13} className="text-neutral-300" />
                    {video.length_min}
                  </span>
                )}
                {video.added && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-neutral-300" />
                    {video.added}
                  </span>
                )}
                <span className="text-emerald-400 font-semibold">Saved to Watch History</span>
              </div>
            )}

            {/* Performers (Pornstars) */}
            {video && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1 inline-flex items-center gap-1">
                  <User size={12} /> Performers:
                </span>
                {video.pornstars?.length > 0 ? (
                  video.pornstars.map((star) => (
                    <Link
                      key={star}
                      href={`/eporner-search?pornstar=${encodeURIComponent(star)}&page=1`}
                      className="px-2.5 py-1 rounded-sm bg-[#14161d] hover:bg-red-600/20 border border-white/15 hover:border-red-500/40 text-xs font-semibold text-neutral-100 hover:text-white transition-colors"
                    >
                      {star}
                    </Link>
                  ))
                ) : (
                  <Link
                    href="/pornstars"
                    className="text-xs text-neutral-400 hover:text-red-400 transition-colors"
                  >
                    Not listed · Browse Pornstars →
                  </Link>
                )}
              </div>
            )}

            {/* Clickable Tags / Keywords Trackers */}
            {video?.tags?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                  Tags:
                </span>
                {video.tags.slice(0, 18).map((tag) => (
                  <Link
                    key={tag}
                    href={`/eporner-search?tag=${encodeURIComponent(tag)}&page=1`}
                    className="px-2.5 py-1 rounded-sm bg-[#14161d] hover:bg-[#1f222d] border border-white/10 text-xs text-neutral-300 hover:text-white transition-colors"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}

            {video?.keywords?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                  Keywords:
                </span>
                {video.keywords.slice(0, 12).map((kw) => (
                  <Link
                    key={`kw-${kw}`}
                    href={`/eporner-search?keywords=${encodeURIComponent(kw)}&page=1`}
                    className="px-2 py-0.5 rounded-sm bg-[#111319] hover:bg-[#1f222d] border border-white/10 text-[11px] text-neutral-400 hover:text-white transition-colors"
                  >
                    {kw}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Related Videos */}
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white border-b border-white/10 pb-2.5">
            Related Videos
          </h2>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-2 animate-pulse">
                  <div className="aspect-video w-full rounded-sm bg-white/10" />
                  <div className="h-3.5 w-4/5 rounded-sm bg-white/10" />
                </div>
              ))}
            </div>
          ) : related.length === 0 ? (
            <p className="text-xs text-neutral-500">No related videos found.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
              {related.map((item) => (
                <EpornerVideoCard
                  key={`rel-${item.id}`}
                  video={item}
                  isWatched={watchedIds.has(item.id)}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function EpornerWatchPage() {
  return (
    <AccessRouteGuard require="watch" actionLabel="watch videos">
      <EpornerConsentGate>
        <EpornerWatchInner />
      </EpornerConsentGate>
    </AccessRouteGuard>
  );
}
