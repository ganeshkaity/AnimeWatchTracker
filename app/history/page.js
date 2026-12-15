"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2, Clock, Eye, Play, Star } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import {
  clearEpornerHistory,
  formatViewsCompact,
  getEpornerHistory,
  removeFromEpornerHistory,
} from '../lib/eporner/epornerStore';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function WatchHistoryInner() {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const sync = () => setHistory(getEpornerHistory());
    sync();
    window.addEventListener('gs_eporner_history_updated', sync);
    return () => window.removeEventListener('gs_eporner_history_updated', sync);
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Watch History</h1>
            <p className="text-xs text-neutral-400">
            </p>
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory(clearEpornerHistory())}
              className="px-3.5 py-1.5 rounded-sm bg-[#14161d] hover:bg-red-600/20 border border-white/15 hover:border-red-500/40 text-xs font-semibold text-neutral-300 hover:text-red-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Clear</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-neutral-400">Your watch history is empty.</p>
            <Link
              href="/gs-eporner"
              className="inline-block px-4 py-2 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors"
            >
              Browse The পাnu Hub
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {history.map((item) => (
              <div
                key={item.id}
                className="py-4 flex flex-col sm:flex-row gap-4 items-start justify-between"
              >
                <div className="flex flex-col sm:flex-row gap-4 min-w-0 flex-1 w-full">
                  <div className="relative aspect-video w-full sm:w-52 shrink-0 rounded-sm overflow-hidden bg-[#14161d] group">
                    <Link
                      href={`/gs-eporner/watch/${encodeURIComponent(item.id)}`}
                      className="block w-full h-full"
                    >
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Play size={22} className="text-neutral-600" />
                        </div>
                      )}
                      {item.length_min && (
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 text-[10px] font-mono font-semibold text-white inline-flex items-center gap-1">
                          <Clock size={10} className="text-neutral-300 shrink-0" />
                          <span>{item.length_min}</span>
                        </span>
                      )}
                    </Link>

                    <button
                      type="button"
                      onClick={() => setHistory(removeFromEpornerHistory(item.id))}
                      aria-label="Remove from history"
                      title="Remove from history"
                      className="sm:hidden absolute top-1.5 right-1.5 z-20 p-1.5 rounded-sm bg-black/80 hover:bg-red-600/90 border border-white/15 text-neutral-200 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <Link
                      href={`/gs-eporner/watch/${encodeURIComponent(item.id)}`}
                      className="text-sm sm:text-base font-semibold text-white hover:text-red-400 line-clamp-2 transition-colors block"
                    >
                      {item.title}
                    </Link>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        Watched {formatRelativeTime(item.watchedAt)}
                      </span>
                      {item.watchCount > 1 && <span>Played {item.watchCount}×</span>}
                      {item.views > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Eye size={12} />
                          {formatViewsCompact(item.views)} views
                        </span>
                      )}
                      {item.rate && (
                        <span className="inline-flex items-center gap-1">
                          <Star size={12} className="text-amber-400 fill-amber-400 shrink-0" />
                          <span>{item.rate}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setHistory(removeFromEpornerHistory(item.id))}
                  className="hidden sm:inline-flex px-2.5 py-1.5 rounded-sm bg-[#14161d] hover:bg-red-600/20 border border-white/10 text-xs text-neutral-400 hover:text-red-300 items-center gap-1 shrink-0 cursor-pointer"
                  title="Remove from history"
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <EpornerConsentGate>
      <WatchHistoryInner />
    </EpornerConsentGate>
  );
}
