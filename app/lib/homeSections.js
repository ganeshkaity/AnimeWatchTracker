export const HOME_SECTIONS_CACHE_KEY = 'gs_home_sections_visibility_v1';

export const HOME_SECTION_DEFINITIONS = [
  {
    key: 'categories',
    label: 'Media Categories Bar',
    description: 'Top jump cards for Anime, Movies, Webseries, Manga, Audio Stories, and Watchlist.',
    group: 'Layout',
  },
  {
    key: 'thisWeek',
    label: 'This Week Schedule',
    description: 'Weekly Sunday–Saturday watching schedule preview row.',
    group: 'Personal',
  },
  {
    key: 'continueWatching',
    label: 'Continue Watching',
    description: 'In-progress backdrop cards across anime, movies, webseries, manga, and audio.',
    group: 'Personal',
  },
  {
    key: 'movies',
    label: 'Movies',
    description: 'Tracked local movies shelf.',
    group: 'Library',
  },
  {
    key: 'anime',
    label: 'Animes',
    description: 'Tracked anime folders and series shelf.',
    group: 'Library',
  },
  {
    key: 'webseries',
    label: 'Webseries',
    description: 'Tracked web series shelf.',
    group: 'Library',
  },
  {
    key: 'manga',
    label: 'Manga or Webtoons',
    description: 'Tracked PDF manga and webtoons shelf.',
    group: 'Library',
  },
  {
    key: 'audioStories',
    label: 'Audio Stories',
    description: 'Tracked audio story chapters shelf.',
    group: 'Library',
  },
  {
    key: 'watchlist',
    label: 'Watchlist',
    description: 'Saved plan-to-watch items across media types.',
    group: 'Library',
  },
  {
    key: 'topRatedAnime',
    label: 'Top Rated Anime',
    description: 'Ranked highest-rated anime masterpieces row.',
    group: 'Discovery',
  },
  {
    key: 'topRatedMovies',
    label: 'Top Rated Movies',
    description: 'Ranked highest-rated movies from your library.',
    group: 'Discovery',
  },
  {
    key: 'popularLanguages',
    label: 'Popular Languages',
    description: 'Browse library titles by language.',
    group: 'Discovery',
  },
  {
    key: 'popularGenres',
    label: 'Popular Genres',
    description: 'Browse library titles by genre artwork cards.',
    group: 'Discovery',
  },
  {
    key: 'musicDiscovery',
    label: 'Music Discovery (You May Like & Hot Playlists)',
    description: 'Trending songs and curated playlists linking to GaneshSpace Musics.',
    group: 'Discovery',
  },
  {
    key: 'upcomingMovies',
    label: 'Upcoming Movies',
    description: 'Daily-refreshed upcoming movie releases.',
    group: 'Upcoming',
  },
  {
    key: 'upcomingAnimes',
    label: 'Upcoming Animes',
    description: 'Daily-refreshed upcoming anime releases.',
    group: 'Upcoming',
  },
  {
    key: 'endlessGenres',
    label: 'Genre & Movie Group Rows',
    description: 'Endless scroll genre shelves and custom movie franchise rows.',
    group: 'Discovery',
  },
];

export const DEFAULT_HOME_SECTIONS = HOME_SECTION_DEFINITIONS.reduce((acc, def) => {
  acc[def.key] = true;
  return acc;
}, {});

export function normalizeHomeSections(raw) {
  const result = { ...DEFAULT_HOME_SECTIONS };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const def of HOME_SECTION_DEFINITIONS) {
      if (typeof raw[def.key] === 'boolean') {
        result[def.key] = raw[def.key];
      }
    }
  }
  return result;
}

export function readHomeSectionsCacheClient() {
  if (typeof window === 'undefined') return { ...DEFAULT_HOME_SECTIONS };
  try {
    const raw = window.localStorage.getItem(HOME_SECTIONS_CACHE_KEY);
    if (!raw) return { ...DEFAULT_HOME_SECTIONS };
    const parsed = JSON.parse(raw);
    return normalizeHomeSections(parsed?.sections || parsed);
  } catch {
    return { ...DEFAULT_HOME_SECTIONS };
  }
}

export function writeHomeSectionsCacheClient(sections) {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeHomeSections(sections);
    window.localStorage.setItem(
      HOME_SECTIONS_CACHE_KEY,
      JSON.stringify({ sections: normalized, updatedAt: Date.now() })
    );
    window.dispatchEvent(new CustomEvent('home_sections_updated', { detail: normalized }));
  } catch {
    // Ignore quota errors
  }
}
