/**
 * aiConversations.js — Persistent Conversation Storage for Ganesh AI Agent
 * Saves in localStorage for instant access and syncs with Firestore (users/{uid}/aiConversations)
 */

import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { getUserId } from './localStore';

const STORAGE_KEY = 'watchanime_ai_conversations_v1';
const MAX_LOCAL_CONVERSATIONS = 80;

export function getSavedAiConversations() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && c.id && Array.isArray(c.messages) && c.messages.length > 0)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
  } catch {
    return [];
  }
}

function writeLocalAiConversations(list) {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...list]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
      .slice(0, MAX_LOCAL_CONVERSATIONS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent('watchanime_ai_conversations_updated'));
  } catch (err) {
    console.warn('[aiConversations] Failed to write localStorage:', err);
  }
}

export async function saveAiConversation(conv, explicitUid = null) {
  if (!conv || !conv.id || !Array.isArray(conv.messages) || conv.messages.length === 0) {
    return null;
  }

  const now = new Date().toISOString();
  const firstUserMsg = conv.messages.find((m) => m.role === 'user')?.content || '';
  const cleanTitle =
    conv.title ||
    (firstUserMsg ? firstUserMsg.slice(0, 60) + (firstUserMsg.length > 60 ? '...' : '') : `${conv.mediaTitle || 'Chat'}`);

  const record = {
    id: String(conv.id),
    mediaId: conv.mediaId ? String(conv.mediaId) : '',
    mediaType: conv.mediaType || 'Media',
    mediaTitle: conv.mediaTitle || 'Untitled',
    releaseYear: conv.releaseYear ? String(conv.releaseYear) : '',
    title: cleanTitle,
    messages: conv.messages.map((m) => ({
      id: m.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt || now,
    })),
    createdAt: conv.createdAt || now,
    updatedAt: conv.updatedAt || now,
  };

  const existing = getSavedAiConversations().filter((c) => c.id !== record.id);
  writeLocalAiConversations([record, ...existing]);

  try {
    const uid = explicitUid || getUserId();
    if (db && uid) {
      await setDoc(doc(db, 'users', uid, 'aiConversations', record.id), record, { merge: true });
    }
  } catch (err) {
    console.warn('[aiConversations] Firestore save skipped/failed:', err);
  }

  return record;
}

export async function syncAiConversationsFromFirestore(explicitUid = null) {
  try {
    const uid = explicitUid || getUserId();
    if (!db || !uid) return getSavedAiConversations();

    const snap = await getDocs(collection(db, 'users', uid, 'aiConversations'));
    const remoteList = [];
    snap.forEach((d) => {
      const data = d.data();
      if (data && Array.isArray(data.messages) && data.messages.length > 0) {
        remoteList.push({ id: d.id, ...data });
      }
    });

    if (remoteList.length === 0) return getSavedAiConversations();

    const localList = getSavedAiConversations();
    const map = new Map();
    for (const item of [...localList, ...remoteList]) {
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, item);
      } else {
        const prevTime = new Date(prev.updatedAt || 0).getTime();
        const currTime = new Date(item.updatedAt || 0).getTime();
        if (currTime >= prevTime) map.set(item.id, item);
      }
    }

    const merged = Array.from(map.values());
    writeLocalAiConversations(merged);
    return getSavedAiConversations();
  } catch (err) {
    console.warn('[aiConversations] Firestore sync error:', err);
    return getSavedAiConversations();
  }
}

export async function deleteAiConversation(convId, explicitUid = null) {
  if (!convId) return;
  const remaining = getSavedAiConversations().filter((c) => c.id !== convId);
  writeLocalAiConversations(remaining);

  try {
    const uid = explicitUid || getUserId();
    if (db && uid) {
      await deleteDoc(doc(db, 'users', uid, 'aiConversations', String(convId)));
    }
  } catch (err) {
    console.warn('[aiConversations] Firestore delete error:', err);
  }
}

export function buildMediaProgressContext({
  items = [],
  totalExpected = 0,
  resumeItem = null,
  nextItem = null,
  unitLabel = 'Episode',
} = {}) {
  const list = Array.isArray(items) ? [...items] : [];
  if (list.length === 0 && !totalExpected) return null;

  list.sort((a, b) => {
    const sa = Number(a?.seasonNumber || 1);
    const sb = Number(b?.seasonNumber || 1);
    if (sa !== sb) return sa - sb;
    const na = Number(a?.episodeNumber ?? a?.chapterNumber ?? a?.trackNumber ?? 0);
    const nb = Number(b?.episodeNumber ?? b?.chapterNumber ?? b?.trackNumber ?? 0);
    return na - nb;
  });

  const isDone = (it) =>
    Boolean(it?.isWatched || it?.watched || it?.isRead || it?.completed || (it?.progress && it.progress >= 95));

  const totalCount = Math.max(list.length, Number(totalExpected) || 0);
  const watchedItems = list.filter(isDone);
  const watchedCount = watchedItems.length;

  const formatLabel = (it, fallbackIdx = null) => {
    if (!it) return '';
    const hasSeason = it.seasonNumber !== undefined && it.seasonNumber !== null && it.seasonNumber !== '';
    const sPrefix = hasSeason ? `S${it.seasonNumber} ` : '';
    const num = it.episodeNumber ?? it.chapterNumber ?? it.trackNumber ?? fallbackIdx;
    const rawTitle = String(it.title || it.name || it.fileName || '')
      .replace(/\.[^/.]+$/, '')
      .trim();
    const numPart = num !== null && num !== undefined ? `${unitLabel} ${num}` : unitLabel;
    if (rawTitle && rawTitle.toLowerCase() !== numPart.toLowerCase()) {
      return `${sPrefix}${numPart}: "${rawTitle}"`;
    }
    return `${sPrefix}${numPart}`;
  };

  const lastWatched = watchedItems.length > 0 ? watchedItems[watchedItems.length - 1] : null;
  const recentWatchedList = watchedItems.slice(-5).map((it) => formatLabel(it));
  const nextTarget = nextItem || list.find((it) => !isDone(it)) || null;

  const inProgressLabel = resumeItem
    ? `${formatLabel(resumeItem)}${
        Number(resumeItem.lastPositionSeconds || 0) > 5
          ? ` (paused at ${Math.floor(Number(resumeItem.lastPositionSeconds) / 60)}m ${Math.floor(Number(resumeItem.lastPositionSeconds) % 60)}s)`
          : ''
      }`
    : '';

  const watchedNumbersSummary =
    watchedItems.length > 0
      ? watchedItems
          .slice(-15)
          .map((it) => {
            const s = it.seasonNumber ? `S${it.seasonNumber}` : '';
            const n = it.episodeNumber ?? it.chapterNumber ?? it.trackNumber ?? '?';
            return `${s}E${n}`;
          })
          .join(', ')
      : '';

  return {
    unitLabel,
    totalCount,
    watchedCount,
    watchedNumbersSummary,
    lastWatchedLabel: formatLabel(lastWatched),
    inProgressLabel,
    nextLabel: formatLabel(nextTarget),
    nextOverview: nextTarget?.overview ? String(nextTarget.overview).slice(0, 350) : '',
    recentWatchedList,
  };
}
