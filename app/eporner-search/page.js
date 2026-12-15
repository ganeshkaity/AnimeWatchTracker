"use client";

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import EpornerVideoCard from '../components/eporner/EpornerVideoCard';
import EpornerFilterMenu from '../components/eporner/EpornerFilterMenu';
import {
  applyTypeToSearchParams,
  applyVideoFilters,
  fetchEporner,
  getCachedFeed,
  getEpornerTypePref,
  getWatchedVideoIds,
  normalizeEpornerVideo,
  setCachedFeed,
} from '../lib/eporner/epornerStore';

const LAST_SEARCH_QS_KEY = 'gs_eporner_last_search_qs_v1';

function EpornerSearchInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const search = (searchParams.get('search') || '').trim();
  const tag = (searchParams.get('tag') || '').trim();
  const pornstar = (searchParams.get('pornstar') || '').trim();
  const keywords = (searchParams.get('keywords') || '').trim();
  const minParam = (searchParams.get('min') || '').trim();
  const maxParam = (searchParams.get('max') || '').trim();
  const afterParam = (searchParams.get('after') || '').trim();
  const beforeParam = (searchParams.get('before') || '').trim();
  const order = (searchParams.get('order') || 'most-popular').trim();
  const lqParam = searchParams.get('lq');
  const lq = lqParam === '0' ? '0' : '1';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const filters = useMemo(
    () => ({
      min: minParam,
      max: maxParam,
      lq,
      after: afterParam,
      before: beforeParam,
      order,
    }),
    [minParam, maxParam, lq, afterParam, beforeParam, order]
  );

  const [contentType, setContentType] = useState(() => getEpornerTypePref());
  const combinedQuery = [search, tag, pornstar, keywords].filter(Boolean).join(' ').trim() || 'all';
  const cacheKey = `gs_search_v5::${contentType}::${combinedQuery}::${order}::${lq}::${minParam}::${maxParam}::${afterParam}::${beforeParam}::${page}`;

  const [videos, setVideos] = useState(() => getCachedFeed(cacheKey)?.videos || []);
  const [totalCount, setTotalCount] = useState(() => getCachedFeed(cacheKey)?.totalCount || 0);
  const [totalPages, setTotalPages] = useState(() => getCachedFeed(cacheKey)?.totalPages || 1);
  const [loading, setLoading] = useState(() => !getCachedFeed(cacheKey));
  const [error, setError] = useState('');
  const [watchedIds, setWatchedIds] = useState(new Set());
  const scrollRestoredRef = useRef('');

  useEffect(() => {
    setContentType(getEpornerTypePref());
    const onTypeChange = (e) => setContentType(e?.detail || getEpornerTypePref());
    window.addEventListener('gs_eporner_type_changed', onTypeChange);
    return () => window.removeEventListener('gs_eporner_type_changed', onTypeChange);
  }, []);

  useEffect(() => {
    const syncHistory = () => setWatchedIds(getWatchedVideoIds());
    syncHistory();
    window.addEventListener('gs_eporner_history_updated', syncHistory);
    return () => window.removeEventListener('gs_eporner_history_updated', syncHistory);
  }, []);

  // Save current search query string so returning to Explore / search preserves state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const qs = searchParams.toString();
      if (qs) {
        window.sessionStorage.setItem(LAST_SEARCH_QS_KEY, qs);
      }
    } catch {}
  }, [searchParams]);

  useLayoutEffect(() => {
    const cached = getCachedFeed(cacheKey);
    if (cached) {
      setVideos(cached.videos || []);
      setTotalCount(cached.totalCount || 0);
      setTotalPages(cached.totalPages || 1);
      setLoading(false);
    }
  }, [cacheKey]);

  // Restore scroll position once results for this cacheKey are rendered
  useEffect(() => {
    if (loading || videos.length === 0 || scrollRestoredRef.current === cacheKey) return;
    scrollRestoredRef.current = cacheKey;
    try {
      const y = Number(window.sessionStorage.getItem(`gs_scroll_${cacheKey}`) || 0);
      if (y > 0) {
        requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
      }
    } catch {}
  }, [loading, videos.length, cacheKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let rafId = null;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        try {
          window.sessionStorage.setItem(`gs_scroll_${cacheKey}`, String(window.scrollY));
        } catch {}
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [cacheKey]);

  const loadResults = async (force = false) => {
    if (!force) {
      const cached = getCachedFeed(cacheKey);
      if (cached) {
        setVideos(cached.videos || []);
        setTotalCount(cached.totalCount || 0);
        setTotalPages(cached.totalPages || 1);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError('');
    const hasDurationOrDate = Boolean(minParam || maxParam || afterParam || beforeParam);

    try {
      const typed = applyTypeToSearchParams(combinedQuery, contentType);
      const data = await fetchEporner('/video/search/', {
        query: typed.query,
        per_page: hasDurationOrDate ? 48 : 24,
        page,
        thumbsize: 'big',
        order,
        gay: typed.gay,
        lq,
      });
      const rawList = Array.isArray(data?.videos)
        ? data.videos.map(normalizeEpornerVideo).filter(Boolean)
        : [];
      const list = applyVideoFilters(rawList, {
        minMin: minParam,
        maxMin: maxParam,
        after: afterParam,
        before: beforeParam,
        afterYear: null,
        noLowQuality: lq === '0',
      });
      const nextCount = Number(data?.total_count || list.length);
      const nextPages = Math.max(1, Number(data?.total_pages || 1));

      setCachedFeed(cacheKey, { videos: list, totalCount: nextCount, totalPages: nextPages });
      setVideos(list);
      setTotalCount(nextCount);
      setTotalPages(nextPages);
    } catch (err) {
      setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResults(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  const updateParams = (patch = {}) => {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(patch).forEach(([k, v]) => {
      if (v === '' || v === null || v === undefined) {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    });
    if (!Object.prototype.hasOwnProperty.call(patch, 'page')) {
      next.set('page', '1');
    }
    router.push(`/eporner-search?${next.toString()}`);
  };

  const activeTrackers = [
    search ? { key: 'search', label: 'Search', value: search } : null,
    tag ? { key: 'tag', label: 'Tag', value: tag } : null,
    pornstar ? { key: 'pornstar', label: 'Pornstar', value: pornstar } : null,
    keywords ? { key: 'keywords', label: 'Keywords', value: keywords } : null,
    minParam ? { key: 'min', label: 'Min', value: `${minParam}m` } : null,
    maxParam ? { key: 'max', label: 'Max', value: `${maxParam}m` } : null,
    afterParam ? { key: 'after', label: 'After', value: afterParam } : null,
    beforeParam ? { key: 'before', label: 'Before', value: beforeParam } : null,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader initialSearch={search} />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="space-y-3 border-b border-white/10 pb-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
                {search || tag || pornstar || keywords
                  ? [search, tag, pornstar, keywords].filter(Boolean).join(' · ')
                  : lq === '0'
                    ? 'HD Videos'
                    : 'Explore Videos'}
              </h1>
              <p className="text-xs text-neutral-400">
                {loading
                  ? 'Loading results...'
                  : `${totalCount.toLocaleString()} total matches · Page ${page} of ${totalPages}`}
              </p>
            </div>
          </div>

          <EpornerFilterMenu
            filters={filters}
            defaultLq="1"
            onApply={(f) =>
              updateParams({
                min: f.min || null,
                max: f.max || null,
                lq: f.lq === '0' ? '0' : null,
                after: f.after || null,
                before: f.before || null,
                order: f.order,
                page: '1',
              })
            }
            onClear={() =>
              updateParams({
                min: null,
                max: null,
                lq: null,
                after: null,
                before: null,
                order: null,
                page: '1',
              })
            }
          />
        </div>

        {/* Active URL Parameter Trackers */}
        {activeTrackers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeTrackers.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => updateParams({ [t.key]: null })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs text-neutral-200 cursor-pointer"
                title={`Remove ${t.label} filter`}
              >
                <span className="text-neutral-400">{t.label}:</span>
                <span className="font-semibold text-white">{t.value}</span>
                <X size={12} className="text-neutral-400" />
              </button>
            ))}
            <Link
              href="/eporner-search"
              onClick={() => {
                try {
                  window.sessionStorage.removeItem(LAST_SEARCH_QS_KEY);
                } catch {}
              }}
              className="text-xs font-semibold text-red-400 hover:text-red-300 px-2"
            >
              Clear all
            </Link>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-sm bg-[#14161d] border border-red-500/40 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-red-300 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadResults(true)}
              className="px-3.5 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="aspect-video w-full rounded-sm bg-white/10" />
                <div className="h-3.5 w-5/6 rounded-sm bg-white/10" />
                <div className="h-3 w-1/2 rounded-sm bg-white/[0.06]" />
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-neutral-400">No matching videos found.</p>
            <Link
              href="/gs-eporner"
              className="inline-block px-4 py-2 rounded-sm bg-red-600 text-white text-xs font-bold"
            >
              Back to Home
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
            {videos.map((video) => (
              <EpornerVideoCard
                key={video.id}
                video={video}
                isWatched={watchedIds.has(video.id)}
              />
            ))}
          </div>
        )}

        {!loading && videos.length > 0 && (
          <div className="flex items-center justify-center gap-2 pt-6">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => updateParams({ page: page - 1 })}
              className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] disabled:opacity-40 border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="text-xs font-semibold text-neutral-300 px-3">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => updateParams({ page: page + 1 })}
              className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] disabled:opacity-40 border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function EpornerSearchPage() {
  return (
    <EpornerConsentGate>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#0a0b0e] text-white p-6">
            <div className="max-w-[1440px] mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-12">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="space-y-2 animate-pulse">
                  <div className="aspect-video w-full rounded-sm bg-white/10" />
                  <div className="h-3.5 w-3/4 rounded-sm bg-white/10" />
                </div>
              ))}
            </div>
          </div>
        }
      >
        <EpornerSearchInner />
      </Suspense>
    </EpornerConsentGate>
  );
}
