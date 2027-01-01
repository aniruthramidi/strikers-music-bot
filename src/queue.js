import { shuffleArray, clampVolume } from './utils.js';

export const LoopMode = Object.freeze({ OFF: 'off', TRACK: 'track', QUEUE: 'queue' });

/**
 * Pure per-guild track queue. No Discord objects in here, so every rule
 * (loop, skip, shuffle, volume) is unit-testable without a token.
 *
 * A track is: { title, url, durationSec, thumbnail, source, requestedBy }
 */
export class TrackQueue {
  constructor() {
    this.current = null;
    this.upcoming = [];
    this.loopMode = LoopMode.OFF;
    this.volume = 100; // percent, 0–150
  }

  get size() {
    return this.upcoming.length + (this.current ? 1 : 0);
  }

  get isEmpty() {
    return !this.current && this.upcoming.length === 0;
  }

  /** Add one track or many. Returns how many were added. */
  enqueue(trackOrTracks) {
    const tracks = Array.isArray(trackOrTracks) ? trackOrTracks : [trackOrTracks];
    this.upcoming.push(...tracks);
    return tracks.length;
  }

  /**
   * Move to the next track after the current one finishes naturally.
   * - loop track: replay current
   * - loop queue: current goes to the back of the line
   * - loop off:   current is dropped
   * Returns the new current track, or null when the queue is done.
   */
  advance() {
    if (this.current && this.loopMode === LoopMode.TRACK) return this.current;
    if (this.current && this.loopMode === LoopMode.QUEUE) this.upcoming.push(this.current);
    this.current = this.upcoming.shift() ?? null;
    return this.current;
  }

  /**
   * User pressed skip. Skipping always drops the current track, even in
   * loop-track mode (otherwise /skip would replay the same song forever).
   * In loop-queue mode the skipped track still goes to the back.
   */
  skip() {
    if (this.current && this.loopMode === LoopMode.QUEUE) this.upcoming.push(this.current);
    this.current = this.upcoming.shift() ?? null;
    return this.current;
  }

  /** Shuffle only the upcoming tracks; the playing song is untouched. */
  shuffle(rng = Math.random) {
    this.upcoming = shuffleArray(this.upcoming, rng);
    return this.upcoming.length;
  }

  /** Remove an upcoming track by 1-based position (as shown in /queue). */
  removeAt(position) {
    if (position < 1 || position > this.upcoming.length) return null;
    return this.upcoming.splice(position - 1, 1)[0];
  }

  setLoopMode(mode) {
    if (!Object.values(LoopMode).includes(mode)) throw new Error(`Unknown loop mode: ${mode}`);
    this.loopMode = mode;
    return this.loopMode;
  }

  /** Cycle off -> track -> queue -> off (for /loop with no argument). */
  cycleLoopMode() {
    const order = [LoopMode.OFF, LoopMode.TRACK, LoopMode.QUEUE];
    const next = order[(order.indexOf(this.loopMode) + 1) % order.length];
    return this.setLoopMode(next);
  }

  setVolume(percent) {
    this.volume = clampVolume(percent);
    return this.volume;
  }

  /** Stop everything: drop current + upcoming, reset loop. Volume is kept. */
  clear() {
    this.current = null;
    this.upcoming = [];
    this.loopMode = LoopMode.OFF;
  }

  /** Total seconds of upcoming tracks (unknown/live durations count as 0). */
  upcomingDurationSec() {
    return this.upcoming.reduce((sum, t) => sum + (t.durationSec || 0), 0);
  }
}
