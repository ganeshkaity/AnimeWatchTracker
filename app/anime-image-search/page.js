"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Image as ImageIcon,
  Upload,
  Search,
  ExternalLink,
  RefreshCw,
  Play,
  AlertCircle,
  Bookmark,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import {
  getLocalAnimes,
  getLocalWatchlist,
  getUserId,
  upsertLocalWatchlist,
} from '../utils/localStore';
import { checkDuplicateMedia } from '../utils/duplicateDetector';

const AddWatchlistModal = dynamic(() => import('../components/AddWatchlistModal'), {
  ssr: false,
});

function formatTimestamp(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function findLibraryMatch(anilistInfo = {}, fallbackTitle = '') {
  if (typeof window === 'undefined') return null;

  const anilistId = anilistInfo?.id ? String(anilistInfo.id) : '';
  if (anilistId) {
    const localAnimes = getLocalAnimes() || [];
    const animeById = localAnimes.find(
      (a) => a && (String(a.anilistId || '') === anilistId || String(a.id || '') === anilistId)
    );
    if (animeById) {
      return { type: 'Anime', title: animeById.title || animeById.name || fallbackTitle };
    }

    const localWatchlist = getLocalWatchlist() || [];
    const watchById = localWatchlist.find(
      (w) => w && String(w.anilistId || '') === anilistId
    );
    if (watchById) {
      return { type: 'Watchlist', title: watchById.title || watchById.name || fallbackTitle };
    }
  }

  const candidates = [
    anilistInfo?.title?.english,
    anilistInfo?.title?.romaji,
    anilistInfo?.title?.native,
    ...(Array.isArray(anilistInfo?.synonyms) ? anilistInfo.synonyms : []),
    fallbackTitle,
  ].filter((t) => typeof t === 'string' && t.trim().length > 0);

  for (const candidate of candidates) {
    const res = checkDuplicateMedia({ title: candidate, targetType: 'anime' });
    if (res?.isDuplicate && res.match) {
      return res.match;
    }
  }

  return null;
}

function AnimeImageSearchInner() {
  const router = useRouter();
  const { currentUser } = useAuth();
  const searchParams = useSearchParams();
  const initialUrlParam = (searchParams.get('url') || '').trim();
  const fileInputRef = useRef(null);
  const bootUrlRanRef = useRef('');

  const [imageUrl, setImageUrl] = useState(initialUrlParam);
  const [previewSrc, setPreviewSrc] = useState(initialUrlParam);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeVideoIdx, setActiveVideoIdx] = useState(null);
  const [watchlistModalState, setWatchlistModalState] = useState({
    open: false,
    initialSearch: '',
  });
  const [libraryRevision, setLibraryRevision] = useState(0);

  useEffect(() => {
    return () => {
      if (previewSrc && previewSrc.startsWith('blob:')) {
        URL.revokeObjectURL(previewSrc);
      }
    };
  }, [previewSrc]);

  const runUrlSearch = useCallback(async (targetUrl, syncQueryParam = true) => {
    const clean = (targetUrl || '').trim();
    if (!/^https?:\/\/.+/i.test(clean)) {
      setError('Enter a valid http:// or https:// image URL, or upload an image file.');
      return;
    }

    if (syncQueryParam) {
      router.replace(`/anime-image-search?url=${encodeURIComponent(clean)}`);
    }

    setLoading(true);
    setError('');
    setResults([]);
    setActiveVideoIdx(null);
    setPreviewSrc(clean);

    try {
      const res = await fetch(
        `https://api.trace.moe/search?anilistInfo&url=${encodeURIComponent(clean)}`
      );
      const data = await res.json();
      if (!res.ok || data?.error) {
        throw new Error(data?.error || 'trace.moe could not process this image URL.');
      }
      const list = Array.isArray(data?.result) ? data.result.slice(0, 10) : [];
      setResults(list);
      if (list.length === 0) {
        setError('No matching anime scene found for this image.');
      }
    } catch (err) {
      setError(err?.message || 'Failed to search image with trace.moe.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (
      initialUrlParam &&
      /^https?:\/\/.+/i.test(initialUrlParam) &&
      bootUrlRanRef.current !== initialUrlParam
    ) {
      bootUrlRanRef.current = initialUrlParam;
      setImageUrl(initialUrlParam);
      void runUrlSearch(initialUrlParam, false);
    }
  }, [initialUrlParam, runUrlSearch]);

  const handleUrlSubmit = (e) => {
    e.preventDefault();
    bootUrlRanRef.current = imageUrl.trim();
    void runUrlSearch(imageUrl, true);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setPreviewSrc((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return objectUrl;
    });
    setImageUrl('');
    bootUrlRanRef.current = '';
    router.replace('/anime-image-search');
    setLoading(true);
    setError('');
    setResults([]);
    setActiveVideoIdx(null);

    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('https://api.trace.moe/search?anilistInfo', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        throw new Error(data?.error || 'trace.moe could not match this uploaded image.');
      }
      const list = Array.isArray(data?.result) ? data.result.slice(0, 10) : [];
      setResults(list);
      if (list.length === 0) {
        setError('No matching anime scene found for this image.');
      }
    } catch (err) {
      setError(err?.message || 'Failed to upload and search image.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const trimmedUrl = imageUrl.trim();
  const isHttpUrl = /^https?:\/\/.+/i.test(trimmedUrl);
  const traceExternalUrl = isHttpUrl
    ? `https://trace.moe/?url=${encodeURIComponent(trimmedUrl)}`
    : 'https://trace.moe/';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#07090f] text-white pb-16">
      {/* Sticky Flat Header */}
      <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#07090f]/90 backdrop-blur-xl">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#12151f] hover:bg-[#191e2c] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white transition-colors shrink-0"
            >
              <ArrowLeft size={14} />
              <span>Dashboard</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon size={16} className="text-[#a855f7] shrink-0" />
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                Search Anime by Image
              </h1>
            </div>
          </div>

          <a
            href={traceExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <span>trace.moe</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </header>

      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-7">
        {/* Search Controls */}
        <section className="border-b border-white/10 pb-6 space-y-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-white">
              Identify Anime Scene
            </h2>
            <p className="text-xs text-neutral-400">
              Paste an image URL or upload a screenshot to find the anime name, episode, and exact timestamp via trace.moe.
            </p>
          </div>

          <form onSubmit={handleUrlSubmit} className="w-full flex flex-col sm:flex-row gap-2 pt-1">
            <div className="relative w-full sm:flex-1 min-w-0">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
              />
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://images.plurk.com/32B15UXxymfSMwKGTObY5e.jpg"
                className="w-full pl-9 pr-3 py-2.5 rounded-sm bg-[#0c0f17] border border-white/15 focus:border-[#7c5cff] text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={loading || !trimmedUrl}
                className="px-4 py-2.5 rounded-sm bg-[#7c5cff] hover:bg-[#6b48f5] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? <RefreshCw size={13} className="animate-spin" /> : <Search size={13} />}
                <span>Identify</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="px-4 py-2.5 rounded-sm bg-[#141722] hover:bg-[#1c202e] border border-white/15 text-xs font-semibold text-neutral-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload size={13} />
                <span>Upload Image</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
            <span>Supports anime screenshots, frames, and GIF URLs or local files.</span>
            <a
              href={traceExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-300 hover:text-white inline-flex items-center gap-1 underline underline-offset-2"
            >
              <span>Open on trace.moe</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </section>

        {/* Query Preview */}
        {previewSrc && (
          <section className="w-full min-w-0 flex items-center gap-3.5 border-b border-white/10 pb-5">
            <img
              src={previewSrc}
              alt="Query preview"
              className="w-24 sm:w-36 aspect-video object-cover rounded-sm border border-white/10 bg-black shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-semibold text-white">Query Image</p>
              <p className="text-xs text-neutral-400 truncate break-all">
                {trimmedUrl || 'Uploaded local image'}
              </p>
            </div>
          </section>
        )}

        {/* Error */}
        {error && (
          <div className="py-3 px-4 rounded-sm bg-[#161217] border border-red-500/40 flex items-center gap-2 text-xs sm:text-sm text-red-300">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Results */}
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col sm:flex-row gap-4 py-3 animate-pulse">
                <div className="w-full sm:w-52 aspect-video rounded-sm bg-white/10 shrink-0" />
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="h-4 w-2/3 rounded-sm bg-white/10" />
                  <div className="h-3 w-1/3 rounded-sm bg-white/[0.06]" />
                  <div className="h-3 w-1/4 rounded-sm bg-white/[0.06]" />
                </div>
              </div>
            ))}
          </div>
        ) : results.length > 0 ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-bold text-white">Matches ({results.length})</h3>
            </div>

            <div className="divide-y divide-white/10">
              {results.map((item, idx) => {
                const info = item?.anilist || {};
                const primaryTitle =
                  info?.title?.english ||
                  info?.title?.romaji ||
                  info?.title?.native ||
                  item?.filename ||
                  'Unknown Anime';
                const secondaryTitle =
                  info?.title?.romaji && info.title.romaji !== primaryTitle
                    ? info.title.romaji
                    : info?.title?.native && info.title.native !== primaryTitle
                      ? info.title.native
                      : '';
                const similarityPct = ((Number(item?.similarity) || 0) * 100).toFixed(1);
                const showingVideo = activeVideoIdx === idx && item?.video;
                // Re-evaluated when libraryRevision increments after saving to watchlist
                const libraryMatch = libraryRevision >= 0 ? findLibraryMatch(info, primaryTitle) : null;

                return (
                  <div
                    key={`${item?.filename || 'match'}-${item?.at || idx}-${idx}`}
                    className="w-full min-w-0 py-4 flex flex-col sm:flex-row gap-4 items-start"
                  >
                    <div className="relative w-full sm:w-56 aspect-video rounded-sm overflow-hidden bg-black border border-white/10 shrink-0">
                      {showingVideo ? (
                        <video
                          src={item.video}
                          autoPlay
                          loop
                          muted
                          playsInline
                          controls
                          className="w-full h-full object-cover"
                        />
                      ) : item?.image ? (
                        <img
                          src={item.image}
                          alt={primaryTitle}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : null}

                      {item?.video && !showingVideo && (
                        <button
                          type="button"
                          onClick={() => setActiveVideoIdx(idx)}
                          className="absolute bottom-1.5 right-1.5 px-2 py-1 rounded-sm bg-black/85 hover:bg-black border border-white/15 text-[10px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          title="Play matched scene clip"
                        >
                          <Play size={10} />
                          <span>Clip</span>
                        </button>
                      )}
                    </div>

                    <div className="w-full min-w-0 sm:flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-3 min-w-0">
                        <h4 className="min-w-0 flex-1 text-sm sm:text-base font-bold text-white leading-snug break-words">
                          {primaryTitle}
                        </h4>
                        <span className="text-xs font-mono font-bold text-emerald-400 shrink-0">
                          {similarityPct}% match
                        </span>
                      </div>

                      {secondaryTitle && (
                        <p className="w-full text-xs text-neutral-400 truncate">{secondaryTitle}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                        {item?.episode !== null && item?.episode !== undefined && (
                          <span>Episode {item.episode}</span>
                        )}
                        <span>At {formatTimestamp(item?.at ?? item?.from)}</span>
                        {info?.format && <span>{info.format}</span>}
                        {info?.seasonYear && <span>{info.seasonYear}</span>}
                      </div>

                      <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                        {libraryMatch ? (
                          <span className="text-neutral-400 font-medium">
                            In {libraryMatch.type}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setWatchlistModalState({
                                open: true,
                                initialSearch: primaryTitle,
                              })
                            }
                            className="px-3 py-1.5 rounded-sm bg-[#141722] hover:bg-[#1c202e] border border-white/15 text-neutral-100 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Bookmark size={13} className="text-amber-400" />
                            <span>Add to Watchlist</span>
                          </button>
                        )}

                        {info?.siteUrl && (
                          <a
                            href={info.siteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-400 hover:text-white inline-flex items-center gap-1 transition-colors"
                          >
                            <span>AniList</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : !error ? (
          <div className="py-12 text-center space-y-1.5">
            <p className="text-sm text-neutral-300 font-medium">
              Enter an anime image URL or upload a frame above to identify it.
            </p>
            <p className="text-xs text-neutral-500 break-all">
              Example: https://images.plurk.com/32B15UXxymfSMwKGTObY5e.jpg
            </p>
          </div>
        ) : null}
      </main>

      {watchlistModalState.open && (
        <AddWatchlistModal
          isOpen={watchlistModalState.open}
          initialSearch={watchlistModalState.initialSearch}
          initialType="anime"
          onClose={() => setWatchlistModalState({ open: false, initialSearch: '' })}
          onAddWatchlist={async (item) => {
            upsertLocalWatchlist(item);
            setLibraryRevision((r) => r + 1);
            if (db) {
              const uid = currentUser?.uid || getUserId();
              if (uid) {
                try {
                  await setDoc(doc(db, 'users', uid, 'watchlist', item.id), item, { merge: true });
                } catch (err) {
                  console.warn('AnimeImageSearch save to watchlist error:', err);
                }
              }
            }
          }}
        />
      )}
    </div>
  );
}

export default function AnimeImageSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090f] text-white p-6">
          <div className="max-w-5xl mx-auto pt-10 space-y-4 animate-pulse">
            <div className="h-8 w-64 rounded-sm bg-white/10" />
            <div className="h-12 w-full rounded-sm bg-white/[0.06]" />
          </div>
        </div>
      }
    >
      <AnimeImageSearchInner />
    </Suspense>
  );
}
