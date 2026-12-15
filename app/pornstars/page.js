"use client";

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, User, AlertCircle, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import {
  fetchEporner,
  getCachedFeed,
  normalizeEpornerVideo,
  setCachedFeed,
} from '../lib/eporner/epornerStore';

function extractThumbUrl(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') return String(val.src || val.url || '').trim();
  return '';
}

function normalizePornstars(raw) {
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
    .map((p) => {
      if (typeof p === 'string') return { name: p, slug: p, thumb: '', videos: 0 };
      const name = String(p?.name || p?.title || p?.star || p?.pornstar || '').trim();
      const slug = String(p?.slug || p?.id || name).trim();
      const thumb =
        extractThumbUrl(p?.thumb) ||
        extractThumbUrl(p?.default_thumb) ||
        extractThumbUrl(p?.photo) ||
        extractThumbUrl(p?.picture) ||
        extractThumbUrl(p?.pic) ||
        extractThumbUrl(p?.image) ||
        extractThumbUrl(p?.avatar) ||
        extractThumbUrl(p?.img);
      const videos = Number(p?.videos || p?.total_videos || p?.count || 0);
      return name ? { name, slug, thumb, videos } : null;
    })
    .filter(Boolean);
}

function PornstarsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const qParam = (searchParams.get('q') || '').trim();

  const cacheKey = `gs_eporner_pornstars_v2::${page}`;

  const [stars, setStars] = useState(() => getCachedFeed(cacheKey) || []);
  const [thumbMap, setThumbMap] = useState({});
  const [failedImages, setFailedImages] = useState({});
  const [filterText, setFilterText] = useState(qParam);
  const [loading, setLoading] = useState(() => !getCachedFeed(cacheKey));
  const [error, setError] = useState('');
  const hydratedThumbsRef = useRef(new Set());

  useEffect(() => {
    setFilterText(qParam);
  }, [qParam]);

  useLayoutEffect(() => {
    const cached = getCachedFeed(cacheKey);
    if (Array.isArray(cached) && cached.length > 0) {
      setStars(cached);
      setLoading(false);
    }
  }, [cacheKey]);

  const loadStars = async (force = false) => {
    if (!force) {
      const cached = getCachedFeed(cacheKey);
      if (Array.isArray(cached) && cached.length > 0) {
        setStars(cached);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const raw = await fetchEporner('/pornstars/', { page });
      const list = normalizePornstars(raw);
      if (list.length > 0) {
        setCachedFeed(cacheKey, list);
      }
      setStars(list);
    } catch (err) {
      setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStars(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return stars;
    return stars.filter((s) => s.name.toLowerCase().includes(q));
  }, [stars, filterText]);

  // If /pornstars/ endpoint omits images, gently resolve up to 8 missing thumbnails sequentially (450ms spacing) to avoid 503 rate limits
  useEffect(() => {
    if (loading || filtered.length === 0) return undefined;
    let active = true;

    const toHydrate = [];
    for (const s of filtered.slice(0, 24)) {
      if (s.thumb || thumbMap[s.name] || hydratedThumbsRef.current.has(s.name)) continue;
      const cachedThumb = getCachedFeed(`gs_star_thumb_v1::${s.name}`);
      if (cachedThumb) {
        hydratedThumbsRef.current.add(s.name);
        setThumbMap((prev) => ({ ...prev, [s.name]: cachedThumb }));
        continue;
      }
      toHydrate.push(s);
      if (toHydrate.length >= 8) break;
    }

    if (toHydrate.length === 0) return undefined;

    (async () => {
      for (const star of toHydrate) {
        if (!active) break;
        hydratedThumbsRef.current.add(star.name);
        try {
          const res = await fetchEporner('/video/search/', {
            query: star.name,
            per_page: 1,
            page: 1,
            thumbsize: 'big',
            order: 'most-popular',
            gay: 0,
            lq: 0,
          });
          const firstVid = Array.isArray(res?.videos)
            ? normalizeEpornerVideo(res.videos[0])
            : null;
          if (active && firstVid?.thumb) {
            setCachedFeed(`gs_star_thumb_v1::${star.name}`, firstVid.thumb);
            setThumbMap((prev) => ({ ...prev, [star.name]: firstVid.thumb }));
          }
        } catch (err) {
          // Stop immediately if rate limited (503/429) so no repeated failing requests fire
          if (String(err?.message || '').includes('503') || String(err?.message || '').includes('rate limit')) {
            break;
          }
        }
        await new Promise((r) => setTimeout(r, 450));
      }
    })();

    return () => {
      active = false;
    };
  }, [loading, filtered, thumbMap]);

  const goToPage = (nextPage) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(Math.max(1, nextPage)));
    router.push(`/pornstars?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Pornstars</h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {loading ? 'Loading performers...' : `${filtered.length} performers shown · Page ${page}`}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
            />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter performers..."
              className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-[#14161d] border border-white/15 focus:border-red-500 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-sm bg-[#14161d] border border-red-500/40 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-red-300 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadStars(true)}
              className="px-3.5 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="aspect-[3/4] w-full rounded-sm bg-white/10" />
                <div className="h-3.5 w-3/4 rounded-sm bg-white/10" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-neutral-400 py-12 text-center">No performers found.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-6">
            {filtered.map((star) => {
              const imgSrc = !failedImages[star.name] ? (star.thumb || thumbMap[star.name] || '') : '';
              return (
                <Link
                  key={star.slug}
                  href={`/eporner-search?pornstar=${encodeURIComponent(star.name)}&page=1`}
                  className="group flex flex-col cursor-pointer select-none"
                >
                  <div className="relative aspect-[3/4] w-full rounded-sm overflow-hidden bg-[#14161d] mb-2">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={star.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [star.name]: true }))}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#14161d]">
                        <User size={30} className="text-neutral-600" />
                      </div>
                    )}
                    {star.videos > 0 && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 text-[10px] font-semibold text-white">
                        {star.videos.toLocaleString()} videos
                      </span>
                    )}
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-neutral-100 group-hover:text-red-400 truncate transition-colors">
                    {star.name}
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        {!loading && stars.length > 0 && (
          <div className="flex items-center justify-center gap-2 pt-6">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
              className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] disabled:opacity-40 border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="text-xs font-semibold text-neutral-300 px-3">Page {page}</span>
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function PornstarsPage() {
  return (
    <EpornerConsentGate>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#0a0b0e] text-white p-6">
            <div className="max-w-[1440px] mx-auto grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-12">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] rounded-sm bg-white/10 animate-pulse" />
              ))}
            </div>
          </div>
        }
      >
        <PornstarsInner />
      </Suspense>
    </EpornerConsentGate>
  );
}
