import React from 'react';
import { useRouter } from 'next/navigation';
import { Headphones, Plus } from 'lucide-react';
import MediaCard from '../cards/MediaCard';
import MediaRowSkeleton from '../skeletons/MediaRowSkeleton';
import HorizontalScrollRow from './HorizontalScrollRow';
import { getDeterministicRating } from '../utils/dashboardHelpers';

function AudioStoriesSection({
  sortedAudioStories = [],
  loadingAudioStories = false,
  setShowAddAudioStoryModal,
  handleCardMouseEnter,
  handleCardMouseLeave,
  activeMobileMenu,
  setActiveMobileMenu,
}) {
  const router = useRouter();

  return (
    <section id="audios" className="space-y-4 scroll-mt-24 dashboard-section-contain">
      <span id="audio-stories" className="sr-only" />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-wide text-white">Audio Stories</h2>
            </div>
          </div>
        </div>
      </div>

      {loadingAudioStories ? (
        <MediaRowSkeleton count={6} />
      ) : sortedAudioStories.length === 0 ? (
        <div className="p-8 rounded-2xl glass-card border border-white/10 text-center space-y-3 bg-white/[0.01]">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mx-auto">
            <Headphones size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">No Audio Stories Tracked Yet</h3>
            <p className="text-xs text-gray-400 max-w-sm mx-auto mt-1">
              Connect any local folder with audio chapters (MP3, M4A, FLAC) or narrative video files (MP4, MKV) to start listening!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAudioStoryModal(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-black font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Plus size={14} />
            <span>Track Audio Stories Folder</span>
          </button>
        </div>
      ) : (
        <HorizontalScrollRow className="flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-2 scroll-smooth">
          {sortedAudioStories.map((s) => {
            const isWatched = Boolean(s.isWatched || s.progressPercent === 100 || s.status === 'completed');
            const pct = Number(s.progressPercent || 0);
            const coverImg = s.thumbnailBase64 || (s.thumbnailPath ? `/api/image?path=${encodeURIComponent(s.thumbnailPath)}` : (s.coverUrl || s.posterUrl || null));
            const rating = getDeterministicRating(s.id, s.rating);
            const subLeft = s.lastWatchedTrack || (s.completedTracks ? `Tr ${s.completedTracks}` : (s.year || 'Audio'));
            const subRight = s.totalTracks ? `${s.totalTracks} Tr` : (s.trackCount ? `${s.trackCount} Tr` : 'Audio');

            return (
              <MediaCard
                key={`audio-${s.id}`}
                item={s}
                type="audioStory"
                coverImg={coverImg}
                rating={rating}
                isCompleted={isWatched}
                pct={pct}
                subLeft={subLeft}
                subRight={subRight}
                accentBorder="hover:border-cyan-400/50"
                onClick={() => router.push(`/audio-story/${s.id}`)}
                onMouseEnter={(e) => handleCardMouseEnter(s, 'audioStory', e)}
                onMouseLeave={handleCardMouseLeave}
                onMobileMenuToggle={() => {
                  setActiveMobileMenu(activeMobileMenu?.id === s.id ? null : { type: 'audioStory', id: s.id, item: s });
                }}
              />
            );
          })}
        </HorizontalScrollRow>
      )}
    </section>
  );
}

export default React.memo(AudioStoriesSection);
