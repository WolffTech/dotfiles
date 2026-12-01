/*
   This is a fork of https://github.com/aCluelessDanny/UeberPlayer
   The main reason for forking was to avoid using applescript for apple music interactions.
   Using applescript causes system-wide GPU stutters when interacting with apple music for whatever
   fucked up reason.

   This now uses (and depends on) https://github.com/ungive/mediaremote-adapter.
   As of macOS 15.5, this is one remaining method of getting system-wide now-playing information.

   Install it via brew.
 */

import { run } from "uebersicht";
import ColorThief from "./lib/color-thief.mjs";
import {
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
} from "./NowPlaying.helpers.mjs";

export const refreshFrequency = 1000;

const options = {
  adaptiveColors: true,
  cacheMaxDays: 15,
};

const DEFAULT_ART = "UeberPpyer.widget/default.png";
const RESOLVE_ARTWORK_COMMAND = "UeberPpyer.widget/scripts/resolve-artwork.py";
const colorThief = new ColorThief();

let pendingLookupKey = null;

export const init = () => {
  run(
    `mkdir -p UeberPpyer.widget/cache &&\
    find UeberPpyer.widget/cache -mindepth 1 -type f -mtime +${options.cacheMaxDays} -delete`
  );
};

export const command = "/opt/homebrew/bin/media-control get --no-artwork";

const NO_SONG = {
  track: "",
  artist: "",
  album: "",
  bundleIdentifier: "",
  parentApplicationBundleIdentifier: "",
  artwork: "",
  duration: 0,
  elapsed: 0,
};

export const initialState = {
  playing: false,
  theme: null,
  lookup: NO_ARTWORK_LOOKUP,
  artwork: {
    art1: DEFAULT_ART,
    art2: DEFAULT_ART,
    alternate: true,
  },
  song: NO_SONG,
};

const shownArtwork = ({ art1, art2, alternate }) => (alternate ? art1 : art2);

const swapArtwork = ({ art1, art2, alternate }, src) => ({
  art1: alternate ? art1 : src,
  art2: alternate ? src : art2,
  alternate: !alternate,
});

const showDefaultArtwork = (state) =>
  shownArtwork(state.artwork) === DEFAULT_ART
    ? { ...state, theme: null }
    : { ...state, theme: null, artwork: swapArtwork(state.artwork, DEFAULT_ART) };

const themeFromImage = (img) => {
  if (!options.adaptiveColors) {
    return null;
  }

  try {
    return deriveTheme(colorThief.getColor(img));
  } catch (error) {
    console.error(error);
    return null;
  }
};

export const updateState = ({ type, output, error }, previousState) => {
  switch (type) {
    case "UB/COMMAND_RAN":
      return updateSongData(output, error, previousState);
    case "ARTWORK_RESOLVED":
      return applyArtwork(output, previousState);
    default:
      console.error("Invalid dispatch type?");
      return previousState;
  }
};

const applyArtwork = ({ key, src, img }, previousState) => {
  if (key !== songKey(previousState.song)) {
    return previousState;
  }

  const lookup = recordArtworkLookup(previousState.lookup, key, Boolean(img), Date.now());

  if (!img) {
    return showDefaultArtwork({ ...previousState, lookup });
  }

  return {
    ...previousState,
    lookup,
    theme: themeFromImage(img),
    artwork: swapArtwork(previousState.artwork, src),
    song: { ...previousState.song, artwork: src },
  };
};

const updateSongData = (output, error, previousState) => {
  if (error) {
    const err_output = { ...previousState, error };
    console.error(err_output);
    return err_output;
  }

  let data = null;

  try {
    data = JSON.parse(output);
  } catch (error) { }

  if (!data || !data.title) {
    return showDefaultArtwork({
      ...previousState,
      playing: false,
      lookup: NO_ARTWORK_LOOKUP,
      song: NO_SONG,
    });
  }

  const playing = data.playing;
  const timeDiff = Date.now() - new Date(data.timestamp).getTime();
  let elapsed = data.elapsedTime;
  if (data.playing) {
    elapsed += timeDiff / 1000;
  }

  const song = {
    track: data.title,
    artist: data.artist || "",
    album: data.album || "",
    bundleIdentifier: data.bundleIdentifier || "",
    parentApplicationBundleIdentifier: data.parentApplicationBundleIdentifier || "",
    artwork: "",
    duration: data.duration,
    elapsed,
  };

  if (songKey(song) !== songKey(previousState.song)) {
    return { ...previousState, playing, song };
  }

  return {
    ...previousState,
    playing,
    song: {
      ...previousState.song,
      elapsed,
    },
  };
};

const loadImage = (src) =>
  new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }

    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.crossOrigin = "anonymous";
    img.src = src;
  });

const lookUpArtwork = (dispatch, song) => {
  const key = songKey(song);
  pendingLookupKey = key;

  run(RESOLVE_ARTWORK_COMMAND)
    .then((output) => artworkFromLookup(output, song.track))
    .catch(() => "")
    .then((src) => loadImage(src).then((img) => ({ src, img })))
    .then(({ src, img }) => dispatch({ type: "ARTWORK_RESOLVED", output: { key, src, img } }))
    .finally(() => {
      if (pendingLookupKey === key) {
        pendingLookupKey = null;
      }
    });
};

const Artwork = ({ artwork: { art1, art2, alternate } }) => (
  <div className="art">
    <img src={art1} className={alternate ? "on" : ""} />
    <img src={art2} className={alternate ? "" : "on"} />
  </div>
);

const PlaybackTime = ({ elapsed, duration }) => {
  if (!(duration > 0)) {
    return null;
  }

  return (
    <span className="time">
      {`${formatPlaybackTime(elapsed)} / ${formatPlaybackTime(duration)}`}
    </span>
  );
};

export const render = (state, dispatch) => {
  const { playing, theme, artwork, song, lookup } = state;
  const key = songKey(song);

  if (pendingLookupKey !== key && artworkLookupDue(lookup, key, Date.now())) {
    lookUpArtwork(dispatch, song);
  }

  const isIdle = !song.track;
  const isTinted = Boolean(theme && playing);
  const source = sourceName({ ...song, artworkUrl: song.artwork });
  const label = isIdle ? "" : playing ? source : "Paused";
  const detail = isIdle ? "Play something to see it here" : describeSong(song);
  const cardStyle = isTinted
    ? {
        "--art-tint-dark": theme.dark.tint,
        "--art-accent-dark": theme.dark.accent,
        "--art-tint-light": theme.light.tint,
        "--art-accent-light": theme.light.accent,
      }
    : undefined;

  return (
    <div
      className={["card", playing ? "" : "paused", isTinted ? "tinted" : ""].join(" ")}
      style={cardStyle}
    >
      <Artwork artwork={artwork} />
      <div className="focus">
        <span className="title">{isIdle ? "Nothing playing" : song.track}</span>
        <span className="detail">
          {label && <em>{label}</em>}
          {label && detail && " · "}
          {detail}
        </span>
        <PlaybackTime elapsed={song.elapsed} duration={song.duration} />
        <i
          className="progress"
          style={{ transform: `scaleX(${progressPercent(song.elapsed, song.duration) / 100})` }}
        />
      </div>
    </div>
  );
};

export const className = `
  right: 8px;
  bottom: 8px;
  pointer-events: none;
  font-family: 'Realtime', 'JetBrainsMono Nerd Font', -apple-system, sans-serif;

  --surface: rgba(14, 16, 24, 0.62);
  --edge: #ffffff14;
  --shadow: 0 10px 24px 2px #0005;
  --text: #fff;
  --strong: rgba(255, 255, 255, 0.85);
  --dim: rgba(255, 255, 255, 0.7);
  --muted: rgba(255, 255, 255, 0.6);
  --faint: rgba(255, 255, 255, 0.5);
  --track: rgba(255, 255, 255, 0.3);
  --art-empty: #ffffff10;
  --paused-art: grayscale(0.7) brightness(0.7);

  @media (prefers-color-scheme: light) {
    --surface: rgba(248, 249, 252, 0.74);
    --edge: rgba(0, 0, 0, 0.08);
    --shadow: 0 8px 22px 0 rgba(30, 40, 60, 0.16);
    --text: #16181f;
    --strong: rgba(22, 24, 31, 0.85);
    --dim: rgba(22, 24, 31, 0.7);
    --muted: rgba(22, 24, 31, 0.6);
    --faint: rgba(22, 24, 31, 0.5);
    --track: rgba(22, 24, 31, 0.3);
    --art-empty: rgba(0, 0, 0, 0.05);
    --paused-art: grayscale(0.7) opacity(0.6);
  }

  color: var(--text);

  .card {
    position: relative;
    display: flex;
    height: 40px;
    width: 400px;
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface);
    box-shadow: var(--shadow), inset 0 0 0 1px var(--edge);
  }

  .card.tinted {
    --art-tint: var(--art-tint-dark);
    --art-accent: var(--art-accent-dark);
    background: linear-gradient(90deg, var(--art-tint), var(--surface) 70%);
  }

  @media (prefers-color-scheme: light) {
    .card.tinted {
      --art-tint: var(--art-tint-light);
      --art-accent: var(--art-accent-light);
    }
  }

  .art {
    position: relative;
    width: 40px;
    height: 40px;
    flex: none;
    background: var(--art-empty);
    border-right: 1px solid var(--edge);
    transition: filter 0.6s;
  }

  .paused .art {
    filter: var(--paused-art);
  }

  .art img {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.6s;
  }

  .art img.on {
    opacity: 1;
  }

  .focus {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 0 12px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    line-height: 1.25;
  }

  .title,
  .detail {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .title {
    font-size: 12px;
    padding-right: 84px;
  }

  .paused .title {
    color: var(--dim);
  }

  .detail {
    font-size: 10px;
    color: var(--muted);
  }

  .detail em {
    font-style: normal;
    color: var(--strong);
  }

  .tinted .detail em {
    color: var(--art-accent);
  }

  .paused .detail em {
    color: var(--faint);
  }

  .time {
    position: absolute;
    right: 8px;
    top: 5px;
    font-size: 9px;
    color: var(--faint);
    font-variant-numeric: tabular-nums;
  }

  .progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    transform-origin: left;
    background: var(--strong);
    transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .tinted .progress {
    background: var(--art-accent);
  }

  .paused .progress {
    background: var(--track);
  }
`;
