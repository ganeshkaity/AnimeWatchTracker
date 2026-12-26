"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { getLocalAnimes, getLocalEpisodes, getLocalMovie, getLocalWebseriesItem, getLocalWebseriesEpisodes } from '../../../utils/localStore';
import YoutubePlayerContainer from '../../../pages/YoutubePlayerContainer';
import MediaServerPlayerContainer from '../../../pages/MediaServerPlayerContainer';
import { Loader2 } from 'lucide-react';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase';
import AccessRouteGuard from '../../../components/auth/AccessRouteGuard';

export default function PlayerPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, loading: authLoading } = useAuth();

  const playerType = params?.playerType || 'mediaserver';
  const animeId = params?.slug;
  const initialEpId = searchParams.get('ep');
  const speedParam = searchParams.get('speed');
  const volumeParam = searchParams.get('volume');
  const qualityParam = searchParams.get('quality');
  const isMovieType = searchParams.get('type') === 'movie';
  const isWebseriesType = searchParams.get('type') === 'webseries';

  const [episodes, setEpisodes] = useState([]);
  const [activeEpId, setActiveEpId] = useState(initialEpId);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (playerType === 'audio') {
      router.replace(`/audio-player/${animeId}${initialEpId ? `?ep=${initialEpId}` : ''}`);
      return;
    }
  }, [playerType, animeId, initialEpId, router]);

  useEffect(() => {
    if (!animeId || playerType === 'audio') return;

    const loadEpisodes = async () => {
      setLoading(true);
      try {
        // Check if movie
        let localMovie = getLocalMovie(animeId);
        if (isMovieType || localMovie) {
          if (!localMovie && currentUser?.uid && db) {
            const mSnap = await getDoc(doc(db, 'users', currentUser.uid, 'movies', animeId));
            if (mSnap.exists()) {
              localMovie = { id: mSnap.id, ...mSnap.data() };
            }
          }
          if (localMovie) {
            const movieEp = {
              id: localMovie.id,
              episodeNumber: 1,
              title: localMovie.title,
              name: localMovie.title,
              fileName: localMovie.localFileName || localMovie.title,
              filePath: localMovie.localFilePath,
              youtubeId: localMovie.youtubeId || localMovie.youtubeUrl,
              isYouTube: Boolean(localMovie.isYouTube || localMovie.youtubeUrl || localMovie.youtubeId),
              lastPositionSeconds: localMovie.currentTime || 0,
              watchedSeconds: localMovie.currentTime || 0,
              durationSeconds: localMovie.duration || (localMovie.runtime ? localMovie.runtime * 60 : 0),
              isWatched: Boolean(localMovie.watched || localMovie.completed),
              isMovie: true,
            };
            setEpisodes([movieEp]);
            setActiveEpId(movieEp.id);
            setLoading(false);
            return;
          }
        }

        // Helper to sort episodes and choose best resume episode if ?ep= wasn't specified
        const sortEps = (list) => [...list].sort(
          (a, b) =>
            (Number(a.seasonNumber || 1) - Number(b.seasonNumber || 1)) ||
            ((Number(a.episodeNumber) || 0) - (Number(b.episodeNumber) || 0))
        );
        const pickResumeEpId = (list) => {
          if (!list || list.length === 0) return null;
          const inProgress = list
            .filter((e) => (e.lastPositionSeconds > 0 || e.watchedSeconds > 0) && !e.isWatched)
            .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
          if (inProgress.length > 0) return inProgress[0].id;
          const firstUnwatched = list.find((e) => !e.isWatched);
          return (firstUnwatched || list[0]).id;
        };

        // Check if webseries
        let localSeries = getLocalWebseriesItem(animeId);
        if (isWebseriesType || localSeries) {
          let wsEps = getLocalWebseriesEpisodes(animeId) || [];
          if (wsEps.length === 0 && currentUser?.uid && db) {
            const snap = await getDocs(collection(db, 'users', currentUser.uid, 'webseries', animeId, 'episodes'));
            const dbEps = [];
            snap.forEach(d => dbEps.push({ id: d.id, ...d.data() }));
            wsEps = dbEps;
          }
          if (wsEps.length > 0) {
            wsEps = sortEps(wsEps);
            if (qualityParam) {
              wsEps = wsEps.map(e => ({ ...e, selectedQuality: qualityParam }));
            }
            setEpisodes(wsEps);
            if (!activeEpId) {
              setActiveEpId(pickResumeEpId(wsEps));
            }
            setLoading(false);
            return;
          }
        }

        let localEps = getLocalEpisodes(animeId) || [];
        if (localEps.length === 0 && currentUser?.uid && db) {
          const snap = await getDocs(collection(db, 'users', currentUser.uid, 'anime', animeId, 'episodes'));
          const dbEps = [];
          snap.forEach(d => dbEps.push({ id: d.id, ...d.data() }));
          localEps = dbEps;
        }

        localEps = sortEps(localEps);

        // Apply quality override if provided in query params
        if (qualityParam) {
          localEps = localEps.map(e => ({ ...e, selectedQuality: qualityParam }));
        }

        setEpisodes(localEps);
        if (!activeEpId && localEps.length > 0) {
          setActiveEpId(pickResumeEpId(localEps));
        }
      } catch (err) {
        console.error('[PlayerPage] Error loading episodes:', err);
      } finally {
        setLoading(false);
      }
    };

    loadEpisodes();
  }, [animeId, currentUser, isMovieType, isWebseriesType]);

  const handleBack = () => {
    if (isMovieType || getLocalMovie(animeId)) {
      router.push(`/movies/${animeId}`);
    } else if (isWebseriesType || getLocalWebseriesItem(animeId)) {
      router.push(`/webseries/${animeId}`);
    } else {
      router.push(`/${animeId}`);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center gap-3 bg-black text-white">
        <Loader2 className="animate-spin text-[#7c5cff]" size={36} />
        <span className="text-xs uppercase tracking-widest text-gray-400 font-bold">Loading Player...</span>
      </div>
    );
  }

  const currentEpisodeId = activeEpId || (episodes.length > 0 ? episodes[0].id : null);

  if (!currentEpisodeId) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center gap-4 bg-black text-white">
        <h2 className="text-lg font-bold">No episode selected or found</h2>
        <button onClick={handleBack} className="px-4 py-2 bg-[#7c5cff] rounded-xl text-xs font-bold">
          Back to Anime
        </button>
      </div>
    );
  }

  const resolvedEpisode = episodes.find((e) => e.id === currentEpisodeId);
  const useYoutubePlayer = playerType === 'youtube' || playerType === 'ytdlp' || playerType === 'yt-dlp' || Boolean(resolvedEpisode?.isYouTube || resolvedEpisode?.youtubeId);

  return (
    <AccessRouteGuard require="watch" actionLabel="watch videos or open the player">
      <div className="min-h-screen bg-black text-white">
        {useYoutubePlayer ? (
          <YoutubePlayerContainer
            animeId={animeId}
            episodeId={currentEpisodeId}
            episodes={episodes}
            onBack={handleBack}
          />
        ) : (
          <MediaServerPlayerContainer
            animeId={animeId}
            episodeId={currentEpisodeId}
            episodes={episodes}
            onBack={handleBack}
            initialSpeed={speedParam ? parseFloat(speedParam) : 1}
            initialVolume={volumeParam ? parseFloat(volumeParam) / 100 : 1}
          />
        )}
      </div>
    </AccessRouteGuard>
  );
}
