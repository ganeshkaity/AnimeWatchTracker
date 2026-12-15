"use client";

import React from 'react';
import HeroSkeleton from './dashboard/skeletons/HeroSkeleton';
import ContinueWatchingSkeleton from './dashboard/skeletons/ContinueWatchingSkeleton';
import MediaRowSkeleton from './dashboard/skeletons/MediaRowSkeleton';
import TopRatedSkeleton from './dashboard/skeletons/TopRatedSkeleton';

function SectionHeaderSkeleton({ widthClass = 'w-44' }) {
  return (
    <div className="flex items-center justify-between gap-3 animate-pulse">
      <div className="flex items-center gap-2.5">
        <div className="w-5 h-5 rounded-md bg-white/10" />
        <div className={`h-5 sm:h-6 ${widthClass} rounded-lg bg-white/10`} />
      </div>
      <div className="w-16 h-6 rounded-lg bg-white/[0.06]" />
    </div>
  );
}

function SchedulePageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Schedule"
      className="min-h-screen w-full bg-[#07090f] text-white px-4 md:px-8 py-6 space-y-6 animate-pulse"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10" />
            <div className="space-y-2">
              <div className="w-44 h-6 rounded-lg bg-white/10" />
              <div className="w-64 h-3.5 rounded bg-white/[0.06]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-28 h-9 rounded-xl bg-white/10" />
            <div className="w-24 h-9 rounded-xl bg-white/[0.06]" />
          </div>
        </div>

        {/* Day Selector Strip */}
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={`sched-day-${i}`}
              className="h-16 rounded-xl bg-[#0d121f] border border-white/10 p-2.5 space-y-2"
            >
              <div className="w-10 h-3 rounded bg-white/10" />
              <div className="w-14 h-4 rounded bg-white/[0.06]" />
            </div>
          ))}
        </div>

        {/* Time Slot Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={`sched-slot-${i}`}
              className="rounded-2xl bg-[#0d121f] border border-white/10 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-32 h-5 rounded-md bg-white/10" />
                <div className="w-16 h-5 rounded-full bg-white/[0.06]" />
              </div>
              <div className="space-y-2">
                <div className="h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]" />
                <div className="h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ModernTrackerLoader({ text = 'Booting Tracker...', variant }) {
  const isSchedule =
    variant === 'schedule' || (typeof text === 'string' && text.toLowerCase().includes('schedule'));

  if (isSchedule) {
    return <SchedulePageSkeleton />;
  }

  return (
    <div
      aria-busy="true"
      aria-label={text || 'Loading Tracker'}
      className="min-h-screen w-full bg-black text-white flex flex-col pb-20 md:pb-8 overflow-x-hidden select-none"
    >
      {/* 1. Top Navbar Skeleton */}
      <header className="fixed top-0 left-0 right-0 z-50 px-3 sm:px-5 md:px-8 py-2 flex items-center justify-between bg-gradient-to-b from-[#07090f]/90 to-transparent animate-pulse">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-white/10" />
          <div className="w-28 h-5 rounded-md bg-white/10" />
        </div>

        <div className="hidden md:block flex-1 max-w-md mx-6">
          <div className="h-9 w-full rounded-full bg-white/[0.07] border border-white/10" />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="md:hidden w-8 h-8 rounded-full bg-white/10" />
          <div className="w-8 h-8 sm:w-24 sm:h-8 rounded-full bg-white/10" />
          <div className="w-8 h-8 rounded-full bg-white/10" />
          <div className="w-8 h-8 rounded-full bg-white/10" />
        </div>
      </header>

      {/* 2. Hero Spotlight Skeleton */}
      <HeroSkeleton />

      {/* 3. Main Dashboard Body Skeleton */}
      <main className="relative flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-7 md:space-y-8">
        {/* Category Jump Cards Skeleton */}
        <section aria-hidden="true" className="space-y-2.5 animate-pulse">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-white/10" />
              <div className="w-36 h-4 rounded bg-white/10" />
            </div>
            <div className="hidden sm:block w-44 h-3 rounded bg-white/[0.06]" />
          </div>

          <div className="flex lg:grid lg:grid-cols-7 gap-1.5 sm:gap-2 lg:gap-2.5 overflow-x-hidden py-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={`cat-skeleton-${i}`}
                className="flex items-center justify-between p-2 lg:p-3 rounded-lg lg:rounded-xl bg-[#0d121f] border border-white/10 min-w-[126px] sm:min-w-[152px] lg:min-w-0 flex-shrink-0 lg:flex-shrink"
              >
                <div className="flex items-center gap-2 lg:gap-3 min-w-0 flex-1">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 rounded-md lg:rounded-lg bg-white/10 shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-14 rounded bg-white/10" />
                    <div className="h-2.5 w-10 rounded bg-white/[0.06]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Continue Watching Skeleton */}
        <section aria-hidden="true" className="space-y-3">
          <SectionHeaderSkeleton widthClass="w-44" />
          <ContinueWatchingSkeleton count={5} />
        </section>

        {/* Movies Row Skeleton */}
        <section aria-hidden="true" className="space-y-3">
          <SectionHeaderSkeleton widthClass="w-32" />
          <MediaRowSkeleton count={7} />
        </section>

        {/* Anime Row Skeleton */}
        <section aria-hidden="true" className="space-y-3">
          <SectionHeaderSkeleton widthClass="w-36" />
          <MediaRowSkeleton count={7} />
        </section>

        {/* Top Rated Row Skeleton */}
        <section aria-hidden="true" className="space-y-3">
          <SectionHeaderSkeleton widthClass="w-48" />
          <TopRatedSkeleton count={7} />
        </section>
      </main>
    </div>
  );
}
