import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

export async function exportLibraryBackup({ uid, format = 'json' }) {
  if (!uid) {
    throw new Error('Sign in to export your library data.');
  }

  const dateStr = new Date().toISOString().slice(0, 10);

  const fetchSubcollectionDocs = async (parentCol, parentId, subCol) => {
    try {
      const snap = await getDocs(collection(db, 'users', uid, parentCol, parentId, subCol));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  };

  const fetchCollection = async (colName) => {
    try {
      const snap = await getDocs(collection(db, 'users', uid, colName));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  };

  const [
    userProfileSnap,
    animeDocs,
    moviesDocs,
    webseriesDocs,
    watchlistDocs,
    mangasDocs,
    audioStoriesDocs,
    notesDocs,
    movieGroupsDocs,
    weeklyScheduleDocs,
    settingsDocs,
  ] = await Promise.all([
    getDoc(doc(db, 'users', uid)).catch(() => null),
    fetchCollection('anime'),
    fetchCollection('movies'),
    fetchCollection('webseries'),
    fetchCollection('watchlist'),
    fetchCollection('mangas'),
    fetchCollection('audioStories'),
    fetchCollection('notes'),
    fetchCollection('movieGroups'),
    fetchCollection('weeklySchedule'),
    fetchCollection('settings'),
  ]);

  const [animeWithEps, webseriesWithEps, mangasWithChapters, audiosWithTracks] = await Promise.all([
    Promise.all(
      animeDocs.map(async (anime) => ({
        ...anime,
        episodes: await fetchSubcollectionDocs('anime', anime.id, 'episodes'),
      }))
    ),
    Promise.all(
      webseriesDocs.map(async (ws) => ({
        ...ws,
        episodes: await fetchSubcollectionDocs('webseries', ws.id, 'episodes'),
      }))
    ),
    Promise.all(
      mangasDocs.map(async (mg) => ({
        ...mg,
        chapters: await fetchSubcollectionDocs('mangas', mg.id, 'chapters'),
      }))
    ),
    Promise.all(
      audioStoriesDocs.map(async (au) => ({
        ...au,
        tracks: await fetchSubcollectionDocs('audioStories', au.id, 'tracks'),
      }))
    ),
  ]);

  if (format === 'json') {
    const fullBackup = {
      exportedAt: new Date().toISOString(),
      userId: uid,
      profile: userProfileSnap?.exists() ? userProfileSnap.data() : null,
      anime: animeWithEps,
      movies: moviesDocs,
      webseries: webseriesWithEps,
      watchlist: watchlistDocs,
      mangas: mangasWithChapters,
      audioStories: audiosWithTracks,
      notes: notesDocs,
      movieGroups: movieGroupsDocs,
      weeklySchedule: weeklyScheduleDocs,
      settings: settingsDocs,
    };
    const jsonContent = JSON.stringify(fullBackup, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ganeshspace_full_backup_${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return `ganeshspace_full_backup_${dateStr}.json`;
  }

  const esc = (val) => {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  };
  const rows = [['Category', 'ID', 'Title', 'Status', 'ProgressPercent', 'Rating', 'Year', 'ItemCount', 'UpdatedAt']];

  for (const a of animeWithEps) {
    rows.push([esc('Anime'), esc(a.id), esc(a.title), esc(a.status || ''), esc(a.progressPercent || 0), esc(a.rating || ''), esc(a.year || ''), esc(a.episodes?.length || a.episodeCount || 0), esc(a.updatedAt || a.lastOpenedAt || '')]);
  }
  for (const m of moviesDocs) {
    rows.push([esc('Movie'), esc(m.id), esc(m.title), esc(m.watchStatus || (m.watched ? 'Completed' : '')), esc(m.watchProgress || (m.watched ? 100 : 0)), esc(m.rating || ''), esc(m.year || ''), esc(1), esc(m.updatedAt || m.lastWatchedAt || '')]);
  }
  for (const w of webseriesWithEps) {
    rows.push([esc('WebSeries'), esc(w.id), esc(w.title), esc(w.watchStatus || ''), esc(w.progressPercent || 0), esc(w.rating || ''), esc(w.year || ''), esc(w.episodes?.length || w.episodeCount || 0), esc(w.updatedAt || w.lastWatchedAt || '')]);
  }
  for (const wl of watchlistDocs) {
    rows.push([esc('Watchlist'), esc(wl.id), esc(wl.title || wl.name), esc(wl.status || ''), esc(wl.progressPercent || 0), esc(wl.rating || ''), esc(wl.year || ''), esc(1), esc(wl.updatedAt || wl.addedAt || '')]);
  }
  for (const mg of mangasWithChapters) {
    rows.push([esc('Manga'), esc(mg.id), esc(mg.title), esc(mg.status || ''), esc(mg.progressPercent || 0), esc(mg.rating || ''), esc(mg.year || ''), esc(mg.chapters?.length || mg.totalChapters || 0), esc(mg.updatedAt || mg.createdAt || '')]);
  }
  for (const au of audiosWithTracks) {
    rows.push([esc('AudioStory'), esc(au.id), esc(au.title), esc(au.status || ''), esc(au.progressPercent || 0), esc(''), esc(''), esc(au.tracks?.length || au.totalTracks || 0), esc(au.updatedAt || au.createdAt || '')]);
  }
  for (const nt of notesDocs) {
    rows.push([esc('Note'), esc(nt.id), esc(nt.title || 'Note'), esc(''), esc(''), esc(''), esc(''), esc(1), esc(nt.updatedAt || nt.createdAt || '')]);
  }
  for (const gr of movieGroupsDocs) {
    rows.push([esc('MovieGroup'), esc(gr.id), esc(gr.name || gr.title), esc(''), esc(''), esc(''), esc(''), esc(gr.movieIds?.length || 0), esc(gr.updatedAt || gr.createdAt || '')]);
  }
  for (const sch of weeklyScheduleDocs) {
    rows.push([esc('WeeklySchedule'), esc(sch.id), esc(sch.id), esc(''), esc(''), esc(''), esc(''), esc(sch.slots ? Object.values(sch.slots).flat().length : 0), esc(sch.updatedAt || '')]);
  }

  const csvContent = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ganeshspace_full_backup_${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return `ganeshspace_full_backup_${dateStr}.csv`;
}
