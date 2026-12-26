"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function AuthShell({ children }) {
  return (
    <div className="min-h-screen w-full bg-[#080d18] text-white flex flex-col">
      {/* Flat minimal top bar */}
      <header className="h-14 border-b border-white/10 px-5 sm:px-8 flex items-center justify-between bg-[#080d18]">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <img src="/logo.png" alt="GaneshSpace" className="h-6 w-auto" />
          <span className="text-sm font-extrabold tracking-wider text-white">
            GANESH<span className="text-[#7c5cff]">SPACE</span>
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to Library</span>
        </Link>
      </header>

      {/* Open two-column editorial split separated by a single hairline — zero cards/pills/neon */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 border-r border-white/10 bg-[#0b1120] px-10 xl:px-16 py-16 flex-col justify-between">
          <div className="max-w-sm space-y-8">
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7c5cff]">
                Access Control
              </p>
              <h2 className="text-2xl xl:text-[28px] font-semibold leading-snug tracking-tight text-white">
                Private media workspace with administrator approval.
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Browse the catalog openly from any device. Playback, uploads, and library modifications require an approved account.
              </p>
            </div>

            <dl className="divide-y divide-white/10 border-t border-b border-white/10 text-xs">
              <div className="py-4 grid grid-cols-3 gap-3">
                <dt className="font-semibold text-white">Browsing</dt>
                <dd className="col-span-2 text-slate-400 leading-relaxed">
                  Home, library, search, and detail pages are viewable without signing in.
                </dd>
              </div>
              <div className="py-4 grid grid-cols-3 gap-3">
                <dt className="font-semibold text-white">Approval</dt>
                <dd className="col-span-2 text-slate-400 leading-relaxed">
                  Every new sign-up or login remains Pending until granted by an administrator.
                </dd>
              </div>
              <div className="py-4 grid grid-cols-3 gap-3">
                <dt className="font-semibold text-white">Permissions</dt>
                <dd className="col-span-2 text-slate-400 leading-relaxed">
                  Watch and Write rights are assigned individually from Admin Panel &rarr; Permissions.
                </dd>
              </div>
            </dl>
          </div>

          <p className="text-[11px] text-slate-500">
            GaneshSpace &middot; Media Tracker &amp; Administration
          </p>
        </aside>

        <section className="lg:col-span-7 xl:col-span-7 flex items-center justify-center px-5 sm:px-10 py-12 sm:py-16">
          <div className="w-full max-w-[390px]">{children}</div>
        </section>
      </main>
    </div>
  );
}
