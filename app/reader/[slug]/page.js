"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { getLocalManga, getLocalChapters, setLocalChapters } from '../../utils/localStore';
import { naturalChapterSort } from '../../pages/MangaDetail';
import { Loader2 } from 'lucide-react';
import AccessRouteGuard from '../../components/auth/AccessRouteGuard';

const PDFReader = dynamic(() => import('../../components/PDFReader/PDFReader'), {
  loading: () => (
    <div className="fixed inset-0 bg-[#0d1117] flex flex-col items-center justify-center text-white gap-3">
      <Loader2 className="animate-spin text-purple-500" size={36} />
      <span className="text-xs uppercase tracking-widest text-gray-500 font-bold">
        Launching Manga Reader...
      </span>
    </div>
  ),
  ssr: false,
});

export default function ReaderPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useAuth();

  const mangaId = params?.slug;
  const filePathParam = searchParams.get('path');
  const chapterIdParam = searchParams.get('chapter');
  const titleParam = searchParams.get('title');
  const chapterTitleParam = searchParams.get('chapterTitle');

  const [resolvedPath, setResolvedPath] = useState(filePathParam || '');
  const [resolvedTitle, setResolvedTitle] = useState(titleParam || '');
  const [resolvedChapterTitle, setResolvedChapterTitle] = useState(chapterTitleParam || '');
  const [chapters, setChapters] = useState([]);
  const [loading, setLoading] = useState(!filePathParam);

  useEffect(() => {
    let cancelled = false;
    const loadChapters = async () => {
      if (!mangaId) return;

      let manga = getLocalManga(mangaId);
      let chs = getLocalChapters(mangaId) || [];

      if ((!chs || chs.length === 0 || !manga) && currentUser?.uid && db) {
        try {
          if (!manga) {
            const mSnap = await getDoc(doc(db, 'users', currentUser.uid, 'mangas', mangaId));
            if (mSnap.exists()) {
              manga = { id: mSnap.id, ...mSnap.data() };
            }
          }
          if (!chs || chs.length === 0) {
            const snap = await getDocs(collection(db, 'users', currentUser.uid, 'mangas', mangaId, 'chapters'));
            const dbChs = [];
            snap.forEach((d) => dbChs.push({ id: d.id, ...d.data() }));
            if (dbChs.length > 0) {
              chs = dbChs;
              setLocalChapters(mangaId, dbChs);
            }
          }
        } catch (_) {}
      }

      if (cancelled) return;

      if (manga && !titleParam) {
        setResolvedTitle(manga.title || 'Manga');
      }

      if (chs && chs.length > 0) {
        const sorted = [...chs].sort((a, b) => naturalChapterSort(a, b, true));
        setChapters(sorted);

        if (!filePathParam) {
          const targetChapter = chapterIdParam
            ? sorted.find((c) => c.id === chapterIdParam || c.name === chapterIdParam) || sorted[0]
            : (sorted.find((c) => !c.isRead && !c.isWatched) || sorted[0]);

          if (targetChapter) {
            setResolvedPath(targetChapter.filePath || '');
            setResolvedChapterTitle(targetChapter.name || targetChapter.title || '');
          }
        }
      }

      if (!filePathParam) {
        setLoading(false);
      }
    };

    if (filePathParam) {
      setResolvedPath(filePathParam);
      if (titleParam) setResolvedTitle(titleParam);
      if (chapterTitleParam) setResolvedChapterTitle(chapterTitleParam);
      setLoading(false);
    }

    loadChapters();
    return () => {
      cancelled = true;
    };
  }, [mangaId, filePathParam, chapterIdParam, titleParam, chapterTitleParam, currentUser?.uid]);

  // Compute current chapter index to determine previous and next chapters
  const currentChapterIndex = chapters.findIndex((c) => 
    (chapterIdParam && (c.id === chapterIdParam || c.name === chapterIdParam || encodeURIComponent(c.name || '') === chapterIdParam)) || 
    (resolvedPath && (c.filePath === resolvedPath || c.filePath?.replace(/\\/g, '/') === resolvedPath?.replace(/\\/g, '/')))
  );

  const currentChapter = currentChapterIndex >= 0 ? chapters[currentChapterIndex] : null;
  const prevChapter = currentChapterIndex > 0 ? chapters[currentChapterIndex - 1] : null;
  const nextChapter = currentChapterIndex >= 0 && currentChapterIndex < chapters.length - 1 ? chapters[currentChapterIndex + 1] : null;

  const handleOpenChapter = (targetCh) => {
    if (!targetCh) return;
    setLoading(true);
    setResolvedPath(targetCh.filePath);
    setResolvedChapterTitle(targetCh.name || targetCh.title || '');
    router.push(`/reader/${mangaId}?chapter=${encodeURIComponent(targetCh.id || targetCh.name)}&path=${encodeURIComponent(targetCh.filePath)}&title=${encodeURIComponent(resolvedTitle)}&chapterTitle=${encodeURIComponent(targetCh.name || targetCh.title || '')}`);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#0d1117] flex flex-col items-center justify-center text-white gap-4 p-6">
        <Loader2 className="animate-spin text-purple-500" size={36} />
        <span className="text-xs text-gray-400 font-mono">Loading chapter...</span>
      </div>
    );
  }

  if (!resolvedPath) {
    return (
      <div className="fixed inset-0 bg-[#0d1117] flex flex-col items-center justify-center text-white gap-4 p-6">
        <h2 className="text-base font-bold text-gray-200">No readable chapters found</h2>
        <button
          onClick={() => router.push(mangaId ? `/manga/${mangaId}` : '/')}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white cursor-pointer"
        >
          Back to Manga
        </button>
      </div>
    );
  }

  const streamUrl = `/api/manga/stream?path=${encodeURIComponent(resolvedPath)}`;
  const docId = currentChapter?.id || chapterIdParam || `manga_${mangaId}_${encodeURIComponent(resolvedPath.split(/[\\/]/).pop())}`;

  return (
    <AccessRouteGuard require="watch" actionLabel="read manga chapters">
      <div className="fixed inset-0 bg-[#0d1117] overflow-hidden">
        <PDFReader
          key={resolvedPath}
          sourceUrl={streamUrl}
          documentId={docId}
          chapterId={currentChapter?.id || chapterIdParam}
          mangaId={mangaId}
          title={resolvedTitle || 'Manga Reader'}
          chapterTitle={resolvedChapterTitle || currentChapter?.name || currentChapter?.title || ''}
          defaultReadingMode="vertical"
          onPrevChapter={prevChapter ? () => handleOpenChapter(prevChapter) : undefined}
          onNextChapter={nextChapter ? () => handleOpenChapter(nextChapter) : undefined}
          hasPrevChapter={!!prevChapter}
          hasNextChapter={!!nextChapter}
          prevChapterTitle={prevChapter?.name || prevChapter?.title || ''}
          nextChapterTitle={nextChapter?.name || nextChapter?.title || ''}
          onBack={() => {
            if (mangaId) router.push(`/manga/${mangaId}`);
            else router.push('/');
          }}
        />
      </div>
    </AccessRouteGuard>
  );
}
