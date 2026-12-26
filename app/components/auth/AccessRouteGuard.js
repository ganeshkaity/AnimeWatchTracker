"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clock, Lock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AccessRouteGuard({
  require: required = 'watch',
  actionLabel = 'access this page',
  children,
}) {
  const pathname = usePathname() || '/';
  const {
    authUser,
    authLoading,
    accessStatus,
    canWatch,
    canWrite,
    isAdmin,
    isApproved,
    refreshAccess,
    signOutUser,
  } = useAuth();

  const [refreshing, setRefreshing] = React.useState(false);

  if (authLoading) {
    if (required === 'admin') {
      return (
        <div
          className="min-h-screen w-full bg-[#080d18] text-white flex flex-col lg:flex-row"
          role="status"
          aria-busy="true"
          aria-label="Loading admin panel"
        >
          {/* Desktop Sidebar Skeleton */}
          <aside className="hidden lg:flex lg:w-60 xl:w-64 shrink-0 flex-col border-r border-white/10 bg-[#0b1120] min-h-screen">
            <div className="h-14 px-5 border-b border-white/10 flex items-center gap-2.5">
              <div className="h-6 w-6 rounded-[4px] bg-white/[0.08] animate-pulse" />
              <div className="h-4 w-28 rounded-[4px] bg-white/[0.08] animate-pulse" />
            </div>
            <div className="px-5 pt-5 pb-3">
              <div className="h-2.5 w-20 rounded-[2px] bg-white/[0.06] animate-pulse" />
            </div>
            <div className="flex-1 px-3 space-y-1.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-8 w-full rounded-[2px] bg-white/[0.05] animate-pulse" />
              ))}
              <div className="my-3 mx-3 border-t border-white/10" />
              <div className="h-8 w-3/4 rounded-[2px] bg-white/[0.04] animate-pulse" />
            </div>
            <div className="p-4 border-t border-white/10 space-y-2.5">
              <div className="h-3.5 w-24 rounded-[2px] bg-white/[0.08] animate-pulse" />
              <div className="h-3 w-36 rounded-[2px] bg-white/[0.05] animate-pulse" />
              <div className="h-8 w-full rounded-[4px] bg-white/[0.06] animate-pulse mt-2" />
            </div>
          </aside>

          {/* Mobile Header Skeleton */}
          <div className="lg:hidden bg-[#0b1120] border-b border-white/10">
            <div className="h-14 px-4 flex items-center justify-between">
              <div className="h-5 w-28 rounded-[4px] bg-white/[0.08] animate-pulse" />
              <div className="h-4 w-24 rounded-[4px] bg-white/[0.06] animate-pulse" />
            </div>
            <div className="px-4 py-2.5 flex gap-4 border-t border-white/[0.06]">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-3.5 w-16 rounded-[2px] bg-white/[0.06] animate-pulse" />
              ))}
            </div>
          </div>

          {/* Main Area Skeleton */}
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-5 sm:px-8 lg:px-10 py-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="h-6 w-36 rounded-[4px] bg-white/[0.08] animate-pulse" />
                <div className="h-3.5 w-72 max-w-full rounded-[2px] bg-white/[0.05] animate-pulse" />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-9 w-24 rounded-[4px] bg-white/[0.06] animate-pulse" />
                <div className="h-9 w-36 rounded-[4px] bg-[#7c5cff]/25 animate-pulse" />
              </div>
            </div>

            <div className="flex-1 px-5 sm:px-8 lg:px-10 py-8 space-y-10 max-w-6xl w-full">
              {/* Metric Strip Skeleton */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-t border-b border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="py-5 px-4 sm:px-5 first:pl-0 space-y-2.5">
                    <div className="h-3 w-20 rounded-[2px] bg-white/[0.06] animate-pulse" />
                    <div className="h-7 w-12 rounded-[4px] bg-white/[0.1] animate-pulse" />
                  </div>
                ))}
              </div>

              {/* Analytics Skeleton */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
                <div className="lg:col-span-7 space-y-4">
                  <div className="h-4 w-40 rounded-[2px] bg-white/[0.08] animate-pulse" />
                  <div className="space-y-3">
                    {[85, 62, 50, 74, 40, 28].map((w, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="h-3 w-24 rounded-[2px] bg-white/[0.05] animate-pulse" />
                        <div className="h-2.5 w-full bg-white/[0.04] rounded-[2px] overflow-hidden">
                          <div
                            className="h-full bg-white/[0.09] animate-pulse"
                            style={{ width: `${w}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-5 space-y-4">
                  <div className="h-4 w-44 rounded-[2px] bg-white/[0.08] animate-pulse" />
                  <div className="flex items-center gap-6 pt-2">
                    <div className="w-[156px] h-[156px] rounded-full border-[18px] border-white/[0.07] shrink-0 animate-pulse" />
                    <div className="flex-1 space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-3.5 w-full rounded-[2px] bg-white/[0.06] animate-pulse" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Table Skeleton */}
              <div className="space-y-3 border-t border-white/10 pt-6">
                <div className="h-4 w-36 rounded-[2px] bg-white/[0.08] animate-pulse" />
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="py-3 border-b border-white/[0.06] flex items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-40 rounded-[2px] bg-white/[0.08] animate-pulse" />
                      <div className="h-3 w-56 max-w-full rounded-[2px] bg-white/[0.05] animate-pulse" />
                    </div>
                    <div className="h-7 w-24 rounded-[4px] bg-white/[0.06] animate-pulse shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="min-h-screen bg-[#080d18] text-white flex flex-col"
        role="status"
        aria-busy="true"
        aria-label="Loading page"
      >
        <div className="h-14 border-b border-white/10 px-4 sm:px-8 flex items-center justify-between">
          <div className="h-5 w-32 rounded-[4px] bg-white/[0.08] animate-pulse" />
          <div className="h-3.5 w-20 rounded-[2px] bg-white/[0.06] animate-pulse" />
        </div>
        <div className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-lg border-l-2 border-[#7c5cff]/40 pl-6 py-2 space-y-4">
            <div className="h-3 w-28 rounded-[2px] bg-white/[0.07] animate-pulse" />
            <div className="h-7 w-56 rounded-[4px] bg-white/[0.1] animate-pulse" />
            <div className="h-4 w-full rounded-[2px] bg-white/[0.05] animate-pulse" />
            <div className="h-4 w-4/5 rounded-[2px] bg-white/[0.05] animate-pulse" />
            <div className="pt-2 flex gap-3">
              <div className="h-9 w-24 rounded-[4px] bg-[#7c5cff]/25 animate-pulse" />
              <div className="h-9 w-28 rounded-[4px] bg-white/[0.06] animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const allowed =
    required === 'admin'
      ? isAdmin
      : required === 'write'
        ? canWrite
        : required === 'approved'
          ? isApproved
          : canWatch;

  if (allowed) {
    return <>{children}</>;
  }

  const isGuest = !authUser;
  const isPending = Boolean(authUser) && accessStatus === 'pending';
  const isRejected = Boolean(authUser) && accessStatus === 'rejected';
  const Icon = isPending ? Clock : isGuest ? Lock : ShieldAlert;

  const title = isGuest
    ? 'Sign in required'
    : isPending
      ? 'Account pending approval'
      : isRejected
        ? 'Access revoked'
        : required === 'admin'
          ? 'Administrator access required'
          : required === 'write'
            ? 'Write permission required'
            : 'Watch permission required';

  const message = isGuest
    ? `Public browsing is available on the Home, Details, and Library pages. Sign in and receive admin approval to ${actionLabel}.`
    : isPending
      ? `Signed in as ${authUser.email || authUser.displayName}. Your account stays pending until an administrator grants permission from the Admin Panel.`
      : isRejected
        ? `Access for ${authUser.email || authUser.displayName} has been revoked by an administrator.`
        : required === 'admin'
          ? `Signed in as ${authUser.email || authUser.displayName}, which does not have administrator privileges.`
          : required === 'write'
            ? `Your account is approved, but Write access has not been granted in Admin Panel -> Permissions.`
            : `Your account is approved, but Watch access has not been granted in Admin Panel -> Permissions.`;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshAccess();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080d18] text-white flex flex-col">
      <header className="h-14 border-b border-white/10 px-4 sm:px-8 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <img src="/logo.png" alt="GaneshSpace" className="h-6 w-auto" />
          <span className="text-sm font-extrabold tracking-wider text-white">
            GANESH<span className="text-[#7c5cff]">SPACE</span>
          </span>
        </Link>
        <Link
          href="/"
          className="text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          Back to library
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg border-l-2 border-[#7c5cff] pl-6 py-2 space-y-5">
          <div className="flex items-center gap-2.5 text-[#7c5cff]">
            <Icon size={18} />
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
              Restricted Action
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
            <p className="text-sm leading-relaxed text-slate-300">{message}</p>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {isGuest ? (
              <>
                <Link
                  href={`/login?redirect=${encodeURIComponent(pathname)}`}
                  className="px-4 py-2.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href={`/signup?redirect=${encodeURIComponent(pathname)}`}
                  className="px-4 py-2.5 rounded-[4px] border border-white/20 hover:border-white/40 text-xs font-medium text-slate-200 hover:text-white transition-colors"
                >
                  Create Account
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                  {refreshing ? 'Checking...' : 'Check Status'}
                </button>
                <Link
                  href="/pending"
                  className="px-4 py-2.5 rounded-[4px] border border-white/20 hover:border-white/40 text-xs font-medium text-slate-200 hover:text-white transition-colors"
                >
                  Account Status
                </Link>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[4px] border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <LogOut size={13} />
                  Sign Out
                </button>
              </>
            )}

            <Link
              href="/"
              className="px-3 py-2.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              Return Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
