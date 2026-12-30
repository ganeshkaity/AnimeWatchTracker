import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { resolveMedia, getMediaCorsHeaders } from '../../../lib/mediaRegistry';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const AUDIO_CONTENT_TYPES = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4b': 'audio/mp4',
};

const NATIVE_VIDEO_CONTENT_TYPES = {
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
};

function getMimeType(ext) {
  return AUDIO_CONTENT_TYPES[ext] || NATIVE_VIDEO_CONTENT_TYPES[ext] || 'video/mp4';
}

function parseByteRange(rangeHeader, fileSize) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const spec = rangeHeader.replace(/^bytes=/, '').split(',')[0].trim();
  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) return { invalid: true };

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (startStr === '' && endStr !== '') {
    // Suffix byte range: bytes=-500
    const suffixLen = parseInt(endStr, 10);
    if (isNaN(suffixLen) || suffixLen <= 0) return { invalid: true };
    const start = Math.max(0, fileSize - suffixLen);
    return { start, end: fileSize - 1 };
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

export async function GET(request, { params }) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true, headers: getMediaCorsHeaders() });
  if (__authErr) return __authErr;

  try {
    const mediaId = params?.mediaId;
    const { searchParams } = new URL(request.url);
    const audioIndexStr = searchParams.get('audioIndex');
    const ssStr = searchParams.get('ss');
    const forceRemux = searchParams.get('remux') === '1';
    const forceTranscode = searchParams.get('transcode') === '1';

    if (!mediaId) {
      return NextResponse.json(
        { success: false, error: 'mediaId is required' },
        { status: 400, headers: getMediaCorsHeaders() }
      );
    }

    const resolved = resolveMedia(mediaId);
    if (!resolved || !resolved.filePath) {
      return NextResponse.json(
        { success: false, error: 'Media not found on media server. The requested episode identifier could not be resolved to a local file.' },
        { status: 404, headers: getMediaCorsHeaders() }
      );
    }

    const filePath = resolved.filePath;
    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { success: false, error: 'Media file missing on Windows disk at registered location.' },
        { status: 404, headers: getMediaCorsHeaders() }
      );
    }

    const ext = path.extname(filePath).toLowerCase();
    const isNativeAudio = Boolean(AUDIO_CONTENT_TYPES[ext]) && !forceRemux && !forceTranscode;
    const isNativeVideo = Boolean(NATIVE_VIDEO_CONTENT_TYPES[ext]) && !audioIndexStr && !forceRemux && !forceTranscode;
    const isNativeFormat = isNativeAudio || isNativeVideo;
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = request.headers.get('range');
    const contentType = getMimeType(ext);
    const corsHeaders = getMediaCorsHeaders();

    // ── Native HTTP Range Request Streaming (Audio / MP4 / M4V / MOV / WEBM) ─
    if (isNativeFormat) {
      if (range) {
        const parsed = parseByteRange(range, fileSize);
        if (!parsed || parsed.invalid) {
          return new Response('Requested range not satisfiable', {
            status: 416,
            headers: {
              ...corsHeaders,
              'Content-Range': `bytes */${fileSize}`,
            },
          });
        }

        const { start, end } = parsed;
        const chunkSize = end - start + 1;
        const fileStream = fs.createReadStream(filePath, { start, end });
        const webStream = nodeReadStreamToWebStream(fileStream, request.signal);

        return new Response(webStream, {
          status: 206,
          headers: {
            ...corsHeaders,
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      // No range header provided — stream from start with Accept-Ranges
      const fileStream = fs.createReadStream(filePath);
      const webStream = nodeReadStreamToWebStream(fileStream, request.signal);
      return new Response(webStream, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // ── FFmpeg Remux / Transcode to Fragmented MP4 ───────────────────────────
    const ss = ssStr ? parseFloat(ssStr) : 0;
    const args = ['-v', 'error'];

    if (!isNaN(ss) && ss > 0) {
      args.push('-noaccurate_seek', '-ss', String(ss));
    }

    args.push('-i', filePath);

    const isAudioOnly = ['.wma', '.alac', '.aiff', '.ape'].includes(ext) || Boolean(AUDIO_CONTENT_TYPES[ext]);
    if (!isAudioOnly) {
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
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ac', '2',
        '-avoid_negative_ts', 'make_zero',
        '-f', 'mp4',
        '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
        'pipe:1'
      );
    } else {
      args.push(
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ac', '2',
        '-f', 'mp4',
        '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
        'pipe:1'
      );
    }

    const ffmpeg = spawn('ffmpeg', args);

    ffmpeg.stderr.on('data', (data) => {
      const msg = data.toString();
      if (msg.includes('Error') || msg.includes('error')) {
        console.error('[media-stream ffmpeg stderr]', msg.trim());
      }
    });

    const abortSignal = request.signal;
    if (abortSignal) {
      const onAbort = () => {
        try { ffmpeg.kill('SIGKILL'); } catch {}
      };
      if (abortSignal.aborted) {
        try { ffmpeg.kill('SIGKILL'); } catch {}
      } else {
        abortSignal.addEventListener('abort', onAbort, { once: true });
      }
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
          console.error('[media-stream ffmpeg spawn error]', err);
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
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'none',
        'Cache-Control': 'no-cache, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });

  } catch (err) {
    console.error('[media stream error]', err);
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500, headers: getMediaCorsHeaders() }
    );
  }
}

export async function HEAD(request, { params }) {
  const { errorResponse: __authErr } = await requireAccess(request, { watch: true, headers: getMediaCorsHeaders() });
  if (__authErr) return __authErr;

  try {
    const mediaId = params?.mediaId;
    const resolved = resolveMedia(mediaId);
    if (!resolved || !fs.existsSync(resolved.filePath)) {
      return new Response(null, { status: 404, headers: getMediaCorsHeaders() });
    }
    const ext = path.extname(resolved.filePath).toLowerCase();
    const stat = fs.statSync(resolved.filePath);
    const isNative = Boolean(AUDIO_CONTENT_TYPES[ext] || NATIVE_VIDEO_CONTENT_TYPES[ext]);
    return new Response(null, {
      status: 200,
      headers: {
        ...getMediaCorsHeaders(),
        'Content-Length': String(stat.size),
        'Accept-Ranges': isNative ? 'bytes' : 'none',
        'Content-Type': getMimeType(ext),
      },
    });
  } catch {
    return new Response(null, { status: 500, headers: getMediaCorsHeaders() });
  }
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: getMediaCorsHeaders(),
  });
}
