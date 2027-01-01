import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { getSession, peekSession } from './session.js';
import { resolveTracks } from './resolver.js';
import { addedEmbed, nowPlayingEmbed, queueEmbed, simpleEmbed } from './embeds.js';
import { LoopMode } from './queue.js';
import { truncate } from './utils.js';

export const commandData = [
  new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song — name, YouTube, Spotify, SoundCloud or direct audio link')
    .addStringOption((o) => o.setName('query').setDescription('Song name or link').setRequired(true)),
  new SlashCommandBuilder().setName('queue').setDescription('Show the current queue'),
  new SlashCommandBuilder().setName('skip').setDescription('Skip the current track'),
  new SlashCommandBuilder().setName('pause').setDescription('Pause playback'),
  new SlashCommandBuilder().setName('resume').setDescription('Resume playback'),
  new SlashCommandBuilder().setName('stop').setDescription('Stop playback, clear the queue and leave voice'),
  new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Set volume (0–150%)')
    .addIntegerOption((o) => o.setName('percent').setDescription('Volume percent').setMinValue(0).setMaxValue(150).setRequired(true)),
  new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Loop mode: off, track, or queue (no choice = cycle)')
    .addStringOption((o) => o.setName('mode').setDescription('Loop mode').addChoices(
      { name: 'Off', value: LoopMode.OFF },
      { name: 'Track 🔂', value: LoopMode.TRACK },
      { name: 'Queue 🔁', value: LoopMode.QUEUE },
    )),
  new SlashCommandBuilder().setName('shuffle').setDescription('Shuffle the upcoming tracks'),
  new SlashCommandBuilder().setName('nowplaying').setDescription('Show the current track and progress'),
  new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Remove a track from the queue by its /queue number')
    .addIntegerOption((o) => o.setName('position').setDescription('Queue position').setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName('leave').setDescription('Leave the voice channel'),
  new SlashCommandBuilder().setName('help').setDescription('List all commands'),
].map((c) => c.toJSON());

const reply = (interaction, embed, ephemeral = false) =>
  interaction.reply({ embeds: [embed], ephemeral });

function requireSession(interaction) {
  const session = peekSession(interaction.guildId);
  if (!session || session.queue.isEmpty) {
    reply(interaction, simpleEmbed('Nothing is playing. Use `/play` first.'), true);
    return null;
  }
  return session;
}

const handlers = {
  async play(interaction) {
    const query = interaction.options.getString('query', true);
    // Check voice before deferring so errors can be ephemeral replies.
    const voiceChannel = interaction.member?.voice?.channel;
    if (!voiceChannel) return reply(interaction, simpleEmbed('Join a voice channel first, then use `/play`.'), true);
    const perms = voiceChannel.permissionsFor(interaction.guild.members.me);
    if (!perms?.has(PermissionFlagsBits.Connect) || !perms?.has(PermissionFlagsBits.Speak)) {
      return reply(interaction, simpleEmbed('I need **Connect** and **Speak** permission in that voice channel.'), true);
    }
    await interaction.deferReply();
    const session = getSession(interaction.guildId);
    await session.connect(voiceChannel, interaction.channel);

    let tracks;
    try {
      tracks = await resolveTracks(query, interaction.user.id);
    } catch (err) {
      return interaction.editReply({ embeds: [simpleEmbed(`❌ ${err.message}`)] });
    }
    const wasIdle = !session.queue.current && !session.isPlaying() && !session.isPaused();
    const position = wasIdle ? 0 : session.queue.upcoming.length + 1;
    session.queue.enqueue(tracks);
    await session.maybeStart();
    // maybeStart already posts a Now Playing embed; keep this reply as the receipt.
    return interaction.editReply({ embeds: [addedEmbed(tracks, position)] });
  },

  async queue(interaction) {
    const session = peekSession(interaction.guildId);
    if (!session) return reply(interaction, simpleEmbed('Queue is empty. Use `/play` to add a song.'), true);
    return reply(interaction, queueEmbed(session));
  },

  async skip(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    const skipped = session.queue.current;
    const next = await session.skip();
    return reply(interaction, simpleEmbed(
      `⏭️ Skipped **${truncate(skipped?.title ?? 'track')}**` +
      (next ? `\nNow playing **${truncate(next.title)}**` : '\nQueue is now empty.')
    ));
  },

  async pause(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    if (!session.isPlaying()) return reply(interaction, simpleEmbed('Already paused.'), true);
    session.pause();
    return reply(interaction, simpleEmbed('⏸️ Paused. `/resume` to continue.'));
  },

  async resume(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    if (!session.isPaused()) return reply(interaction, simpleEmbed('Not paused.'), true);
    session.resume();
    return reply(interaction, simpleEmbed('▶️ Resumed.'));
  },

  async stop(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    session.stop();
    return reply(interaction, simpleEmbed('⏹️ Stopped, queue cleared, left voice.'));
  },

  async volume(interaction) {
    const session = getSession(interaction.guildId);
    const volume = session.setVolume(interaction.options.getInteger('percent', true));
    return reply(interaction, simpleEmbed(`🔊 Volume set to **${volume}%**.`));
  },

  async loop(interaction) {
    const session = getSession(interaction.guildId);
    const mode = interaction.options.getString('mode');
    const active = mode ? session.queue.setLoopMode(mode) : session.queue.cycleLoopMode();
    const label = { off: 'Off', track: '🔂 Track (replay current song)', queue: '🔁 Queue (repeat whole queue)' }[active];
    return reply(interaction, simpleEmbed(`Loop: **${label}**`));
  },

  async shuffle(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    if (session.queue.upcoming.length < 2) {
      return reply(interaction, simpleEmbed('Need at least 2 upcoming tracks to shuffle.'), true);
    }
    session.queue.shuffle();
    return reply(interaction, queueEmbed(session));
  },

  async nowplaying(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    return reply(interaction, nowPlayingEmbed(session));
  },

  async remove(interaction) {
    const session = requireSession(interaction);
    if (!session) return;
    const removed = session.queue.removeAt(interaction.options.getInteger('position', true));
    if (!removed) return reply(interaction, simpleEmbed('No track at that position. Check `/queue`.'), true);
    return reply(interaction, simpleEmbed(`🗑️ Removed **${truncate(removed.title)}** from the queue.`));
  },

  async leave(interaction) {
    const session = peekSession(interaction.guildId);
    if (!session?.connection) return reply(interaction, simpleEmbed('I am not in a voice channel.'), true);
    session.stop();
    return reply(interaction, simpleEmbed('👋 Left voice.'));
  },

  async help(interaction) {
    return reply(interaction, simpleEmbed(
      '**🎵 STRIKERS Music Bot**\n' +
      '`/play <song or link>` — play / add to queue (YouTube, Spotify, SoundCloud, .mp3 links)\n' +
      '`/queue` — show queue • `/nowplaying` — current track + progress\n' +
      '`/skip` • `/pause` • `/resume` • `/stop`\n' +
      '`/volume <0-150>` • `/loop [off|track|queue]` • `/shuffle`\n' +
      '`/remove <position>` • `/leave`'
    ), true);
  },
};

export async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand()) return;
  if (!interaction.inGuild()) {
    return reply(interaction, simpleEmbed('Use me inside a server voice channel.'), true);
  }
  const handler = handlers[interaction.commandName];
  if (!handler) return;
  try {
    await handler(interaction);
  } catch (err) {
    console.error(`Command /${interaction.commandName} failed:`, err);
    const msg = { embeds: [simpleEmbed('❌ Something went wrong. Check the bot console logs.')], ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(msg).catch(() => {});
    else await interaction.reply(msg).catch(() => {});
  }
}
