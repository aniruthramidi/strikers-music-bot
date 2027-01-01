import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrackQueue, LoopMode } from '../src/queue.js';

const t = (title) => ({ title, url: `https://example.com/${title}`, durationSec: 100, requestedBy: '1' });

test('enqueue + advance plays in order, then empties', () => {
  const q = new TrackQueue();
  q.enqueue([t('a'), t('b')]);
  assert.equal(q.advance().title, 'a');
  assert.equal(q.advance().title, 'b');
  assert.equal(q.advance(), null);
  assert.equal(q.isEmpty, true);
});

test('loop track replays current on natural end, but skip drops it', () => {
  const q = new TrackQueue();
  q.enqueue([t('a'), t('b')]);
  q.advance();
  q.setLoopMode(LoopMode.TRACK);
  assert.equal(q.advance().title, 'a'); // natural end -> replay
  assert.equal(q.skip().title, 'b');    // skip -> move on
});

test('loop queue sends finished and skipped tracks to the back', () => {
  const q = new TrackQueue();
  q.enqueue([t('a'), t('b')]);
  q.advance();
  q.setLoopMode(LoopMode.QUEUE);
  assert.equal(q.advance().title, 'b');
  assert.deepEqual(q.upcoming.map((x) => x.title), ['a']);
  assert.equal(q.skip().title, 'a');
  assert.deepEqual(q.upcoming.map((x) => x.title), ['b']);
});

test('shuffle only touches upcoming and is deterministic with seeded rng', () => {
  const q = new TrackQueue();
  q.enqueue([t('now'), t('a'), t('b'), t('c')]);
  q.advance();
  q.shuffle(() => 0); // always swap with index 0
  assert.equal(q.current.title, 'now');
  assert.deepEqual(q.upcoming.map((x) => x.title), ['b', 'c', 'a']);
});

test('removeAt uses 1-based queue positions and rejects bad ones', () => {
  const q = new TrackQueue();
  q.enqueue([t('now'), t('a'), t('b')]);
  q.advance();
  assert.equal(q.removeAt(1).title, 'a');
  assert.equal(q.removeAt(5), null);
  assert.equal(q.removeAt(0), null);
});

test('loop mode cycles off -> track -> queue -> off; invalid mode throws', () => {
  const q = new TrackQueue();
  assert.equal(q.cycleLoopMode(), 'track');
  assert.equal(q.cycleLoopMode(), 'queue');
  assert.equal(q.cycleLoopMode(), 'off');
  assert.throws(() => q.setLoopMode('forever'));
});

test('volume clamps to 0-150 and clear resets queue but keeps volume', () => {
  const q = new TrackQueue();
  assert.equal(q.setVolume(999), 150);
  assert.equal(q.setVolume(-5), 0);
  q.setVolume(80);
  q.enqueue(t('a'));
  q.advance();
  q.setLoopMode(LoopMode.QUEUE);
  q.clear();
  assert.equal(q.isEmpty, true);
  assert.equal(q.loopMode, 'off');
  assert.equal(q.volume, 80);
});
