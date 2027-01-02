import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, clampVolume, progressBar, shuffleArray, truncate } from '../src/utils.js';
import { classifyInput, expandShortLink } from '../src/resolver.js';

test('formatDuration', () => {
  assert.equal(formatDuration(187), '3:07');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatDuration(0), 'LIVE');
  assert.equal(formatDuration(null), 'LIVE');
});

test('clampVolume', () => {
  assert.equal(clampVolume(50), 50);
  assert.equal(clampVolume(200), 150);
  assert.equal(clampVolume(-1), 0);
  assert.equal(clampVolume(NaN), 100);
});

test('progressBar position moves with elapsed time', () => {
  assert.ok(progressBar(0, 120).startsWith('🔘'));
  assert.ok(progressBar(120, 120).endsWith('🔘'));
  assert.equal(progressBar(60, 120).length, 13); // 12 bars + emoji (2 code units)
});

test('shuffleArray keeps every element exactly once', () => {
  const input = [1, 2, 3, 4, 5];
  const out = shuffleArray(input, () => 0.5);
  assert.deepEqual([...out].sort(), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5]); // original untouched
});

test('truncate', () => {
  assert.equal(truncate('short'), 'short');
  assert.equal(truncate('x'.repeat(100), 10).length, 10);
  assert.equal(truncate(''), 'Unknown title');
});

test('classifyInput recognises every supported input type', () => {
  assert.equal(classifyInput('arijit singh tum hi ho'), 'search');
  assert.equal(classifyInput('https://www.youtube.com/watch?v=abc123'), 'youtube');
  assert.equal(classifyInput('https://youtu.be/abc123'), 'youtube');
  assert.equal(classifyInput('https://www.youtube.com/playlist?list=PL123'), 'youtube-playlist');
  assert.equal(classifyInput('https://open.spotify.com/track/abc'), 'spotify');
  assert.equal(classifyInput('https://soundcloud.com/artist/song'), 'soundcloud');
  assert.equal(classifyInput('https://example.com/song.mp3'), 'direct');
  assert.equal(classifyInput('https://example.com/page'), 'unknown-url');
  assert.equal(classifyInput('   '), 'empty');
});

test('classifyInput recognises SoundCloud share/mobile links and audio fragments', () => {
  assert.equal(classifyInput('https://on.soundcloud.com/abc123'), 'soundcloud');
  assert.equal(classifyInput('https://m.soundcloud.com/artist/song'), 'soundcloud');
  assert.equal(classifyInput('https://snd.sc/abc123'), 'soundcloud');
  assert.equal(classifyInput('https://example.com/song.mp3#t=10'), 'direct');
  assert.equal(classifyInput('https://example.com/song.mp3?dl=1#t=10'), 'direct');
});

test('expandShortLink follows on.soundcloud.com redirects, passes others through', async () => {
  const fakeFetch = async () => ({
    url: 'https://soundcloud.com/artist/song',
    body: { cancel: async () => {} },
  });
  assert.equal(
    await expandShortLink('https://on.soundcloud.com/abc123', fakeFetch),
    'https://soundcloud.com/artist/song'
  );
  let called = false;
  const spy = async () => { called = true; return { url: 'x' }; };
  assert.equal(await expandShortLink('https://soundcloud.com/artist/song', spy), 'https://soundcloud.com/artist/song');
  assert.equal(called, false);
  await assert.rejects(
    () => expandShortLink('https://on.soundcloud.com/abc123', async () => { throw new Error('net down'); }),
    /SoundCloud share link/
  );
});
