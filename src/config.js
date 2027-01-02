import 'dotenv/config';
import play from 'play-dl';

export const config = {
  token: process.env.DISCORD_TOKEN ?? '',
  clientId: process.env.CLIENT_ID ?? '',
  guildId: process.env.GUILD_ID ?? '',
};

export function requireConfig() {
  if (!config.token) {
    console.error(
      'Missing DISCORD_TOKEN in .env.\n' +
      'Copy .env.example to .env and fill it in — see README "Setup".'
    );
    process.exit(1);
  }
}

/**
 * CLIENT_ID is optional: when it is not set, ask Discord which application
 * the bot token belongs to (GET /oauth2/applications/@me) and use its id.
 * This keeps hosts like FadeHost working with only the token configured.
 */
export async function resolveClientId(fetchApplication, configured = config.clientId) {
  if (configured) return configured;
  const application = await fetchApplication();
  if (!application?.id) {
    throw new Error('Discord did not return an application id for this bot token.');
  }
  return application.id;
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
