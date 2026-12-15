"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import AdultAgeGate from '../components/adult/AdultAgeGate';
import AdultNavbar from '../components/adult/AdultNavbar';
import AdultVideoCard from '../components/adult/AdultVideoCard';

function AdultResultsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const q = (searchParams.get('q') || '').trim();
  const category = (searchParams.get('category') || '').trim();
  const actor = (searchParams.get('actor') || '').trim();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [videos, setVideos] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadResults = async () => {
    if (!q && !category && !actor) {
      setVideos([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/adult/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, category, actor, page }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Search failed.');
      }
      setVideos(Array.isArray(data.results) ? data.results : []);
      setCount(Number(data.count || 0));
    } catch (err) {
      setError(err?.message || 'Unable to fetch search results.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, category, actor, page]);

  const goToPage = (nextPage) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (actor) params.set('actor', actor);
    params.set('page', String(Math.max(1, nextPage)));
    router.push(`/adult-results?${params.toString()}`);
  };

  const heading = q
    ? `Results for "${q}"`
    : actor
      ? `Actor: ${actor}`
      : category
        ? `Category: ${category}`
        : 'Search Results';

  return (
    <div className="min-h-screen bg-[#07090f] text-white pb-24">
      <AdultNavbar initialQuery={q} backHref="/adult-content" />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-white">{heading}</h1>
            <p className="text-xs text-gray-400">
              {loading
                ? 'Searching...'
                : `${videos.length} videos shown${count ? ` • ${count} on page ${page}` : ''}`}
            </p>
          </div>
          <Link
            href="/adult-content"
            className="text-xs font-bold text-rose-400 hover:text-rose-300 transition"
          >
            Browse Categories →
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadResults}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {!q && !category && !actor && !loading ? (
          <div className="py-16 text-center space-y-3">
            <Search size={32} className="mx-auto text-gray-500" />
            <p className="text-sm text-gray-300 font-semibold">
              Enter a search keyword in the bar above to explore videos.
            </p>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="aspect-video w-full rounded-lg bg-white/10" />
                <div className="h-3.5 w-5/6 rounded bg-white/10" />
                <div className="h-3 w-1/2 rounded bg-white/5" />
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-gray-300 font-semibold">No matching videos found.</p>
            <Link
              href="/adult-content"
              className="inline-block px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              Back to Adult Hub
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {videos.map((item, idx) => (
              <AdultVideoCard key={`${item.video_link}-${idx}`} item={item} />
            ))}
          </div>
        )}

        {!loading && videos.length > 0 && (
          <div className="flex items-center justify-center gap-3 pt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft size={15} /> Previous
            </button>
            <span className="text-xs font-bold text-gray-300 px-3">Page {page}</span>
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function AdultResultsPage() {
  return (
    <AdultAgeGate>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#07090f] text-white p-6">
            <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-16">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-2 animate-pulse">
                  <div className="aspect-video rounded-lg bg-white/10" />
                  <div className="h-3.5 w-3/4 rounded bg-white/10" />
                </div>
              ))}
            </div>
          </div>
        }
      >
        <AdultResultsInner />
      </Suspense>
    </AdultAgeGate>
  );
}
