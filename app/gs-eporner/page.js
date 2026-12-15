"use client";

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, AlertCircle, RefreshCw, Grid, Users, History, Bookmark } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import EpornerVideoCard from '../components/eporner/EpornerVideoCard';
import EpornerCarouselSection from '../components/eporner/EpornerCarouselSection';
import EpornerFilterMenu from '../components/eporner/EpornerFilterMenu';
import {
  applyTypeToSearchParams,
  applyVideoFilters,
  fetchEporner,
  fetchMostPopular32,
  getCachedFeed,
  getEpornerTypePref,
  getMixedDiscoveryParams,
  getPersistedHomeState,
  getSessionBootSeed,
  getTasteProfileQueries,
  getWatchedVideoIds,
  normalizeEpornerVideo,
  savePersistedHomeState,
  setCachedFeed,
} from '../lib/eporner/epornerStore';

const FALLBACK_POPULAR_CATEGORIES = [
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
];

function VideoGridSkeleton({ count = 12 }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2 animate-pulse">
          <div className="aspect-video w-full rounded-sm bg-white/10" />
          <div className="h-3.5 w-5/6 rounded-sm bg-white/10" />
          <div className="h-3 w-1/2 rounded-sm bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

function normalizeCategories(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.categories)
      ? raw.categories
      : [];
  const mapped = arr
    .map((c) => {
      if (typeof c === 'string') return { name: c, slug: c.toLowerCase().replace(/\s+/g, '-') };
      const name = String(c?.name || c?.title || c?.slug || '').trim();
      const slug = String(c?.slug || c?.id || name.toLowerCase().replace(/\s+/g, '-')).trim();
      return name ? { name, slug, count: Number(c?.total_videos || c?.count || 0) } : null;
    })
    .filter(Boolean);
  return mapped.length > 0 ? mapped : FALLBACK_POPULAR_CATEGORIES;
}

function EpornerHomeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentPage = Math.max(1, Number(searchParams.get('page')) || 1);
  const minParam = (searchParams.get('min') || '').trim();
  const maxParam = (searchParams.get('max') || '').trim();
  const afterParam = (searchParams.get('after') || '').trim();
  const beforeParam = (searchParams.get('before') || '').trim();
  const orderParam = (searchParams.get('order') || '').trim();
  const lqParamRaw = searchParams.get('lq');

  const hasActiveFilters = Boolean(
    minParam || maxParam || afterParam || beforeParam || orderParam || lqParamRaw !== null
  );

  const lqEffective = hasActiveFilters ? (lqParamRaw === '0' ? '0' : '1') : '0';

  const filters = useMemo(
    () => ({
      min: minParam,
      max: maxParam,
      lq: lqParamRaw === '0' ? '0' : '1',
      after: afterParam,
      before: beforeParam,
      order: orderParam || 'most-popular',
    }),
    [minParam, maxParam, lqParamRaw, afterParam, beforeParam, orderParam]
  );

  const [watchedIds, setWatchedIds] = useState(() =>
    typeof window !== 'undefined' ? getWatchedVideoIds() : new Set()
  );
  const [contentType, setContentType] = useState(() =>
    typeof window !== 'undefined' ? getEpornerTypePref() : 'straight'
  );
  const [tasteInfo] = useState(() =>
    typeof window !== 'undefined'
      ? getTasteProfileQueries()
      : { personalized: false, terms: ['indian', 'homemade', 'asian'] }
  );
  const recTerm = tasteInfo.terms[0] || 'indian';

  const homeSectionsCacheKey = `gs_home_sections_v5::${contentType}::${recTerm}`;
  const bestVideosCacheKey = `gs_home_best_v6::${contentType}::p=${currentPage}&min=${minParam}&max=${maxParam}&lq=${lqEffective}&after=${afterParam}&before=${beforeParam}&order=${orderParam || 'default'}`;

  const initialSectionsCache = getCachedFeed(homeSectionsCacheKey);
  const initialBestCache = getCachedFeed(bestVideosCacheKey);

  const [categories, setCategories] = useState(
    () => getCachedFeed('gs_eporner_categories_v1')?.slice(0, 15) || FALLBACK_POPULAR_CATEGORIES
  );

  const [recommended, setRecommended] = useState(() => initialSectionsCache?.recommended || []);
  const [mostPopular, setMostPopular] = useState(() => initialSectionsCache?.mostPopular || []);
  const [bestIndian, setBestIndian] = useState(() => initialSectionsCache?.bestIndian || []);
  const [bestHd, setBestHd] = useState(() => initialSectionsCache?.bestHd || []);
  const [bestHomemade, setBestHomemade] = useState(() => initialSectionsCache?.bestHomemade || []);
  const [bestVideos, setBestVideos] = useState(() => initialBestCache || []);

  const [loadingSections, setLoadingSections] = useState(() => !initialSectionsCache);
  const [loadingBestVideos, setLoadingBestVideos] = useState(() => !initialBestCache);
  const [error, setError] = useState('');

  const scrollRestoredRef = useRef(false);

  useEffect(() => {
    setContentType(getEpornerTypePref());
    const onTypeChange = (e) => setContentType(e?.detail || getEpornerTypePref());
    window.addEventListener('gs_eporner_type_changed', onTypeChange);
    return () => window.removeEventListener('gs_eporner_type_changed', onTypeChange);
  }, []);

  useEffect(() => {
    const syncWatched = () => {
      setWatchedIds(getWatchedVideoIds());
    };
    syncWatched();
    window.addEventListener('gs_eporner_history_updated', syncWatched);
    return () => window.removeEventListener('gs_eporner_history_updated', syncWatched);
  }, []);

  // Restore scroll position when returning from another page via SPA navigation
  useLayoutEffect(() => {
    const savedUi = getPersistedHomeState();
    if (!scrollRestoredRef.current && typeof savedUi?.scrollY === 'number' && savedUi.scrollY > 0) {
      scrollRestoredRef.current = true;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedUi.scrollY, behavior: 'auto' });
      });
    }
  }, []);

  // Persist scroll position across page navigation
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let rafId = null;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        savePersistedHomeState({ scrollY: window.scrollY });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Load Categories (cached)
  useEffect(() => {
    const cachedCats = getCachedFeed('gs_eporner_categories_v1');
    if (Array.isArray(cachedCats) && cachedCats.length > 0) {
      setCategories(cachedCats.slice(0, 15));
      return;
    }

    fetchEporner('/categories/', {})
      .then((raw) => {
        const list = normalizeCategories(raw);
        setCachedFeed('gs_eporner_categories_v1', list);
        setCategories(list.slice(0, 15));
      })
      .catch(() => {
        setCategories(FALLBACK_POPULAR_CATEGORIES);
      });
  }, []);

  const loadCuratedSections = async (force = false) => {
    if (hasActiveFilters) return;
    if (!force) {
      const cached = getCachedFeed(homeSectionsCacheKey);
      if (cached) {
        setRecommended(cached.recommended || []);
        setMostPopular(cached.mostPopular || []);
        setBestIndian(cached.bestIndian || []);
        setBestHd(cached.bestHd || []);
        setBestHomemade(cached.bestHomemade || []);
        setLoadingSections(false);
        return;
      }
    }

    setLoadingSections(true);
    setError('');
    const recQuery = recTerm;
    const bootSeed = getSessionBootSeed();
    const recPage = (bootSeed % 3) + 1;
    const indPage = ((bootSeed + 1) % 3) + 1;
    const hdPage = ((bootSeed + 2) % 4) + 1;
    const homePage = ((bootSeed + 1) % 3) + 1;
    const sectionOrderPool = ['top-rated', 'top-weekly', 'top-monthly', 'most-popular'];
    const recOrder = sectionOrderPool[bootSeed % sectionOrderPool.length];
    const hdOrder = sectionOrderPool[(bootSeed + 1) % sectionOrderPool.length];

    const recParams = applyTypeToSearchParams(recQuery, contentType);
    const indParams = applyTypeToSearchParams('indian', contentType);
    const hdParams = applyTypeToSearchParams('all', contentType);
    const homeParams = applyTypeToSearchParams('homemade', contentType);

    try {
      const [recRes, popRes, indRes, hdRes, homeRes] = await Promise.allSettled([
        fetchEporner('/video/search/', {
          query: recParams.query,
          per_page: 24,
          page: recPage,
          thumbsize: 'big',
          order: recOrder,
          gay: recParams.gay,
          lq: 0,
        }),
        contentType === 'straight'
          ? fetchMostPopular32()
          : fetchEporner('/video/search/', {
              query: hdParams.query,
              per_page: 32,
              page: (bootSeed % 2) + 1,
              thumbsize: 'big',
              order: 'most-popular',
              gay: hdParams.gay,
              lq: 0,
            }),
        fetchEporner('/video/search/', {
          query: indParams.query,
          per_page: 24,
          page: indPage,
          thumbsize: 'big',
          order: 'top-rated',
          gay: indParams.gay,
          lq: 0,
        }),
        fetchEporner('/video/search/', {
          query: hdParams.query,
          per_page: 24,
          page: hdPage,
          thumbsize: 'big',
          order: hdOrder,
          gay: hdParams.gay,
          lq: 0,
        }),
        fetchEporner('/video/search/', {
          query: homeParams.query,
          per_page: 24,
          page: homePage,
          thumbsize: 'big',
          order: 'top-rated',
          gay: homeParams.gay,
          lq: 0,
        }),
      ]);

      const extractClean = (res) => {
        if (res.status !== 'fulfilled') return [];
        const rawList = Array.isArray(res.value)
          ? res.value
          : Array.isArray(res.value?.videos)
            ? res.value.videos.map(normalizeEpornerVideo).filter(Boolean)
            : [];
        return applyVideoFilters(rawList, { afterYear: 2002, noLowQuality: true });
      };

      const recVideos = extractClean(recRes);
      const popVideos = extractClean(popRes).slice(0, 32);
      const indVideos = extractClean(indRes);
      const hdVideos = extractClean(hdRes);
      const homeVideos = extractClean(homeRes);

      if (
        recRes.status === 'rejected' &&
        popRes.status === 'rejected' &&
        indRes.status === 'rejected' &&
        hdRes.status === 'rejected' &&
        homeRes.status === 'rejected'
      ) {
        throw new Error('Connect VPN in India region');
      }

      const bundle = {
        recommended: recVideos,
        mostPopular: popVideos,
        bestIndian: indVideos,
        bestHd: hdVideos,
        bestHomemade: homeVideos,
      };
      setCachedFeed(homeSectionsCacheKey, bundle);

      setRecommended(recVideos);
      setMostPopular(popVideos);
      setBestIndian(indVideos);
      setBestHd(hdVideos);
      setBestHomemade(homeVideos);
    } catch (err) {
      setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoadingSections(false);
    }
  };

  const loadBestVideos = async (force = false) => {
    if (!force) {
      const cached = getCachedFeed(bestVideosCacheKey);
      if (cached) {
        setBestVideos(cached);
        setLoadingBestVideos(false);
        return;
      }
    }

    setLoadingBestVideos(true);
    try {
      const mixed = getMixedDiscoveryParams(currentPage);
      const hasDurationOrDate = Boolean(minParam || maxParam || afterParam || beforeParam);
      const typedBest = applyTypeToSearchParams(hasActiveFilters ? 'all' : mixed.query, contentType);
      const data = await fetchEporner('/video/search/', {
        query: typedBest.query,
        per_page: hasDurationOrDate ? 48 : 20,
        page: hasActiveFilters ? currentPage : mixed.page,
        thumbsize: 'big',
        order: orderParam || mixed.order,
        gay: typedBest.gay,
        lq: lqEffective,
      });

      const normalized = Array.isArray(data?.videos)
        ? data.videos.map(normalizeEpornerVideo).filter(Boolean)
        : [];
      const filtered = applyVideoFilters(normalized, {
        minMin: minParam,
        maxMin: maxParam,
        after: afterParam,
        before: beforeParam,
        afterYear: hasActiveFilters ? null : 2002,
        noLowQuality: hasActiveFilters ? lqEffective === '0' : true,
      }).slice(0, 24);

      setCachedFeed(bestVideosCacheKey, filtered);
      setBestVideos(filtered);
    } catch (err) {
      if (!error) setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoadingBestVideos(false);
    }
  };

  useEffect(() => {
    loadCuratedSections(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSectionsCacheKey, hasActiveFilters]);

  useEffect(() => {
    loadBestVideos(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestVideosCacheKey]);

  const updateUrlParams = (patch = {}) => {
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
    const qs = next.toString();
    router.push(qs ? `/gs-eporner?${qs}` : '/gs-eporner');
  };

  const handleApplyFilters = (nextFilters) => {
    updateUrlParams({
      min: nextFilters.min || null,
      max: nextFilters.max || null,
      lq: nextFilters.lq === '0' ? '0' : null,
      after: nextFilters.after || null,
      before: nextFilters.before || null,
      order: nextFilters.order || null,
      page: '1',
    });
  };

  const handleClearFilters = () => {
    router.push('/gs-eporner');
  };

  const goToPage = (nextPage) => {
    const safePage = Math.max(1, nextPage);
    updateUrlParams({ page: String(safePage) });
    if (typeof window !== 'undefined') {
      const el = document.getElementById('eporner-best-videos');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-5 space-y-8 sm:space-y-10">
        {/* Category Strip (~15 Popular Categories) + All Categories Link + Filter Toggle */}
        <div className="space-y-3 border-b border-white/10 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
              {categories.slice(0, 15).map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/eporner-search?tag=${encodeURIComponent(cat.slug)}&page=1`}
                  className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1f222d] border border-white/10 text-xs font-semibold text-neutral-300 hover:text-white capitalize whitespace-nowrap shrink-0 transition-colors"
                >
                  {cat.name}
                </Link>
              ))}
              <Link
                href="/eporner-category"
                className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-red-600/20 border border-red-500/40 text-xs font-bold text-red-400 hover:text-white whitespace-nowrap shrink-0 transition-colors"
              >
                All Categories →
              </Link>
            </div>
          </div>

          <div>
            <EpornerFilterMenu
              filters={filters}
              onApply={handleApplyFilters}
              onClear={handleClearFilters}
              inlineActions={
                <>
                  <Link
                    href="/eporner-category"
                    className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Grid size={13} className="text-red-400 shrink-0" />
                    <span>Categories</span>
                  </Link>
                  <Link
                    href="/pornstars"
                    className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Users size={13} className="text-red-400 shrink-0" />
                    <span>Pornstars</span>
                  </Link>
                  <Link
                    href="/history"
                    className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <History size={13} className="text-red-400 shrink-0" />
                    <span>History</span>
                  </Link>
                  <Link
                    href="/saved"
                    className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Bookmark size={13} className="text-red-400 shrink-0" />
                    <span>Saved Videos</span>
                  </Link>
                </>
              }
              rightNote={
                hasActiveFilters ? (
                  <span className="text-xs text-neutral-400 shrink-0">
                    Showing filtered <strong className="text-white">Best Videos</strong> only
                  </span>
                ) : null
              }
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
              onClick={() => {
                loadCuratedSections(true);
                loadBestVideos(true);
              }}
              className="px-3.5 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* Curated Horizontal Scrollable Sections (hidden when filters are active) */}
        {!hasActiveFilters && (
          <>
            <EpornerCarouselSection
              title="Recommended For You"
              subtitle={
                tasteInfo.personalized
                  ? ``
                  : ''
              }
              seeAllHref={`/eporner-search?keywords=${encodeURIComponent(tasteInfo.terms[0] || 'indian')}&order=top-rated&page=1`}
              videos={recommended}
              loading={loadingSections}
              watchedIds={watchedIds}
            />

            <EpornerCarouselSection
              title="Most Popular"
              subtitle=""
              seeAllHref="/eporner-search?order=most-popular&page=1"
              videos={mostPopular}
              loading={loadingSections}
              watchedIds={watchedIds}
            />

            <EpornerCarouselSection
              title="Best Indian Porn"
              seeAllHref="/eporner-search?search=indian&order=top-rated&page=1"
              videos={bestIndian}
              loading={loadingSections}
              watchedIds={watchedIds}
            />

            <EpornerCarouselSection
              title="Best HD Porn"
              seeAllHref="/eporner-search?order=top-rated&page=1"
              videos={bestHd}
              loading={loadingSections}
              watchedIds={watchedIds}
            />

            <EpornerCarouselSection
              title="Best Homemade"
              seeAllHref="/eporner-search?search=homemade&order=top-rated&page=1"
              videos={bestHomemade}
              loading={loadingSections}
              watchedIds={watchedIds}
            />
          </>
        )}

        {/* Best Videos (Always shown; only section shown when filters are active) */}
        <section id="eporner-best-videos" className="space-y-4 scroll-mt-20">
          <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-2.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">Best Videos</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                {hasActiveFilters
                  ? `Filtered results · Page ${currentPage}`
                  : `Page ${currentPage}`}
              </p>
            </div>
            <Link
              href="/eporner-search?order=most-popular&page=1"
              className="text-xs font-semibold text-neutral-300 hover:text-red-400 transition-colors shrink-0"
            >
              Explore all →
            </Link>
          </div>

          {loadingBestVideos ? (
            <VideoGridSkeleton count={12} />
          ) : bestVideos.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm text-neutral-400">No videos matched your current filters.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-4 py-2 rounded-sm bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
              {bestVideos.map((video) => (
                <EpornerVideoCard
                  key={`best-${currentPage}-${video.id}`}
                  video={video}
                  isWatched={watchedIds.has(video.id)}
                />
              ))}
            </div>
          )}

          {/* Rectangular Pagination */}
          {!loadingBestVideos && bestVideos.length > 0 && (
            <div className="flex items-center justify-center gap-2 pt-6">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] disabled:opacity-40 border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft size={14} /> Previous
              </button>

              {[Math.max(1, currentPage - 1), currentPage, currentPage + 1, currentPage + 2]
                .filter((p, idx, arr) => arr.indexOf(p) === idx)
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => goToPage(p)}
                    className={`w-9 h-9 rounded-sm border text-xs font-bold transition-colors cursor-pointer ${
                      p === currentPage
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-[#14161d] hover:bg-[#1e212b] border-white/10 text-neutral-300 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                className="px-3.5 py-2 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/10 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function EpornerHomePage() {
  return (
    <EpornerConsentGate>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#0a0b0e] text-white p-6">
            <div className="max-w-[1440px] mx-auto pt-12">
              <VideoGridSkeleton count={12} />
            </div>
          </div>
        }
      >
        <EpornerHomeInner />
      </Suspense>
    </EpornerConsentGate>
  );
}
