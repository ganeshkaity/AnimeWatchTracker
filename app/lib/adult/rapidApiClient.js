const DEFAULT_HOST = 'porn-xnxx-api.p.rapidapi.com';

export async function callAdultRapidApi(endpointPath, bodyPayload = {}) {
  const apiKey = process.env.RAPIDAPI_ADULT_KEY;
  const apiHost = process.env.RAPIDAPI_ADULT_HOST || DEFAULT_HOST;

  if (!apiKey) {
    throw new Error('RAPIDAPI_ADULT_KEY is not configured in environment variables.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`https://${apiHost}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rapidapi-key': apiKey,
        'x-rapidapi-host': apiHost,
      },
      body: JSON.stringify(bodyPayload),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`RapidAPI request failed (${res.status}): ${errText || res.statusText}`);
    }

    return await res.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

export function normalizeVideoList(rawData) {
  const list = Array.isArray(rawData)
    ? rawData
    : Array.isArray(rawData?.results)
      ? rawData.results
      : Array.isArray(rawData?.videos)
        ? rawData.videos
        : [];

  return list
    .filter((item) => item && (item.video_link || item.url || item.link))
    .map((item) => ({
      title: String(item.title || 'Untitled Video').trim(),
      thumbnail: String(item.thumbnail || item.thumb || '').trim(),
      duration: String(item.duration || '').trim(),
      views: String(item.views || '').trim(),
      video_link: String(item.video_link || item.url || item.link).trim(),
    }));
}
