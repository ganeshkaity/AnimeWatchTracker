import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import {
  firestoreGetDoc,
  firestorePatchDoc,
  isNetworkOrTimeoutError,
} from '../../../lib/music/firebaseAdmin';
import { appendAuditLog, requireAccess } from '../../../lib/auth/serverAuth';
import {
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_DEFINITIONS,
  normalizeHomeSections,
} from '../../../lib/homeSections';

export const dynamic = 'force-dynamic';

const CACHE_FILE_PATH = path.resolve(process.cwd(), '.data', 'home-sections.json');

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

export async function GET(request) {
  const { errorResponse } = await requireAccess(request, { admin: true, requireOnline: true });
  if (errorResponse) return errorResponse;

  try {
    const remote = await firestoreGetDoc('system_cache/home_sections');
    const sections = remote?.sections
      ? normalizeHomeSections(remote.sections)
      : { ...DEFAULT_HOME_SECTIONS };
    return NextResponse.json(
      {
        success: true,
        sections,
        updatedAt: remote?.updatedAt || null,
        updatedByEmail: remote?.updatedByEmail || null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return NextResponse.json(
        {
          success: false,
          code: 'SERVICE_OFFLINE',
          error: 'Managing Home sections requires a live online connection.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load Home section settings.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  const { session, errorResponse } = await requireAccess(request, {
    admin: true,
    requireOnline: true,
  });
  if (errorResponse) return errorResponse;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  if (!body?.sections || typeof body.sections !== 'object' || Array.isArray(body.sections)) {
    return NextResponse.json(
      { success: false, error: 'Missing sections object.' },
      { status: 400 }
    );
  }

  try {
    const prevDoc = await firestoreGetDoc('system_cache/home_sections').catch(() => null);
    const prevSections = normalizeHomeSections(prevDoc?.sections);
    const nextSections = normalizeHomeSections(body.sections);
    const updatedAt = new Date().toISOString();

    const ok = await firestorePatchDoc('system_cache/home_sections', {
      sections: nextSections,
      updatedAt,
      updatedBy: String(session.uid || ''),
      updatedByEmail: String(session.email || ''),
    });

    if (!ok) {
      return NextResponse.json(
        { success: false, error: 'Failed to save Home section visibility to Firestore.' },
        { status: 502 }
      );
    }

    writeLocalCache(nextSections, updatedAt);

    const changedKeys = HOME_SECTION_DEFINITIONS.filter(
      (def) => prevSections[def.key] !== nextSections[def.key]
    ).map((def) => `${def.label}: ${nextSections[def.key] ? 'shown' : 'hidden'}`);

    await appendAuditLog({
      actorUid: session.uid,
      actorEmail: session.email,
      targetUid: 'home_sections',
      targetEmail: 'Home Page',
      action: 'home_sections_update',
      summary:
        changedKeys.length > 0
          ? `Updated Home sections (${changedKeys.join(', ')})`
          : 'Saved Home section visibility settings',
      before: prevSections,
      after: nextSections,
    });

    return NextResponse.json(
      {
        success: true,
        sections: nextSections,
        updatedAt,
        updatedByEmail: session.email || null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    if (isNetworkOrTimeoutError(err)) {
      return NextResponse.json(
        {
          success: false,
          code: 'SERVICE_OFFLINE',
          error: 'Saving Home sections requires a live online connection.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update Home section settings.' },
      { status: 500 }
    );
  }
}
