import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { requireAccess } from '../../../../../../lib/auth/serverAuth';
import { VTT_FILE_REGEX, VTT_KEY_REGEX, getVttDir } from '../../../../../../lib/vttStore';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { errorResponse } = await requireAccess(request, { watch: true });
  if (errorResponse) return errorResponse;

  const key = String(params?.key || '');
  const filename = String(params?.filename || '');

  if (!VTT_KEY_REGEX.test(key) || !VTT_FILE_REGEX.test(filename)) {
    return NextResponse.json({ success: false, error: 'Invalid VTT asset path.' }, { status: 400 });
  }

  const dir = getVttDir(key);
  const fullPath = dir ? path.join(dir, filename) : '';
  if (!fullPath || !fs.existsSync(fullPath)) {
    return NextResponse.json({ success: false, error: 'VTT asset not found.' }, { status: 404 });
  }

  const isVtt = filename.endsWith('.vtt');
  const buf = fs.readFileSync(fullPath);

  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': isVtt ? 'text/vtt; charset=utf-8' : 'image/jpeg',
      'Cache-Control': isVtt ? 'no-cache' : 'private, max-age=86400',
      'Content-Length': String(buf.byteLength),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
