"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Flame, AlertCircle, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import AdultAgeGate from '../components/adult/AdultAgeGate';
import AdultNavbar from '../components/adult/AdultNavbar';
import AdultVideoCard from '../components/adult/AdultVideoCard';

const CATEGORIES = [
  { slug: 'indian', label: 'Indian' },
  { slug: 'amateur', label: 'Amateur' },
  { slug: 'asian', label: 'Asian' },
  { slug: 'stepmom', label: 'Step Mom' },
  { slug: 'stepbrother', label: 'Step Brother' },
  { slug: 'step-sister', label: 'Step Sister' },
  { slug: 'interracial', label: 'Interracial' },
  { slug: 'fantasy', label: 'Fantasy' },
  { slug: 'bigboobs', label: 'Big Boobs' },
  { slug: 'latina', label: 'Latina' },
  { slug: 'bigass', label: 'Big Ass' },
  { slug: 'fetish', label: 'Fetish' },
  { slug: 'cum', label: 'Cumshot' },
  { slug: 'caught', label: 'Caught' },
  { slug: 'pov', label: 'POV' },
  { slug: 'solo', label: 'Solo' },
  { slug: 'masterbation', label: 'Masterbation' },
  { slug: 'milf', label: 'MILF' },
  { slug: 'teen', label: '18+ Teen' },
  { slug: 'lesbian', label: 'Lesbian' },
  { slug: 'massage', label: 'Massage' },
  { slug: 'blonde', label: 'Blonde' },
  { slug: 'brunette', label: 'Brunette' },
  { slug: 'anal', label: 'Anal' },
];

function AdultContentInner() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState('amateur');
  const [page, setPage] = useState(1);
  const [heroQuery, setHeroQuery] = useState('');
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCategory = async (slug, pageNum) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/adult/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: slug, page: pageNum }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load category videos.');
      }
      setVideos(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setError(err?.message || 'Unable to load videos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategory(selectedCategory, page);
  }, [selectedCategory, page]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const clean = heroQuery.trim();
    if (!clean) return;
    router.push(`/adult-results?q=${encodeURIComponent(clean)}&page=1`);
  };

  return (
    <div className="min-h-screen bg-[#07090f] text-white pb-24">
      <AdultNavbar backHref="/" />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-7">
        {/* Search Banner */}
        <section className="rounded-2xl bg-gradient-to-br from-rose-950/35 via-[#0e1422] to-[#0b101c] border border-white/10 p-5 sm:p-7 space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white">
              Adult Content Hub
            </h1>
            <p className="text-xs sm:text-sm text-gray-400">
              Search any keyword or browse curated categories below.
            </p>
          </div>

          <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-2xl">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="Search keyword, performer, or tag..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black/40 border border-white/15 focus:border-rose-500/70 text-sm text-white placeholder-gray-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-black transition cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>

          {/* Category Strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.slug);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Results Header */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2 capitalize">
            <Flame size={18} className="text-rose-400" />
            <span>{CATEGORIES.find((c) => c.slug === selectedCategory)?.label || selectedCategory}</span>
          </h2>
          <span className="text-xs text-gray-400 font-semibold">Page {page}</span>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchCategory(selectedCategory, page)}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {loading ? (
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
          <div className="py-16 text-center text-sm text-gray-400">
            No videos returned for this category right now.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {videos.map((item, idx) => (
              <AdultVideoCard key={`${item.video_link}-${idx}`} item={item} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {!loading && videos.length > 0 && (
          <div className="flex items-center justify-center gap-3 pt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft size={15} /> Previous
            </button>
            <span className="text-xs font-bold text-gray-300 px-3">Page {page}</span>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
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

export default function AdultContentPage() {
  return (
    <AdultAgeGate>
      <AdultContentInner />
    </AdultAgeGate>
  );
}
