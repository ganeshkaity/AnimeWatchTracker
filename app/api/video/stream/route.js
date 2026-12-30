import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const NATIVE_VIDEO_CONTENT_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

function parseByteRange(rangeHeader, fileSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const spec = rangeHeader.replace(/^bytes=/, '').split(',')[0].trim();
  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) return { invalid: true };

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (startStr === '' && endStr !== '') {
    const suffixLen = parseInt(endStr, 10);
    if (isNaN(suffixLen) || suffixLen <= 0) return { invalid: true };
    return { start: Math.max(0, fileSize - suffixLen), end: fileSize - 1 };
  }

  const start = parseInt(startStr, 10);
  if (isNaN(start) || start < 0 || start >= fileSize) return { invalid: true };

  let end = endStr !== '' ? parseInt(endStr, 10) : fileSize - 1;
  if (isNaN(end) || end < start) return { invalid: true };
  end = Math.min(end, fileSize - 1);

  return { start, end };
}

function nodeReadStreamToWebStream(fileStream, abortSignal) {
  let closed = false;
  const cleanup = () => {
    closed = true;
    try {
      if (!fileStream.destroyed) fileStream.destroy();
    } catch {}
  };

  if (abortSignal) {
    if (abortSignal.aborted) {
      cleanup();
    } else {
      abortSignal.addEventListener('abort', cleanup, { once: true });
    }
  }

  return new ReadableStream({
    start(controller) {
      fileStream.on('data', (chunk) => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch {
          cleanup();
        }
      });
      fileStream.on('end', () => {
        if (closed) return;
        closed = true;
        try { controller.close(); } catch {}
      });
      fileStream.on('error', (err) => {
        if (closed) return;
        closed = true;
        try { controller.error(err); } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });
}

export async function GET(request) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true });
  if (__authErr) return __authErr;

  try {
    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');
    const audioIndexStr = searchParams.get('audioIndex'); // stream index like "2"
    const ssStr = searchParams.get('ss');                 // seek-start in seconds
    const forceRemux = searchParams.get('remux') === '1';
    const forceTranscode = searchParams.get('transcode') === '1';

    if (!filePath) {
      return NextResponse.json({ success: false, error: 'Path is required' }, { status: 400 });
    }
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ success: false, error: 'File not found' }, { status: 404 });
    }

    const ext = path.extname(filePath).toLowerCase();
    const isNativeFormat = Boolean(NATIVE_VIDEO_CONTENT_TYPES[ext]) && !audioIndexStr && !forceRemux && !forceTranscode;

    // ── Native streaming (MP4/M4V/MOV/WEBM without custom audio track) ──────
    if (isNativeFormat) {
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = request.headers.get('range');
      const contentType = NATIVE_VIDEO_CONTENT_TYPES[ext] || 'video/mp4';

      if (range) {
        const parsed = parseByteRange(range, fileSize);
        if (!parsed || parsed.invalid) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        const { start, end } = parsed;
        const chunkSize = end - start + 1;
        const fileStream = fs.createReadStream(filePath, { start, end });
        const webStream = nodeReadStreamToWebStream(fileStream, request.signal);

        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      // No range header — send entire file
      const fileStream = fs.createReadStream(filePath);
      const webStream = nodeReadStreamToWebStream(fileStream, request.signal);
      return new Response(webStream, {
        headers: {
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // ── FFmpeg remux / transcode (MKV, non-native containers, or fallback) ──
    const ss = ssStr ? parseFloat(ssStr) : 0;

    const args = ['-v', 'error'];

    // Seek BEFORE input for fast keyframe-level seek
    if (!isNaN(ss) && ss > 0) {
      args.push('-noaccurate_seek', '-ss', String(ss));
    }

    args.push('-i', filePath);

    if (audioIndexStr) {
      const audioIndex = parseInt(audioIndexStr, 10);
      if (!isNaN(audioIndex)) {
        args.push('-map', '0:v:0', '-map', `0:${audioIndex}`);
      } else {
        args.push('-map', '0:v:0', '-map', '0:a:0?');
      }
    } else {
      args.push('-map', '0:v:0', '-map', '0:a:0?');
    }

    if (forceTranscode) {
      args.push(
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '23',
        '-pix_fmt', 'yuv420p'
      );
    } else {
      args.push('-c:v', 'copy');
    }

    args.push(
      '-c:a', 'aac',         // Transcode audio to AAC (browser-compatible)
      '-b:a', '192k',
      '-ac', '2',            // Downmix to stereo for max compatibility
      '-avoid_negative_ts', 'make_zero',
      '-f', 'mp4',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
      'pipe:1'
    );

    const ffmpeg = spawn('ffmpeg', args);

    ffmpeg.stderr.on('data', (data) => {
      const msg = data.toString();
      if (msg.includes('Error') || msg.includes('error') || msg.includes('Invalid')) {
        console.error('[ffmpeg stream]', msg.trim());
      }
    });

    const abortSignal = request.signal;
    if (abortSignal) {
      const onAbort = () => {
        try { ffmpeg.kill('SIGKILL'); } catch {}
      };
      if (abortSignal.aborted) { try { ffmpeg.kill('SIGKILL'); } catch {} }
      else { abortSignal.addEventListener('abort', onAbort, { once: true }); }
    }

    const stream = new ReadableStream({
      start(controller) {
        ffmpeg.stdout.on('data', (chunk) => {
          try { controller.enqueue(chunk); } catch {}
        });
        ffmpeg.stdout.on('end', () => {
          try { controller.close(); } catch {}
        });
        ffmpeg.stdout.on('error', () => {
          try { controller.close(); } catch {}
        });
        ffmpeg.on('error', (err) => {
          console.error('[ffmpeg spawn error]', err);
          try { controller.error(err); } catch {}
        });
        ffmpeg.on('close', () => {
          try { controller.close(); } catch {}
        });
      },
      cancel() {
        try { ffmpeg.kill('SIGKILL'); } catch {}
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'none',
        'Cache-Control': 'no-cache, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });

  } catch (err) {
    console.error('[stream route error]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
