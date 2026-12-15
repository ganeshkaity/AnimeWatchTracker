import { NextResponse } from 'next/server';
import { callAdultRapidApi, normalizeVideoList } from '../../../lib/adult/rapidApiClient';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const videoLink = String(body.video_link || '').trim();

    if (!videoLink || !/^https?:\/\//i.test(videoLink)) {
      return NextResponse.json(
        { success: false, error: 'Valid video_link is required.' },
        { status: 400 }
      );
    }

    const [videoRes, downloadRes, relatedRes] = await Promise.allSettled([
      callAdultRapidApi('/video', { video_link: videoLink }),
      callAdultRapidApi('/download', { video_link: videoLink }),
      callAdultRapidApi('/related', { video_link: videoLink, page: 1 }),
    ]);

    const videoMeta = videoRes.status === 'fulfilled' ? videoRes.value : {};
    const downloadData = downloadRes.status === 'fulfilled' ? downloadRes.value : {};
    const relatedRaw = relatedRes.status === 'fulfilled' ? relatedRes.value : {};

    const highUrl = String(downloadData?.video_high || '').trim();
    const lowUrl = String(downloadData?.video_low || '').trim();
    const hlsUrl = String(downloadData?.hls || '').trim();

    if (!highUrl && !lowUrl && !hlsUrl && !videoMeta?.title) {
      const reason =
        downloadRes.status === 'rejected'
          ? downloadRes.reason?.message
          : videoRes.status === 'rejected'
            ? videoRes.reason?.message
            : 'Unable to resolve video stream details.';
      return NextResponse.json({ success: false, error: reason }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      details: {
        title: String(downloadData?.title || videoMeta?.title || 'Untitled Video').trim(),
        thumbnail: String(downloadData?.thumbnail || videoMeta?.thumbnail || '').trim(),
        duration: String(videoMeta?.duration || '').trim(),
        video_link: String(videoMeta?.video_link || videoLink).trim(),
      },
      streams: {
        high: highUrl || lowUrl || '',
        low: lowUrl || highUrl || '',
        hls: hlsUrl,
      },
      related: normalizeVideoList(relatedRaw),
    });
  } catch (err) {
    console.error('[/api/adult/details] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load video details' },
      { status: 500 }
    );
  }
}
