#!/bin/bash

set -uo pipefail

T3_USERDATA="${T3_USERDATA:-$HOME/.t3/userdata}"
STATE_DB="$T3_USERDATA/statev2.sqlite"
RUNTIME_FILE="$T3_USERDATA/server-runtime.json"

server_running=false
if [ -f "$RUNTIME_FILE" ]; then
  pid="$(sed -nE 's/.*"pid":([0-9]+).*/\1/p' "$RUNTIME_FILE")"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    server_running=true
  fi
fi

if [ ! -f "$STATE_DB" ]; then
  printf '{"error":"State database not found"}\n'
  exit 0
fi

read -r -d '' QUERY <<'SQL'
WITH
active_statuses(status) AS (
  VALUES ('queued'), ('preparing'), ('starting'), ('running'), ('waiting')
),
visible AS (
  SELECT thread_id, project_id, title, payload_json
  FROM orchestration_v2_projection_threads
  WHERE deleted_at IS NULL
    AND archived_at IS NULL
    AND json_extract(payload_json, '$.settledAt') IS NULL
    AND coalesce(json_extract(payload_json, '$.lineage.relationshipToParent'), '') <> 'subagent'
),
subagents AS (
  SELECT thread_id, json_extract(payload_json, '$.lineage.parentThreadId') AS parent_id
  FROM orchestration_v2_projection_threads
  WHERE deleted_at IS NULL
    AND json_extract(payload_json, '$.lineage.relationshipToParent') = 'subagent'
),
latest_run AS (
  SELECT
    thread_id,
    status,
    coalesce(json_extract(payload_json, '$.startedAt'), requested_at) AS started_at,
    completed_at,
    row_number() OVER (PARTITION BY thread_id ORDER BY ordinal DESC) AS rn
  FROM orchestration_v2_projection_runs
  WHERE thread_id IN (SELECT thread_id FROM visible)
),
running_subagents AS (
  SELECT s.parent_id, count(DISTINCT s.thread_id) AS n
  FROM subagents s
  JOIN orchestration_v2_projection_runs r ON r.thread_id = s.thread_id
  WHERE r.status IN (SELECT status FROM active_statuses)
  GROUP BY s.parent_id
),
pending AS (
  SELECT
    coalesce(s.parent_id, rq.thread_id) AS owner_id,
    rq.kind,
    rq.created_at,
    row_number() OVER (PARTITION BY coalesce(s.parent_id, rq.thread_id) ORDER BY rq.created_at) AS rn
  FROM orchestration_v2_projection_runtime_requests rq
  LEFT JOIN subagents s ON s.thread_id = rq.thread_id
  WHERE rq.status = 'pending'
)
SELECT
  v.thread_id AS id,
  v.title,
  p.title AS project,
  lr.status AS runStatus,
  lr.started_at AS runStartedAt,
  lr.completed_at AS runCompletedAt,
  json_extract(v.payload_json, '$.lastVisitedAt') AS lastVisitedAt,
  json_extract(v.payload_json, '$.snoozedUntil') AS snoozedUntil,
  pe.kind AS pendingKind,
  pe.created_at AS pendingSince,
  coalesce(rs.n, 0) AS runningSubagents
FROM visible v
JOIN projection_projects p ON p.project_id = v.project_id
LEFT JOIN latest_run lr ON lr.thread_id = v.thread_id AND lr.rn = 1
LEFT JOIN running_subagents rs ON rs.parent_id = v.thread_id
LEFT JOIN pending pe ON pe.owner_id = v.thread_id AND pe.rn = 1;
SQL

if ! rows="$(/usr/bin/sqlite3 -readonly -json "file:$STATE_DB?mode=ro" "$QUERY" 2>/dev/null)"; then
  printf '{"error":"Could not query T3 state"}\n'
  exit 0
fi

printf '{"serverRunning":%s,"threads":%s}\n' "$server_running" "${rows:-[]}"
