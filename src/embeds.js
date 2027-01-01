import { EmbedBuilder } from 'discord.js';
import { formatDuration, progressBar, truncate } from './utils.js';
import { LoopMode } from './queue.js';

// STRIKERS black/silver theme
export const COLOR = 0xc0c0c0;

const loopLabel = { [LoopMode.OFF]: 'Off', [LoopMode.TRACK]: '🔂 Track', [LoopMode.QUEUE]: '🔁 Queue' };

export function nowPlayingEmbed(session) {
  const track = session.queue.current;
  const elapsed = Math.floor(session.elapsedSec());
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(session.isPaused() ? '⏸️ Paused' : '🎵 Now Playing')
    .setDescription(`**[${truncate(track.title, 80)}](${track.url})**`)
    .addFields(
      { name: 'Progress', value: `${progressBar(elapsed, track.durationSec)}\n${formatDuration(elapsed)} / ${formatDuration(track.durationSec)}` },
      { name: 'Requested by', value: `<@${track.requestedBy}>`, inline: true },
      { name: 'Source', value: track.source, inline: true },
      { name: 'Volume', value: `${session.queue.volume}%`, inline: true },
      { name: 'Loop', value: loopLabel[session.queue.loopMode], inline: true },
      { name: 'Up next', value: session.queue.upcoming.length ? `${session.queue.upcoming.length} track(s)` : 'Nothing', inline: true },
    );
  if (track.thumbnail) embed.setThumbnail(track.thumbnail);
  return embed;
}

export function addedEmbed(tracks, position) {
  if (tracks.length === 1) {
    const t = tracks[0];
    const embed = new EmbedBuilder()
      .setColor(COLOR)
      .setTitle(position === 0 ? '🎵 Now Playing' : '➕ Added to queue')
      .setDescription(`**[${truncate(t.title, 80)}](${t.url})**`)
      .addFields(
        { name: 'Duration', value: formatDuration(t.durationSec), inline: true },
        { name: 'Position', value: position === 0 ? 'Playing now' : `#${position}`, inline: true },
      );
    if (t.thumbnail) embed.setThumbnail(t.thumbnail);
    return embed;
  }
  const total = tracks.reduce((s, t) => s + (t.durationSec || 0), 0);
  return new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('➕ Playlist added')
    .setDescription(`Added **${tracks.length} tracks** (${formatDuration(total)} total) to the queue.`);
}

export function queueEmbed(session) {
  const { queue } = session;
  const lines = [];
  if (queue.current) {
    lines.push(`**Now:** [${truncate(queue.current.title, 55)}](${queue.current.url}) \`${formatDuration(queue.current.durationSec)}\``);
  }
  queue.upcoming.slice(0, 10).forEach((t, i) => {
    lines.push(`\`${i + 1}.\` [${truncate(t.title, 55)}](${t.url}) \`${formatDuration(t.durationSec)}\` — <@${t.requestedBy}>`);
  });
  if (queue.upcoming.length > 10) lines.push(`…and **${queue.upcoming.length - 10}** more`);
  if (!lines.length) lines.push('Queue is empty. Use `/play` to add a song.');

  return new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('🎶 Queue')
    .setDescription(lines.join('\n'))
    .setFooter({
      text: `${queue.size} track(s) • ${formatDuration(queue.upcomingDurationSec())} upcoming • Loop: ${loopLabel[queue.loopMode]} • Volume: ${queue.volume}%`,
    });
}

export function simpleEmbed(text) {
  return new EmbedBuilder().setColor(COLOR).setDescription(text);
}
