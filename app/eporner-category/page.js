"use client";

import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import { fetchEporner, getCachedFeed, setCachedFeed } from '../lib/eporner/epornerStore';

function normalizeAllCategories(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.categories)
      ? raw.categories
      : [];
  return arr
    .map((c) => {
      if (typeof c === 'string') {
        return { name: c, slug: c.toLowerCase().replace(/\s+/g, '-'), total: 0 };
      }
      const name = String(c?.name || c?.title || c?.slug || '').trim();
      const slug = String(c?.slug || c?.id || name.toLowerCase().replace(/\s+/g, '-')).trim();
      const total = Number(c?.total_videos || c?.videos || c?.count || 0);
      return name ? { name, slug, total } : null;
    })
    .filter(Boolean);
}

function EpornerCategoriesInner() {
  const [categories, setCategories] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const cached = getCachedFeed('gs_eporner_all_categories_v1');
    if (Array.isArray(cached) && cached.length > 0) {
      setCategories(cached);
      setLoading(false);
    }
  }, []);

  const loadCategories = async (force = false) => {
    if (!force) {
      const cached = getCachedFeed('gs_eporner_all_categories_v1');
      if (Array.isArray(cached) && cached.length > 0) {
        setCategories(cached);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const raw = await fetchEporner('/categories/', {});
      const list = normalizeAllCategories(raw);
      if (list.length > 0) {
        setCachedFeed('gs_eporner_all_categories_v1', list);
      }
      setCategories(list);
    } catch (err) {
      setError(err?.message || 'Connect VPN in India region');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories(false);
  }, []);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q));
  }, [categories, filterText]);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              All Categories
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {loading ? 'Loading categories...' : `${filtered.length} categories available`}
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
              placeholder="Filter categories..."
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
              onClick={() => loadCategories(true)}
              className="px-3.5 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {Array.from({ length: 25 }).map((_, i) => (
              <div key={i} className="h-16 rounded-sm bg-white/10 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-neutral-400 py-12 text-center">No matching categories found.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filtered.map((cat) => (
              <Link
                key={cat.slug}
                href={`/eporner-search?tag=${encodeURIComponent(cat.slug)}&page=1`}
                className="group flex items-center justify-between gap-2 p-3.5 rounded-sm bg-[#14161d] hover:bg-[#1a1d26] border border-white/10 hover:border-red-500/50 transition-colors"
              >
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-semibold text-neutral-100 group-hover:text-red-400 truncate block capitalize">
                    {cat.name}
                  </span>
                  {cat.total > 0 && (
                    <span className="text-[11px] text-neutral-400 block mt-0.5">
                      {cat.total.toLocaleString()} videos
                    </span>
                  )}
                </div>
                <ArrowRight
                  size={14}
                  className="text-neutral-500 group-hover:text-red-400 shrink-0 transition-colors"
                />
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function EpornerCategoriesPage() {
  return (
    <EpornerConsentGate>
      <EpornerCategoriesInner />
    </EpornerConsentGate>
  );
}
