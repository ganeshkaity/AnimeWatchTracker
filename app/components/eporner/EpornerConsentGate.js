"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, ArrowLeft, Check } from 'lucide-react';

const EPORNER_CONSENT_KEY = 'gs_eporner_consent_v1';

export default function EpornerConsentGate({ children }) {
  const router = useRouter();
  const [status, setStatus] = useState('checking'); // 'checking' | 'unverified' | 'verified'
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    try {
      const ok = window.localStorage.getItem(EPORNER_CONSENT_KEY) === 'true';
      setStatus(ok ? 'verified' : 'unverified');
    } catch {
      setStatus('unverified');
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const prevTitle = document.title;
    document.title = 'The পাnu Hub';

    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="8" fill="#dc2626"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="38" font-weight="800">পা</text></svg>';
    const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;

    const existingIcons = Array.from(document.querySelectorAll('link[rel*="icon"]'));
    const prevHrefs = existingIcons.map((el) => ({ el, href: el.getAttribute('href') }));

    let createdLink = null;
    if (existingIcons.length > 0) {
      existingIcons.forEach((el) => el.setAttribute('href', href));
    } else {
      createdLink = document.createElement('link');
      createdLink.rel = 'icon';
      createdLink.href = href;
      document.head.appendChild(createdLink);
    }

    return () => {
      document.title = prevTitle;
      prevHrefs.forEach(({ el, href: oldHref }) => {
        if (oldHref !== null) el.setAttribute('href', oldHref);
      });
      if (createdLink && createdLink.parentNode) {
        createdLink.parentNode.removeChild(createdLink);
      }
    };
  }, []);

  const handleAccept = (e) => {
    e?.preventDefault?.();
    if (!agreed) return;
    try {
      window.localStorage.setItem(EPORNER_CONSENT_KEY, 'true');
    } catch {}
    setStatus('verified');
  };

  const handleDecline = () => {
    try {
      window.localStorage.removeItem(EPORNER_CONSENT_KEY);
    } catch {}
    router.replace('/');
  };

  if (status === 'checking') {
    return (
      <div className="min-h-[100dvh] w-full bg-[#0a0b0e] flex items-center justify-center px-5">
        <div className="w-full max-w-lg space-y-4 animate-pulse">
          <div className="h-4 w-36 rounded-sm bg-white/10" />
          <div className="h-8 w-3/4 rounded-sm bg-white/10" />
          <div className="h-16 w-full rounded-sm bg-white/[0.06]" />
        </div>
      </div>
    );
  }

  if (status === 'unverified') {
    return (
      <div className="fixed inset-0 z-[120] min-h-[100dvh] w-full bg-[#0a0b0e] text-white overflow-y-auto flex items-center justify-center px-5 py-10">
        <form onSubmit={handleAccept} className="w-full max-w-xl space-y-6">
          {/* Header Indicator — No Box Container */}
          <div className="flex items-center gap-2.5 border-b border-white/10 pb-4">
            <span className="w-6 h-6 bg-red-600 rounded-sm inline-flex items-center justify-center text-xs font-black text-white leading-none shrink-0">
              পা
            </span>
            <span className="text-xs sm:text-sm font-black tracking-tight text-white">
              The <span className="text-red-500">পাnu</span> Hub
            </span>
            <span className="text-neutral-600">/</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-400">
              <ShieldAlert size={13} />
              18+ Age &amp; Consent Notice
            </span>
          </div>

          {/* Warning Copy */}
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              Mature &amp; Pornographic Content Warning
            </h1>
            <p className="text-sm text-neutral-300 leading-relaxed">
              This section contains sexually explicit pornographic videos, adult imagery, and mature themes intended strictly for adults aged <strong className="text-white">18 years or older</strong> (or the age of majority in your jurisdiction).
            </p>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              By granting permission below, you confirm that you are legally permitted to view adult material in your location, that viewing explicit content does not violate your local laws, and that you consent to saving your watch history locally in this browser.
            </p>
          </div>

          {/* Explicit Permission Checkbox */}
          <label className="flex items-start gap-3 border-t border-b border-white/10 py-4 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-red-600 rounded-sm shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-sm text-neutral-200 group-hover:text-white leading-snug transition-colors">
              I confirm that I am <strong className="text-white">18+ years old</strong> and explicitly grant permission to enter and view pornographic content.
            </span>
          </label>

          {/* Actions — Rectangular Sharp Controls */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleDecline}
              className="w-full sm:w-auto px-5 py-2.5 rounded-sm bg-[#14161d] hover:bg-[#1d202b] border border-white/15 text-xs sm:text-sm font-semibold text-neutral-300 hover:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Under 18 — Exit</span>
            </button>

            <button
              type="submit"
              disabled={!agreed}
              className="w-full sm:w-auto px-6 py-2.5 rounded-sm bg-red-600 hover:bg-red-500 disabled:bg-white/10 disabled:text-neutral-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Check size={15} />
              <span>Grant Permission &amp; Enter</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return <>{children}</>;
}
