import { Readable } from 'node:stream';
import play from 'play-dl';

/**
 * Turns whatever the user typed into playable tracks.
 *
 * Supported input:
 *  - Song name / search text          -> top YouTube result
 *  - YouTube video or playlist link   -> video / up to 50 playlist tracks
 *  - SoundCloud track link            -> that track
 *  - Spotify track/playlist/album     -> each song searched on YouTube
 *    (Spotify itself never streams audio to bots; this is how Hade-style
 *     bots handle Spotify links too. Needs SPOTIFY_* env vars, see README.)
 *  - Direct audio link (.mp3/.ogg/…)  -> streamed as-is
 */

const AUDIO_EXT = /\.(mp3|ogg|opus|wav|m4a|flac|aac)([?#].*)?$/i;

/** Pure classification — unit-tested. */
export function classifyInput(input) {
  const text = String(input ?? '').trim();
  if (!text) return 'empty';
  if (!/^https?:\/\//i.test(text)) return 'search';
  let host = '';
  try { host = new URL(text).hostname.replace(/^www\./, ''); } catch { return 'search'; }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
    return /[?&]list=/.test(text) && !/[?&]v=/.test(text) ? 'youtube-playlist' : 'youtube';
  }
  if (host === 'open.spotify.com') return 'spotify';
  // m. = mobile site, on. = app share short links, snd.sc = old shortener.
  if (['soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com', 'snd.sc'].includes(host)) return 'soundcloud';
  if (AUDIO_EXT.test(text)) return 'direct';
  return 'unknown-url';
}

/**
 * SoundCloud app share links (on.soundcloud.com/…) redirect to the real
 * track URL, and play-dl rejects the short host outright. Follow the
 * redirect ourselves and hand play-dl the final soundcloud.com URL.
 * Any other URL is returned unchanged. `fetchFn` is injectable for tests.
 */
export async function expandShortLink(url, fetchFn = fetch) {
  let host = '';
  try { host = new URL(url).hostname; } catch { return url; }
  if (host !== 'on.soundcloud.com') return url;
  let res;
  try {
    res = await fetchFn(url, { redirect: 'follow' });
  } catch {
    throw new Error('Could not open that SoundCloud share link. Try the full soundcloud.com link.');
  }
  await res.body?.cancel?.().catch(() => {}); // headers were all we needed
  return res.url || url;
}

function toTrack(video, requestedBy, source = 'YouTube') {
  return {
    title: video.title ?? 'Unknown title',
    url: video.url,
    durationSec: video.durationInSec ?? video.durationSec ?? 0,
    thumbnail: video.thumbnails?.[video.thumbnails.length - 1]?.url ?? video.thumbnail?.url ?? null,
    source,
    requestedBy,
  };
}

async function searchYouTube(query, requestedBy) {
  const results = await play.search(query, { limit: 1, source: { youtube: 'video' } });
  if (!results.length) throw new Error(`No results found for “${query}”.`);
  return toTrack(results[0], requestedBy);
}

/**
 * Resolve user input to an array of tracks (1 for a song, many for a playlist).
 * Throws Error with a user-friendly message on failure.
 */
export async function resolveTracks(input, requestedBy) {
  const kind = classifyInput(input);
  const text = String(input).trim();

  switch (kind) {
    case 'empty':
      throw new Error('Give me a song name or a link.');
    case 'search':
      return [await searchYouTube(text, requestedBy)];
    case 'youtube': {
      const info = await play.video_info(text);
      return [toTrack(info.video_details, requestedBy)];
    }
    case 'youtube-playlist': {
      const playlist = await play.playlist_info(text, { incomplete: true });
      const videos = (playlist.videos ?? []).slice(0, 50);
      if (!videos.length) throw new Error('That playlist looks empty or private.');
      return videos.map((v) => toTrack(v, requestedBy));
    }
    case 'soundcloud': {
      const url = await expandShortLink(text);
      const info = await play.soundcloud(url);
      return [{
        title: info.name ?? 'SoundCloud track',
        url: info.url ?? url,
        durationSec: info.durationInSec ?? 0,
        thumbnail: info.thumbnail ?? null,
        source: 'SoundCloud',
        requestedBy,
      }];
    }
    case 'spotify': {
      let data;
      try {
        data = await play.spotify(text);
      } catch {
        throw new Error(
          'Spotify links need SPOTIFY_CLIENT_ID / SECRET / REFRESH_TOKEN in .env (see README). ' +
          'YouTube links and song-name search work without them.'
        );
      }
      const songs = data.type === 'track' ? [data] : (data.all_tracks ?? data.tracks ?? []).slice(0, 50);
      if (!songs.length) throw new Error('That Spotify link looks empty or private.');
      const tracks = [];
      for (const song of songs) {
        const artist = song.artists?.[0]?.name ?? '';
        try {
          const track = await searchYouTube(`${song.name} ${artist}`.trim(), requestedBy);
          track.source = 'Spotify → YouTube';
          tracks.push(track);
        } catch { /* skip songs with no YouTube match */ }
      }
      if (!tracks.length) throw new Error('Could not find those Spotify songs on YouTube.');
      return tracks;
    }
    case 'direct': {
      const name = decodeURIComponent(new URL(text).pathname.split('/').pop() || 'Audio file');
      return [{
        title: name.replace(AUDIO_EXT, '').replace(/[-_]+/g, ' '),
        url: text,
        durationSec: 0,
        thumbnail: null,
        source: 'Direct link',
        requestedBy,
      }];
    }
    default:
      throw new Error('I can play song names, YouTube, Spotify, SoundCloud, or direct audio (.mp3/.ogg) links.');
  }
}

/**
 * Open an audio stream for a track.
 * Returns { stream, inputType } for @discordjs/voice createAudioResource.
 */
export async function openStream(track) {
  if (track.source === 'Direct link') {
    const res = await fetch(track.url);
    if (!res.ok || !res.body) throw new Error(`Could not fetch that audio link (HTTP ${res.status}).`);
    return { stream: Readable.fromWeb(res.body), inputType: undefined };
  }
  try {
    const { stream, type } = await play.stream(track.url, { discordPlayerCompatibility: true });
    return { stream, inputType: type };
  } catch (err) {
    if (/sign in to confirm|not a bot/i.test(err.message)) {
      throw new Error(
        'YouTube blocked this network with a bot-check (common on VPS/datacenter IPs). ' +
        'Run the bot on a home connection, or play SoundCloud/direct audio links.'
      );
    }
    throw err;
  }
}
