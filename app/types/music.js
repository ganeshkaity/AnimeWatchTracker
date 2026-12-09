/**
 * @file app/types/music.js
 * Normalized music ecosystem schemas, constants, languages, moods, and defaults
 * shared across server providers and client UI components.
 */

export const SUPPORTED_LANGUAGES = [
  { id: 'hindi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { id: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা' },
  { id: 'punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { id: 'tamil', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { id: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { id: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { id: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { id: 'marathi', label: 'Marathi', nativeLabel: 'मराठी' },
  { id: 'english', label: 'English', nativeLabel: 'English' },
];

export const MOOD_DISCOVERY_ITEMS = [
  {
    id: 'romantic',
    label: 'Romantic',
    query: 'hindi romantic hits',
    subtitle: 'Love ballads & soulful duets',
    gradient: 'from-rose-600/80 via-pink-700/70 to-indigo-950',
    accent: '#fb7185',
  },
  {
    id: 'sad',
    label: 'Sad',
    query: 'sad heartbreak hindi songs',
    subtitle: 'Melancholy & emotional acoustics',
    gradient: 'from-slate-600/80 via-blue-900/70 to-slate-950',
    accent: '#60a5fa',
  },
  {
    id: 'chill',
    label: 'Chill',
    query: 'chill indian indie acoustic',
    subtitle: 'Laid-back grooves & easy listening',
    gradient: 'from-cyan-600/80 via-teal-800/70 to-slate-950',
    accent: '#22d3ee',
  },
  {
    id: 'workout',
    label: 'Workout',
    query: 'indian workout gym pump songs',
    subtitle: 'High-BPM motivation & bass',
    gradient: 'from-amber-600/80 via-orange-700/70 to-zinc-950',
    accent: '#f59e0b',
  },
  {
    id: 'party',
    label: 'Party',
    query: 'bollywood punjabi dance party hits',
    subtitle: 'Club bangers & floor fillers',
    gradient: 'from-fuchsia-600/80 via-purple-800/70 to-slate-950',
    accent: '#e879f9',
  },
  {
    id: 'devotional',
    label: 'Devotional',
    query: 'bhajan aarti devotional songs',
    subtitle: 'Peaceful mantras & chants',
    gradient: 'from-orange-500/80 via-amber-800/70 to-stone-950',
    accent: '#fb923c',
  },
  {
    id: 'focus',
    label: 'Focus',
    query: 'indian instrumental sitar piano focus',
    subtitle: 'Instrumental clarity & calm flow',
    gradient: 'from-blue-600/80 via-indigo-800/70 to-slate-950',
    accent: '#3b82f6',
  },
  {
    id: 'travel',
    label: 'Travel',
    query: 'road trip bollywood songs',
    subtitle: 'Open road & highway soundtracks',
    gradient: 'from-emerald-600/80 via-cyan-800/70 to-slate-950',
    accent: '#34d399',
  },
  {
    id: 'lofi',
    label: 'Lo-fi',
    query: 'bollywood lofi slow reverb',
    subtitle: 'Late night slowed & warm vinyl',
    gradient: 'from-indigo-600/80 via-violet-900/70 to-slate-950',
    accent: '#818cf8',
  },
  {
    id: 'nostalgic',
    label: 'Nostalgic',
    query: '90s 2000s bollywood classics',
    subtitle: 'Timeless retro & 2000s gems',
    gradient: 'from-purple-600/80 via-indigo-900/70 to-slate-950',
    accent: '#c084fc',
  },
];

export const POPULAR_INDIAN_ARTISTS_QUERIES = [
  'Arijit Singh',
  'Shreya Ghoshal',
  'A.R. Rahman',
  'Anirudh Ravichander',
  'Pritam',
  'Sonu Nigam',
  'Armaan Malik',
  'Atif Aslam',
  'Jubin Nautiyal',
  'Sunidhi Chauhan',
  'Diljit Dosanjh',
  'Badshah',
];

export const DEFAULT_MUSIC_SETTINGS = {
  artworkSource: 'jiosaavn', // 'jiosaavn' | 'itunes'
  preferredLanguage: 'hindi',
  defaultShuffle: false,
  defaultRepeat: 'off', // 'off' | 'all' | 'one'
  autoplayQueue: true,
  audioQuality: '320kbps', // '320kbps' | '160kbps' | '96kbps'
  miniPlayerMode: 'bar', // 'bar' | 'floating'
  lyricsFontSize: 'md', // 'sm' | 'md' | 'lg'
  lyricsAutoScroll: true,
  preferItunesPreviewFallback: true,
};

/**
 * @typedef {Object} ArtworkSet
 * @property {string} small
 * @property {string} medium
 * @property {string} large
 * @property {'jiosaavn'|'itunes'|'fallback'} source
 */

/**
 * @typedef {Object} NormalizedArtistRef
 * @property {string} id
 * @property {string} name
 * @property {string} [image]
 * @property {string} [url]
 * @property {'jiosaavn'|'itunes'} provider
 */

/**
 * @typedef {Object} NormalizedSong
 * @property {string} id
 * @property {'jiosaavn'|'itunes'} provider
 * @property {string} [isrc]
 * @property {string} title
 * @property {string} subtitle
 * @property {string} albumId
 * @property {string} albumName
 * @property {string} primaryArtistsText
 * @property {NormalizedArtistRef[]} artists
 * @property {number} durationSec
 * @property {string} language
 * @property {string} releaseDate
 * @property {string} year
 * @property {string} genre
 * @property {string} label
 * @property {boolean} explicit
 * @property {boolean} hasLyrics
 * @property {string} image
 * @property {ArtworkSet} [artwork]
 * @property {string} streamUrl
 * @property {Record<string, string>} [streamUrlsByQuality]
 * @property {string} [itunesPreviewUrl]
 * @property {boolean} isPreviewOnly
 * @property {string} [itunesTrackId]
 * @property {string} [itunesTrackViewUrl]
 * @property {string} [permaUrl]
 * @property {number} [playCount]
 * @property {boolean} [rightsClearedDownload]
 * @property {string} [customMediaUrl]
 */
