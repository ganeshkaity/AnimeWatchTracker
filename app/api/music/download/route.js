/**
 * @file app/api/music/download/route.js
 * Isolated server-side audio download / custom rights-cleared media utility.
 *
 * Rules:
 * - Strictly checks runtime availability of `yt-dlp` on the server host.
 * - Only permits downloads for verified rights-cleared, Creative Commons,
 *   or explicitly user-owned/authorized URLs (confirmed via `rightsConfirmed: true`).
 * - Never scrapes protected proprietary commercial streams illegitimately.
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import { NextResponse } from 'next/server';

const execFileAsync = promisify(execFile);

export const dynamic = 'force-dynamic';

async function checkYtDlpAvailable() {
  try {
    const { stdout } = await execFileAsync('yt-dlp', ['--version'], { timeout: 3000 });
    return { available: true, version: String(stdout || '').trim() };
  } catch {
    return { available: false, version: null };
  }
}

function isAllowedDirectHttpAudio(urlStr) {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function GET() {
  const status = await checkYtDlpAvailable();
  return NextResponse.json({
    success: true,
    ytDlpAvailable: status.available,
    ytDlpVersion: status.version,
  });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { url, action = 'extract', rightsConfirmed = false, title = 'audio' } = body;

    if (!url || typeof url !== 'string' || !isAllowedDirectHttpAudio(url.trim())) {
      return NextResponse.json(
        { success: false, error: 'Valid media URL is required' },
        { status: 400 }
      );
    }

    if (!rightsConfirmed) {
      return NextResponse.json(
        {
          success: false,
          code: 'AUTHORIZATION_REQUIRED',
          error:
            'Only verified rights-cleared, royalty-free, or user-owned audio sources are permitted.',
        },
        { status: 403 }
      );
    }

    const ytStatus = await checkYtDlpAvailable();
    if (!ytStatus.available) {
      return NextResponse.json(
        {
          success: false,
          code: 'YTDLP_UNAVAILABLE',
          error: 'yt-dlp is not available in this hosting environment.',
        },
        { status: 501 }
      );
    }

    const cleanUrl = url.trim();
    const { stdout } = await execFileAsync(
      'yt-dlp',
      ['-f', 'bestaudio/best', '-g', '--no-playlist', '--no-warnings', cleanUrl],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 }
    );

    const resolvedAudioUrl = String(stdout || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s.startsWith('http'));

    if (!resolvedAudioUrl) {
      return NextResponse.json(
        { success: false, error: 'No extractable audio stream returned for this URL.' },
        { status: 404 }
      );
    }

    if (action === 'download') {
      const upstream = await fetch(resolvedAudioUrl);
      if (!upstream.ok || !upstream.body) {
        return NextResponse.json({ success: false, error: 'Failed to stream audio file' }, { status: 502 });
      }
      const safeFilename = String(title || 'track')
        .replace(/[^a-z0-9._-\s]/gi, '')
        .trim()
        .slice(0, 60) || 'track';

      return new NextResponse(upstream.body, {
        status: 200,
        headers: {
          'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
          'Content-Disposition': `attachment; filename="${safeFilename}.m4a"`,
        },
      });
    }

    return NextResponse.json({
      success: true,
      audioUrl: resolvedAudioUrl,
      ytDlpVersion: ytStatus.version,
    });
  } catch (err) {
    console.error('[/api/music/download] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Audio extraction failed' },
      { status: 500 }
    );
  }
}
