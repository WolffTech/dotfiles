#!/bin/zsh

# Required parameters:
# @raycast.schemaVersion 1
# @raycast.title ToDo - Clear Current Task
# @raycast.mode silent

# Optional parameters:
# @raycast.icon 🧹

# Documentation:
# @raycast.description Clear the Übersicht current task widget so it hides.
# @raycast.author wolfftech
# @raycast.authorURL https://raycast.com/wolfftech

set -euo pipefail

STATE_DIR="$HOME/Library/Application Support/Übersicht"
STATE_FILE="$STATE_DIR/current-task.json"

mkdir -p "$STATE_DIR"

CLEARED_AT=$(/bin/date -u +"%Y-%m-%dT%H:%M:%SZ")
TEMP_FILE=$(/usr/bin/mktemp "$STATE_DIR/.current-task.XXXXXX")

cleanup() {
  /bin/rm -f -- "$TEMP_FILE"
}
trap cleanup EXIT

/usr/bin/printf '{\n  "status": "cleared",\n  "clearedAt": "%s"\n}\n' "$CLEARED_AT" > "$TEMP_FILE"
/bin/mv -f -- "$TEMP_FILE" "$STATE_FILE"

print -- "Cleared current task"
