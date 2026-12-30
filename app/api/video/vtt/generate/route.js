import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../lib/auth/serverAuth';
import { getVttDir, getVttKey } from '../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

function resolvePythonBin() {
  return process.env.PYTHON_PATH || 'python';
}

export async function POST(request) {
  const { errorResponse } = await requireAccess(request, { write: true });
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const items = Array.isArray(body?.items) ? body.items : [];
  const options = body?.options || {};

  const validItems = items.filter((it) => it?.id && it?.filePath && !String(it.filePath).startsWith('youtube://'));
  if (validItems.length === 0) {
    return NextResponse.json(
      { success: false, error: 'Select at least one local video file.' },
      { status: 400 }
    );
  }

  const scriptPath = path.resolve(process.cwd(), 'scripts', 'generate_vtt.py');
  if (!fs.existsSync(scriptPath)) {
    return NextResponse.json(
      { success: false, error: 'VTT generator script is missing.' },
      { status: 500 }
    );
  }

  const interval = Math.max(1, Math.min(120, Number(options.interval || 10)));
  const start = Math.max(0, Number(options.start || 0));
  const end = Math.max(0, Number(options.end || 0));
  const width = Math.max(80, Math.min(480, Number(options.width || 160)));
  const cols = Math.max(1, Math.min(12, Number(options.cols || 5)));
  const rows = Math.max(1, Math.min(12, Number(options.rows || 5)));
  const quality = Math.max(2, Math.min(15, Number(options.quality || 6)));

  const encoder = new TextEncoder();
  let activeProc = null;
  let aborted = false;

  const onAbort = () => {
    aborted = true;
    if (activeProc) {
      try { activeProc.kill('SIGTERM'); } catch {}
    }
  };
  if (request.signal) {
    if (request.signal.aborted) {
      return NextResponse.json({ success: false, error: 'Cancelled' }, { status: 499 });
    }
    request.signal.addEventListener('abort', onAbort, { once: true });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        if (aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {}
      };

      send({ type: 'batch_start', total: validItems.length });
      let completedCount = 0;
      let failedCount = 0;

      for (let i = 0; i < validItems.length; i++) {
        if (aborted) break;
        const item = validItems[i];
        const filePath = String(item.filePath);
        const title = String(item.title || path.basename(filePath));
        const key = getVttKey(filePath);
        const outDir = getVttDir(key);

        send({
          type: 'item_start',
          index: i + 1,
          total: validItems.length,
          id: item.id,
          key,
          title,
        });

        if (!fs.existsSync(filePath)) {
          failedCount++;
          send({
            type: 'item_error',
            index: i + 1,
            id: item.id,
            key,
            title,
            error: 'Video file not found on disk.',
          });
          continue;
        }

        await new Promise((resolve) => {
          const pyArgs = [
            '-u',
            scriptPath,
            '--input', filePath,
            '--output-dir', outDir,
            '--key', key,
            '--interval', String(interval),
            '--start', String(start),
            '--end', String(end),
            '--width', String(width),
            '--cols', String(cols),
            '--rows', String(rows),
            '--quality', String(quality),
          ];

          const proc = spawn(resolvePythonBin(), pyArgs, {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
          });
          activeProc = proc;

          let stdoutBuf = '';
          let stderrBuf = '';
          let itemFinished = false;

          proc.stdout.on('data', (chunk) => {
            stdoutBuf += chunk.toString('utf8');
            const lines = stdoutBuf.split('\n');
            stdoutBuf = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const evt = JSON.parse(trimmed);
                if (evt.type === 'done') {
                  itemFinished = true;
                  completedCount++;
                  send({ ...evt, type: 'item_done', index: i + 1, id: item.id, title });
                } else if (evt.type === 'error') {
                  itemFinished = true;
                  failedCount++;
                  send({ ...evt, type: 'item_error', index: i + 1, id: item.id, title });
                } else if (evt.type === 'cancelled') {
                  itemFinished = true;
                  send({ type: 'item_cancelled', index: i + 1, id: item.id, title });
                } else {
                  send({ ...evt, type: `item_${evt.type}`, index: i + 1, id: item.id, title });
                }
              } catch {}
            }
          });

          proc.stderr.on('data', (chunk) => {
            stderrBuf += chunk.toString('utf8');
          });

          proc.on('error', (err) => {
            if (!itemFinished) {
              itemFinished = true;
              failedCount++;
              send({
                type: 'item_error',
                index: i + 1,
                id: item.id,
                key,
                title,
                error: `Failed to start Python generator: ${err.message}`,
              });
            }
            activeProc = null;
            resolve();
          });

          proc.on('close', (code) => {
            if (!itemFinished && !aborted) {
              itemFinished = true;
              if (code === 0) {
                completedCount++;
                send({ type: 'item_done', index: i + 1, id: item.id, key, title });
              } else {
                failedCount++;
                send({
                  type: 'item_error',
                  index: i + 1,
                  id: item.id,
                  key,
                  title,
                  error: stderrBuf.trim().slice(0, 260) || `Generator exited with code ${code}`,
                });
              }
            }
            activeProc = null;
            resolve();
          });
        });
      }

      if (!aborted) {
        send({
          type: 'batch_done',
          total: validItems.length,
          completed: completedCount,
          failed: failedCount,
        });
      }
      try { controller.close(); } catch {}
    },
    cancel() {
      onAbort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
