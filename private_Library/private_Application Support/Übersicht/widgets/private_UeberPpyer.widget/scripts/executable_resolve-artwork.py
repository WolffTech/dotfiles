#!/usr/bin/env python3
import hashlib
import json
import os
import subprocess
from base64 import b64decode
from binascii import Error as Base64Error
from pathlib import Path
from urllib.parse import parse_qs, urlparse

MEDIA_CONTROL_BIN = os.environ.get("MEDIA_CONTROL_BIN", "/opt/homebrew/bin/media-control")
SAFARI_BUNDLE_IDS = {"com.apple.Safari", "com.apple.WebKit.GPU"}
YOUTUBE_HOSTS = {"youtube.com", "m.youtube.com"}
YOUTUBE_TITLE_SUFFIX = " - YouTube"
ARTWORK_EXTENSIONS = {"image/jpeg": "jpg", "image/jpg": "jpg"}

WIDGET_DIR = Path(__file__).resolve().parent.parent
CACHE_DIR = WIDGET_DIR / "cache"

SAFARI_TABS_SCRIPT = """
const safari = Application('Safari');
const tabs = [];

safari.windows().forEach((window) => {
  window.tabs().forEach((tab) => {
    tabs.push({ title: tab.name(), url: tab.url() });
  });
});

JSON.stringify(tabs);
"""


def parse_json(text, fallback):
    try:
        return json.loads(text)
    except (json.JSONDecodeError, TypeError):
        return fallback


def now_playing():
    result = subprocess.run([MEDIA_CONTROL_BIN, "get"], capture_output=True, text=True, check=False)
    payload = parse_json(result.stdout, {})
    return payload if isinstance(payload, dict) else {}


def artwork_extension(mime_type):
    if not isinstance(mime_type, str) or not mime_type.startswith("image/"):
        return None
    subtype = mime_type.removeprefix("image/")
    return ARTWORK_EXTENSIONS.get(mime_type, subtype if subtype.isalnum() else None)


def cached_artwork(payload):
    extension = artwork_extension(payload.get("artworkMimeType"))
    data = payload.get("artworkData")
    if not extension or not isinstance(data, str) or not data:
        return ""

    try:
        image = b64decode(data, validate=True)
    except (Base64Error, ValueError):
        return ""

    path = CACHE_DIR / f"{hashlib.sha256(image).hexdigest()[:24]}.{extension}"
    if path.exists():
        path.touch()
    else:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        partial = path.with_name(f".{path.name}.{os.getpid()}")
        partial.write_bytes(image)
        partial.replace(path)

    return f"{WIDGET_DIR.name}/cache/{path.name}"


def safari_tabs():
    tabs_json = os.environ.get("SAFARI_TABS_JSON")
    if tabs_json is None:
        result = subprocess.run(
            ["osascript", "-l", "JavaScript", "-e", SAFARI_TABS_SCRIPT],
            capture_output=True,
            text=True,
            check=False,
        )
        tabs_json = result.stdout
    tabs = parse_json(tabs_json, [])
    return tabs if isinstance(tabs, list) else []


def normalized_title(value):
    if not isinstance(value, str):
        return ""
    return value.removesuffix(YOUTUBE_TITLE_SUFFIX)


def youtube_watch_tab(tab):
    if not isinstance(tab, dict) or not isinstance(tab.get("url"), str):
        return None

    parsed = urlparse(tab["url"])
    hostname = (parsed.hostname or "").removeprefix("www.")
    if hostname not in YOUTUBE_HOSTS or parsed.path != "/watch":
        return None

    video_ids = parse_qs(parsed.query).get("v")
    if not video_ids or not video_ids[0]:
        return None

    return {"title": normalized_title(tab.get("title")), "video_id": video_ids[0]}


def youtube_artwork(payload):
    bundle_ids = {payload.get("bundleIdentifier"), payload.get("parentApplicationBundleIdentifier")}
    title = normalized_title(payload.get("title"))
    if not SAFARI_BUNDLE_IDS.intersection(bundle_ids) or not title:
        return ""

    youtube_tabs = [tab for tab in map(youtube_watch_tab, safari_tabs()) if tab]
    matches = [
        tab
        for tab in youtube_tabs
        if tab["title"] and (tab["title"] in title or title in tab["title"])
    ]
    if len(matches) != 1:
        return ""

    return f"https://img.youtube.com/vi/{matches[0]['video_id']}/hqdefault.jpg"


def main():
    payload = now_playing()
    title = payload.get("title")
    if not isinstance(title, str) or not title:
        print(json.dumps({"title": "", "artwork": ""}))
        return

    artwork = cached_artwork(payload) or youtube_artwork(payload)
    print(json.dumps({"title": title, "artwork": artwork}))


if __name__ == "__main__":
    main()
