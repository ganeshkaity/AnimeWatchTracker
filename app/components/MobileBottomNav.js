"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Film, Tv, Bookmark, Layers } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { label: 'Home', href: '/', icon: Home, match: (p) => p === '/' },
  { label: 'Movies', href: '/movies', icon: Film, match: (p) => p.startsWith('/movies') },
  { label: 'Animes', href: '/animes', icon: Tv, match: (p) => p.startsWith('/animes') || p.startsWith('/anime') },
  { label: 'Web Series', href: '/webseries', icon: Layers, match: (p) => p.startsWith('/webseries') || p.startsWith('/web-series') },
  { label: 'Watchlist', href: '/watchlist', icon: Bookmark, match: (p) => p.startsWith('/watchlist') },
];

export default function MobileBottomNav() {
  const pathname = usePathname() || '/';
  const { loading } = useAuth();
  const [aiModalOpen, setAiModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncState = () => {
      const attrOpen = document.documentElement?.getAttribute('data-ai-open') === 'true';
      const urlOpen = new URLSearchParams(window.location.search).get('ai_open') === 'true';
      setAiModalOpen(attrOpen || urlOpen);
    };

    syncState();

    const handleAiEvent = (e) => {
      setAiModalOpen(Boolean(e?.detail?.open));
    };

    window.addEventListener('watchanime_ai_modal_change', handleAiEvent);
    window.addEventListener('popstate', syncState);
    return () => {
      window.removeEventListener('watchanime_ai_modal_change', handleAiEvent);
      window.removeEventListener('popstate', syncState);
    };
  }, []);

  // Hide during initial auth/boot loading, Ask AI modal open, adult/eporner routes, auth/admin routes, or immersive full-screen routes
  if (
    loading ||
    aiModalOpen ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/pending') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/gs-eporner') ||
    pathname.startsWith('/eporner-') ||
    pathname.startsWith('/pornstars') ||
    pathname.startsWith('/saved') ||
    pathname.startsWith('/history') ||
    pathname.startsWith('/adult-') ||
    pathname.startsWith('/player') ||
    pathname.startsWith('/reader') ||
    pathname.startsWith('/audio-player')
  ) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 pb-[env(safe-area-inset-bottom)] border-t border-white/15 bg-black/45 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_-8px_32px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.18)]"
      style={{
        background:
          'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 45%, rgba(10,10,14,0.72) 100%), rgba(8, 8, 12, 0.55)',
      }}
    >
      <div className="grid grid-cols-5 h-[52px] max-w-lg mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.match(pathname);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-white' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <Icon
                size={18}
                strokeWidth={isActive ? 2.4 : 1.8}
                className={isActive ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]' : 'text-gray-400'}
              />
              <span
                className={`text-[9.5px] leading-none tracking-tight ${
                  isActive ? 'font-bold text-white' : 'font-medium text-gray-400'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
