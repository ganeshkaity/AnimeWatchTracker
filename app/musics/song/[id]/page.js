"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Play,
  Pause,
  Heart,
  Plus,
  Disc3,
  Clock,
  Calendar,
  ExternalLink,
  Download,
  Youtube,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Music2,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { useDominantColor } from '../../../hooks/music/useDominantColor';
import { formatDurationCompact } from '../../../lib/music/matchers';
import MusicNavbar from '../../../components/music/MusicNavbar';
import SongCard from '../../../components/music/cards/SongCard';
import MusicSection from '../../../components/music/sections/MusicSection';
import LyricsPanel from '../../../components/music/player/LyricsPanel';
import YouTubeOfficialEmbed from '../../../components/music/player/YouTubeOfficialEmbed';
import { MusicDetailSkeleton } from '../../../components/music/sections/MusicSkeletons';

export default function SongDetailsPage() {
  const params = useParams();
  const id = decodeURIComponent(params?.id || '');
  const {
    currentTrack,
    isPlaying,
    playSong,
    togglePlayPause,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
    settings,
    ytDlpAvailable,
  } = useMusicPlayer();

  const [song, setSong] = useState(null);
  const [relatedSongs, setRelatedSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingSong, setDownloadingSong] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');

  // Optional rights-cleared custom download/audio source modal state
  const [showCustomSourceBox, setShowCustomSourceBox] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [extractBusy, setExtractBusy] = useState(false);
  const [extractMsg, setExtractMsg] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/music/song/${encodeURIComponent(id)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.success || !d.song) {
          setError(d.error || 'Track not found.');
          setSong(null);
        } else {
          setSong(d.song);
          setRelatedSongs(d.relatedSongs || []);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load song details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, settings.artworkSource]);

  const isCurrent = Boolean(song && currentTrack?.id === song.id);
  const isFav = Boolean(song && favoriteIds.has(song.id));
  const palette = useDominantColor(song?.image || '');

  const handleDirectSongDownload = async () => {
    if (!song?.streamUrl || downloadingSong) return;
    setDownloadingSong(true);
    setDownloadStatus('');
    try {
      const res = await fetch('/api/music/song-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamUrl: song.streamUrl,
          title: song.title || 'Song',
          album: song.albumName || '',
          releaseDate: song.releaseDate || song.year || '',
          artists: song.primaryArtistsText || '',
          imageUrl: song.image || '',
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Download failed');
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/i);
      const songPart = (song.title || 'Song').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_');
      const albumOrDate = (song.albumName || song.releaseDate || song.year || 'Single')
        .toString()
        .replace(/[\\/:*?"<>|]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      const artistPart = (song.primaryArtistsText || 'Artist')
        .replace(/[\\/:*?"<>|]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      const fallbackName = `${songPart}_${albumOrDate}_${artistPart}_GaneshSpace.m4a`;
      const filename = nameMatch ? nameMatch[1] : fallbackName;

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      setDownloadStatus('Track downloaded with metadata.');
    } catch (err) {
      setDownloadStatus(err?.message || 'Unable to download track.');
    } finally {
      setDownloadingSong(false);
    }
  };

  const handleRightsClearedAction = async (actionMode) => {
    setExtractMsg('');
    if (!customUrl.trim() || !rightsConfirmed) {
      setExtractMsg('Provide a valid URL and confirm rights-cleared/user-owned authorization.');
      return;
    }
    setExtractBusy(true);
    try {
      if (actionMode === 'download') {
        const res = await fetch('/api/music/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: customUrl.trim(),
            action: 'download',
            rightsConfirmed: true,
            title: song?.title || 'audio',
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Download unauthorized or failed');
        }
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${(song?.title || 'track').replace(/[^a-z0-9._-\s]/gi, '')}.m4a`;
        a.click();
        URL.revokeObjectURL(dlUrl);
        setExtractMsg('Authorized audio download started.');
      } else {
        const res = await fetch('/api/music/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: customUrl.trim(),
            action: 'extract',
            rightsConfirmed: true,
          }),
        });
        const d = await res.json();
        if (!res.ok || !d.audioUrl) {
          throw new Error(d.error || 'Extraction failed');
        }
        playSong({ ...song, customMediaUrl: d.audioUrl, isPreviewOnly: false }, [
          { ...song, customMediaUrl: d.audioUrl, isPreviewOnly: false },
          ...relatedSongs,
        ]);
        setShowCustomSourceBox(false);
      }
    } catch (err) {
      setExtractMsg(err?.message || 'Action failed.');
    } finally {
      setExtractBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden transition-colors duration-700"
      style={{
        background: `linear-gradient(180deg, ${palette.topColor} 0%, ${palette.midColor} 520px, #121212 880px, #121212 100%)`,
      }}
    >
      <MusicNavbar />

      {loading ? (
        <MusicDetailSkeleton />
      ) : error || !song ? (
        <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
          <AlertCircle size={40} className="text-rose-400 mx-auto" />
          <h1 className="text-xl font-black">{error || 'Song unavailable'}</h1>
          <Link href="/musics" className="inline-block px-5 py-2.5 rounded-lg bg-[#1ed760] text-black font-bold text-xs">
            Back to Music Home
          </Link>
        </div>
      ) : (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-10">
          {/* Open Spotify-Style Editorial Hero (No Container Box, Zero Capsule/Pill Badges) */}
          <section className="flex flex-col md:flex-row gap-6 sm:gap-8 items-center md:items-end pb-6 border-b border-white/10">
            <div className="relative w-44 h-44 sm:w-56 sm:h-56 lg:w-64 lg:h-64 rounded-lg overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.75)] border border-white/15 shrink-0 bg-[#181818]">
              {song.image ? (
                <img src={song.image} alt={song.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Disc3 size={64} className="text-neutral-500" />
                </div>
              )}
              {song.isPreviewOnly && (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider">
                  Preview
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0 text-center md:text-left space-y-3.5 w-full">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-[11px] font-bold uppercase tracking-widest text-neutral-300">
                <span className="text-[#1ed760]">Song</span>
                {song.language && (
                  <>
                    <span className="text-neutral-500">•</span>
                    <span>{song.language}</span>
                  </>
                )}
                {song.artwork?.source && (
                  <>
                    <span className="text-neutral-500">•</span>
                    <span className="text-neutral-400">
                      {song.artwork.source === 'itunes' ? 'Apple iTunes Art' : 'JioSaavn'}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white break-words leading-[1.06]">
                {song.title}
              </h1>

              <div className="text-sm sm:text-base text-neutral-200 flex flex-wrap items-center justify-center md:justify-start gap-1.5">
                {song.artists?.length > 0 ? (
                  song.artists.map((artist, idx) => (
                    <React.Fragment key={artist.id || artist.name}>
                      {idx > 0 && <span className="text-neutral-500">,</span>}
                      <Link
                        href={`/musics/artist/${encodeURIComponent(artist.id)}`}
                        className="font-bold text-white hover:text-[#1ed760] hover:underline transition"
                      >
                        {artist.name}
                      </Link>
                    </React.Fragment>
                  ))
                ) : (
                  <span className="font-bold">{song.primaryArtistsText}</span>
                )}
              </div>

              {/* Metadata line */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 text-xs text-neutral-300 font-medium">
                {song.albumName && song.albumId && (
                  <Link
                    href={`/musics/album/${encodeURIComponent(song.albumId)}`}
                    className="flex items-center gap-1.5 hover:text-[#1ed760] transition"
                  >
                    <Disc3 size={14} className="text-neutral-400" />
                    <span className="hover:underline">{song.albumName}</span>
                  </Link>
                )}
                {song.durationSec > 0 && (
                  <span className="flex items-center gap-1.5 text-neutral-300">
                    <Clock size={14} className="text-neutral-400" />
                    <span>{formatDurationCompact(song.durationSec)}</span>
                  </span>
                )}
                {(song.releaseDate || song.year) && (
                  <span className="flex items-center gap-1.5 text-neutral-300">
                    <Calendar size={14} className="text-neutral-400" />
                    <span>{song.releaseDate || song.year}</span>
                  </span>
                )}
              </div>

              {/* Clean Glassy Rectangular Action Buttons (No Capsule/Pill Shapes) */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => (isCurrent ? togglePlayPause() : playSong(song, [song, ...relatedSongs]))}
                  className="px-6 py-2.5 rounded-lg bg-[#1ed760]/25 hover:bg-[#1ed760]/35 backdrop-blur-md border border-[#1ed760]/45 shadow-[0_8px_24px_rgba(30,215,96,0.2),inset_0_1px_0_rgba(255,255,255,0.22)] text-white font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 cursor-pointer"
                >
                  {isCurrent && isPlaying ? (
                    <Pause size={16} fill="currentColor" className="text-[#1ed760]" />
                  ) : (
                    <Play size={16} fill="currentColor" className="text-[#1ed760]" />
                  )}
                  <span>{isCurrent && isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(song)}
                  className={`px-4 py-2.5 rounded-lg backdrop-blur-md border font-bold text-xs flex items-center gap-2 transition active:scale-95 cursor-pointer ${
                    isFav
                      ? 'bg-[#1ed760]/20 hover:bg-[#1ed760]/30 border-[#1ed760]/50 shadow-[0_8px_24px_rgba(30,215,96,0.16),inset_0_1px_0_rgba(255,255,255,0.18)] text-[#1ed760]'
                      : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-white'
                  }`}
                >
                  <Heart size={15} fill={isFav ? 'currentColor' : 'none'} />
                  <span>{isFav ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openPlaylistPicker(song)}
                  className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-white font-bold text-xs flex items-center gap-2 transition active:scale-95 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Add to Playlist</span>
                </button>

                {song.albumId && (
                  <Link
                    href={`/musics/album/${encodeURIComponent(song.albumId)}`}
                    className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-neutral-100 hover:text-white font-bold text-xs flex items-center gap-1.5 transition active:scale-95"
                  >
                    <Disc3 size={14} />
                    <span>Album</span>
                  </Link>
                )}

                {song.streamUrl && (
                  <button
                    type="button"
                    disabled={downloadingSong}
                    onClick={handleDirectSongDownload}
                    className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-neutral-100 hover:text-[#1ed760] font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingSong ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    <span>{downloadingSong ? 'Downloading...' : 'Download'}</span>
                  </button>
                )}

                {song.permaUrl && (
                  <a
                    href={song.permaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-neutral-100 hover:text-white font-bold text-xs flex items-center gap-1.5 transition active:scale-95"
                  >
                    <ExternalLink size={14} />
                    <span>Source</span>
                  </a>
                )}

                {ytDlpAvailable && (
                  <button
                    type="button"
                    onClick={() => setShowCustomSourceBox((s) => !s)}
                    className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] text-neutral-100 hover:text-white font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                  >
                    <ShieldCheck size={14} />
                    <span>Custom Source</span>
                  </button>
                )}
              </div>

              {downloadStatus && (
                <p className="text-xs font-semibold text-[#1ed760] pt-1">{downloadStatus}</p>
              )}

              {/* Isolated Rights-Cleared Media Extraction Box */}
              {showCustomSourceBox && ytDlpAvailable && (
                <div className="mt-4 p-4 rounded-xl bg-black/35 backdrop-blur-md border border-white/15 text-left space-y-3 max-w-xl">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1ed760]">
                    <ShieldCheck size={15} />
                    <span>Rights-Cleared / User-Owned Media Utility</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Only use verified rights-cleared, Creative Commons, or user-owned URLs for local server playback or download.
                  </p>
                  <input
                    type="url"
                    placeholder="https://... (verified rights-cleared audio/video source)"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 text-xs text-white focus:outline-none focus:border-[#1ed760]"
                  />
                  <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rightsConfirmed}
                      onChange={(e) => setRightsConfirmed(e.target.checked)}
                      className="accent-[#1ed760]"
                    />
                    <span>I confirm this source is rights-cleared or owned by me.</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={extractBusy}
                      onClick={() => handleRightsClearedAction('extract')}
                      className="px-3.5 py-2 rounded-lg bg-[#1ed760] hover:brightness-105 text-black font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {extractBusy ? 'Working...' : 'Play in Player'}
                    </button>
                    <button
                      type="button"
                      disabled={extractBusy}
                      onClick={() => handleRightsClearedAction('download')}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      Download Audio
                    </button>
                  </div>
                  {extractMsg && <p className="text-[11px] text-amber-300">{extractMsg}</p>}
                </div>
              )}
            </div>
          </section>

          {/* Info Panel + Lyrics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <LyricsPanel song={song} />
            </div>

            {/* Track Credits / Information + Official YouTube Embed */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-xl bg-black/25 backdrop-blur-md border border-white/10 p-5 space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Music2 size={15} className="text-[#1ed760]" />
                  Track Credits &amp; Info
                </h3>
                <dl className="divide-y divide-white/[0.06] text-xs">
                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Title</dt>
                    <dd className="text-white font-semibold truncate text-right">{song.title}</dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Album</dt>
                    <dd className="text-white font-semibold truncate text-right">{song.albumName || 'Single'}</dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Language</dt>
                    <dd className="text-white font-semibold capitalize text-right">{song.language || 'Unknown'}</dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Duration</dt>
                    <dd className="text-white font-semibold text-right">{formatDurationCompact(song.durationSec)}</dd>
                  </div>

                  {song.releaseDate && (
                    <div className="py-2 flex items-center justify-between gap-4">
                      <dt className="text-neutral-400 shrink-0">Release Date</dt>
                      <dd className="text-white font-semibold text-right">{song.releaseDate}</dd>
                    </div>
                  )}

                  {song.label && (
                    <div className="py-2 flex items-center justify-between gap-4">
                      <dt className="text-neutral-400 shrink-0">Record Label</dt>
                      <dd className="text-white font-semibold truncate text-right">{song.label}</dd>
                    </div>
                  )}

                  {song.genre && (
                    <div className="py-2 flex items-center justify-between gap-4">
                      <dt className="text-neutral-400 shrink-0">Genre / Tag</dt>
                      <dd className="text-white font-semibold truncate text-right">{song.genre}</dd>
                    </div>
                  )}

                  <div className="py-2 flex items-center justify-between gap-4">
                    <dt className="text-neutral-400 shrink-0">Source</dt>
                    <dd className="text-[#1ed760] font-semibold capitalize text-right">{song.provider}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl bg-black/25 backdrop-blur-md border border-white/10 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                    <Youtube size={15} className="text-rose-500" />
                    Music Video (YouTube)
                  </h4>
                </div>
                <YouTubeOfficialEmbed
                  title={song.title}
                  artist={song.primaryArtistsText}
                  autoLoad={false}
                />
              </div>
            </div>
          </div>

          {/* More Like This */}
          {relatedSongs.length > 0 && (
            <MusicSection
              title="More Like This"
              subtitle="Recommended songs matched to this track"
              enableExpandToggle
            >
              {relatedSongs.map((rel) => (
                <SongCard key={`rel-${rel.id}`} song={rel} queueContext={[song, ...relatedSongs]} />
              ))}
            </MusicSection>
          )}
        </main>
      )}
    </div>
  );
}
