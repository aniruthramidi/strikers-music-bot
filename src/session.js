import {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
  NoSubscriberBehavior,
} from '@discordjs/voice';
import { TrackQueue } from './queue.js';
import { openStream } from './resolver.js';
import { nowPlayingEmbed, simpleEmbed } from './embeds.js';

const IDLE_LEAVE_MS = 2 * 60 * 1000; // leave 2 min after queue ends / channel empties

/**
 * One music session per guild: voice connection + audio player + queue.
 * Sessions live in the `sessions` map below and clean themselves up.
 */
export class MusicSession {
  constructor(guildId) {
    this.guildId = guildId;
    this.queue = new TrackQueue();
    this.connection = null;
    this.player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    this.resource = null;
    this.textChannel = null; // where "Now Playing" messages go
    this.idleTimer = null;
    this.starting = false; // guards double-start while a stream opens
    this.suppressIdle = false; // set when we stop the player ourselves (skip/stop)

    this.player.on(AudioPlayerStatus.Idle, () => this.#onTrackEnd());
    this.player.on('error', (err) => {
      console.error(`[${guildId}] player error:`, err.message);
      this.#notify('⚠️ That track failed to play, skipping…');
      this.#onTrackEnd(true);
    });
  }

  async connect(voiceChannel, textChannel) {
    this.textChannel = textChannel;
    if (this.connection && this.connection.joinConfig.channelId === voiceChannel.id) return;
    this.connection?.destroy();
    this.connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: this.guildId,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator,
      selfDeaf: true,
    });
    this.connection.subscribe(this.player);
    this.connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(this.connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(this.connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        this.destroy();
      }
    });
    await entersState(this.connection, VoiceConnectionStatus.Ready, 20_000);
  }

  isPlaying() {
    return this.player.state.status === AudioPlayerStatus.Playing;
  }

  isPaused() {
    return this.player.state.status === AudioPlayerStatus.Paused;
  }

  elapsedSec() {
    return (this.resource?.playbackDuration ?? 0) / 1000;
  }

  /** Start playing if idle and something is queued. Safe to call anytime. */
  async maybeStart() {
    if (this.starting || this.isPlaying() || this.isPaused()) return;
    if (!this.queue.current) this.queue.advance();
    if (!this.queue.current) return this.#scheduleIdleLeave();
    await this.#playCurrent();
  }

  async #playCurrent() {
    const track = this.queue.current;
    if (!track) return;
    this.starting = true;
    this.#clearIdleTimer();
    try {
      const { stream, inputType } = await openStream(track);
      this.resource = createAudioResource(stream, { inputType, inlineVolume: true });
      this.resource.volume?.setVolume(this.queue.volume / 100);
      this.player.play(this.resource);
      this.#notifyEmbed(nowPlayingEmbed(this));
    } catch (err) {
      console.error(`[${this.guildId}] stream error:`, err.message);
      this.#notify(`⚠️ Couldn't play **${track.title}** — skipping.`);
      this.queue.skip();
      this.starting = false;
      return this.maybeStart();
    }
    this.starting = false;
  }

  #onTrackEnd(fromError = false) {
    if (this.suppressIdle) { this.suppressIdle = false; return; }
    if (this.starting) return;
    // Natural end respects loop mode; an error always moves on.
    if (fromError) this.queue.skip(); else this.queue.advance();
    if (this.queue.current) this.#playCurrent();
    else {
      this.resource = null;
      this.#notifyEmbed(simpleEmbed('✅ Queue finished. Add more with `/play`.'));
      this.#scheduleIdleLeave();
    }
  }

  /** Skip the current track. Returns the next track or null. */
  async skip() {
    const next = this.queue.skip();
    this.suppressIdle = true; // we advance manually; ignore the Idle event
    // stop() returns false (and emits no Idle event) when the player is
    // already idle, e.g. /skip while a stream is still opening. Clear the
    // flag then, or the next track's natural end would be swallowed.
    if (!this.player.stop(true)) this.suppressIdle = false;
    if (next) await this.#playCurrent();
    else { this.resource = null; this.#scheduleIdleLeave(); }
    return next;
  }

  pause() { return this.player.pause(); }
  resume() { return this.player.unpause(); }

  setVolume(percent) {
    const volume = this.queue.setVolume(percent);
    this.resource?.volume?.setVolume(volume / 100);
    return volume;
  }

  /** Stop playback, clear queue, leave voice. */
  stop() {
    this.queue.clear();
    this.suppressIdle = true;
    if (!this.player.stop(true)) this.suppressIdle = false; // already idle: no Idle event coming
    this.destroy();
  }

  destroy() {
    this.#clearIdleTimer();
    this.connection?.destroy();
    this.connection = null;
    sessions.delete(this.guildId);
  }

  #scheduleIdleLeave() {
    this.#clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      this.#notifyEmbed(simpleEmbed('👋 Leaving voice — queue has been empty for a while.'));
      this.destroy();
    }, IDLE_LEAVE_MS);
    this.idleTimer.unref?.();
  }

  #clearIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  #notify(text) {
    this.textChannel?.send({ embeds: [simpleEmbed(text)] }).catch(() => {});
  }

  #notifyEmbed(embed) {
    this.textChannel?.send({ embeds: [embed] }).catch(() => {});
  }
}

/** guildId -> MusicSession */
export const sessions = new Map();

export function getSession(guildId) {
  let session = sessions.get(guildId);
  if (!session) {
    session = new MusicSession(guildId);
    sessions.set(guildId, session);
  }
  return session;
}

export function peekSession(guildId) {
  return sessions.get(guildId) ?? null;
}
