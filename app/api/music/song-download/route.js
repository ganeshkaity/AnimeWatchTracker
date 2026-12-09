import { NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);

export const dynamic = 'force-dynamic';

const ALLOWED_AUDIO_HOSTS = [
  'saavncdn.com',
  'jiosaavn.com',
  'jio.com',
  'mzstatic.com',
  'apple.com',
];

const ALLOWED_IMAGE_HOSTS = [
  'saavncdn.com',
  'jiosaavn.com',
  'mzstatic.com',
  'apple.com',
  'ytimg.com',
];

function isAllowedHost(rawUrl, allowList) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return allowList.some(
      (suffix) => parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function cleanFilePart(val, fallback) {
  const cleaned = String(val || '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export async function POST(request) {
  const tmpFiles = [];
  try {
    const body = await request.json().catch(() => ({}));
    const {
      streamUrl,
      title = 'Song',
      album = '',
      releaseDate = '',
      artists = '',
      imageUrl = '',
    } = body;

    if (!streamUrl || !isAllowedHost(streamUrl, ALLOWED_AUDIO_HOSTS)) {
      return NextResponse.json(
        { success: false, error: 'Invalid or unsupported audio stream URL' },
        { status: 400 }
      );
    }

    const upstream = await fetch(streamUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      cache: 'no-store',
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { success: false, error: `Audio fetch failed (${upstream.status})` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mp4';
    const isMp3 = contentType.includes('mpeg') || /\.mp3(\?|$)/i.test(streamUrl);
    const ext = isMp3 ? 'mp3' : 'm4a';

    const songPart = cleanFilePart(title, 'Song').replace(/\s+/g, '_');
    const movieOrDatePart = cleanFilePart(album || releaseDate, 'Single').replace(/\s+/g, '_');
    const singerPart = cleanFilePart(artists, 'Artist').replace(/\s+/g, '_');
    const finalFileName = `${songPart}_${movieOrDatePart}_${singerPart}_GaneshSpace.${ext}`;
    const asciiSafeName = finalFileName.replace(/[^\x20-\x7E]/g, '_');

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());

    // Attempt lossless metadata embedding via ffmpeg (if present on PATH)
    try {
      const workId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const tmpIn = path.join(os.tmpdir(), `gs_in_${workId}.${ext}`);
      const tmpOut = path.join(os.tmpdir(), `gs_out_${workId}.${ext}`);
      tmpFiles.push(tmpIn, tmpOut);

      fs.writeFileSync(tmpIn, audioBuffer);

      let tmpCover = null;
      if (imageUrl && isAllowedHost(imageUrl, ALLOWED_IMAGE_HOSTS)) {
        try {
          const imgRes = await fetch(imageUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          if (imgRes.ok) {
            tmpCover = path.join(os.tmpdir(), `gs_cov_${workId}.jpg`);
            tmpFiles.push(tmpCover);
            fs.writeFileSync(tmpCover, Buffer.from(await imgRes.arrayBuffer()));
          }
        } catch {
          tmpCover = null;
        }
      }

      const ffArgs = ['-y', '-i', tmpIn];
      if (tmpCover) {
        ffArgs.push('-i', tmpCover, '-map', '0:a', '-map', '1:v', '-c', 'copy', '-disposition:v:0', 'attached_pic');
      } else {
        ffArgs.push('-c', 'copy');
      }

      ffArgs.push(
        '-metadata', `title=${title || ''}`,
        '-metadata', `artist=${artists || ''}`,
        '-metadata', `album=${album || ''}`,
        '-metadata', `date=${releaseDate || ''}`,
        '-metadata', 'comment=GaneshSpace Music',
        tmpOut
      );

      await execFileAsync('ffmpeg', ffArgs, { timeout: 20000 });
      const taggedBuffer = fs.readFileSync(tmpOut);

      return new NextResponse(taggedBuffer, {
        status: 200,
        headers: {
          'Content-Type': isMp3 ? 'audio/mpeg' : 'audio/mp4',
          'Content-Disposition': `attachment; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(
            finalFileName
          )}`,
          'Content-Length': String(taggedBuffer.length),
        },
      });
    } catch {
      // Fallback: serve original audio buffer with exact requested filename
      return new NextResponse(audioBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(
            finalFileName
          )}`,
          'Content-Length': String(audioBuffer.length),
        },
      });
    }
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Song download failed' },
      { status: 500 }
    );
  } finally {
    for (const f of tmpFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
  }
}
