import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../lib/auth/serverAuth';
import { getVttDir, getVttKey, VTT_ROOT_DIR } from '../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { errorResponse } = await requireAccess(request, { write: true });
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const key = body?.key ? String(body.key) : (body?.filePath ? getVttKey(body.filePath) : '');
    const dir = getVttDir(key);
    if (!dir) {
      return NextResponse.json({ success: false, error: 'Invalid VTT key.' }, { status: 400 });
    }

    const vttPath = path.resolve(dir, 'thumbnails.vtt');
    const safeRoot = path.resolve(VTT_ROOT_DIR);
    if (!vttPath.startsWith(safeRoot + path.sep)) {
      return NextResponse.json({ success: false, error: 'Invalid path.' }, { status: 403 });
    }
    if (!fs.existsSync(vttPath)) {
      return NextResponse.json({ success: false, error: 'Generated VTT file not found.' }, { status: 404 });
    }

    if (process.platform === 'win32') {
      const child = spawn('explorer.exe', ['/select,', vttPath], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', ['-R', vttPath], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } else {
      const child = spawn('xdg-open', [path.dirname(vttPath)], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    }

    return NextResponse.json({ success: true, path: vttPath });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to open file manager.' },
      { status: 500 }
    );
  }
}
