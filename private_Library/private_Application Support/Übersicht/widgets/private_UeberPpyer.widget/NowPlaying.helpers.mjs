const SOURCE_NAMES = {
  'com.spotify.client': 'Spotify',
  'com.apple.Music': 'Music',
  'com.apple.podcasts': 'Podcasts',
  'com.apple.Safari': 'Safari',
  'com.google.Chrome': 'Chrome',
};
const YOUTUBE_ARTWORK_PREFIX = 'https://img.youtube.com/';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const sourceName = ({ bundleIdentifier, parentApplicationBundleIdentifier, artworkUrl }) => {
  if (typeof artworkUrl === 'string' && artworkUrl.startsWith(YOUTUBE_ARTWORK_PREFIX)) {
    return 'YouTube';
  }

  return SOURCE_NAMES[parentApplicationBundleIdentifier] || SOURCE_NAMES[bundleIdentifier] || '';
};

export const describeSong = ({ artist, album }) => [artist, album].filter(Boolean).join(' — ');

export const formatPlaybackTime = (seconds) => {
  const totalSeconds = Math.floor(Math.max(0, seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secondsPart = String(totalSeconds % 60).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${secondsPart}`;
  }

  return `${minutes}:${secondsPart}`;
};

export const progressPercent = (elapsed, duration) =>
  duration > 0 ? clamp((elapsed / duration) * 100, 0, 100) : 0;

const rgbToHsl = ([red, green, blue]) => {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const chroma = max - min;

  if (chroma === 0) {
    return { hue: 0, saturation: 0, lightness };
  }

  const saturation = chroma / (1 - Math.abs(2 * lightness - 1));
  let hue;
  if (max === r) {
    hue = ((g - b) / chroma) % 6;
  } else if (max === g) {
    hue = (b - r) / chroma + 2;
  } else {
    hue = (r - g) / chroma + 4;
  }

  return { hue: (Math.round(hue * 60) + 360) % 360, saturation, lightness };
};

const percent = (value) => `${Math.round(value * 100)}%`;

export const deriveTheme = (rgb) => {
  const { hue, saturation, lightness } = rgbToHsl(rgb);
  const tintSaturation = percent(Math.min(saturation, 0.6));
  const accentSaturation = percent(Math.min(saturation, 0.85));

  return {
    dark: {
      tint: `hsla(${hue}, ${tintSaturation}, ${percent(clamp(lightness, 0.25, 0.4))}, 0.55)`,
      accent: `hsl(${hue}, ${accentSaturation}, 75%)`,
    },
    light: {
      tint: `hsla(${hue}, ${tintSaturation}, ${percent(clamp(lightness, 0.75, 0.85))}, 0.75)`,
      accent: `hsl(${hue}, ${accentSaturation}, 34%)`,
    },
  };
};
