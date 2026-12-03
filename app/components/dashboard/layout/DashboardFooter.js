"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { X, Shield, FileText, HardDrive, Trash2, Check } from 'lucide-react';
import {
  getLocalAnimes,
  getLocalMovies,
  getLocalWebseries,
  getLocalWatchlist,
  getLocalMangas,
  getLocalAudioStories,
} from '../../../utils/localStore';

export default function DashboardFooter({
  setShowSettings,
  setShowAddModal,
  onOpenAchievements,
  onOpenShortcuts,
}) {
  const [infoModal, setInfoModal] = useState(null); // 'privacy' | 'terms' | 'storage' | null
  const [storageStats, setStorageStats] = useState(null);
  const [cacheCleared, setCacheCleared] = useState(false);

  useEffect(() => {
    if (infoModal !== 'storage' || typeof window === 'undefined') return;
    setCacheCleared(false);

    const loadStats = async () => {
      let quotaMB = null;
      let usageMB = null;
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          if (est.quota) quotaMB = (est.quota / (1024 * 1024)).toFixed(0);
          if (est.usage) usageMB = (est.usage / (1024 * 1024)).toFixed(2);
        }
      } catch {}

      setStorageStats({
        usageMB,
        quotaMB,
        counts: {
          animes: (getLocalAnimes() || []).length,
          movies: (getLocalMovies() || []).length,
          webseries: (getLocalWebseries() || []).length,
          watchlist: (getLocalWatchlist() || []).length,
          mangas: (getLocalMangas() || []).length,
          audioStories: (getLocalAudioStories() || []).length,
        },
      });
    };

    void loadStats();
  }, [infoModal]);

  const handleClearTempCaches = async () => {
    if (typeof window === 'undefined') return;
    try {
      const cacheKeys = [
        'watchanime_top_rated_v1',
        'watchanime_upcoming_movies_v1',
        'watchanime_upcoming_movies_v2',
        'watchanime_upcoming_animes_v1',
        'watchanime_upcoming_animes_v2',
      ];
      cacheKeys.forEach((k) => localStorage.removeItem(k));
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((n) => n.includes('img-cache'))
            .map((n) => caches.delete(n))
        );
      }
      setCacheCleared(true);
    } catch {}
  };

  return (
    <>
      <footer className="mt-16 border-t border-white/10 bg-black text-gray-400 py-12 px-6 md:px-12">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 mb-10">
          {/* Brand */}
          <div className="space-y-3 col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2 w-fit">
              <img
                src="/logo.png"
                alt="GaneshSpace Logo"
                className="h-7 w-auto drop-shadow-[0_0_8px_rgba(124,92,255,0.4)]"
              />
              <span className="text-lg font-black text-white tracking-wider">
                GANESH<span className="text-[#7c5cff]">SPACE</span>
              </span>
            </Link>
            <p className="text-xs text-gray-400 leading-relaxed">
              Your personal Anime, Movies, Web Series, Manga, and Audio Stories tracking &amp; local streaming hub.
            </p>
          </div>

          {/* Quick Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Quick Navigation</h4>
            <ul className="space-y-2 text-xs">
              <li><a href="#hero" className="hover:text-white transition">Home Spotlight</a></li>
              <li><a href="#this-week" className="hover:text-white transition">This Week</a></li>
              <li><a href="#continue-watching" className="hover:text-white transition">Continue Watching</a></li>
              <li><Link href="/release-calendar" className="hover:text-white transition">Release Calendar</Link></li>
              <li><Link href="/schedule" className="hover:text-white transition">Weekly Schedule</Link></li>
              <li><a href="#top-rated-masterpieces" className="hover:text-white transition flex items-center gap-1.5"><span className="text-amber-400">★</span> Top Rated Anime</a></li>
            </ul>
          </div>

          {/* Libraries */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Libraries</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/movies" className="hover:text-white transition">Movies Library</Link></li>
              <li><Link href="/animes" className="hover:text-white transition">Anime Library</Link></li>
              <li><Link href="/webseries" className="hover:text-white transition">Web Series</Link></li>
              <li><Link href="/watchlist" className="hover:text-white transition">Watchlist</Link></li>
              <li><Link href="/group" className="hover:text-white transition">Movie Groups</Link></li>
              <li><Link href="/notes" className="hover:text-white transition">Personal Notes</Link></li>
            </ul>
          </div>

          {/* Explore Genres & Languages */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Discover</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/genres" className="hover:text-white transition">All Genres</Link></li>
              <li><Link href="/languages" className="hover:text-white transition">All Languages</Link></li>
              <li><Link href="/results?genre=Action" className="hover:text-white transition">Action &amp; Adventure</Link></li>
              <li><Link href="/results?genre=Sci-Fi" className="hover:text-white transition">Sci-Fi &amp; Fantasy</Link></li>
              <li><Link href="/results?genre=Romance" className="hover:text-white transition">Romance &amp; Drama</Link></li>
            </ul>
          </div>

          {/* Tools & Sync */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Tools &amp; Sync</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/stream" className="hover:text-white transition">Local Wireless Stream</Link></li>
              <li><button type="button" onClick={() => setShowSettings(true)} className="hover:text-white transition cursor-pointer text-left">Settings &amp; Player</button></li>
              <li><button type="button" onClick={() => setShowSettings(true)} className="hover:text-white transition cursor-pointer text-left">Export Data (CSV / JSON)</button></li>
              <li><button type="button" onClick={() => setShowAddModal(true)} className="hover:text-white transition cursor-pointer text-left">Scan Local Folder</button></li>
              {onOpenAchievements && (
                <li><button type="button" onClick={onOpenAchievements} className="hover:text-white transition cursor-pointer text-left">Achievements &amp; Ranks</button></li>
              )}
              {onOpenShortcuts && (
                <li><button type="button" onClick={onOpenShortcuts} className="hover:text-white transition cursor-pointer text-left">Keyboard Shortcuts</button></li>
              )}
              <li><Link href="/notifications" className="hover:text-white transition">Notifications</Link></li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center text-xs text-gray-500 gap-4">
          <p>© {new Date().getFullYear()} Ganesh Space. Designed for high performance local streaming.</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              className="hover:text-white transition cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('storage')}
              className="hover:text-white transition cursor-pointer"
            >
              Local Storage
            </button>
          </div>
        </div>
      </footer>

      {/* Privacy / Terms / Local Storage Modal */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#0a0a0e] border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {infoModal === 'privacy' && <Shield size={18} className="text-emerald-400" />}
                {infoModal === 'terms' && <FileText size={18} className="text-[#7c5cff]" />}
                {infoModal === 'storage' && <HardDrive size={18} className="text-cyan-400" />}
                <h3 className="text-base font-extrabold text-white">
                  {infoModal === 'privacy' && 'Privacy Policy'}
                  {infoModal === 'terms' && 'Terms of Use'}
                  {infoModal === 'storage' && 'Local Storage & Cache'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-gray-300 leading-relaxed">
              {infoModal === 'privacy' && (
                <>
                  <p>
                    <strong className="text-white">Local-First Privacy:</strong> Your library records, watch progress, notes, schedule, and local file paths are stored locally on your device (IndexedDB) and synced only to your configured Firebase Firestore workspace.
                  </p>
                  <p>
                    <strong className="text-white">External Metadata:</strong> Searching or fetching posters/upcoming releases queries public media APIs (TMDB, AniList, Jikan, OMDb) without sharing your personal viewing history or local files.
                  </p>
                  <p>
                    <strong className="text-white">Secret Vault:</strong> Vault items are excluded from all standard libraries, homepage feeds, and search results, and protected by your synced passcode.
                  </p>
                </>
              )}

              {infoModal === 'terms' && (
                <>
                  <p>
                    <strong className="text-white">Personal Media Organization:</strong> Ganesh Space is a personal media tracking, scheduling, and local network streaming interface intended for managing your own local video, manga, and audio collections.
                  </p>
                  <p>
                    <strong className="text-white">Data Responsibility:</strong> You control all data backups and exports via Settings → Export Data (CSV / JSON). Clearing browser storage or resetting the Secret Vault passcode permanently removes local caches or hidden items as confirmed.
                  </p>
                </>
              )}

              {infoModal === 'storage' && (
                <>
                  {storageStats && (
                    <div className="space-y-3">
                      {storageStats.usageMB !== null && (
                        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
                          <span className="text-gray-400">Browser IndexedDB &amp; Cache Usage</span>
                          <span className="font-bold text-white">
                            {storageStats.usageMB} MB {storageStats.quotaMB ? `/ ${storageStats.quotaMB} MB` : ''}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: 'Anime', count: storageStats.counts.animes },
                          { label: 'Movies', count: storageStats.counts.movies },
                          { label: 'Web Series', count: storageStats.counts.webseries },
                          { label: 'Watchlist', count: storageStats.counts.watchlist },
                          { label: 'Manga', count: storageStats.counts.mangas },
                          { label: 'Audio', count: storageStats.counts.audioStories },
                        ].map((row) => (
                          <div key={row.label} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-center">
                            <span className="text-sm font-black text-white block">{row.count}</span>
                            <span className="text-[10px] text-gray-400">{row.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-gray-400">
                    Clearing temporary image and API caches refreshes cached posters and upcoming lists without deleting your saved library or watch history.
                  </p>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleClearTempCaches}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
                    >
                      {cacheCleared ? <Check size={14} className="text-emerald-400" /> : <Trash2 size={14} className="text-rose-400" />}
                      <span>{cacheCleared ? 'Temp Cache Cleared' : 'Clear Temp Image & API Cache'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInfoModal(null);
                        setShowSettings(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#7c5cff] hover:bg-[#6d4aff] text-xs font-bold text-white transition cursor-pointer"
                    >
                      Open Settings
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
