"use client";

import React, { useEffect, useState } from 'react';

const VISIT_COUNT_KEY = 'gs_dashboard_moecounter_v1';
const VISIT_SESSION_KEY = 'gs_dashboard_moecounter_counted_v1';

export default function DashboardMoeCounter() {
  const [counterSrc, setCounterSrc] = useState('https://api.sefinek.net/api/v2/moecounter');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const current = Number(window.localStorage.getItem(VISIT_COUNT_KEY) || 0);
      const alreadyCounted = window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1';
      let next = Number.isFinite(current) && current > 0 ? current : 1;

      if (!alreadyCounted) {
        next = current > 0 ? current + 1 : 1;
        window.localStorage.setItem(VISIT_COUNT_KEY, String(next));
        window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
      }

      setCounterSrc(`https://api.sefinek.net/api/v2/moecounter?number=${encodeURIComponent(String(next))}`);
    } catch {
      setCounterSrc('https://api.sefinek.net/api/v2/moecounter');
    }
  }, []);

  if (failed) return null;

  return (
    <section
      aria-label="Visitor Counter"
      className="border-t border-white/10 bg-[#040507] py-6 px-4 text-center"
    >
      <div className="max-w-7xl mx-auto flex flex-col items-center justify-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
          Visitor Counter
        </span>
        <img
          src={counterSrc}
          alt="MoeCounter"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-12 sm:h-14 w-auto object-contain select-none"
        />
      </div>
    </section>
  );
}
