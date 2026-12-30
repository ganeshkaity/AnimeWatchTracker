"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, LayoutDashboard, LogOut, ScrollText, Settings, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const ADMIN_NAV = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/manage', label: 'Manage', icon: SlidersHorizontal, exact: false },
  { href: '/admin/permissions', label: 'Permissions', icon: ShieldCheck, exact: false },
  { href: '/admin/settings', label: 'Settings', icon: Settings, exact: false },
  { href: '/admin/logs', label: 'Audit Log', icon: ScrollText, exact: false },
];

export default function AdminShell({ title, subtitle, actions = null, children }) {
  const pathname = usePathname() || '/admin';
  const router = useRouter();
  const { authUser, isOwner, signOutUser } = useAuth();

  const handleSignOut = async () => {
    await signOutUser();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen w-full bg-[#080d18] text-white flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-60 xl:w-64 shrink-0 flex-col border-r border-white/10 bg-[#0b1120] min-h-screen sticky top-0 h-screen">
        <div className="h-14 px-5 border-b border-white/10 flex items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <img src="/logo.png" alt="GaneshSpace" className="h-6 w-auto shrink-0" />
            <span className="text-sm font-extrabold tracking-wider text-white truncate">
              GANESH<span className="text-[#7c5cff]">SPACE</span>
            </span>
          </Link>
        </div>

        <div className="px-5 pt-5 pb-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Admin Panel
          </p>
        </div>

        <nav className="flex-1 px-3 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors border-l-2 ${
                  active
                    ? 'border-[#7c5cff] bg-white/[0.04] text-white'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-white/[0.02]'
                }`}
              >
                <Icon size={15} className={active ? 'text-[#7c5cff]' : 'text-slate-500'} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="my-3 mx-3 border-t border-white/10" />

          <Link
            href="/"
            className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors border-l-2 border-transparent"
          >
            <ArrowLeft size={15} className="text-slate-500" />
            <span>Back to Library</span>
          </Link>
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {authUser?.displayName || 'Administrator'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {authUser?.email || ''}
            </p>
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#7c5cff] mt-1">
              {isOwner ? 'Primary Owner' : 'Administrator'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-8 px-3 rounded-[4px] border border-white/15 hover:border-rose-500/50 text-xs font-medium text-slate-300 hover:text-rose-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar + Horizontal Underline Tabs */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0b1120] border-b border-white/10">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <img src="/logo.png" alt="GaneshSpace" className="h-5 w-auto shrink-0" />
            <span className="text-xs font-extrabold tracking-wider text-white truncate">
              GANESH<span className="text-[#7c5cff]">SPACE</span>
            </span>
          </Link>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Library
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        <nav className="flex items-center gap-1 px-4 overflow-x-auto no-scrollbar border-t border-white/[0.06]">
          {ADMIN_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-[#7c5cff] text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-5 sm:px-8 lg:px-10 py-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="shrink-0 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>

        <main className="flex-1 px-5 sm:px-8 lg:px-10 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
