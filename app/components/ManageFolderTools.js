"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check, Clock, Film, Folder, Image as ImageIcon, Loader2, Plus, Scissors,
  Square, Trash2, X, AlertTriangle, RefreshCw, Copy
} from 'lucide-react';
import { getSubfolder } from '../utils/parser';

function getItemFolderLabel(it, rootFolderPath = '') {
  if (!it) return 'Root';
  if (it.filePath && rootFolderPath) {
    const sub = getSubfolder(it.filePath, rootFolderPath);
    if (sub) return sub;
  }
  if (it.filePath) {
    const parts = String(it.filePath).replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.length >= 2) {
      return parts[parts.length - 2];
    }
  }
  if (it.seasonNumber) return `Season ${it.seasonNumber}`;
  return 'Root';
}

function formatBytes(bytes = 0) {
  const n = Number(bytes || 0);
  if (n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDurationCompact(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!Number.isFinite(s) || s <= 0) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export function formatMmSs(seconds) {
  if (seconds === null || seconds === undefined || seconds === '' || isNaN(Number(seconds))) return '';
  const total = Math.max(0, Math.floor(Number(seconds)));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseTimeToSeconds(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : null;
  }
  const parts = trimmed.split(':').map((p) => Number(p.trim()));
  if (parts.some((p) => isNaN(p) || p < 0)) return NaN;
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return NaN;
}

export default function ManageFolderTools({
  items = [],
  mediaLabel = 'Episode',
  title = '',
  rootFolderPath = '',
  onSaveIntroOutro,
  buttonClassName = '',
  hideButtons = false,
  openVtt,
  onOpenVttChange,
  openIo,
  onOpenIoChange,
}) {
  const localItems = useMemo(
    () =>
      (Array.isArray(items) ? items : []).filter(
        (it) => it?.id && it?.filePath && !String(it.filePath).startsWith('youtube://')
      ),
    [items]
  );

  // ── Folder / Season Filters ────────────────────────────────────────────────
  const [vttFolderFilter, setVttFolderFilter] = useState('ALL');
  const [ioFolderFilter, setIoFolderFilter] = useState('ALL');

  const vttFolders = useMemo(() => {
    const counts = new Map();
    for (const it of localItems) {
      const label = getItemFolderLabel(it, rootFolderPath);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [localItems, rootFolderPath]);

  const filteredVttItems = useMemo(() => {
    if (vttFolderFilter === 'ALL') return localItems;
    return localItems.filter((it) => getItemFolderLabel(it, rootFolderPath) === vttFolderFilter);
  }, [localItems, vttFolderFilter, rootFolderPath]);

  const ioFolders = useMemo(() => {
    const counts = new Map();
    for (const it of items || []) {
      if (!it?.id) continue;
      const label = getItemFolderLabel(it, rootFolderPath);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [items, rootFolderPath]);

  const filteredIoItems = useMemo(() => {
    const all = (Array.isArray(items) ? items : []).filter((it) => it?.id);
    if (ioFolderFilter === 'ALL') return all;
    return all.filter((it) => getItemFolderLabel(it, rootFolderPath) === ioFolderFilter);
  }, [items, ioFolderFilter, rootFolderPath]);

  // ── VTT Modal State (supports optional controlled mode) ─────────────────────
  const [internalVttOpen, setInternalVttOpen] = useState(false);
  const vttOpen = typeof openVtt === 'boolean' ? openVtt : internalVttOpen;
  const setVttOpen = useCallback((next) => {
    const resolved = typeof next === 'function' ? next(vttOpen) : next;
    if (onOpenVttChange) onOpenVttChange(resolved);
    if (typeof openVtt !== 'boolean') setInternalVttOpen(resolved);
  }, [vttOpen, onOpenVttChange, openVtt]);
  const [vttStatuses, setVttStatuses] = useState({});
  const [loadingStatuses, setLoadingStatuses] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const [intervalSec, setIntervalSec] = useState(10);
  const [startTimeStr, setStartTimeStr] = useState('00:00');
  const [endTimeStr, setEndTimeStr] = useState('');
  const [thumbWidth, setThumbWidth] = useState(160);
  const [gridSpec, setGridSpec] = useState('5x5');
  const [jpegQuality, setJpegQuality] = useState(6);

  const [generating, setGenerating] = useState(false);
  const [progressMap, setProgressMap] = useState({});
  const [batchMeta, setBatchMeta] = useState({
    index: 0,
    total: 0,
    completed: 0,
    failed: 0,
    currentTitle: '',
    currentPercent: 0,
    framesDone: 0,
    totalFrames: 0,
    elapsedSec: 0,
    etaSec: 0,
    speedX: 0,
    totalBytes: 0,
    sourceRes: '',
    statusText: '',
  });
  const [vttError, setVttError] = useState('');
  const [deleteVttTarget, setDeleteVttTarget] = useState(null); // { id, filePath, key, label, frames, bytes }
  const [deletingVtt, setDeletingVtt] = useState(false);
  const [revealingId, setRevealingId] = useState(null);
  const abortRef = useRef(null);

  // ── Intro & Outro Modal State (supports optional controlled mode) ──────────
  const [internalIoOpen, setInternalIoOpen] = useState(false);
  const ioOpen = typeof openIo === 'boolean' ? openIo : internalIoOpen;
  const setIoOpen = useCallback((next) => {
    const resolved = typeof next === 'function' ? next(ioOpen) : next;
    if (onOpenIoChange) onOpenIoChange(resolved);
    if (typeof openIo !== 'boolean') setInternalIoOpen(resolved);
  }, [ioOpen, onOpenIoChange, openIo]);
  const [ioDraft, setIoDraft] = useState({});
  const [ioSaving, setIoSaving] = useState(false);
  const [ioNotice, setIoNotice] = useState('');
  const [ioError, setIoError] = useState('');
  const [moreTarget, setMoreTarget] = useState(null); // { id, label, durationSeconds }
  const [moreDraft, setMoreDraft] = useState([]);
  const [moreError, setMoreError] = useState('');
  const [portalTarget, setPortalTarget] = useState(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!vttOpen && !ioOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (deleteVttTarget) {
        if (!deletingVtt) setDeleteVttTarget(null);
        return;
      }
      if (moreTarget) {
        setMoreTarget(null);
        return;
      }
      if (vttOpen && !generating) setVttOpen(false);
      if (ioOpen && !ioSaving) setIoOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [vttOpen, ioOpen, deleteVttTarget, deletingVtt, moreTarget, generating, ioSaving]);

  const fetchStatuses = useCallback(async () => {
    if (localItems.length === 0) return;
    setLoadingStatuses(true);
    try {
      const res = await fetch('/api/video/vtt/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: localItems.map((it) => ({ id: it.id, filePath: it.filePath })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setVttStatuses(data.statuses || {});
      }
    } catch {}
    setLoadingStatuses(false);
  }, [localItems]);

  useEffect(() => {
    if (vttOpen) {
      void fetchStatuses();
      if (localItems.length === 1) {
        setSelectedIds(new Set([localItems[0].id]));
      }
    }
  }, [vttOpen, fetchStatuses, localItems]);

  useEffect(() => {
    if (ioOpen) {
      const next = {};
      for (const it of items || []) {
        if (!it?.id) continue;
        const existingSkips = Array.isArray(it.customSkips)
          ? it.customSkips.map((sk, idx) => ({
              id: sk?.id || `skip_${it.id}_${idx}_${Date.now()}`,
              name: String(sk?.name || ''),
              start: formatMmSs(sk?.start),
              end: formatMmSs(sk?.end),
            }))
          : [];
        next[it.id] = {
          introStart: formatMmSs(it.introStart),
          introEnd: formatMmSs(it.introEnd),
          outroStart: formatMmSs(it.outroStart),
          outroEnd: formatMmSs(it.outroEnd),
          outroSkipToNext: it.outroSkipToNext !== false,
          customSkips: existingSkips,
        };
      }
      setIoDraft(next);
      setMoreTarget(null);
      setMoreDraft([]);
      setMoreError('');
      setIoNotice('');
      setIoError('');
    }
  }, [ioOpen, items]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const it of filteredVttItems) next.add(it.id);
      return next;
    });
  };
  const selectMissing = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const it of filteredVttItems) {
        if (!vttStatuses[it.id]?.exists) next.add(it.id);
        else next.delete(it.id);
      }
      return next;
    });
  };
  const clearSelection = () => {
    if (vttFolderFilter === 'ALL') {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const it of filteredVttItems) next.delete(it.id);
      return next;
    });
  };

  const confirmDeleteVtt = async () => {
    if (!deleteVttTarget || deletingVtt) return;
    setDeletingVtt(true);
    setVttError('');
    try {
      const res = await fetch('/api/video/vtt/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ key: deleteVttTarget.key, filePath: deleteVttTarget.filePath }],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setVttError(data?.error || 'Failed to delete generated VTT.');
      } else {
        setDeleteVttTarget(null);
        await fetchStatuses();
      }
    } catch (err) {
      setVttError(err?.message || 'Failed to delete generated VTT.');
    } finally {
      setDeletingVtt(false);
    }
  };

  const handleRevealVtt = async (item, key) => {
    if (!item || revealingId === item.id) return;
    setRevealingId(item.id);
    setVttError('');
    try {
      const res = await fetch('/api/video/vtt/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, filePath: item.filePath }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setVttError(data?.error || 'Failed to reveal VTT file in File Manager.');
      }
    } catch (err) {
      setVttError(err?.message || 'Failed to reveal VTT file in File Manager.');
    } finally {
      setRevealingId(null);
    }
  };

  const handleCancelGeneration = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setGenerating(false);
    setBatchMeta((prev) => ({ ...prev, statusText: 'Cancelled by administrator.' }));
  };

  const handleGenerateVtt = async () => {
    const chosen = localItems.filter((it) => selectedIds.has(it.id));
    if (chosen.length === 0) {
      setVttError('Select at least one video file.');
      return;
    }

    const startParsed = parseTimeToSeconds(startTimeStr);
    const endParsed = endTimeStr.trim() ? parseTimeToSeconds(endTimeStr) : 0;
    if (Number.isNaN(startParsed) || startParsed === null) {
      setVttError('Enter a valid start time (e.g. 00:00 or seconds).');
      return;
    }
    if (Number.isNaN(endParsed) || (endParsed > 0 && endParsed <= startParsed)) {
      setVttError('End time must be blank or greater than start time.');
      return;
    }

    const [colsStr, rowsStr] = String(gridSpec).split('x');
    const cols = Number(colsStr) || 5;
    const rows = Number(rowsStr) || 5;

    setVttError('');
    setGenerating(true);
    setProgressMap({});
    setBatchMeta({
      index: 0,
      total: chosen.length,
      completed: 0,
      failed: 0,
      currentTitle: '',
      currentPercent: 0,
      framesDone: 0,
      totalFrames: 0,
      elapsedSec: 0,
      etaSec: 0,
      speedX: 0,
      totalBytes: 0,
      sourceRes: '',
      statusText: 'Starting low-RAM FFmpeg + Python worker...',
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/video/vtt/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          items: chosen.map((it) => ({
            id: it.id,
            filePath: it.filePath,
            title: it.fileName || it.title || `${mediaLabel} ${it.episodeNumber || ''}`.trim(),
          })),
          options: {
            interval: Number(intervalSec) || 10,
            start: startParsed,
            end: endParsed || 0,
            width: Number(thumbWidth) || 160,
            cols,
            rows,
            quality: Number(jpegQuality) || 6,
          },
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `Failed to start VTT generator (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let evt = null;
          try {
            evt = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (evt.type === 'item_start' && !evt.sourceResolution) {
            setProgressMap((p) => ({ ...p, [evt.id]: { state: 'running', percent: 0 } }));
            setBatchMeta((prev) => ({
              ...prev,
              index: evt.index || prev.index,
              currentTitle: evt.title || '',
              currentPercent: 0,
              framesDone: 0,
              totalFrames: 0,
              etaSec: 0,
              statusText: `Probing ${evt.title || 'video'}...`,
            }));
          } else if (evt.sourceResolution) {
            setBatchMeta((prev) => ({
              ...prev,
              totalFrames: evt.totalFrames || prev.totalFrames,
              sourceRes: evt.sourceResolution || prev.sourceRes,
              statusText: `Generating ${evt.totalSheets || 1} sprite sheet(s) at ${evt.thumbWidth}x${evt.thumbHeight}px...`,
            }));
          } else if (evt.type === 'item_progress') {
            setProgressMap((p) => ({
              ...p,
              [evt.id]: { state: 'running', percent: evt.percent || 0, bytes: evt.totalBytes || 0 },
            }));
            setBatchMeta((prev) => ({
              ...prev,
              currentPercent: evt.percent || 0,
              framesDone: evt.framesDone || 0,
              totalFrames: evt.totalFrames || prev.totalFrames,
              elapsedSec: evt.elapsedSec || 0,
              etaSec: evt.etaSec || 0,
              speedX: evt.speedX || 0,
              totalBytes: evt.totalBytes || prev.totalBytes,
              statusText:
                evt.lastSheetBytes > 0
                  ? `Sheet ${evt.sheetIndex}/${evt.totalSheets} complete · ${evt.framesDone}/${evt.totalFrames} frames`
                  : `Generated ${evt.framesDone}/${evt.totalFrames} frames (sheet ${evt.sheetIndex}/${evt.totalSheets})`,
            }));
          } else if (evt.type === 'item_done') {
            setProgressMap((p) => ({
              ...p,
              [evt.id]: { state: 'done', percent: 100, bytes: evt.totalBytes || 0 },
            }));
            setBatchMeta((prev) => ({
              ...prev,
              completed: prev.completed + 1,
              currentPercent: 100,
              statusText: `Completed ${evt.title || 'video'}`,
            }));
          } else if (evt.type === 'item_error') {
            setProgressMap((p) => ({
              ...p,
              [evt.id]: { state: 'error', percent: 0, error: evt.error || 'Error' },
            }));
            setBatchMeta((prev) => ({
              ...prev,
              failed: prev.failed + 1,
              statusText: `Error on ${evt.title || 'video'}: ${evt.error || 'Failed'}`,
            }));
          } else if (evt.type === 'batch_done') {
            setBatchMeta((prev) => ({
              ...prev,
              completed: evt.completed ?? prev.completed,
              failed: evt.failed ?? prev.failed,
              currentPercent: 100,
              etaSec: 0,
              statusText: `Finished: ${evt.completed} generated${evt.failed ? `, ${evt.failed} failed` : ''}.`,
            }));
          }
        }
      }

      await fetchStatuses();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setVttError(err?.message || 'VTT generation failed.');
      }
    } finally {
      abortRef.current = null;
      setGenerating(false);
    }
  };

  // ── Intro & Outro Handlers ─────────────────────────────────────────────────
  const updateIoField = (id, field, val) => {
    setIoDraft((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: val },
    }));
  };

  const applyFirstToAll = () => {
    const first = filteredIoItems[0];
    if (!first) return;
    const base = ioDraft[first.id] || {
      introStart: '',
      introEnd: '',
      outroStart: '',
      outroEnd: '',
      outroSkipToNext: true,
      customSkips: [],
    };
    setIoDraft((prev) => {
      const next = { ...prev };
      for (const it of filteredIoItems) {
        const clonedSkips = Array.isArray(base.customSkips)
          ? base.customSkips.map((sk, idx) => ({
              ...sk,
              id: `skip_${it.id}_${idx}_${Date.now()}`,
            }))
          : [];
        next[it.id] = { ...base, customSkips: clonedSkips };
      }
      return next;
    });
    const scopeLabel = ioFolderFilter === 'ALL' ? 'all items' : `${ioFolderFilter} items`;
    setIoNotice(`Copied timestamps, outro behavior, and extra skips from "${first.fileName || first.title || `${mediaLabel} ${first.episodeNumber || 1}`}" to ${scopeLabel}.`);
  };

  // ── Extra / Custom Skip Timestamps Modal Handlers ──────────────────────────
  const openMoreModal = (it) => {
    const label = it.fileName || it.title || `${mediaLabel} ${it.episodeNumber || ''}`.trim();
    const existing = Array.isArray(ioDraft[it.id]?.customSkips) ? ioDraft[it.id].customSkips : [];
    setMoreTarget({ id: it.id, label, durationSeconds: it.durationSeconds || 0 });
    setMoreDraft(
      existing.length > 0
        ? existing.map((sk) => ({ ...sk }))
        : [{ id: `skip_${it.id}_${Date.now()}`, name: '', start: '', end: '' }]
    );
    setMoreError('');
  };

  const addMoreSkipRow = () => {
    if (!moreTarget) return;
    setMoreError('');
    setMoreDraft((prev) => [
      ...prev,
      { id: `skip_${moreTarget.id}_${Date.now()}_${prev.length}`, name: '', start: '', end: '' },
    ]);
  };

  const updateMoreSkipRow = (rowId, field, value) => {
    setMoreError('');
    setMoreDraft((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row))
    );
  };

  const removeMoreSkipRow = (rowId) => {
    setMoreError('');
    setMoreDraft((prev) => prev.filter((row) => row.id !== rowId));
  };

  const applyMoreSkips = () => {
    if (!moreTarget) return;
    const cleaned = [];
    for (let i = 0; i < moreDraft.length; i += 1) {
      const row = moreDraft[i];
      const name = String(row.name || '').trim();
      const sRaw = String(row.start ?? '').trim();
      const eRaw = String(row.end ?? '').trim();

      // Skip completely blank rows
      if (!name && !sRaw && !eRaw) continue;

      if (!name) {
        setMoreError(`Row ${i + 1}: Enter a name (e.g. Song, Filler, Flashback, Advertise).`);
        return;
      }
      const sSec = parseTimeToSeconds(sRaw);
      const eSec = parseTimeToSeconds(eRaw);
      if (sSec === null || Number.isNaN(sSec) || eSec === null || Number.isNaN(eSec)) {
        setMoreError(`"${name}": Enter valid start and end timestamps (MM:SS, HH:MM:SS, or seconds).`);
        return;
      }
      if (eSec - sSec <= 10) {
        setMoreError(`"${name}": Skip duration must be more than 10 seconds (currently ${Math.max(0, eSec - sSec)}s).`);
        return;
      }
      cleaned.push({
        id: row.id || `skip_${moreTarget.id}_${Date.now()}_${i}`,
        name,
        start: formatMmSs(sSec),
        end: formatMmSs(eSec),
      });
    }

    setIoDraft((prev) => ({
      ...prev,
      [moreTarget.id]: {
        ...(prev[moreTarget.id] || { introStart: '', introEnd: '', outroStart: '', outroEnd: '', outroSkipToNext: true }),
        customSkips: cleaned,
      },
    }));
    setIoNotice(
      cleaned.length > 0
        ? `Updated ${cleaned.length} extra skip ${cleaned.length === 1 ? 'timestamp' : 'timestamps'} for "${moreTarget.label}". Click Save Timestamps to apply.`
        : `Cleared extra skip timestamps for "${moreTarget.label}". Click Save Timestamps to apply.`
    );
    setMoreTarget(null);
    setMoreDraft([]);
    setMoreError('');
  };

  const handleSaveIntroOutro = async () => {
    if (!onSaveIntroOutro) return;
    setIoError('');
    setIoNotice('');

    const updates = [];
    for (const it of items) {
      if (!it?.id) continue;
      const d = ioDraft[it.id] || {};
      const iS = parseTimeToSeconds(d.introStart);
      const iE = parseTimeToSeconds(d.introEnd);
      const oS = parseTimeToSeconds(d.outroStart);
      const oE = parseTimeToSeconds(d.outroEnd);
      const label = it.fileName || it.title || `${mediaLabel} ${it.episodeNumber || ''}`.trim();

      if ([iS, iE, oS, oE].some((v) => Number.isNaN(v))) {
        setIoError(`Invalid time format in "${label}". Use MM:SS, HH:MM:SS, or seconds.`);
        return;
      }
      if ((iS !== null && iE === null) || (iS === null && iE !== null)) {
        setIoError(`Enter both Intro start and Intro end for "${label}".`);
        return;
      }
      if (iS !== null && iE !== null && iE <= iS) {
        setIoError(`Intro end must be after Intro start for "${label}".`);
        return;
      }
      if ((oS !== null && oE === null) || (oS === null && oE !== null)) {
        setIoError(`Enter both Outro start and Outro end for "${label}".`);
        return;
      }
      if (oS !== null && oE !== null && oE <= oS) {
        setIoError(`Outro end must be after Outro start for "${label}".`);
        return;
      }

      const rawCustomSkips = Array.isArray(d.customSkips) ? d.customSkips : [];
      const customSkips = [];
      for (const sk of rawCustomSkips) {
        const name = String(sk?.name || '').trim();
        const sSec = parseTimeToSeconds(sk?.start);
        const eSec = parseTimeToSeconds(sk?.end);
        if (!name || sSec === null || Number.isNaN(sSec) || eSec === null || Number.isNaN(eSec)) {
          setIoError(`Invalid extra skip entry in "${label}". Open More to fix it.`);
          return;
        }
        if (eSec - sSec <= 10) {
          setIoError(`Extra skip "${name}" in "${label}" must be more than 10 seconds.`);
          return;
        }
        customSkips.push({
          id: sk.id || `skip_${it.id}_${Date.now()}_${customSkips.length}`,
          name,
          start: sSec,
          end: eSec,
        });
      }

      updates.push({
        id: it.id,
        introStart: iS,
        introEnd: iE,
        outroStart: oS,
        outroEnd: oE,
        outroSkipToNext: d.outroSkipToNext !== false,
        customSkips,
      });
    }

    setIoSaving(true);
    try {
      await onSaveIntroOutro(updates);
      setIoNotice(`Saved Intro & Outro timestamps for ${updates.length} ${updates.length === 1 ? 'item' : 'items'}.`);
    } catch (err) {
      setIoError(err?.message || 'Failed to save Intro & Outro timestamps.');
    } finally {
      setIoSaving(false);
    }
  };

  const overallPercent = useMemo(() => {
    if (!batchMeta.total) return 0;
    const done = batchMeta.completed + batchMeta.failed;
    if (done >= batchMeta.total) return 100;
    return Math.min(99, Math.round(((done + (batchMeta.currentPercent || 0) / 100) / batchMeta.total) * 100));
  }, [batchMeta]);

  const defaultTileCls =
    buttonClassName ||
    'group w-full p-3 rounded-[4px] bg-[#080d18] hover:bg-[#101829] border border-white/10 hover:border-white/25 text-left flex items-start gap-2.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <>
      {!hideButtons && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setVttOpen(true)}
            disabled={localItems.length === 0}
            className={defaultTileCls}
            title="Generate YouTube-style WebVTT timeline thumbnail previews"
          >
            <div className="w-7 h-7 rounded-[4px] bg-[#7c5cff]/15 border border-[#7c5cff]/30 flex items-center justify-center shrink-0 mt-0.5">
              <ImageIcon size={14} className="text-[#a78bfa]" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-semibold text-white block leading-tight">Create VTT</span>
              <span className="text-[11px] text-slate-400 block leading-snug mt-0.5 truncate">
                Timeline hover sprites
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIoOpen(true)}
            disabled={items.length === 0}
            className={defaultTileCls}
            title="Configure Intro & Outro skip timestamps"
          >
            <div className="w-7 h-7 rounded-[4px] bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0 mt-0.5">
              <Scissors size={14} className="text-sky-400" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-semibold text-white block leading-tight">Intro &amp; Outro</span>
              <span className="text-[11px] text-slate-400 block leading-snug mt-0.5 truncate">
                Skip times &amp; end behavior
              </span>
            </div>
          </button>
        </div>
      )}

      {/* ── CREATE VTT MODAL (Portaled to document.body so parent transforms cannot trap it) ── */}
      {portalTarget && vttOpen && createPortal(
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => !generating && setVttOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90dvh] bg-[#080d18] border border-white/15 rounded-[4px] shadow-2xl flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-[#0b1120] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Create VTT Timeline Previews
                </h2>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  Low-RAM FFmpeg + Python sprite sheet generator{title ? ` — ${title}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !generating && setVttOpen(false)}
                disabled={generating}
                className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40 shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
              {vttError && (
                <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{vttError}</span>
                </div>
              )}

              {/* Extraction Parameters */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-white/10 pb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300 whitespace-nowrap">
                    Extraction Settings
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Sheet-by-sheet low-RAM mode · JPEG sprites + WebVTT
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Start Time</span>
                    <input
                      type="text"
                      value={startTimeStr}
                      onChange={(e) => setStartTimeStr(e.target.value)}
                      disabled={generating}
                      placeholder="00:00"
                      className="w-full h-9 px-2.5 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">End Time</span>
                    <input
                      type="text"
                      value={endTimeStr}
                      onChange={(e) => setEndTimeStr(e.target.value)}
                      disabled={generating}
                      placeholder="Full"
                      className="w-full h-9 px-2.5 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Interval (sec)</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={intervalSec}
                      onChange={(e) => setIntervalSec(Number(e.target.value) || 1)}
                      disabled={generating}
                      className="w-full h-9 px-2.5 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Thumb Width</span>
                    <select
                      value={thumbWidth}
                      onChange={(e) => setThumbWidth(Number(e.target.value))}
                      disabled={generating}
                      className="w-full h-9 px-2 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    >
                      <option value={120}>120 px</option>
                      <option value={160}>160 px</option>
                      <option value={240}>240 px</option>
                      <option value={320}>320 px</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Sprite Grid</span>
                    <select
                      value={gridSpec}
                      onChange={(e) => setGridSpec(e.target.value)}
                      disabled={generating}
                      className="w-full h-9 px-2 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    >
                      <option value="5x5">5 x 5 (25)</option>
                      <option value="8x5">8 x 5 (40)</option>
                      <option value="10x10">10 x 10 (100)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">JPEG Quality</span>
                    <select
                      value={jpegQuality}
                      onChange={(e) => setJpegQuality(Number(e.target.value))}
                      disabled={generating}
                      className="w-full h-9 px-2 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-white focus:outline-none focus:border-[#7c5cff]"
                    >
                      <option value={3}>3 (High)</option>
                      <option value={5}>5 (Balanced)</option>
                      <option value={6}>6 (Optimal)</option>
                      <option value={8}>8 (Compact)</option>
                      <option value={11}>11 (Tiny)</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Live Telemetry Progress Panel */}
              {(generating || batchMeta.total > 0) && (
                <div className="border-t border-b border-white/10 py-4 space-y-3">
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="font-medium text-white truncate">
                      {generating ? `Processing ${batchMeta.index}/${batchMeta.total}: ` : ''}
                      <span className="text-slate-300">{batchMeta.currentTitle || batchMeta.statusText}</span>
                    </span>
                    <span className="font-mono font-semibold text-[#7c5cff] tabular-nums shrink-0">
                      {overallPercent}%
                    </span>
                  </div>

                  <div className="w-full h-2 bg-white/[0.06] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[#7c5cff] transition-all duration-300"
                      style={{ width: `${overallPercent}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">Estimated Left</span>
                      <span className="font-mono text-white tabular-nums">
                        {generating ? formatDurationCompact(batchMeta.etaSec) : '0s'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Elapsed</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {formatDurationCompact(batchMeta.elapsedSec)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Frames</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {batchMeta.framesDone} / {batchMeta.totalFrames || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Speed</span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        {batchMeta.speedX > 0 ? `${batchMeta.speedX}x` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Output Size</span>
                      <span className="font-mono text-sky-400 tabular-nums">
                        {formatBytes(batchMeta.totalBytes)}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">{batchMeta.statusText}</p>
                </div>
              )}

              {/* Episode Selection List */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                      Select {mediaLabel}s ({selectedIds.size}/{localItems.length})
                    </h3>
                    {loadingStatuses && <Loader2 size={12} className="animate-spin text-slate-400" />}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <button type="button" onClick={selectAll} disabled={generating} className="text-[#7c5cff] hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-40">
                      Select {vttFolderFilter === 'ALL' ? 'all' : 'folder'}
                    </button>
                    <button type="button" onClick={selectMissing} disabled={generating} className="text-slate-300 hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-40">
                      Missing only
                    </button>
                    <button type="button" onClick={clearSelection} disabled={generating} className="text-slate-400 hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-40">
                      Clear
                    </button>
                    <button type="button" onClick={fetchStatuses} disabled={generating} className="text-slate-400 hover:text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-40">
                      <RefreshCw size={11} /> Refresh
                    </button>
                  </div>
                </div>

                {/* Folder / Season Filter Bar */}
                {vttFolders.length > 1 && (
                  <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <Folder size={13} className="text-slate-500 shrink-0 mr-1" />
                    <button
                      type="button"
                      onClick={() => setVttFolderFilter('ALL')}
                      disabled={generating}
                      className={`shrink-0 h-7 px-2.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${
                        vttFolderFilter === 'ALL'
                          ? 'bg-[#7c5cff] border-[#7c5cff] text-white'
                          : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      All ({localItems.length})
                    </button>
                    {vttFolders.map((f) => (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => setVttFolderFilter(f.name)}
                        disabled={generating}
                        className={`shrink-0 h-7 px-2.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${
                          vttFolderFilter === f.name
                            ? 'bg-[#7c5cff] border-[#7c5cff] text-white'
                            : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {f.name} ({f.count})
                      </button>
                    ))}
                  </div>
                )}

                <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
                  {filteredVttItems.map((it) => {
                    const st = vttStatuses[it.id];
                    const pr = progressMap[it.id];
                    const checked = selectedIds.has(it.id);
                    const label = it.fileName || it.title || `${mediaLabel} ${it.episodeNumber || ''}`.trim();
                    return (
                      <div key={it.id} className="py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-white/[0.02]">
                        <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={generating}
                            onChange={() => toggleSelect(it.id)}
                            className="accent-[#7c5cff] w-3.5 h-3.5 shrink-0 cursor-pointer"
                          />
                          <span className="truncate text-slate-200 font-medium">{label}</span>
                        </label>

                        <div className="flex items-center gap-3 shrink-0 text-[11px] font-mono">
                          {pr?.state === 'running' && (
                            <span className="text-[#7c5cff]">{pr.percent}%</span>
                          )}
                          {pr?.state === 'done' && (
                            <span className="text-emerald-400 inline-flex items-center gap-1">
                              <Check size={12} /> Ready
                            </span>
                          )}
                          {pr?.state === 'error' && (
                            <span className="text-rose-400 max-w-[160px] truncate" title={pr.error}>
                              Error
                            </span>
                          )}
                          {!pr && st?.exists && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRevealVtt(it, st?.key)}
                                disabled={generating || revealingId === it.id}
                                className="text-emerald-400 hover:text-emerald-200 hover:underline underline-offset-2 cursor-pointer disabled:opacity-40"
                                title="Reveal thumbnails.vtt in File Manager"
                              >
                                {st.meta?.totalFrames || 0}f · {formatBytes(st.meta?.totalBytes)}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteVttTarget({
                                    id: it.id,
                                    filePath: it.filePath,
                                    key: st?.key,
                                    label,
                                    frames: st.meta?.totalFrames || 0,
                                    bytes: st.meta?.totalBytes || 0,
                                  })
                                }
                                disabled={generating}
                                className="text-slate-500 hover:text-rose-400 cursor-pointer disabled:opacity-40"
                                title="Delete generated VTT"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                          {!pr && !st?.exists && (
                            <span className="text-slate-500">None</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#0b1120] border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              {generating ? (
                <button
                  type="button"
                  onClick={handleCancelGeneration}
                  className="px-4 py-2 rounded-[4px] border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Square size={12} fill="currentColor" /> Cancel Generation
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setVttOpen(false)}
                    className="px-3.5 py-2 rounded-[4px] border border-white/15 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateVtt}
                    disabled={selectedIds.size === 0}
                    className="px-4 py-2 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <ImageIcon size={13} /> Generate VTT ({selectedIds.size})
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        portalTarget
      )}

      {/* ── INTRO & OUTRO MODAL (Portaled to document.body) ──────────────── */}
      {portalTarget && ioOpen && createPortal(
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => !ioSaving && setIoOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88dvh] bg-[#080d18] border border-white/15 rounded-[4px] shadow-2xl flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 bg-[#0b1120] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Intro &amp; Outro Timestamps
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Use <code className="font-mono text-slate-300">MM:SS</code>, <code className="font-mono text-slate-300">HH:MM:SS</code>, or seconds. Leave blank to clear.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !ioSaving && setIoOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {ioError && (
                <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300">
                  {ioError}
                </div>
              )}
              {ioNotice && (
                <div className="border-l-2 border-emerald-500 pl-3 py-1 text-xs text-emerald-300">
                  {ioNotice}
                </div>
              )}

              {items.length > 1 && (
                <div className="space-y-2.5 border-b border-white/10 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      Timeline segments show <span className="text-sky-400 font-medium">Intro</span> and <span className="text-pink-400 font-medium">Outro</span> in color.
                    </span>
                    <button
                      type="button"
                      onClick={applyFirstToAll}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-white/20 hover:border-white/40 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                    >
                      <Copy size={12} /> Copy Row 1 to {ioFolderFilter === 'ALL' ? 'All' : 'Folder'}
                    </button>
                  </div>

                  {/* Folder / Season Filter Bar */}
                  {ioFolders.length > 1 && (
                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <Folder size={13} className="text-slate-500 shrink-0 mr-1" />
                      <button
                        type="button"
                        onClick={() => setIoFolderFilter('ALL')}
                        className={`shrink-0 h-7 px-2.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          ioFolderFilter === 'ALL'
                            ? 'bg-[#7c5cff] border-[#7c5cff] text-white'
                            : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        All ({items.filter((x) => x?.id).length})
                      </button>
                      {ioFolders.map((f) => (
                        <button
                          key={f.name}
                          type="button"
                          onClick={() => setIoFolderFilter(f.name)}
                          className={`shrink-0 h-7 px-2.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            ioFolderFilter === f.name
                              ? 'bg-[#7c5cff] border-[#7c5cff] text-white'
                              : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {f.name} ({f.count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] text-slate-400">
                      <th className="py-2 pr-3">{mediaLabel}</th>
                      <th className="py-2 px-2 text-sky-400 whitespace-nowrap">Intro Start</th>
                      <th className="py-2 px-2 text-sky-400 whitespace-nowrap">Intro End</th>
                      <th className="py-2 px-2 text-pink-400 whitespace-nowrap">Outro Start</th>
                      <th className="py-2 px-2 text-pink-400 whitespace-nowrap">Outro End</th>
                      {mediaLabel !== 'Movie' && (
                        <th className="py-2 px-2 text-slate-300 whitespace-nowrap">After Outro</th>
                      )}
                      <th className="py-2 px-2 text-right">Action</th>
                      <th className="py-2 pl-2 text-right whitespace-nowrap">More</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredIoItems.map((it) => {
                      const d = ioDraft[it.id] || { introStart: '', introEnd: '', outroStart: '', outroEnd: '', outroSkipToNext: true, customSkips: [] };
                      const label = it.fileName || it.title || `${mediaLabel} ${it.episodeNumber || ''}`.trim();
                      const skipToNext = d.outroSkipToNext !== false;
                      const extraCount = Array.isArray(d.customSkips) ? d.customSkips.length : 0;
                      return (
                        <tr key={it.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-3 max-w-[220px]">
                            <p className="truncate font-medium text-slate-200" title={label}>{label}</p>
                            {it.durationSeconds > 0 && (
                              <p className="text-[10px] font-mono text-slate-500">Duration {formatMmSs(it.durationSeconds)}</p>
                            )}
                          </td>
                          {['introStart', 'introEnd', 'outroStart', 'outroEnd'].map((field) => (
                            <td key={field} className="py-2.5 px-2">
                              <input
                                type="text"
                                value={d[field] ?? ''}
                                onChange={(e) => updateIoField(it.id, field, e.target.value)}
                                placeholder={field.includes('Start') ? '00:00' : '00:00'}
                                className="w-24 h-8 px-2 bg-[#0b1120] border border-white/15 rounded-[4px] font-mono text-[11px] text-white focus:outline-none focus:border-[#7c5cff]"
                              />
                            </td>
                          ))}
                          {mediaLabel !== 'Movie' && (
                            <td className="py-2.5 px-2">
                              <label
                                className="inline-flex items-center gap-2 cursor-pointer select-none whitespace-nowrap"
                                title="Checked: open Next Episode countdown on outro. Unchecked: skip to outro end to watch post-credit scenes."
                              >
                                <input
                                  type="checkbox"
                                  checked={skipToNext}
                                  onChange={(e) => updateIoField(it.id, 'outroSkipToNext', e.target.checked)}
                                  className="accent-[#7c5cff] w-3.5 h-3.5 cursor-pointer shrink-0"
                                />
                                <span className={`text-[11px] ${skipToNext ? 'text-slate-200' : 'text-amber-300'}`}>
                                  {skipToNext ? 'Next Ep' : 'Skip to End'}
                                </span>
                              </label>
                            </td>
                          )}
                          <td className="py-2.5 px-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setIoDraft((prev) => ({
                                  ...prev,
                                  [it.id]: { introStart: '', introEnd: '', outroStart: '', outroEnd: '', outroSkipToNext: true, customSkips: [] },
                                }))
                              }
                              className="text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
                            >
                              Clear
                            </button>
                          </td>
                          <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openMoreModal(it)}
                              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                                extraCount > 0
                                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                  : 'border-white/15 bg-[#0b1120] text-slate-300 hover:text-white hover:border-white/30'
                              }`}
                              title="Add extra skip timestamps (Song, Filler, Flashback, Advertise, etc.)"
                            >
                              <span>More</span>
                              {extraCount > 0 && (
                                <span className="font-mono text-[10px] text-amber-300">({extraCount})</span>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-[#0b1120] border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIoOpen(false)}
                disabled={ioSaving}
                className="px-3.5 py-2 rounded-[4px] border border-white/15 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveIntroOutro}
                disabled={ioSaving}
                className="px-4 py-2 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {ioSaving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                {ioSaving ? 'Saving...' : 'Save Timestamps'}
              </button>
            </div>
          </div>
        </div>,
        portalTarget
      )}

      {/* ── MORE / EXTRA SKIP TIMESTAMPS MODAL (Portaled above Intro & Outro modal) ── */}
      {portalTarget && moreTarget && createPortal(
        <div
          className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setMoreTarget(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] bg-[#080d18] border border-white/15 rounded-[4px] shadow-2xl flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0b1120] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Extra Skip Timestamps
                </h2>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {moreTarget.label}
                  {moreTarget.durationSeconds > 0 ? ` · Duration ${formatMmSs(moreTarget.durationSeconds)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreTarget(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Add extra skippable segments (such as <span className="text-slate-200">Song</span>, <span className="text-slate-200">Filler</span>, <span className="text-slate-200">Flashback</span>, or <span className="text-slate-200">Advertise</span>). Each segment must be <span className="text-amber-300 font-medium">more than 10 seconds</span> long.
              </p>

              {moreError && (
                <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{moreError}</span>
                </div>
              )}

              {moreDraft.length === 0 ? (
                <div className="py-8 border border-dashed border-white/15 rounded-[4px] text-center text-xs text-slate-500">
                  No extra skip timestamps yet. Click <span className="text-slate-300">Add More</span> below to add one.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {moreDraft.map((row, idx) => (
                    <div
                      key={row.id}
                      className="p-3 bg-[#0b1120] border border-white/10 rounded-[4px] grid grid-cols-1 sm:grid-cols-[1fr_108px_108px_auto] gap-2.5 items-end"
                    >
                      <label className="space-y-1 min-w-0">
                        <span className="text-[11px] text-slate-400 block">
                          Name #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateMoreSkipRow(row.id, 'name', e.target.value)}
                          placeholder="e.g. Song, Filler, Flashback, Advertise"
                          className="w-full h-9 px-2.5 bg-[#080d18] border border-white/15 rounded-[4px] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#7c5cff]"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-amber-300 block">Start</span>
                        <input
                          type="text"
                          value={row.start}
                          onChange={(e) => updateMoreSkipRow(row.id, 'start', e.target.value)}
                          placeholder="00:00"
                          className="w-full h-9 px-2.5 bg-[#080d18] border border-white/15 rounded-[4px] font-mono text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-amber-300 block">End</span>
                        <input
                          type="text"
                          value={row.end}
                          onChange={(e) => updateMoreSkipRow(row.id, 'end', e.target.value)}
                          placeholder="00:45"
                          className="w-full h-9 px-2.5 bg-[#080d18] border border-white/15 rounded-[4px] font-mono text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => removeMoreSkipRow(row.id)}
                        className="h-9 px-2.5 rounded-[4px] border border-white/10 hover:border-rose-500/40 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer"
                        title="Remove skip timestamp"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={addMoreSkipRow}
                className="w-full h-9 rounded-[4px] border border-dashed border-white/25 hover:border-[#7c5cff] bg-transparent hover:bg-[#7c5cff]/10 text-xs font-medium text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Add More</span>
              </button>
            </div>

            <div className="px-5 py-3.5 bg-[#0b1120] border-t border-white/10 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMoreTarget(null)}
                className="px-3.5 py-2 rounded-[4px] border border-white/15 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyMoreSkips}
                className="px-4 py-2 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={13} />
                <span>Apply</span>
              </button>
            </div>
          </div>
        </div>,
        portalTarget
      )}

      {/* ── DELETE GENERATED VTT CONFIRM MODAL (Portaled to document.body) ── */}
      {portalTarget && deleteVttTarget && createPortal(
        <div
          className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-vtt-title"
          onClick={() => !deletingVtt && setDeleteVttTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#080d18] border border-white/15 rounded-[4px] shadow-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0b1120] border-b border-white/10 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-8 h-8 rounded-[4px] bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle size={15} className="text-rose-400" />
                </div>
                <div className="min-w-0">
                  <h2 id="delete-vtt-title" className="text-sm font-semibold text-white">
                    Delete generated VTT?
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    This permanently removes the thumbnail sprites and WebVTT metadata.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !deletingVtt && setDeleteVttTarget(null)}
                disabled={deletingVtt}
                className="text-slate-400 hover:text-white cursor-pointer disabled:opacity-40 shrink-0"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-4 space-y-2 text-xs">
              <p className="text-slate-200 font-medium break-words">
                {deleteVttTarget.label}
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                {deleteVttTarget.frames} frames · {formatBytes(deleteVttTarget.bytes)}
              </p>
            </div>

            <div className="px-5 py-3.5 bg-[#0b1120] border-t border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteVttTarget(null)}
                disabled={deletingVtt}
                className="px-3.5 py-2 rounded-[4px] border border-white/15 text-xs font-medium text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteVtt}
                disabled={deletingVtt}
                className="px-4 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingVtt ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Delete VTT</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        portalTarget
      )}
    </>
  );
}
