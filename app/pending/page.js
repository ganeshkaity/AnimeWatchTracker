"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Clock, Loader2, LogOut, RefreshCw, ShieldAlert, X } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { useAuth } from '../context/AuthContext';
import { formatShortDate, getAccessStatusLabel } from '../lib/auth/authClient';

export default function PendingStatusPage() {
  const router = useRouter();
  const {
    authUser,
    authLoading,
    access,
    accessRecord,
    accessStatus,
    isApproved,
    isAdmin,
    sessionSource,
    offlineVerified,
    refreshAccess,
    signOutUser,
  } = useAuth();

  const [checking, setChecking] = useState(false);
  const [checkedNote, setCheckedNote] = useState('');

  const handleRefresh = async () => {
    setChecking(true);
    setCheckedNote('');
    try {
      const data = await refreshAccess();
      if (data?.access?.isApproved) {
        setCheckedNote('Access has been approved.');
      } else if (data?.access?.status === 'rejected') {
        setCheckedNote('Access is currently revoked.');
      } else {
        setCheckedNote('Still awaiting administrator approval.');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    router.replace('/login');
  };

  if (authLoading) {
    return (
      <AuthShell>
        <div className="py-16 flex flex-col items-center gap-3">
          <Loader2 size={20} className="animate-spin text-[#7c5cff]" />
          <p className="text-xs text-slate-400">Checking account status...</p>
        </div>
      </AuthShell>
    );
  }

  if (!authUser) {
    return (
      <AuthShell>
        <div className="space-y-5">
          <h1 className="text-2xl font-semibold tracking-tight text-white">Not signed in</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Sign in or create an account to request Watch or Write access.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/login"
              className="px-4 py-2.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2.5 rounded-[4px] border border-white/20 hover:border-white/40 text-xs font-medium text-white transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  const isRejected = accessStatus === 'rejected';
  const Icon = isApproved ? Check : isRejected ? ShieldAlert : Clock;
  const accentColor = isApproved
    ? 'text-emerald-400 border-emerald-500'
    : isRejected
      ? 'text-rose-400 border-rose-500'
      : 'text-amber-400 border-amber-500';

  const heading = isApproved
    ? 'Access approved'
    : isRejected
      ? 'Access revoked'
      : 'Approval pending';

  const subtitle = isApproved
    ? 'Your account is approved. Permissions granted to your account are listed below.'
    : isRejected
      ? 'An administrator has revoked access for this account. You may continue browsing public pages.'
      : 'Your account is registered and waiting for an administrator to approve permissions in Admin Panel -> Permissions.';

  return (
    <AuthShell>
      <div className="space-y-6">
        <div className={`border-l-2 pl-4 space-y-1.5 ${accentColor}`}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
            <Icon size={14} />
            <span>{getAccessStatusLabel(accessStatus)}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{heading}</h1>
          <p className="text-sm text-slate-400 leading-relaxed">{subtitle}</p>
        </div>

        <dl className="divide-y divide-white/10 border-t border-b border-white/10 text-xs">
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Account</dt>
            <dd className="text-white font-medium truncate">{authUser.email || authUser.displayName}</dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Name</dt>
            <dd className="text-white">{authUser.displayName || '—'}</dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Requested</dt>
            <dd className="text-slate-300 font-mono text-[11px]">{formatShortDate(accessRecord?.requestedAt)}</dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Watch Access</dt>
            <dd className={`inline-flex items-center gap-1 font-medium ${access.canWatch ? 'text-emerald-400' : 'text-slate-500'}`}>
              {access.canWatch ? <Check size={13} /> : <X size={13} />}
              {access.canWatch ? 'Enabled' : 'Not granted'}
            </dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Write Access</dt>
            <dd className={`inline-flex items-center gap-1 font-medium ${access.canWrite ? 'text-emerald-400' : 'text-slate-500'}`}>
              {access.canWrite ? <Check size={13} /> : <X size={13} />}
              {access.canWrite ? 'Enabled' : 'Not granted'}
            </dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Admin Panel</dt>
            <dd className={`inline-flex items-center gap-1 font-medium ${isAdmin ? 'text-emerald-400' : 'text-slate-500'}`}>
              {isAdmin ? <Check size={13} /> : <X size={13} />}
              {isAdmin ? 'Enabled' : 'Not granted'}
            </dd>
          </div>
          {offlineVerified && (
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-400">Session Verification</dt>
              <dd className="text-amber-300 font-medium text-[11px]">
                Offline verified ({sessionSource === 'offline-disk' ? 'local cache' : 'signed cookie'})
              </dd>
            </div>
          )}
        </dl>

        {checkedNote && (
          <p className="text-xs text-slate-300">{checkedNote}</p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
            {checking ? 'Checking...' : 'Refresh Status'}
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              className="px-4 py-2.5 rounded-[4px] border border-white/20 hover:border-white/40 text-xs font-medium text-white transition-colors"
            >
              Open Admin Panel
            </Link>
          )}

          <Link
            href="/"
            className="px-4 py-2.5 rounded-[4px] border border-white/15 hover:border-white/35 text-xs font-medium text-slate-200 hover:text-white transition-colors"
          >
            Browse Library
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[4px] border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            Sign Out
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
