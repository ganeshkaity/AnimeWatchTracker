import React from 'react';
import TopRatedMasterpieceCard from '../cards/TopRatedMasterpieceCard';
import TopRatedSkeleton from '../skeletons/TopRatedSkeleton';
import HorizontalScrollRow from './HorizontalScrollRow';

function TopRatedMasterpiecesSection({
  lazyTopRatedRef,
  loadingTopRated = false,
  hasScrolledToTopRated = true,
  topRatedWithLibrary = [],
  onSelectAnime,
  handleAddAnimeToLibrary,
}) {
  const isLoading = !hasScrolledToTopRated || loadingTopRated;

  return (
    <section id="top-rated-masterpieces" ref={lazyTopRatedRef} className="space-y-4 dashboard-section-contain">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div>
            <h2 className="text-xl font-extrabold tracking-wide text-white flex items-center gap-2">
              Top Rated Anime
            </h2>
          </div>
        </div>
      </div>

      {isLoading ? (
        <TopRatedSkeleton count={7} />
      ) : topRatedWithLibrary.length === 0 ? (
        <div className="p-8 rounded-2xl glass-panel text-center text-xs text-gray-400 border border-white/10">
          No top-rated anime in your library yet.
        </div>
      ) : (
        <HorizontalScrollRow className="flex items-start gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-3 scroll-smooth select-none">
          {topRatedWithLibrary.map((show, idx) => (
            <TopRatedMasterpieceCard
              key={`top-${show.id}-${idx}`}
              show={show}
              index={idx}
              onClick={() => {
                const targetId = show.uploadedAnimeId || show.id;
                if (targetId) onSelectAnime(targetId);
              }}
            />
          ))}
        </HorizontalScrollRow>
      )}
    </section>
  );
}

export default React.memo(TopRatedMasterpiecesSection);
