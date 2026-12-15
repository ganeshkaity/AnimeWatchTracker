"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2, Bookmark } from 'lucide-react';
import EpornerConsentGate from '../components/eporner/EpornerConsentGate';
import EpornerHeader from '../components/eporner/EpornerHeader';
import EpornerVideoCard from '../components/eporner/EpornerVideoCard';
import { getWatchedVideoIds } from '../lib/eporner/epornerStore';
import {
  clearAllSavedVideos,
  getSavedVideosLocal,
  loadSavedVideos,
} from '../lib/eporner/epornerDbSync';

function SavedVideosInner() {
  const [savedVideos, setSavedVideos] = useState(() => getSavedVideosLocal());
  const [watchedIds, setWatchedIds] = useState(new Set());

  useEffect(() => {
    const syncSaved = () => setSavedVideos(getSavedVideosLocal());
    const syncWatched = () => setWatchedIds(getWatchedVideoIds());

    void loadSavedVideos().then((list) => setSavedVideos(list));
    syncWatched();

    window.addEventListener('gs_eporner_saved_updated', syncSaved);
    window.addEventListener('gs_eporner_history_updated', syncWatched);
    return () => {
      window.removeEventListener('gs_eporner_saved_updated', syncSaved);
      window.removeEventListener('gs_eporner_history_updated', syncWatched);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-white pb-20">
      <EpornerHeader />

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Bookmark size={20} className="text-red-500" />
              <span>Saved Videos</span>
            </h1>
            <p className="text-xs text-neutral-400">
              {savedVideos.length} {savedVideos.length === 1 ? 'video' : 'videos'} saved
            </p>
          </div>

          {savedVideos.length > 0 && (
            <button
              type="button"
              onClick={() => void clearAllSavedVideos()}
              className="px-3.5 py-1.5 rounded-sm bg-[#14161d] hover:bg-red-600/20 border border-white/15 hover:border-red-500/40 text-xs font-semibold text-neutral-300 hover:text-red-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Clear All</span>
            </button>
          )}
        </div>

        {savedVideos.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-neutral-400">
              No saved videos yet. Click the bookmark icon on any video card to save it.
            </p>
            <Link
              href="/gs-eporner"
              className="inline-block px-4 py-2 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors"
            >
              Browse The পাnu Hub
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
            {savedVideos.map((video) => (
              <EpornerVideoCard
                key={`saved-${video.id}`}
                video={video}
                isWatched={watchedIds.has(video.id)}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SavedPage() {
  return (
    <EpornerConsentGate>
      <SavedVideosInner />
    </EpornerConsentGate>
  );
}
