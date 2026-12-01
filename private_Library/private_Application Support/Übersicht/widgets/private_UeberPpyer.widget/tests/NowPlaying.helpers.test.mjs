import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ARTWORK_LOOKUP_ATTEMPTS,
  ARTWORK_RETRY_DELAY_MS,
  NO_ARTWORK_LOOKUP,
  artworkFromLookup,
  artworkLookupDue,
  deriveTheme,
  describeSong,
  formatPlaybackTime,
  progressPercent,
  recordArtworkLookup,
  songKey,
  sourceName,
} from '../NowPlaying.helpers.mjs';

const song = { track: 'Midnight City', artist: 'M83', album: 'Hurry Up' };

test('songs are identified by track, artist, and album, and nothing playing has no key', () => {
  assert.equal(songKey(song), songKey({ ...song, elapsed: 42 }));
  assert.notEqual(songKey(song), songKey({ ...song, album: 'Live' }));
  assert.equal(songKey({ track: '', artist: 'M83', album: '' }), '');
});

test('artwork is looked up once when a new song starts', () => {
  const key = songKey(song);

  assert.equal(artworkLookupDue(NO_ARTWORK_LOOKUP, key, 0), true);
  assert.equal(artworkLookupDue(NO_ARTWORK_LOOKUP, '', 0), false);

  const found = recordArtworkLookup(NO_ARTWORK_LOOKUP, key, true, 0);
  assert.equal(artworkLookupDue(found, key, ARTWORK_RETRY_DELAY_MS * 10), false);
  assert.equal(artworkLookupDue(found, songKey({ ...song, track: 'Wait' }), 0), true);
});

test('missing artwork is retried after a delay until the attempts run out', () => {
  const key = songKey(song);
  let lookup = recordArtworkLookup(NO_ARTWORK_LOOKUP, key, false, 0);

  assert.equal(artworkLookupDue(lookup, key, ARTWORK_RETRY_DELAY_MS - 1), false);
  assert.equal(artworkLookupDue(lookup, key, ARTWORK_RETRY_DELAY_MS), true);

  for (let attempt = 1; attempt < ARTWORK_LOOKUP_ATTEMPTS; attempt += 1) {
    lookup = recordArtworkLookup(lookup, key, false, 0);
  }
  assert.equal(lookup.attempts, ARTWORK_LOOKUP_ATTEMPTS);
  assert.equal(artworkLookupDue(lookup, key, ARTWORK_RETRY_DELAY_MS * 10), false);
});

test('a lookup for a new song starts its attempts over', () => {
  const previous = recordArtworkLookup(NO_ARTWORK_LOOKUP, songKey(song), false, 0);
  const next = recordArtworkLookup(previous, songKey({ ...song, track: 'Wait' }), false, 0);

  assert.equal(next.attempts, 1);
});

test('lookup artwork is used only when it belongs to the song on screen', () => {
  const output = JSON.stringify({ title: 'Midnight City', artwork: 'UeberPpyer.widget/cache/abc.jpg' });

  assert.equal(artworkFromLookup(output, 'Midnight City'), 'UeberPpyer.widget/cache/abc.jpg');
  assert.equal(artworkFromLookup(output, 'Wait'), '');
  assert.equal(artworkFromLookup('not json', 'Midnight City'), '');
  assert.equal(artworkFromLookup(JSON.stringify({ title: 'Midnight City' }), 'Midnight City'), '');
});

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
