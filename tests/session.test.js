import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MusicSession } from '../src/session.js';

const track = (title) => ({
  title,
  url: `https://example.com/${title}.mp3`,
  durationSec: 100,
  source: 'Direct link',
  requestedBy: '1',
});

test('skip while the player is idle does not leave suppressIdle stuck', async () => {
  // Current track is set but the player is still Idle — the window while a
  // stream is opening, or right after /play. player.stop() emits no Idle
  // event in that state, so skip() must clear suppressIdle itself; a stuck
  // flag would swallow the next track's natural end and stall playback.
  const session = new MusicSession('test-guild-skip');
  session.queue.enqueue(track('a'));
  session.queue.advance();
  assert.equal(session.player.state.status, 'idle');

  const next = await session.skip();
  assert.equal(next, null);
  assert.equal(session.suppressIdle, false);
  session.destroy();
});

test('stop while the player is idle clears the queue and the flag', () => {
  const session = new MusicSession('test-guild-stop');
  session.queue.enqueue([track('a'), track('b')]);
  session.queue.advance();

  session.stop();
  assert.equal(session.queue.isEmpty, true);
  assert.equal(session.suppressIdle, false);
});
