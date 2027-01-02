import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveClientId } from '../src/config.js';

test('resolveClientId uses the configured CLIENT_ID without calling Discord', async () => {
  let called = false;
  const id = await resolveClientId(async () => { called = true; return { id: '999' }; }, '123');
  assert.equal(id, '123');
  assert.equal(called, false);
});

test('resolveClientId falls back to the application id from the bot token', async () => {
  const id = await resolveClientId(async () => ({ id: '456' }), '');
  assert.equal(id, '456');
});

test('resolveClientId fails clearly when Discord returns no id', async () => {
  await assert.rejects(() => resolveClientId(async () => ({}), ''), /application id/);
});
