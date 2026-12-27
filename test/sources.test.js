import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSources, formatTime, parseSources } from '../src/sources.js';

test('named lines and bare URLs', () => {
  assert.deepEqual(parseSources('HD | https://a.test/x.m3u8\n\nhttps://a.test/y.m3u8').sources, [
    { name: 'HD', url: 'https://a.test/x.m3u8' },
    { name: 'Source 2', url: 'https://a.test/y.m3u8' },
  ]);
});

test('M3U playlist, with commas inside attributes', () => {
  const { sources, errors } = parseSources('#EXTM3U\r\n#EXTINF:-1 group-title="A, B",News, HD\r\n#EXTVLCOPT:x=y\r\nhttp://a.test/1\r\n');
  assert.deepEqual(errors, []);
  assert.deepEqual(sources, [{ name: 'News, HD', url: 'http://a.test/1' }]);
});

test('rejects anything that is not http(s)', () => {
  const { sources, errors } = parseSources('Bad | javascript:alert(1)\nnonsense');
  assert.equal(sources.length, 0);
  assert.equal(errors.length, 2);
});

test('format round-trips', () => {
  const s = [{ name: 'HD', url: 'https://a.test/x?a=1|2' }];
  assert.deepEqual(parseSources(formatSources(s)).sources, s);
});

test('formatTime', () => {
  assert.equal(formatTime(3564), '59:24');
  assert.equal(formatTime(3661), '1:01:01');
  assert.equal(formatTime(NaN), '00:00');
});
