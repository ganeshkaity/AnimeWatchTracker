import { NextResponse } from 'next/server';
import { requireAccess } from '../../../lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

function extractAssistantText(orJson) {
  const msg = orJson?.choices?.[0]?.message;
  if (!msg) return '';
  if (typeof msg.content === 'string') {
    return msg.content.trim();
  }
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim();
  }
  return '';
}

export async function POST(req) {
  const { errorResponse: __authErr } = await requireAccess(req, { approved: true });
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
    const { messages = [], context = {} } = reqBody || {};

    const cleanMessages = Array.isArray(messages)
      ? messages
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim().length > 0
          )
          .slice(-14)
          .map((m) => ({
            role: m.role,
            content: m.content.trim().slice(0, 4000),
          }))
      : [];

    if (cleanMessages.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one user message is required.' },
        { status: 400 }
      );
    }

    const {
      title = 'Unknown Title',
      type = 'Media',
      releaseYear = '',
      genres = [],
      rating = '',
      overview = '',
      extra = '',
      watchProgress = null,
    } = context || {};

    const genreText = Array.isArray(genres)
      ? genres
          .map((g) => (typeof g === 'string' ? g : g?.name || ''))
          .filter(Boolean)
          .join(', ')
      : typeof genres === 'string'
      ? genres
      : '';

    const progressLines = [];
    if (watchProgress && typeof watchProgress === 'object') {
      const unit = watchProgress.unitLabel || 'Episode';
      const pluralUnit = `${unit.toLowerCase()}s`;
      progressLines.push(
        `User Watch/Read Progress: ${watchProgress.watchedCount || 0} / ${watchProgress.totalCount || '?'} ${pluralUnit} completed`
      );
      if (watchProgress.watchedNumbersSummary) {
        progressLines.push(`Completed items (latest): ${watchProgress.watchedNumbersSummary}`);
      }
      if (watchProgress.lastWatchedLabel) {
        progressLines.push(`Last completed ${unit.toLowerCase()}: ${watchProgress.lastWatchedLabel}`);
      }
      if (Array.isArray(watchProgress.recentWatchedList) && watchProgress.recentWatchedList.length > 0) {
        progressLines.push(`Recent completed titles: ${watchProgress.recentWatchedList.join(' | ')}`);
      }
      if (watchProgress.inProgressLabel) {
        progressLines.push(`Currently watching/in progress: ${watchProgress.inProgressLabel}`);
      }
      if (watchProgress.nextLabel) {
        progressLines.push(`Next up to watch/read: ${watchProgress.nextLabel}`);
      }
      if (watchProgress.nextOverview) {
        progressLines.push(`Saved database synopsis of next episode: ${watchProgress.nextOverview}`);
      }
    }

    const contextLines = [
      `Title: ${title}`,
      `Type: ${type}`,
      releaseYear ? `Release Year: ${releaseYear}` : null,
      genreText ? `Genres: ${genreText}` : null,
      rating ? `Rating: ${rating}` : null,
      extra ? `Additional info: ${extra}` : null,
      overview ? `Available synopsis: ${String(overview).slice(0, 600)}` : null,
      ...progressLines,
    ]
      .filter(Boolean)
      .join('\n');

    const hasProgress = Boolean(watchProgress && (watchProgress.watchedCount > 0 || watchProgress.nextLabel));
    const progressRules = hasProgress
      ? `- PROGRESS & SPOILER AWARENESS: The user's exact watch/read progress is provided above. Never spoil events AFTER their last completed episode (${watchProgress.lastWatchedLabel || 'current point'}) unless they specifically ask what happens next, ask for the next episode's plot, or ask for spoilers.\n` +
        `- When the user asks "what happens next?", "what's the next episode plot?", or "recap so far", directly reference their progress (${watchProgress.lastWatchedLabel || 'completed episodes'} -> ${watchProgress.nextLabel || 'next episode'}) to give an accurate recap or the plot/tease of their exact next episode!\n`
      : '';

    const systemPrompt =
      `You are Ganesh, a professional, insightful, and friendly entertainment AI specialist inside GaneshSpace.\n` +
      `You help users explore anime, movies, web series, manga, and audio stories with deep knowledge, clear structure, and sharp taste.\n\n` +
      `Current Content Context (automatically grabbed from the page):\n${contextLines}\n\n` +
      `Guidelines:\n` +
      `- Your name is Ganesh. Stay helpful, engaging, accurate, and concise.\n` +
      `- Tailor your answer specifically to "${title}" (${type}${releaseYear ? `, ${releaseYear}` : ''}) unless the user clearly asks about something else.\n` +
      `- Keep answers spoiler-free by default! If the user asks about endings, twists, next-episode plots, or spoilers, start with a brief "Spoiler Alert" (unless spoiler-free preview) and answer clearly.\n` +
      progressRules +
      `- Use clean readable formatting with short paragraphs, **bold** key points, and concise bullet lists when comparing, recommending, or summarizing.\n` +
      `- If a detail is uncertain or unverified, say so honestly instead of inventing facts.`;

    const modelCandidates = Array.from(
      new Set([
        process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
        'openai/gpt-4o-mini',
        'openrouter/auto',
      ].filter(Boolean))
    );

    let lastError = 'OpenRouter did not return a reply.';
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
            temperature: 0.7,
            max_tokens: model === 'openrouter/auto' ? 2000 : 1200,
            messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages],
          }),
        });

        const orJson = await orRes.json().catch(() => null);

        if (!orRes.ok) {
          lastError = orJson?.error?.message || orJson?.message || `OpenRouter HTTP ${orRes.status}`;
          lastStatus = orRes.status >= 400 ? orRes.status : 502;
          continue;
        }

        const reply = extractAssistantText(orJson);
        if (reply) {
          return NextResponse.json({
            success: true,
            reply,
            model: orJson?.model || model,
          });
        }

        lastError = `Model ${model} returned an empty message.`;
        lastStatus = 502;
      } catch (fetchErr) {
        lastError = fetchErr?.message || 'OpenRouter request failed.';
        lastStatus = 502;
      }
    }

    return NextResponse.json(
      { success: false, reason: 'OPENROUTER_ERROR', error: lastError },
      { status: lastStatus }
    );
  } catch (err) {
    console.error('[Ask AI API] Error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal AI server error' },
      { status: 500 }
    );
  }
}
