"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, ShieldAlert, Home, X } from 'lucide-react';

export default function AdultNavbar({ initialQuery = '', backHref = '/' }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    router.push(`/adult-results?q=${encodeURIComponent(clean)}&page=1`);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#090d16]/85 backdrop-blur-xl border-b border-white/10">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                router.back();
              } else {
                router.push(backHref);
              }
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 hover:text-white transition cursor-pointer"
            title="Go Back"
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Back</span>
          </button>

          <Link href="/adult-content" className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-rose-600/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
              <ShieldAlert size={16} />
            </div>
            <div className="hidden sm:block leading-none">
              <span className="text-sm font-black tracking-tight text-white block">
                Adult <span className="text-rose-400">18+</span>
              </span>
            </div>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="relative flex-1 max-w-xl">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search videos..."
            className="w-full pl-9 pr-9 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.09] focus:bg-black/50 border border-white/10 focus:border-rose-500/60 text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-white cursor-pointer"
              title="Clear"
            >
              <X size={14} />
            </button>
          )}
        </form>

        <Link
          href="/"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 hover:text-white transition shrink-0"
          title="Return to Main Dashboard"
        >
          <Home size={14} />
          <span className="hidden md:inline">Dashboard</span>
        </Link>
      </div>
    </header>
  );
}
