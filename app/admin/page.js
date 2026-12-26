"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2, RefreshCw } from 'lucide-react';
import AdminGuard from '../components/admin/AdminGuard';
import AdminShell from '../components/admin/AdminShell';
import LibraryAnalyticsCharts from '../components/admin/LibraryAnalyticsCharts';
import { formatShortDate } from '../lib/auth/authClient';

function AdminOverviewContent() {
  const [stats, setStats] = useState(null);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAnalytics = useCallback(async ({ forceRefresh = false } = {}) => {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const url = forceRefresh ? '/api/admin/library-analytics?refresh=1' : '/api/admin/library-analytics';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load library analytics.');
      }
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(err?.message || 'Unable to load library analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async ({ forceRefresh = false } = {}) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load overview.');
      }
      setStats(data.stats);
      setPendingUsers(Array.isArray(data.pendingUsers) ? data.pendingUsers : []);
      setRecentLogs(Array.isArray(data.recentLogs) ? data.recentLogs : []);
    } catch (err) {
      setError(err?.message || 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
    void loadAnalytics({ forceRefresh });
  }, [loadAnalytics]);

  useEffect(() => {
    void loadOverview({ forceRefresh: false });
  }, [loadOverview]);

  const handleQuickAction = async (user, payload, label) => {
    setBusyUid(user.uid);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/permissions/${encodeURIComponent(user.uid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          providers: user.providers,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Update failed.');
      }
      setNotice(`${label}: ${user.email || user.displayName}`);
      await loadOverview();
    } catch (err) {
      setError(err?.message || 'Failed to update account.');
    } finally {
      setBusyUid('');
    }
  };

  return (
    <AdminShell
      title="Overview"
      subtitle="Pending approvals, active permissions, and recent administrator activity."
      actions={
        <>
          <button
            type="button"
            onClick={() => loadOverview({ forceRefresh: true })}
            disabled={loading || analyticsLoading}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[4px] border border-white/15 hover:border-white/35 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={(loading || analyticsLoading) ? 'animate-spin' : ''} />
            Refresh
          </button>
          <Link
            href="/admin/permissions"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors"
          >
            Manage Permissions
            <ArrowRight size={13} />
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-6 border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="mb-6 border-l-2 border-emerald-500 pl-3 py-1 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {loading && !stats ? (
        <div className="py-16 flex items-center gap-2.5 text-xs text-slate-400">
          <Loader2 size={16} className="animate-spin text-[#7c5cff]" />
          Loading overview...
        </div>
      ) : (
        <div className="space-y-10 max-w-6xl">
          {/* Flat hairline-divided metric strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-t border-b border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
            {[
              { label: 'Total Accounts', value: stats?.totalUsers ?? 0, tone: 'text-white' },
              { label: 'Pending Approval', value: stats?.pending ?? 0, tone: 'text-amber-400' },
              { label: 'Watch Enabled', value: stats?.watchEnabled ?? 0, tone: 'text-white' },
              { label: 'Write Enabled', value: stats?.writeEnabled ?? 0, tone: 'text-[#7c5cff]' },
              { label: 'Administrators', value: stats?.admins ?? 0, tone: 'text-emerald-400' },
            ].map((m) => (
              <div key={m.label} className="py-5 px-4 sm:px-5 first:pl-0">
                <p className="text-[11px] font-medium text-slate-400">{m.label}</p>
                <p className={`mt-1.5 text-2xl font-semibold tabular-nums ${m.tone}`}>
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          {/* Library Content Analytics Charts */}
          <LibraryAnalyticsCharts
            analytics={analytics}
            loading={analyticsLoading}
            error={analyticsError}
          />

          {/* Pending Approvals Queue */}
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold text-white">Pending Approvals</h2>
                <p className="text-xs text-slate-400">
                  Signed-up accounts awaiting Watch or Write access before they can play or edit media.
                </p>
              </div>
              <Link
                href="/admin/permissions?filter=pending"
                className="text-xs font-medium text-[#7c5cff] hover:text-white transition-colors shrink-0"
              >
                View all &rarr;
              </Link>
            </div>

            {pendingUsers.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">
                No accounts are currently waiting for approval.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-medium text-slate-400">
                      <th className="py-2.5 pr-4">Account</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Requested</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {pendingUsers.map((u) => {
                      const busy = busyUid === u.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-white/[0.02]">
                          <td className="py-3 pr-4">
                            <p className="font-medium text-white">{u.displayName || 'Unnamed'}</p>
                            <p className="text-[11px] text-slate-400">{u.email || u.uid}</p>
                          </td>
                          <td className="py-3 pr-4 text-slate-400">
                            {(u.providers || []).join(', ') || 'email'}
                          </td>
                          <td className="py-3 pr-4 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                            {formatShortDate(u.requestedAt)}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleQuickAction(
                                    u,
                                    { status: 'approved', canWatch: true, canWrite: false, isAdmin: false },
                                    'Approved Watch access'
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-[4px] border border-white/20 hover:border-white/40 text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Approve Watch
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleQuickAction(
                                    u,
                                    { status: 'approved', canWatch: true, canWrite: true, isAdmin: false },
                                    'Granted Write access'
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-[11px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Grant Write
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleQuickAction(
                                    u,
                                    { status: 'rejected', canWatch: false, canWrite: false, isAdmin: false },
                                    'Revoked access'
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-[4px] border border-rose-500/35 hover:bg-rose-500/10 text-[11px] font-medium text-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Revoke
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent Audit Activity */}
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold text-white">Recent Activity</h2>
                <p className="text-xs text-slate-400">Latest permission and approval changes.</p>
              </div>
              <Link
                href="/admin/logs"
                className="text-xs font-medium text-[#7c5cff] hover:text-white transition-colors shrink-0"
              >
                Full log &rarr;
              </Link>
            </div>

            {recentLogs.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">No permission changes recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06] text-xs">
                {recentLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="font-medium text-white">{log.targetEmail || log.targetUid}</span>
                      <span className="text-slate-500 mx-2">&mdash;</span>
                      <span className="text-slate-300">{log.summary}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {formatShortDate(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AdminShell>
  );
}

export default function AdminOverviewPage() {
  return (
    <AdminGuard>
      <AdminOverviewContent />
    </AdminGuard>
  );
}
