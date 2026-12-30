"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, RefreshCw, RotateCcw, Save } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import {
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_DEFINITIONS,
  normalizeHomeSections,
  writeHomeSectionsCacheClient,
} from '../../lib/homeSections';
import { formatShortDate } from '../../lib/auth/authClient';

function ManageHomeContent() {
  const [sections, setSections] = useState({ ...DEFAULT_HOME_SECTIONS });
  const [savedSections, setSavedSections] = useState({ ...DEFAULT_HOME_SECTIONS });
  const [updatedAt, setUpdatedAt] = useState(null);
  const [updatedByEmail, setUpdatedByEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSections = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/home-sections', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load Home section settings.');
      }
      const next = normalizeHomeSections(data.sections);
      setSections(next);
      setSavedSections(next);
      setUpdatedAt(data.updatedAt || null);
      setUpdatedByEmail(data.updatedByEmail || null);
      writeHomeSectionsCacheClient(next);
    } catch (err) {
      setError(err?.message || 'Unable to load Home section settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSections();
  }, [loadSections]);

  const toggleSection = (key) => {
    setNotice('');
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAll = (value) => {
    setNotice('');
    const next = {};
    for (const def of HOME_SECTION_DEFINITIONS) {
      next[def.key] = value;
    }
    setSections(next);
  };

  const isDirty = useMemo(
    () => HOME_SECTION_DEFINITIONS.some((def) => Boolean(sections[def.key]) !== Boolean(savedSections[def.key])),
    [sections, savedSections]
  );

  const visibleCount = useMemo(
    () => HOME_SECTION_DEFINITIONS.filter((def) => Boolean(sections[def.key])).length,
    [sections]
  );

  const groupedDefinitions = useMemo(() => {
    const groups = new Map();
    for (const def of HOME_SECTION_DEFINITIONS) {
      if (!groups.has(def.group)) groups.set(def.group, []);
      groups.get(def.group).push(def);
    }
    return Array.from(groups.entries());
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/home-sections', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to save Home section settings.');
      }
      const next = normalizeHomeSections(data.sections);
      setSections(next);
      setSavedSections(next);
      setUpdatedAt(data.updatedAt || null);
      setUpdatedByEmail(data.updatedByEmail || null);
      writeHomeSectionsCacheClient(next);
      setNotice('Home page section visibility saved.');
    } catch (err) {
      setError(err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      title="Manage Home Sections"
      subtitle="Control which shelves and discovery rows appear on the GaneshSpace home page."
      actions={
        <>
          <button
            type="button"
            onClick={() => void loadSections()}
            disabled={loading || saving}
            className="h-9 px-3.5 rounded-[4px] border border-white/15 hover:border-white/30 bg-[#0b1120] text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setAll(true)}
            disabled={loading || saving}
            className="h-9 px-3.5 rounded-[4px] border border-white/15 hover:border-white/30 bg-[#0b1120] text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw size={13} />
            <span>Show All</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || saving || !isDirty}
            className="h-9 px-4 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </>
      }
    >
      <div className="max-w-4xl space-y-8">
        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border border-white/10 bg-[#0b1120] divide-y sm:divide-y-0 sm:divide-x divide-white/10">
          <div className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Visible Sections
            </p>
            <p className="text-2xl font-semibold text-white mt-1 tabular-nums">
              {visibleCount} <span className="text-sm font-normal text-slate-500">/ {HOME_SECTION_DEFINITIONS.length}</span>
            </p>
          </div>
          <div className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Hidden Sections
            </p>
            <p className="text-2xl font-semibold text-white mt-1 tabular-nums">
              {HOME_SECTION_DEFINITIONS.length - visibleCount}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Last Updated
            </p>
            <p className="text-sm font-medium text-slate-200 mt-1.5 truncate">
              {updatedAt ? formatShortDate(updatedAt) : 'Default (all visible)'}
            </p>
            {updatedByEmail && (
              <p className="text-[11px] text-slate-500 truncate mt-0.5">{updatedByEmail}</p>
            )}
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 border border-rose-500/40 bg-rose-950/20 text-xs text-rose-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="px-4 py-3 border border-emerald-500/40 bg-emerald-950/20 text-xs text-emerald-300 flex items-center gap-2">
            <Check size={14} />
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-16 bg-white/[0.03] border border-white/10 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {groupedDefinitions.map(([groupName, defs]) => (
              <section key={groupName} className="space-y-0 border border-white/10 bg-[#0b1120]">
                <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {groupName}
                  </h2>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {defs.filter((d) => sections[d.key]).length} of {defs.length} visible
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {defs.map((def) => {
                    const enabled = Boolean(sections[def.key]);
                    const changed = enabled !== Boolean(savedSections[def.key]);

                    return (
                      <div
                        key={def.key}
                        className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-sm font-medium ${enabled ? 'text-white' : 'text-slate-400'}`}>
                              {def.label}
                            </span>
                            {changed && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                                Unsaved
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 leading-relaxed">
                            {def.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleSection(def.key)}
                          aria-pressed={enabled}
                          className={`shrink-0 h-8 px-3 rounded-[4px] border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                            enabled
                              ? 'border-[#7c5cff]/60 bg-[#7c5cff]/15 text-white hover:bg-[#7c5cff]/25'
                              : 'border-white/15 bg-transparent text-slate-400 hover:text-white hover:border-white/30'
                          }`}
                        >
                          {enabled ? <Eye size={13} className="text-[#a78bfa]" /> : <EyeOff size={13} />}
                          <span>{enabled ? 'Shown' : 'Hidden'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
              <p className="text-xs text-slate-500">
                Changes apply globally on the Home page. The Hero banner and navbar remain always visible.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSections({ ...savedSections })}
                  disabled={!isDirty || saving}
                  className="h-9 px-3.5 rounded-[4px] border border-white/15 hover:border-white/30 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                >
                  Revert
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!isDirty || saving}
                  className="h-9 px-4 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-45"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export default function AdminManagePage() {
  return (
    <AdminGuard>
      <ManageHomeContent />
    </AdminGuard>
  );
}
