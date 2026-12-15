import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const EPORNER_BASE = 'https://www.eporner.com/api/v2';
const EPORNER_POPULAR_XML = 'https://www.eporner.com/api_xml/popular/32';
const ALLOWED_ENDPOINTS = new Set([
  '/video/search/',
  '/video/id/',
  '/categories/',
  '/pornstars/',
  '/video/status/',
  '/video/removed/',
  '/oembed/',
  '/api_xml/popular/32',
]);

const MEMORY_CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

function decodeXmlEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function extractXmlTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const m = block.match(re);
  return m?.[1] ? decodeXmlEntities(m[1]) : '';
}

function parseEpornerPopularXml(xmlText) {
  const videos = [];
  const itemMatches = String(xmlText || '').match(/<(?:video|item)\b[\s\S]*?<\/(?:video|item)>/gi) || [];

  for (const block of itemMatches) {
    const id =
      extractXmlTag(block, 'id') ||
      extractXmlTag(block, 'video_id') ||
      (extractXmlTag(block, 'url').match(/video-([a-zA-Z0-9]+)/)?.[1] || '');
    const title = extractXmlTag(block, 'title');
    if (!id || !title) continue;

    const thumb =
      extractXmlTag(block, 'thumb') ||
      extractXmlTag(block, 'default_thumb') ||
      extractXmlTag(block, 'thumbnail') ||
      '';
    const lengthMin = extractXmlTag(block, 'length_min') || extractXmlTag(block, 'duration') || '';
    const lengthSec = Number(extractXmlTag(block, 'length_sec') || 0);
    const views = Number(extractXmlTag(block, 'views') || 0);
    const rate = extractXmlTag(block, 'rate') || extractXmlTag(block, 'rating') || '';
    const added = extractXmlTag(block, 'added') || extractXmlTag(block, 'date') || '';
    const keywords = extractXmlTag(block, 'keywords') || extractXmlTag(block, 'tags') || '';
    const url = extractXmlTag(block, 'url') || `https://www.eporner.com/video-${id}/`;

    videos.push({
      id,
      title,
      default_thumb: thumb ? { src: thumb } : undefined,
      thumb,
      length_min: lengthMin,
      length_sec: lengthSec,
      views,
      rate,
      added,
      keywords,
      url,
      embed: `https://www.eporner.com/embed/${id}/`,
    });
  }

  return { videos, total_count: videos.length };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const endpoint = searchParams.get('endpoint') || '/video/search/';

    if (!ALLOWED_ENDPOINTS.has(endpoint)) {
      return NextResponse.json({ _proxyError: true, error: 'Unsupported Eporner endpoint' }, { status: 200 });
    }

    const isXmlPopular = endpoint === '/api_xml/popular/32';
    let upstreamUrl = EPORNER_POPULAR_XML;

    if (!isXmlPopular) {
      const forwardParams = new URLSearchParams();
      for (const [k, v] of searchParams.entries()) {
        if (k !== 'endpoint' && v !== '') {
          forwardParams.set(k, v);
        }
      }
      if (!forwardParams.has('format')) {
        forwardParams.set('format', 'json');
      }
      upstreamUrl = `${EPORNER_BASE}${endpoint}?${forwardParams.toString()}`;
    }

    const cached = MEMORY_CACHE.get(upstreamUrl);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return NextResponse.json(cached.data);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: isXmlPopular ? 'application/xml,text/xml,*/*' : 'application/json',
        },
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!res.ok) {
        return NextResponse.json(
          { _proxyError: true, error: `Eporner upstream error (${res.status})` },
          { status: 200 }
        );
      }

      const data = isXmlPopular
        ? parseEpornerPopularXml(await res.text())
        : await res.json();

      if (MEMORY_CACHE.size > 150) {
        const oldest = MEMORY_CACHE.keys().next().value;
        if (oldest) MEMORY_CACHE.delete(oldest);
      }
      MEMORY_CACHE.set(upstreamUrl, { data, cachedAt: Date.now() });

      return NextResponse.json(data);
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return NextResponse.json(
      { _proxyError: true, error: err?.message || 'Eporner upstream unreachable' },
      { status: 200 }
    );
  }
}
