"use client";

import React, { useMemo, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';

const GENRE_COLORS = [
  '#7c5cff', '#06b6d4', '#f59e0b', '#ec4899', '#10b981', '#38bdf8',
  '#a855f7', '#f97316', '#14b8a6', '#eab308', '#fb7185', '#6366f1',
];

const NOTE_TAG_COLORS = [
  '#38bdf8', '#7c5cff', '#10b981', '#f59e0b', '#ec4899', '#a855f7', '#06b6d4',
];

const VAULT_COLORS = {
  movie: '#f59e0b',
  anime: '#7c5cff',
  webseries: '#06b6d4',
  manga: '#ec4899',
  audiostory: '#10b981',
  watchlist: '#eab308',
};

function DonutChart({ segments = [], centerLabel = '0', centerSub = 'Total' }) {
  const total = segments.reduce((sum, s) => sum + Number(s.value || 0), 0);
  const size = 156;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          segments.map((seg) => {
            const val = Number(seg.value || 0);
            if (val <= 0) return null;
            const dash = (val / total) * circumference;
            const curOffset = offset;
            offset += dash;
            return (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${Math.max(dash - 1.5, 0.5)} ${circumference}`}
                strokeDashoffset={-curOffset}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-2xl font-semibold tabular-nums text-white leading-none">{centerLabel}</span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">{centerSub}</span>
      </div>
    </div>
  );
}

export default function LibraryAnalyticsCharts({ analytics, loading, error }) {
  const [hoveredYear, setHoveredYear] = useState(null);
  const [hoveredCollection, setHoveredCollection] = useState(null);

  const maxCollectionItems = useMemo(() => {
    const list = analytics?.collections || [];
    return Math.max(1, ...list.map((c) => Number(c.items || 0)));
  }, [analytics]);

  const maxRatingCount = useMemo(() => {
    const list = analytics?.ratingDistribution || [];
    return Math.max(1, ...list.map((r) => Number(r.count || 0)));
  }, [analytics]);

  const maxGenreCount = useMemo(() => {
    const list = analytics?.genreDistribution || [];
    return Math.max(1, ...list.map((g) => Number(g.count || 0)));
  }, [analytics]);

  const maxYearCount = useMemo(() => {
    const list = analytics?.yearDistribution || [];
    return Math.max(1, ...list.map((y) => Number(y.count || 0)));
  }, [analytics]);

  if (loading && !analytics) {
    return (
      <section className="space-y-3 border-t border-white/10 pt-8">
        <div className="flex items-center gap-2.5 text-xs text-slate-400">
          <Loader2 size={15} className="animate-spin text-[#7c5cff]" />
          Loading library content analytics...
        </div>
      </section>
    );
  }

  if (error && !analytics) {
    return (
      <section className="space-y-2 border-t border-white/10 pt-8">
        <h2 className="text-sm font-semibold text-white">Library Analytics</h2>
        <p className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-amber-300">
          {error}
        </p>
      </section>
    );
  }

  if (!analytics) return null;

  const {
    summary = {},
    collections = [],
    watchProgress = {},
    statusDistribution = [],
    ratingDistribution = [],
    genreDistribution = [],
    yearDistribution = [],
    notesBreakdown = { total: 0, starred: 0, important: 0, byTag: [] },
    vault = { total: 0, byType: [] },
  } = analytics;

  const progressSegments = [
    { label: 'Completed', value: watchProgress.completed || 0, color: '#10b981' },
    { label: 'In Progress', value: watchProgress.inProgress || 0, color: '#7c5cff' },
    { label: 'Unwatched', value: watchProgress.unwatched || 0, color: '#334155' },
  ];

  const subProgressRows = [
    {
      label: 'Anime Episodes',
      done: watchProgress?.subItems?.animeEpisodes?.completed || 0,
      total: watchProgress?.subItems?.animeEpisodes?.total || 0,
      color: '#7c5cff',
    },
    {
      label: 'Web Series Episodes',
      done: watchProgress?.subItems?.webseriesEpisodes?.completed || 0,
      total: watchProgress?.subItems?.webseriesEpisodes?.total || 0,
      color: '#06b6d4',
    },
    {
      label: 'Manga Chapters',
      done: watchProgress?.subItems?.mangaChapters?.completed || 0,
      total: watchProgress?.subItems?.mangaChapters?.total || 0,
      color: '#ec4899',
    },
    {
      label: 'Audio Tracks',
      done: watchProgress?.subItems?.audioTracks?.completed || 0,
      total: watchProgress?.subItems?.audioTracks?.total || 0,
      color: '#10b981',
    },
  ];

  const statusTotal = statusDistribution.reduce((sum, s) => sum + Number(s.count || 0), 0);
  const maxVaultType = Math.max(1, ...(vault.byType || []).map((v) => Number(v.count || 0)));

  return (
    <div className="space-y-10">
      {/* 1. Library Content Summary Strip */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Library Content Analytics</h2>
            <p className="text-xs text-slate-400">
              Live breakdown across every collection, episode, chapter, track, rating, genre, and aggregate Secret Vault count.
            </p>
          </div>
          {analytics.generatedAt && (
            <span className="text-[11px] font-mono text-slate-500">
              Updated {new Date(analytics.generatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
          {[
            { label: 'Library Items', value: summary.totalLibraryItems ?? 0, sub: '8 collections', tone: 'text-white' },
            { label: 'Episodes / Ch. / Trk.', value: summary.totalSubItems ?? 0, sub: `${summary.totalEpisodes ?? 0} ep`, tone: 'text-cyan-400' },
            { label: 'Completed', value: summary.completedItems ?? 0, sub: `${summary.completionRatePercent ?? 0}% rate`, tone: 'text-emerald-400' },
            { label: 'In Progress', value: summary.inProgressItems ?? 0, sub: `${summary.unwatchedItems ?? 0} unwatched`, tone: 'text-[#7c5cff]' },
            { label: 'Average Rating', value: summary.ratedItemsCount > 0 ? summary.averageRating.toFixed(2) : '—', sub: `${summary.ratedItemsCount ?? 0} rated`, tone: 'text-amber-400' },
            { label: 'Secret Vault', value: summary.vaultTotal ?? 0, sub: 'Aggregate only', tone: 'text-rose-400' },
          ].map((m) => (
            <div key={m.label} className="py-4 px-3 sm:px-4 first:pl-0">
              <p className="text-[11px] font-medium text-slate-400">{m.label}</p>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${m.tone}`}>{m.value}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{m.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Collection Volume + Watch/Read Progress Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Collection Volume Chart */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-end justify-between border-b border-white/10 pb-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Content by Collection</h3>
              <p className="text-xs text-slate-400">Item totals with linked episodes, chapters, tracks, or movies.</p>
            </div>
            {hoveredCollection && (
              <span className="text-[11px] text-slate-300 font-mono">
                {hoveredCollection.label}: {hoveredCollection.items}
                {hoveredCollection.subUnit ? ` (${hoveredCollection.subItems} ${hoveredCollection.subUnit})` : ''}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {collections.map((col) => {
              const widthPct = col.items > 0 ? Math.max((col.items / maxCollectionItems) * 100, 2) : 0;
              return (
                <div
                  key={col.key}
                  onMouseEnter={() => setHoveredCollection(col)}
                  onMouseLeave={() => setHoveredCollection(null)}
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: col.color }}
                      />
                      <span className="font-medium text-slate-200 truncate">{col.label}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-semibold text-white">{col.items}</span>
                      {col.subUnit && col.subItems > 0 && (
                        <span className="text-[11px] text-slate-500">
                          {col.subItems.toLocaleString()} {col.subUnit}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-white/[0.06] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: col.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Watch & Read Progress Donut + Sub-item Progress */}
        <section className="lg:col-span-5 space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h3 className="text-sm font-semibold text-white">Completion &amp; Progress</h3>
            <p className="text-xs text-slate-400">Overall media completion and sub-item consumption.</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
            <DonutChart
              segments={progressSegments}
              centerLabel={`${summary.completionRatePercent ?? 0}%`}
              centerSub="Complete"
            />
            <div className="flex-1 w-full space-y-2.5 text-xs">
              {progressSegments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="font-semibold tabular-nums text-white">{seg.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-white/10">
            {subProgressRows.map((row) => {
              const pct = row.total > 0 ? Math.min(100, Math.round((row.done / row.total) * 100)) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-mono text-slate-400">
                      {row.done} / {row.total} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-white/[0.06] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 3. Status Stacked Bar + Rating Histogram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 border-t border-white/10 pt-8">
        {/* Status Distribution & Notes */}
        <section className="lg:col-span-6 space-y-5">
          <div className="border-b border-white/10 pb-2">
            <h3 className="text-sm font-semibold text-white">Status Distribution</h3>
            <p className="text-xs text-slate-400">Combined across anime, movies, web series, manga, audio, and watchlist.</p>
          </div>

          {statusTotal === 0 ? (
            <p className="text-xs text-slate-500 py-4">No tracked media status entries yet.</p>
          ) : (
            <div className="space-y-4">
              <div className="w-full h-5 flex overflow-hidden rounded-[2px] bg-white/[0.06]">
                {statusDistribution.map((s) => {
                  const pct = (s.count / statusTotal) * 100;
                  return (
                    <div
                      key={s.status}
                      title={`${s.status}: ${s.count} (${Math.round(pct)}%)`}
                      style={{ width: `${pct}%`, backgroundColor: s.color }}
                      className="h-full border-r border-[#080d18] last:border-r-0"
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-xs">
                {statusDistribution.map((s) => {
                  const pct = Math.round((s.count / statusTotal) * 100);
                  return (
                    <div key={s.status} className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-1">
                      <span className="flex items-center gap-2 text-slate-300 truncate">
                        <span className="w-2.5 h-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: s.color }} />
                        <span className="truncate">{s.status}</span>
                      </span>
                      <span className="tabular-nums font-medium text-white shrink-0">
                        {s.count} <span className="text-[10px] text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes Breakdown */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-white">Notes Breakdown</h4>
              <span className="text-[11px] font-mono text-slate-400">
                {notesBreakdown.total} total &middot; {notesBreakdown.starred} starred &middot; {notesBreakdown.important} important
              </span>
            </div>
            {(notesBreakdown.byTag || []).length === 0 ? (
              <p className="text-xs text-slate-500">No notes recorded yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {notesBreakdown.byTag.slice(0, 6).map((t, idx) => (
                  <div key={t.tag} className="border-l-2 pl-2.5 py-0.5" style={{ borderColor: NOTE_TAG_COLORS[idx % NOTE_TAG_COLORS.length] }}>
                    <p className="text-[11px] text-slate-400 truncate">{t.tag}</p>
                    <p className="text-sm font-semibold tabular-nums text-white">{t.count}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Rating Distribution Histogram */}
        <section className="lg:col-span-6 space-y-4">
          <div className="flex items-end justify-between border-b border-white/10 pb-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Rating Distribution</h3>
              <p className="text-xs text-slate-400">Effective scores using IMDb, TMDB, MAL, and user ratings.</p>
            </div>
            <span className="text-xs font-mono text-amber-400">
              Avg {summary.ratedItemsCount > 0 ? summary.averageRating.toFixed(2) : '—'}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-3 items-end h-48 pt-6 pb-2 border-b border-white/10">
            {ratingDistribution.map((r) => {
              const heightPct = r.count > 0 ? Math.max((r.count / maxRatingCount) * 100, 6) : 0;
              return (
                <div key={r.bucket} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-300">{r.count}</span>
                  <div className="w-full max-w-[42px] h-full flex items-end bg-white/[0.04] rounded-[2px] overflow-hidden">
                    <div
                      className="w-full transition-all duration-500"
                      style={{ height: `${heightPct}%`, backgroundColor: r.color }}
                      title={`${r.bucket}: ${r.count} items`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-6 gap-3 text-center">
            {ratingDistribution.map((r) => (
              <span key={r.bucket} className="text-[10px] font-mono text-slate-400">
                {r.bucket}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* 4. Top Genres + Release Year Timeline + Secret Vault Aggregate */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 border-t border-white/10 pt-8">
        {/* Top Genres */}
        <section className="lg:col-span-5 space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h3 className="text-sm font-semibold text-white">Top Genres</h3>
            <p className="text-xs text-slate-400">Most represented genres across the entire catalog.</p>
          </div>
          {genreDistribution.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No genre tags found yet.</p>
          ) : (
            <div className="space-y-2.5">
              {genreDistribution.map((g, idx) => {
                const widthPct = Math.max((g.count / maxGenreCount) * 100, 3);
                const color = GENRE_COLORS[idx % GENRE_COLORS.length];
                return (
                  <div key={g.genre} className="flex items-center gap-3 text-xs">
                    <span className="w-24 sm:w-28 truncate text-slate-300">{g.genre}</span>
                    <div className="flex-1 h-2 bg-white/[0.06] rounded-[2px] overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${widthPct}%`, backgroundColor: color }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono tabular-nums text-white">{g.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Release Year Timeline + Secret Vault Aggregate */}
        <section className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <div className="flex items-end justify-between border-b border-white/10 pb-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Release Year Timeline</h3>
                <p className="text-xs text-slate-400">Titles grouped by release year (recent 18 active years).</p>
              </div>
              {hoveredYear && (
                <span className="text-xs font-mono text-cyan-300">
                  {hoveredYear.year}: {hoveredYear.count} titles
                </span>
              )}
            </div>

            {yearDistribution.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No release years found yet.</p>
            ) : (
              <div>
                <div className="flex items-end gap-1.5 sm:gap-2 h-36 pt-4 pb-2 border-b border-white/10 overflow-x-auto">
                  {yearDistribution.map((y, idx) => {
                    const heightPct = Math.max((y.count / maxYearCount) * 100, 8);
                    const isLatest = idx === yearDistribution.length - 1;
                    return (
                      <div
                        key={y.year}
                        onMouseEnter={() => setHoveredYear(y)}
                        onMouseLeave={() => setHoveredYear(null)}
                        className="flex-1 min-w-[18px] h-full flex flex-col items-center justify-end gap-1 cursor-default"
                        title={`${y.year}: ${y.count}`}
                      >
                        <span className="text-[9px] font-mono text-slate-400 tabular-nums">{y.count}</span>
                        <div className="w-full h-full flex items-end">
                          <div
                            className="w-full rounded-t-[2px] transition-opacity"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: isLatest ? '#7c5cff' : '#06b6d4',
                              opacity: hoveredYear && hoveredYear.year !== y.year ? 0.45 : 1,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-1.5 sm:gap-2 mt-1.5 overflow-x-auto">
                  {yearDistribution.map((y) => (
                    <span key={y.year} className="flex-1 min-w-[18px] text-center text-[9px] font-mono text-slate-500">
                      {String(y.year).slice(2)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Secret Vault Aggregate (privacy-preserving counts only) */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lock size={14} className="text-rose-400" />
                <h3 className="text-sm font-semibold text-white">Secret Vault (Aggregate Counts)</h3>
              </div>
              <span className="text-xs font-mono text-rose-400 font-semibold tabular-nums">
                {vault.total} hidden items
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Only aggregate counts by media type are reported here. Titles, IDs, poster URLs, and PIN values remain hidden.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 pt-1">
              {(vault.byType || []).map((v) => {
                const widthPct = v.count > 0 ? Math.max((v.count / maxVaultType) * 100, 6) : 0;
                const color = VAULT_COLORS[v.type] || '#f43f5e';
                return (
                  <div key={v.type} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{v.label}</span>
                      <span className="font-mono font-semibold tabular-nums text-white">{v.count}</span>
                    </div>
                    <div className="w-full h-1.5 bg-white/[0.06] rounded-[2px] overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${widthPct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
