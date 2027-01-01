import { Client, GatewayIntentBits, Events, ActivityType } from 'discord.js';
import { config, requireConfig, initSpotify } from './config.js';
import { handleInteraction } from './commands.js';
import { peekSession } from './session.js';

requireConfig();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates, // required to join/track voice channels
  ],
});

client.once(Events.ClientReady, async (c) => {
  console.log(`🎵 Logged in as ${c.user.tag}`);
  c.user.setActivity('/play', { type: ActivityType.Listening });
  const spotify = await initSpotify().catch(() => false);
  console.log(spotify ? 'Spotify link support: ON' : 'Spotify link support: OFF (no SPOTIFY_* env vars)');
  console.log('If slash commands do not appear, run: npm run deploy');
});

client.on(Events.InteractionCreate, handleInteraction);

// Leave voice when every human leaves the bot's channel.
client.on(Events.VoiceStateUpdate, (oldState) => {
  const session = peekSession(oldState.guild.id);
  const channel = oldState.channel;
  if (!session?.connection || !channel) return;
  if (channel.id !== session.connection.joinConfig.channelId) return;
  const humans = channel.members.filter((m) => !m.user.bot);
  if (humans.size === 0) {
    session.textChannel?.send('👋 Everyone left voice, so I left too.').catch(() => {});
    session.stop();
  }
});

client.login(config.token);
