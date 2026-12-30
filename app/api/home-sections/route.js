import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { firestoreGetDoc, isNetworkOrTimeoutError } from '../../lib/music/firebaseAdmin';
import { DEFAULT_HOME_SECTIONS, normalizeHomeSections } from '../../lib/homeSections';

export const dynamic = 'force-dynamic';

const CACHE_FILE_PATH = path.resolve(process.cwd(), '.data', 'home-sections.json');

function readLocalCache() {
  try {
    if (!fs.existsSync(CACHE_FILE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE_PATH, 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    return {
      sections: normalizeHomeSections(raw.sections || raw),
      updatedAt: raw.updatedAt || null,
    };
  } catch {
    return null;
  }
}

function writeLocalCache(sections, updatedAt) {
  try {
    const dir = path.dirname(CACHE_FILE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${CACHE_FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ sections, updatedAt }, null, 2), 'utf8');
    fs.renameSync(tmp, CACHE_FILE_PATH);
  } catch {
    // Read-only filesystem safe no-op
  }
}

export async function GET() {
  try {
    const remote = await firestoreGetDoc('system_cache/home_sections');
    if (remote && remote.sections) {
      const normalized = normalizeHomeSections(remote.sections);
      const updatedAt = remote.updatedAt || null;
      writeLocalCache(normalized, updatedAt);
      return NextResponse.json(
        { success: true, sections: normalized, updatedAt, source: 'firestore' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    const local = readLocalCache();
    if (local) {
      return NextResponse.json(
        { success: true, sections: local.sections, updatedAt: local.updatedAt, source: 'local-cache' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
  } catch (err) {
    if (!isNetworkOrTimeoutError(err)) {
      console.warn('[home-sections] GET fallback:', err?.message);
    }
    const local = readLocalCache();
    if (local) {
      return NextResponse.json(
        { success: true, sections: local.sections, updatedAt: local.updatedAt, source: 'offline-cache' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
  }

  return NextResponse.json(
    { success: true, sections: { ...DEFAULT_HOME_SECTIONS }, updatedAt: null, source: 'defaults' },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
