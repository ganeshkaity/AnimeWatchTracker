"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Loader2, Lock, RefreshCw, Search } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { useAuth } from '../../context/AuthContext';
import { formatShortDate } from '../../lib/auth/authClient';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'write', label: 'Write Access' },
  { id: 'admin', label: 'Admins' },
  { id: 'rejected', label: 'Revoked' },
];

function PermissionsManager() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams?.get('filter') || 'all';
  const { authUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [filter, setFilter] = useState(
    FILTER_TABS.some((t) => t.id === initialFilter) ? initialFilter : 'all'
  );
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load users.');
      }
      const list = Array.isArray(data.users) ? data.users : [];
      setUsers(list);
      const nextDrafts = {};
      list.forEach((u) => {
        nextDrafts[u.uid] = {
          status: u.status,
          canWatch: Boolean(u.canWatch),
          canWrite: Boolean(u.canWrite),
          isAdmin: Boolean(u.isAdmin),
          note: u.note || '',
        };
      });
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err?.message || 'Unable to load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const updateDraft = (uid, patch) => {
    setDrafts((prev) => {
      const cur = prev[uid] || { status: 'pending', canWatch: false, canWrite: false, isAdmin: false, note: '' };
      const next = { ...cur, ...patch };
      if (patch.status && patch.status !== 'approved') {
        next.canWatch = false;
        next.canWrite = false;
        next.isAdmin = false;
      }
      if (patch.isAdmin === true) {
        next.status = 'approved';
        next.canWatch = true;
        next.canWrite = true;
      }
      if (patch.canWrite === true) {
        next.status = 'approved';
        next.canWatch = true;
      }
      if (patch.canWatch === true && next.status !== 'approved') {
        next.status = 'approved';
      }
      return { ...prev, [uid]: next };
    });
  };

  const isDirty = (u) => {
    const d = drafts[u.uid];
    if (!d) return false;
    return (
      d.status !== u.status ||
      Boolean(d.canWatch) !== Boolean(u.canWatch) ||
      Boolean(d.canWrite) !== Boolean(u.canWrite) ||
      Boolean(d.isAdmin) !== Boolean(u.isAdmin) ||
      String(d.note || '') !== String(u.note || '')
    );
  };

  const saveUserPermissions = async (u, overridePayload = null) => {
    const payload = overridePayload || drafts[u.uid];
    if (!payload) return;

    setSavingUid(u.uid);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/permissions/${encodeURIComponent(u.uid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: u.email,
          displayName: u.displayName,
          photoURL: u.photoURL,
          providers: u.providers,
          status: payload.status,
          canWatch: Boolean(payload.canWatch),
          canWrite: Boolean(payload.canWrite),
          isAdmin: Boolean(payload.isAdmin),
          note: payload.note || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to save permissions.');
      }
      const updated = data.user;
      setUsers((prev) =>
        prev.map((row) => (row.uid === u.uid ? { ...row, ...updated } : row))
      );
      setDrafts((prev) => ({
        ...prev,
        [u.uid]: {
          status: updated.status,
          canWatch: Boolean(updated.canWatch),
          canWrite: Boolean(updated.canWrite),
          isAdmin: Boolean(updated.isAdmin),
          note: updated.note || '',
        },
      }));
      setNotice(`Saved permissions for ${u.email || u.displayName}.`);
    } catch (err) {
      setError(err?.message || 'Could not update user permissions.');
    } finally {
      setSavingUid('');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'pending' && u.status !== 'pending') return false;
      if (filter === 'approved' && u.status !== 'approved') return false;
      if (filter === 'write' && !u.canWrite) return false;
      if (filter === 'admin' && !u.isAdmin) return false;
      if (filter === 'rejected' && u.status !== 'rejected') return false;

      if (!q) return true;
      return (
        String(u.displayName || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.uid || '').toLowerCase().includes(q)
      );
    });
  }, [users, filter, search]);

  const counts = useMemo(
    () => ({
      all: users.length,
      pending: users.filter((u) => u.status === 'pending').length,
      approved: users.filter((u) => u.status === 'approved').length,
      write: users.filter((u) => u.canWrite).length,
      admin: users.filter((u) => u.isAdmin).length,
      rejected: users.filter((u) => u.status === 'rejected').length,
    }),
    [users]
  );

  return (
    <AdminShell
      title="Permissions"
      subtitle="Approve pending accounts and grant Watch, Write, or Administrator access."
      actions={
        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[4px] border border-white/15 hover:border-white/35 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      }
    >
      <div className="space-y-6 max-w-6xl">
        {error && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="border-l-2 border-emerald-500 pl-3 py-1 text-xs text-emerald-300 flex items-center gap-1.5">
            <Check size={13} />
            <span>{notice}</span>
          </div>
        )}

        {/* Filter underline tabs + rectangular search input */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#7c5cff] text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 text-[11px] font-mono text-slate-500">
                    {counts[tab.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 pb-2">
            <Search size={14} className="absolute left-3 top-[11px] text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or UID..."
              className="w-full h-9 pl-9 pr-3 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-xs text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Permissions legend */}
        <p className="text-[11px] text-slate-500 leading-relaxed">
          <strong className="text-slate-300 font-medium">Watch</strong> allows playback, readers, audio players, and local streaming.{' '}
          <strong className="text-slate-300 font-medium">Write</strong> grants adding, editing, deleting, syncing, folder management, and uploads (automatically enables Watch).{' '}
          <strong className="text-slate-300 font-medium">Admin</strong> grants full access including this Admin Panel.
        </p>

        {loading && users.length === 0 ? (
          <div className="py-16 flex items-center gap-2.5 text-xs text-slate-400">
            <Loader2 size={16} className="animate-spin text-[#7c5cff]" />
            Loading accounts...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-500 border-b border-white/10">
            No accounts match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 px-2 text-center">Watch</th>
                  <th className="py-2.5 px-2 text-center">Write</th>
                  <th className="py-2.5 px-2 text-center">Admin</th>
                  <th className="py-2.5 pr-4">Last Active</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {filteredUsers.map((u) => {
                  const d = drafts[u.uid] || u;
                  const busy = savingUid === u.uid;
                  const dirty = isDirty(u);
                  const isSelf = authUser?.uid === u.uid;
                  const locked = Boolean(u.isOwner);

                  return (
                    <tr key={u.uid} className="hover:bg-white/[0.015] align-middle">
                      <td className="py-3.5 pr-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white truncate">
                              {u.displayName || 'Unnamed'}
                            </span>
                            {locked && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#7c5cff]">
                                <Lock size={10} /> Owner
                              </span>
                            )}
                            {isSelf && !locked && (
                              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {u.email || u.uid}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {(u.providers || []).join(', ') || 'email'}
                            {!u.hasVisitedWatchAnime && ' · Not yet signed in here'}
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 pr-4">
                        {locked ? (
                          <span className="text-xs font-medium text-emerald-400">Approved</span>
                        ) : (
                          <select
                            value={d.status}
                            disabled={busy}
                            onChange={(e) => {
                              const nextStatus = e.target.value;
                              if (isSelf && nextStatus !== 'approved') return;
                              updateDraft(u.uid, { status: nextStatus });
                            }}
                            className="h-8 px-2 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-xs text-white focus:outline-none cursor-pointer"
                          >
                            <option value="pending">Pending</option>
                            <option value="approved">Approved</option>
                            <option value="rejected">Revoked</option>
                          </select>
                        )}
                      </td>

                      <td className="py-3.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={locked ? true : Boolean(d.canWatch)}
                          disabled={locked || busy || d.isAdmin}
                          onChange={(e) => updateDraft(u.uid, { canWatch: e.target.checked })}
                          aria-label={`Watch permission for ${u.email || u.displayName}`}
                          className="w-4 h-4 accent-[#7c5cff] cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>

                      <td className="py-3.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={locked ? true : Boolean(d.canWrite)}
                          disabled={locked || busy || d.isAdmin}
                          onChange={(e) => updateDraft(u.uid, { canWrite: e.target.checked })}
                          aria-label={`Write permission for ${u.email || u.displayName}`}
                          className="w-4 h-4 accent-[#7c5cff] cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>

                      <td className="py-3.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={locked ? true : Boolean(d.isAdmin)}
                          disabled={locked || busy || isSelf}
                          onChange={(e) => updateDraft(u.uid, { isAdmin: e.target.checked })}
                          aria-label={`Admin permission for ${u.email || u.displayName}`}
                          className="w-4 h-4 accent-[#7c5cff] cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>

                      <td className="py-3.5 pr-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {formatShortDate(u.lastLoginAt || u.requestedAt)}
                      </td>

                      <td className="py-3.5 text-right whitespace-nowrap">
                        {locked ? (
                          <span className="text-[11px] text-slate-500">Locked</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {u.status === 'pending' && !dirty && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  saveUserPermissions(u, {
                                    status: 'approved',
                                    canWatch: true,
                                    canWrite: true,
                                    isAdmin: false,
                                    note: d.note || '',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-[11px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Grant Write
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy || !dirty}
                              onClick={() => saveUserPermissions(u)}
                              className={`px-3 py-1.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                dirty
                                  ? 'bg-[#7c5cff] hover:bg-[#6b4bf5] text-white'
                                  : 'border border-white/15 text-slate-400'
                              }`}
                            >
                              {busy ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export default function AdminPermissionsPage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <AdminShell title="Permissions" subtitle="Loading permission matrix...">
            <div className="py-12 flex items-center gap-2 text-xs text-slate-400">
              <Loader2 size={15} className="animate-spin text-[#7c5cff]" />
              Loading...
            </div>
          </AdminShell>
        }
      >
        <PermissionsManager />
      </Suspense>
    </AdminGuard>
  );
}
