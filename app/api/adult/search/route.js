import { NextResponse } from 'next/server';
import { callAdultRapidApi, normalizeVideoList } from '../../../lib/adult/rapidApiClient';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const q = String(body.q || '').trim();
    const category = String(body.category || body.slug || '').trim();
    const actor = String(body.actor || body.name || '').trim();
    const page = Math.max(1, Number(body.page) || 1);

    let raw;
    if (q) {
      raw = await callAdultRapidApi('/search', { q, page });
    } else if (actor) {
      raw = await callAdultRapidApi('/actor', { name: actor, page });
    } else {
      const slug = category || 'amateur';
      raw = await callAdultRapidApi('/category', { slug, page });
    }

    const results = normalizeVideoList(raw);
    return NextResponse.json({
      success: true,
      page: Number(raw?.page || page),
      count: Number(raw?.count || results.length),
      results,
    });
  } catch (err) {
    console.error('[/api/adult/search] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch results', results: [] },
      { status: 500 }
    );
  }
}
