"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { formatShortDate } from '../../lib/auth/authClient';

function AuditLogsContent() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/logs', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load audit log.');
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      setError(err?.message || 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <AdminShell
      title="Audit Log"
      subtitle="Chronological record of account approvals, permission grants, and revocations."
      actions={
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[4px] border border-white/15 hover:border-white/35 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      }
    >
      <div className="max-w-6xl space-y-4">
        {error && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300">
            {error}
          </div>
        )}

        {loading && logs.length === 0 ? (
          <div className="py-16 flex items-center gap-2 text-xs text-slate-400">
            <Loader2 size={16} className="animate-spin text-[#7c5cff]" />
            Loading audit log...
          </div>
        ) : logs.length === 0 ? (
          <p className="py-12 text-xs text-slate-500">
            No permission updates have been logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4">Target User</th>
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Changes</th>
                  <th className="py-2.5">Changed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.015]">
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatShortDate(log.createdAt)}
                    </td>
                    <td className="py-3 pr-4 text-white font-medium">
                      {log.targetEmail || log.targetUid}
                    </td>
                    <td className="py-3 pr-4 text-slate-300">
                      {String(log.action || 'update').replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 pr-4 text-slate-300">
                      {log.summary || '—'}
                    </td>
                    <td className="py-3 text-slate-400">
                      {log.actorEmail || log.actorUid}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export default function AdminLogsPage() {
  return (
    <AdminGuard>
      <AuditLogsContent />
    </AdminGuard>
  );
}
