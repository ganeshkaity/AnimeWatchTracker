"use client";

import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X, Check } from 'lucide-react';

const ORDER_OPTIONS = [
  { value: 'most-popular', label: 'Most Popular' },
  { value: 'top-rated', label: 'Top Rated' },
  { value: 'latest', label: 'Latest' },
  { value: 'top-weekly', label: 'Top Weekly' },
  { value: 'top-monthly', label: 'Top Monthly' },
  { value: 'longest', label: 'Longest' },
  { value: 'shortest', label: 'Shortest' },
];

export default function EpornerFilterMenu({
  filters,
  onApply,
  onClear,
  defaultOrder = 'most-popular',
  defaultLq = '1',
  inlineActions = null,
  rightNote = null,
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({
    min: filters.min || '',
    max: filters.max || '',
    lq: filters.lq ?? defaultLq,
    after: filters.after || '',
    before: filters.before || '',
    order: filters.order || defaultOrder,
  });

  useEffect(() => {
    setDraft({
      min: filters.min || '',
      max: filters.max || '',
      lq: filters.lq ?? defaultLq,
      after: filters.after || '',
      before: filters.before || '',
      order: filters.order || defaultOrder,
    });
  }, [filters, defaultOrder, defaultLq]);

  const activeCount = [
    filters.min,
    filters.max,
    filters.after,
    filters.before,
    filters.lq && filters.lq !== defaultLq ? filters.lq : '',
    filters.order && filters.order !== defaultOrder ? filters.order : '',
  ].filter(Boolean).length;

  const handleApply = (e) => {
    e.preventDefault();
    onApply({
      min: draft.min.trim(),
      max: draft.max.trim(),
      lq: draft.lq,
      after: draft.after.trim(),
      before: draft.before.trim(),
      order: draft.order,
    });
    setOpen(false);
  };

  const handleReset = () => {
    setDraft({
      min: '',
      max: '',
      lq: defaultLq,
      after: '',
      before: '',
      order: defaultOrder,
    });
    onClear();
    setOpen(false);
  };

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={`px-3 py-1.5 rounded-sm border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              open || activeCount > 0
                ? 'bg-red-600/20 border-red-500/60 text-white'
                : 'bg-[#14161d] hover:bg-[#1e212b] border-white/15 text-neutral-200'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Filters{activeCount > 0 ? ` (${activeCount})` : ''}</span>
          </button>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="px-2.5 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/10 text-xs font-semibold text-neutral-300 hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X size={12} />
              <span>Reset</span>
            </button>
          )}

          {inlineActions}
        </div>

        {rightNote}
      </div>

      {open && (
        <form
          onSubmit={handleApply}
          className="mt-3 p-4 rounded-sm bg-[#101218] border border-white/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Min Duration (min)
            </label>
            <input
              type="number"
              min="0"
              placeholder="e.g. 10"
              value={draft.min}
              onChange={(e) => setDraft((d) => ({ ...d, min: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#0a0b0e] border border-white/15 focus:border-red-500 text-xs text-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Max Duration (min)
            </label>
            <input
              type="number"
              min="0"
              placeholder="e.g. 45"
              value={draft.max}
              onChange={(e) => setDraft((d) => ({ ...d, max: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#0a0b0e] border border-white/15 focus:border-red-500 text-xs text-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Added After (Year)
            </label>
            <input
              type="text"
              placeholder="e.g. 2018 or 2022-01-01"
              value={draft.after}
              onChange={(e) => setDraft((d) => ({ ...d, after: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#0a0b0e] border border-white/15 focus:border-red-500 text-xs text-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Added Before (Year)
            </label>
            <input
              type="text"
              placeholder="e.g. 2026"
              value={draft.before}
              onChange={(e) => setDraft((d) => ({ ...d, before: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#0a0b0e] border border-white/15 focus:border-red-500 text-xs text-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Sort Order
            </label>
            <select
              value={draft.order}
              onChange={(e) => setDraft((d) => ({ ...d, order: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-sm bg-[#0a0b0e] border border-white/15 focus:border-red-500 text-xs text-white focus:outline-none cursor-pointer"
            >
              {ORDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-neutral-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.lq === '0'}
                onChange={(e) => setDraft((d) => ({ ...d, lq: e.target.checked ? '0' : '1' }))}
                className="accent-red-600 w-3.5 h-3.5"
              />
              <span>No Low Quality (HD)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-3 py-1.5 rounded-sm bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check size={13} /> Apply
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 rounded-sm bg-[#14161d] hover:bg-[#1e212b] border border-white/15 text-xs font-semibold text-neutral-300 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
