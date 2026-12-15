"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

export default function AotQuoteFooter() {
  const pathname = usePathname() || '/';
  const [quoteData, setQuoteData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadQuote = useCallback(async (signal) => {
    setLoading(true);
    try {
      const res = await fetch('https://aot-api.vercel.app/quote', {
        cache: 'no-store',
        signal,
      });
      if (!res.ok) throw new Error('Quote unavailable');
      const data = await res.json();
      if (data?.quote) {
        setQuoteData({
          quote: String(data.quote).trim(),
          author: String(data.author || 'Unknown').trim(),
        });
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setQuoteData((prev) => prev);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadQuote(controller.signal);
    return () => controller.abort();
  }, [pathname, loadQuote]);

  const hasMobileBottomNav =
    !pathname.startsWith('/gs-eporner') &&
    !pathname.startsWith('/eporner-') &&
    !pathname.startsWith('/pornstars') &&
    !pathname.startsWith('/saved') &&
    !pathname.startsWith('/history') &&
    !pathname.startsWith('/adult-') &&
    !pathname.startsWith('/player') &&
    !pathname.startsWith('/reader') &&
    !pathname.startsWith('/audio-player');

  return (
    <aside
      aria-label="Quote"
      className={`w-full overflow-x-hidden border-t border-white/10 bg-[#050608] text-neutral-300 px-4 sm:px-6 pt-5 ${
        hasMobileBottomNav ? 'pb-20 md:pb-6' : 'pb-6'
      }`}
    >
      <div className="max-w-4xl mx-auto flex items-start sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          {loading && !quoteData ? (
            <div className="space-y-1.5 animate-pulse">
              <div className="h-3 w-3/4 rounded-sm bg-white/10" />
              <div className="h-2.5 w-32 rounded-sm bg-white/[0.06]" />
            </div>
          ) : quoteData ? (
            <>
              <blockquote className="text-xs sm:text-[13px] text-neutral-300 leading-relaxed italic break-words">
                &ldquo;{quoteData.quote}&rdquo;
              </blockquote>
              <p className="text-[11px] font-medium text-neutral-500">
                — {quoteData.author}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-neutral-500">
              Attack on Titan Quote unavailable offline.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadQuote()}
          disabled={loading}
          className="p-1.5 rounded-sm bg-transparent hover:bg-white/5 border border-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          title="Load another quote"
          aria-label="Load another quote"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>
    </aside>
  );
}
