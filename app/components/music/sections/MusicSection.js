"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export default function MusicSection({
  title,
  subtitle = '',
  icon: Icon = null,
  seeAllHref = '',
  enableExpandToggle = false,
  headerRight = null,
  children,
}) {
  const [expandedGrid, setExpandedGrid] = useState(false);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            {Icon && <Icon size={18} className="text-sky-400 shrink-0" />}
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
              {title}
            </h2>
          </div>
          {subtitle && (
            <p className="text-xs text-gray-400">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {headerRight}
          {enableExpandToggle && (
            <button
              type="button"
              onClick={() => setExpandedGrid((e) => !e)}
              className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-0.5 cursor-pointer"
            >
              <span>{expandedGrid ? 'Show Row' : 'See All'}</span>
              <ChevronRight size={14} className={expandedGrid ? 'rotate-90 transition-transform' : ''} />
            </button>
          )}
          {seeAllHref && (
            <Link
              href={seeAllHref}
              className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-0.5"
            >
              <span>See All</span>
              <ChevronRight size={14} />
            </Link>
          )}
        </div>
      </div>

      {expandedGrid ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 [&>*]:!w-full">
          {children}
        </div>
      ) : (
        <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-2 -mx-1 px-1">
          {children}
        </div>
      )}
    </section>
  );
}
