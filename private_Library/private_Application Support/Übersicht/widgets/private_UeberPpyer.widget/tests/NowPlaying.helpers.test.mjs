import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  deriveTheme,
  describeSong,
  formatPlaybackTime,
  progressPercent,
  sourceName,
} from '../NowPlaying.helpers.mjs';

test('the source is named from the playing app, preferring YouTube artwork in browsers', () => {
  assert.equal(sourceName({ bundleIdentifier: 'com.spotify.client' }), 'Spotify');
  assert.equal(
    sourceName({ bundleIdentifier: 'com.apple.WebKit.GPU', parentApplicationBundleIdentifier: 'com.apple.Safari' }),
    'Safari',
  );
  assert.equal(
    sourceName({
      bundleIdentifier: 'com.apple.WebKit.GPU',
      parentApplicationBundleIdentifier: 'com.apple.Safari',
      artworkUrl: 'https://img.youtube.com/vi/abc/hqdefault.jpg',
    }),
    'YouTube',
  );
  assert.equal(sourceName({ bundleIdentifier: 'com.example.unknown' }), '');
});

test('the song detail skips missing artist or album', () => {
  assert.equal(describeSong({ artist: 'M83', album: 'Hurry Up' }), 'M83 — Hurry Up');
  assert.equal(describeSong({ artist: 'monster_DNB', album: '' }), 'monster_DNB');
  assert.equal(describeSong({ artist: undefined, album: undefined }), '');
});

test('playback time adds hours only when needed', () => {
  assert.equal(formatPlaybackTime(0), '0:00');
  assert.equal(formatPlaybackTime(102.9), '1:42');
  assert.equal(formatPlaybackTime(3932.96), '1:05:32');
  assert.equal(formatPlaybackTime(-4), '0:00');
});

test('progress stays within the bar', () => {
  assert.equal(progressPercent(30, 120), 25);
  assert.equal(progressPercent(130, 120), 100);
  assert.equal(progressPercent(30, 0), 0);
});

test('themes contrast with the card in both appearances regardless of artwork brightness', () => {
  assert.deepEqual(deriveTheme([250, 240, 230]), {
    dark: { tint: 'hsla(30, 60%, 40%, 0.55)', accent: 'hsl(30, 67%, 75%)' },
    light: { tint: 'hsla(30, 60%, 85%, 0.75)', accent: 'hsl(30, 67%, 34%)' },
  });
  assert.deepEqual(deriveTheme([10, 10, 10]), {
    dark: { tint: 'hsla(0, 0%, 25%, 0.55)', accent: 'hsl(0, 0%, 75%)' },
    light: { tint: 'hsla(0, 0%, 75%, 0.75)', accent: 'hsl(0, 0%, 34%)' },
  });
});
