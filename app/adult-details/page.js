"use client";

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Play,
  Download,
  Clock,
  Eye,
  AlertCircle,
  RefreshCw,
  Check,
  Sparkles,
} from 'lucide-react';
import AdultAgeGate from '../components/adult/AdultAgeGate';
import AdultNavbar from '../components/adult/AdultNavbar';
import AdultVideoCard from '../components/adult/AdultVideoCard';

function AdultDetailsInner() {
  const searchParams = useSearchParams();
  const videoLink = (searchParams.get('video_link') || '').trim();
  const fallbackTitle = searchParams.get('title') || '';
  const fallbackThumb = searchParams.get('thumbnail') || '';
  const fallbackDuration = searchParams.get('duration') || '';
  const fallbackViews = searchParams.get('views') || '';

  const videoRef = useRef(null);
  const pendingSeekRef = useRef(null);

  const [details, setDetails] = useState({
    title: fallbackTitle,
    thumbnail: fallbackThumb,
    duration: fallbackDuration,
    views: fallbackViews,
    video_link: videoLink,
  });
  const [streams, setStreams] = useState({ high: '', low: '', hls: '' });
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [quality, setQuality] = useState('high'); // 'high' | 'low'

  const fetchDetails = async () => {
    if (!videoLink) {
      setError('No video link provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setIsPlayingVideo(false);

    try {
      const res = await fetch('/api/adult/details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_link: videoLink }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not load video details.');
      }

      setDetails({
        title: data.details?.title || fallbackTitle || 'Untitled Video',
        thumbnail: data.details?.thumbnail || fallbackThumb || '',
        duration: data.details?.duration || fallbackDuration || '',
        views: fallbackViews || '',
        video_link: data.details?.video_link || videoLink,
      });
      setStreams({
        high: data.streams?.high || '',
        low: data.streams?.low || '',
        hls: data.streams?.hls || '',
      });
      setRelated(Array.isArray(data.related) ? data.related : []);
    } catch (err) {
      setError(err?.message || 'Unable to load stream links.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoLink]);

  const activeStreamUrl =
    quality === 'low' ? streams.low || streams.high : streams.high || streams.low;

  const handleQualitySwitch = (nextQuality) => {
    if (nextQuality === quality) return;
    if (videoRef.current && isPlayingVideo) {
      pendingSeekRef.current = videoRef.current.currentTime || 0;
    }
    setQuality(nextQuality);
  };

  const buildDownloadHref = (qMode) => {
    const targetUrl = qMode === 'low' ? streams.low || streams.high : streams.high || streams.low;
    if (!targetUrl) return '#';
    const params = new URLSearchParams({
      url: targetUrl,
      title: details.title || 'video',
      quality: qMode,
    });
    return `/api/adult/file-download?${params.toString()}`;
  };

  return (
    <div className="min-h-screen bg-[#07090f] text-white pb-24">
      <AdultNavbar backHref="/adult-content" />

      <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-8">
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={17} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchDetails}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* Video Player Container */}
        <section className="space-y-4">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl">
            {isPlayingVideo && activeStreamUrl ? (
              <video
                ref={videoRef}
                key={activeStreamUrl}
                src={activeStreamUrl}
                poster={details.thumbnail || undefined}
                controls
                autoPlay
                playsInline
                onLoadedMetadata={() => {
                  if (pendingSeekRef.current !== null && videoRef.current) {
                    videoRef.current.currentTime = pendingSeekRef.current;
                    pendingSeekRef.current = null;
                    videoRef.current.play().catch(() => {});
                  }
                }}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="relative w-full h-full">
                {details.thumbnail ? (
                  <img
                    src={details.thumbnail}
                    alt={details.title || 'Video Thumbnail'}
                    className="w-full h-full object-cover opacity-80"
                  />
                ) : (
                  <div className="w-full h-full bg-[#0d121f]" />
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20 flex flex-col items-center justify-center gap-3 p-4">
                  <button
                    type="button"
                    disabled={loading || !activeStreamUrl}
                    onClick={() => setIsPlayingVideo(true)}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-rose-600 hover:bg-rose-500 disabled:bg-white/10 disabled:text-gray-500 text-white flex items-center justify-center shadow-[0_0_40px_rgba(225,29,72,0.55)] transition transform hover:scale-105 active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                    title="Play Video"
                  >
                    <Play size={30} fill="currentColor" className="ml-1" />
                  </button>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-200">
                    {loading
                      ? 'Resolving High & Low streams...'
                      : activeStreamUrl
                        ? `Click to Play (${quality === 'high' ? 'High' : 'Low'} Quality)`
                        : 'Stream unavailable'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Title, Metadata, Play Quality Selector & Download Buttons */}
          <div className="rounded-2xl bg-[#0d121f] border border-white/10 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <h1 className="text-lg sm:text-2xl font-black text-white leading-snug">
                  {details.title || 'Loading title...'}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400">
                  {details.duration && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-gray-200 font-semibold">
                      <Clock size={12} className="text-rose-400" />
                      {details.duration}
                    </span>
                  )}
                  {details.views && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-gray-200 font-semibold">
                      <Eye size={12} className="text-rose-400" />
                      {details.views} views
                    </span>
                  )}
                </div>
              </div>

              {/* Action Controls: Quality (High / Low) + Play + Download */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={loading || !activeStreamUrl}
                  onClick={() => setIsPlayingVideo(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
                >
                  <Play size={14} fill="currentColor" />
                  <span>{isPlayingVideo ? 'Playing' : 'Play'}</span>
                </button>

                {/* Quality Toggle: High / Low */}
                <div className="inline-flex rounded-xl bg-black/40 border border-white/10 p-0.5">
                  <button
                    type="button"
                    disabled={!streams.high}
                    onClick={() => handleQualitySwitch('high')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 ${
                      quality === 'high'
                        ? 'bg-white/15 text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {quality === 'high' && <Check size={12} className="text-rose-400" />}
                    High
                  </button>
                  <button
                    type="button"
                    disabled={!streams.low}
                    onClick={() => handleQualitySwitch('low')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 ${
                      quality === 'low'
                        ? 'bg-white/15 text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {quality === 'low' && <Check size={12} className="text-rose-400" />}
                    Low
                  </button>
                </div>

                {/* Download Buttons (High / Low) */}
                {streams.high && (
                  <a
                    href={buildDownloadHref('high')}
                    download
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                    title="Download High Quality MP4"
                  >
                    <Download size={14} className="text-rose-400" />
                    <span>Download High</span>
                  </a>
                )}
                {streams.low && streams.low !== streams.high && (
                  <a
                    href={buildDownloadHref('low')}
                    download
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
                    title="Download Low Quality MP4"
                  >
                    <Download size={14} />
                    <span>Download Low</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Related Videos */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
              <Sparkles size={18} className="text-rose-400" />
              <span>Related Videos</span>
            </h2>
            <Link
              href="/adult-content"
              className="text-xs font-bold text-rose-400 hover:underline"
            >
              Browse Hub
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-2 animate-pulse">
                  <div className="aspect-video w-full rounded-lg bg-white/10" />
                  <div className="h-3.5 w-5/6 rounded bg-white/10" />
                </div>
              ))}
            </div>
          ) : related.length === 0 ? (
            <p className="text-xs text-gray-400">No related videos available.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {related.map((item, idx) => (
                <AdultVideoCard key={`rel-${item.video_link}-${idx}`} item={item} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function AdultDetailsPage() {
  return (
    <AdultAgeGate>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#07090f] text-white p-6">
            <div className="max-w-6xl mx-auto pt-12 space-y-4 animate-pulse">
              <div className="aspect-video w-full rounded-2xl bg-white/10" />
              <div className="h-8 w-2/3 rounded bg-white/10" />
            </div>
          </div>
        }
      >
        <AdultDetailsInner />
      </Suspense>
    </AdultAgeGate>
  );
}
