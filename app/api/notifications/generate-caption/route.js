import { NextResponse } from 'next/server';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const VIBE_HINTS = [
  'dramatic binge-watcher energy with a cheesy pun',
  'playful & corny rom-com level hook',
  'hype otaku / cinema nerd energy with a witty one-liner',
  'midnight snack & one-more-episode guilt-trip humor',
  'over-the-top dramatic trailer voice meets corny pun',
];

function stripCodeFences(raw = '') {
  return String(raw)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseTitleBodyFromRaw(raw, fallbackTitle, fallbackBody) {
  const cleaned = stripCodeFences(raw);
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && (parsed.title || parsed.body || parsed.caption || parsed.message)) {
      return {
        title: String(parsed.title || fallbackTitle || 'GaneshSpace Alert').trim().slice(0, 72),
        body: String(parsed.body || parsed.caption || parsed.message || fallbackBody).trim().slice(0, 200),
      };
    }
  } catch (_) {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed && (parsed.title || parsed.body || parsed.caption || parsed.message)) {
          return {
            title: String(parsed.title || fallbackTitle || 'GaneshSpace Alert').trim().slice(0, 72),
            body: String(parsed.body || parsed.caption || parsed.message || fallbackBody).trim().slice(0, 200),
          };
        }
      } catch (_) {}
    }
  }

  // Line-based fallback if the model returned plain lines instead of JSON
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/^(title|caption|body|message)\s*:\s*/i, '').replace(/^["']|["']$/g, '').trim())
    .filter(Boolean);

  if (lines.length >= 2) {
    return {
      title: lines[0].slice(0, 72),
      body: lines.slice(1).join(' ').slice(0, 200),
    };
  }
  if (lines.length === 1) {
    return {
      title: String(fallbackTitle || 'GaneshSpace Alert').slice(0, 72),
      body: lines[0].slice(0, 200),
    };
  }
  return null;
}

export async function POST(req) {
  const { errorResponse: __authErr } = await requireAccess(req, { write: true });
  if (__authErr) return __authErr;

  try {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      return NextResponse.json(
        {
          success: false,
          reason: 'OPENROUTER_API_KEY_MISSING',
          error: 'OPENROUTER_API_KEY is not configured in .env.local',
        },
        { status: 400 }
      );
    }

    const reqBody = await req.json().catch(() => ({}));
    const {
      eventType = 'test_catchy',
      mediaTitle = '',
      mediaType = '',
      count = 0,
      episodeNumber = '',
      genres = [],
      rating = '',
      overview = '',
      fallbackTitle = 'GaneshSpace Alert',
      fallbackBody = 'New activity in your library.',
    } = reqBody || {};

    const sampleTitles = [
      'Solo Leveling',
      'Jujutsu Kaisen',
      'Interstellar',
      'Breaking Bad',
      'Attack on Titan',
      'Demon Slayer',
    ];
    const isTest = eventType === 'test_catchy';
    const effectiveTitle = mediaTitle || (isTest ? sampleTitles[Math.floor(Math.random() * sampleTitles.length)] : '');
    const vibe = VIBE_HINTS[Math.floor(Math.random() * VIBE_HINTS.length)];

    const contextLines = [
      `Event type: ${eventType}`,
      effectiveTitle ? `Title: ${effectiveTitle}` : null,
      mediaType ? `Media type: ${mediaType}` : null,
      count ? `New items count: ${count}` : null,
      episodeNumber ? `Episode number: ${episodeNumber}` : null,
      Array.isArray(genres) && genres.length > 0 ? `Genres: ${genres.slice(0, 3).join(', ')}` : null,
      rating ? `Rating: ${rating}` : null,
      overview ? `Synopsis snippet: ${String(overview).slice(0, 180)}` : null,
      `Plain fallback text: ${fallbackTitle} — ${fallbackBody}`,
    ]
      .filter(Boolean)
      .join('\n');

    const systemPrompt =
      'You write short, hilarious, catchy, and delightfully corny push notifications for a personal anime/movies/series tracker app called GaneshSpace. ' +
      'Respond ONLY with a valid JSON object containing exactly two string fields: "title" and "body". Do not include markdown fences or extra commentary.';

    const userPrompt =
      `Generate a fresh catchy and corny notification for this event using ${vibe}.\n` +
      `Rules:\n` +
      `- "title": punchy, max 48 characters, include the title name if provided, max 1 emoji.\n` +
      `- "body": 1-2 short corny/punny/catchy sentences (max 140 characters) that tempt the user to tap and watch right now. No hashtags.\n` +
      `- Make it genuinely fun and slightly cheesy/corny!\n\n` +
      `Context:\n${contextLines}`;

    const modelCandidates = Array.from(
      new Set([
        process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
        'openai/gpt-4o-mini',
        'openrouter/auto',
      ].filter(Boolean))
    );

    let lastError = 'OpenRouter returned an empty caption.';
    let lastStatus = 502;

    for (const model of modelCandidates) {
      try {
        const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
            'X-Title': 'GaneshSpace',
          },
          body: JSON.stringify({
            model,
            temperature: 0.95,
            max_tokens: model === 'openrouter/auto' ? 600 : 250,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });

        const orJson = await orRes.json().catch(() => null);

        if (!orRes.ok) {
          lastError = orJson?.error?.message || orJson?.message || `OpenRouter HTTP ${orRes.status}`;
          lastStatus = orRes.status >= 400 ? orRes.status : 500;
          continue;
        }

        const rawMsgContent = orJson?.choices?.[0]?.message?.content;
        const rawContent = Array.isArray(rawMsgContent)
          ? rawMsgContent.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
          : (rawMsgContent || '');
        const parsed = parseTitleBodyFromRaw(rawContent, fallbackTitle, fallbackBody);

        if (parsed && parsed.body) {
          return NextResponse.json({
            success: true,
            title: parsed.title,
            body: parsed.body,
            model: orJson?.model || model,
          });
        }
        lastError = `Model ${model} returned an empty caption.`;
        lastStatus = 502;
      } catch (e) {
        lastError = e?.message || 'OpenRouter request failed.';
        lastStatus = 502;
      }
    }

    return NextResponse.json(
      { success: false, reason: 'EMPTY_RESPONSE', error: lastError },
      { status: lastStatus }
    );
  } catch (err) {
    console.error('[Generate Caption API] Error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to generate catchy caption' },
      { status: 500 }
    );
  }
}
