import React from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Plus } from 'lucide-react';
import MediaCard from '../cards/MediaCard';
import MediaRowSkeleton from '../skeletons/MediaRowSkeleton';
import HorizontalScrollRow from './HorizontalScrollRow';
import { getDeterministicRating } from '../utils/dashboardHelpers';

function MangaSection({
  sortedMangas = [],
  loadingManga = false,
  setShowAddMangaModal,
  handleCardMouseEnter,
  handleCardMouseLeave,
  activeMobileMenu,
  setActiveMobileMenu,
}) {
  const router = useRouter();

  return (
    <section id="manga" className="space-y-4 scroll-mt-24 dashboard-section-contain">
      <span id="manga-webtoons" className="sr-only" />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-wide text-white">Manga or Webtoons</h2>
            </div>
          </div>
        </div>
      </div>

      {loadingManga ? (
        <MediaRowSkeleton count={6} />
      ) : sortedMangas.length === 0 ? (
        <div className="p-8 rounded-2xl glass-card border border-white/10 text-center space-y-3 bg-white/[0.01]">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-400 flex items-center justify-center mx-auto">
            <BookOpen size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">No Manga or Webtoons Tracked Yet</h3>
            <p className="text-xs text-gray-400 max-w-sm mx-auto mt-1">
              Connect any local folder with PDF manga chapters to start reading with the custom PDF viewer!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddMangaModal(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Plus size={14} />
            <span>Track Manga Folder</span>
          </button>
        </div>
      ) : (
        <HorizontalScrollRow className="flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-2 scroll-smooth">
          {sortedMangas.map((m) => {
            const isWatched = Boolean(m.isWatched || m.progressPercent === 100 || m.status === 'completed');
            const pct = Number(m.progressPercent || 0);
            const coverImg = m.thumbnailBase64 || (m.thumbnailPath ? `/api/image?path=${encodeURIComponent(m.thumbnailPath)}` : (m.coverUrl || m.posterUrl || null));
            const rating = getDeterministicRating(m.id, m.rating);
            const subLeft = m.lastWatchedChapter ? `CH ${m.lastWatchedChapter}` : (m.completedChapters ? `CH ${m.completedChapters}` : (m.year || 'Manga'));
            const subRight = m.totalChapters ? `${m.totalChapters} Ch` : (m.chapterCount ? `${m.chapterCount} Ch` : 'Manga');

            return (
              <MediaCard
                key={`manga-${m.id}`}
                item={m}
                type="manga"
                coverImg={coverImg}
                rating={rating}
                isCompleted={isWatched}
                pct={pct}
                subLeft={subLeft}
                subRight={subRight}
                accentBorder="hover:border-purple-400/50"
                onClick={() => router.push(`/manga/${m.id}`)}
                onMouseEnter={(e) => handleCardMouseEnter(m, 'manga', e)}
                onMouseLeave={handleCardMouseLeave}
                onMobileMenuToggle={() => {
                  setActiveMobileMenu(activeMobileMenu?.id === m.id ? null : { type: 'manga', id: m.id, item: m });
                }}
              />
            );
          })}
        </HorizontalScrollRow>
      )}
    </section>
  );
}

export default React.memo(MangaSection);
