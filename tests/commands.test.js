import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandData } from '../src/commands.js';

test('all required slash commands exist exactly once', () => {
  const names = commandData.map((c) => c.name);
  const required = ['play', 'queue', 'skip', 'pause', 'resume', 'stop',
    'volume', 'loop', 'shuffle', 'nowplaying'];
  for (const name of required) assert.ok(names.includes(name), `missing /${name}`);
  assert.equal(new Set(names).size, names.length, 'duplicate command names');
});

test('play requires a query, volume is bounded 0-150, loop has 3 modes', () => {
  const byName = Object.fromEntries(commandData.map((c) => [c.name, c]));
  assert.equal(byName.play.options[0].required, true);
  const volume = byName.volume.options[0];
  assert.equal(volume.min_value, 0);
  assert.equal(volume.max_value, 150);
  assert.deepEqual(byName.loop.options[0].choices.map((c) => c.value), ['off', 'track', 'queue']);
});
