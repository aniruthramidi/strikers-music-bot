import 'dotenv/config';
import play from 'play-dl';

export const config = {
  token: process.env.DISCORD_TOKEN ?? '',
  clientId: process.env.CLIENT_ID ?? '',
  guildId: process.env.GUILD_ID ?? '',
};

export function requireConfig() {
  const missing = [];
  if (!config.token) missing.push('DISCORD_TOKEN');
  if (!config.clientId) missing.push('CLIENT_ID');
  if (missing.length) {
    console.error(
      `Missing ${missing.join(' and ')} in .env.\n` +
      'Copy .env.example to .env and fill it in — see README "Setup".'
    );
    process.exit(1);
  }
}

/** Optional Spotify credentials for resolving Spotify links. */
export async function initSpotify() {
  const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN, SPOTIFY_MARKET } = process.env;
  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET || !SPOTIFY_REFRESH_TOKEN) return false;
  await play.setToken({
    spotify: {
      client_id: SPOTIFY_CLIENT_ID,
      client_secret: SPOTIFY_CLIENT_SECRET,
      refresh_token: SPOTIFY_REFRESH_TOKEN,
      market: SPOTIFY_MARKET || 'IN',
    },
  });
  return true;
}
