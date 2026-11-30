const ACTIVE_RUN_STATUSES = new Set(['queued', 'preparing', 'starting', 'running', 'waiting']);
const UNREAD_RUN_STATUSES = new Set(['completed', 'failed', 'interrupted']);

export const ROTATE_INTERVAL_MS = 5000;

const parseTime = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

export const parseSnapshot = (output) => {
  try {
    const data = JSON.parse(output);

    if (typeof data.error === 'string') {
      return { kind: 'error', message: data.error };
    }

    if (!Array.isArray(data.threads)) {
      return { kind: 'error', message: 'Unexpected T3 state' };
    }

    if (data.serverRunning !== true) {
      return { kind: 'offline' };
    }

    return { kind: 'online', threads: data.threads };
  } catch {
    return { kind: 'error', message: 'Unexpected T3 state' };
  }
};

export const classifyThread = (thread, now) => {
  if (thread.pendingKind) {
    return 'needs';
  }

  if (ACTIVE_RUN_STATUSES.has(thread.runStatus)) {
    return 'running';
  }

  const snoozedUntil = parseTime(thread.snoozedUntil);
  if (snoozedUntil !== null && snoozedUntil > now) {
    return 'snoozed';
  }

  const completedAt = parseTime(thread.runCompletedAt);
  const visitedAt = parseTime(thread.lastVisitedAt);
  const isUnread = completedAt !== null && (visitedAt === null || completedAt > visitedAt);

  if (UNREAD_RUN_STATUSES.has(thread.runStatus) && isUnread) {
    return 'ready';
  }

  return 'idle';
};

export const formatAge = (milliseconds) => {
  const minutes = Math.floor(Math.max(0, milliseconds) / 60000);

  if (minutes < 1) {
    return 'now';
  }

  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const remainder = minutes % 60;
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
  }

  return `${Math.floor(hours / 24)}d`;
};

const needsLabel = (kind) => {
  switch (kind) {
    case 'user_input':
      return 'Question';
    case 'mcp-elicitation':
      return 'Input requested';
    default:
      return 'Needs approval';
  }
};

const readyLabel = (status) => {
  switch (status) {
    case 'failed':
      return 'Failed';
    case 'interrupted':
      return 'Interrupted';
    default:
      return 'Finished';
  }
};

const runningLabel = (subagents) => {
  if (subagents === 1) {
    return 'Running · 1 subagent';
  }

  return subagents > 1 ? `Running · ${subagents} subagents` : 'Running';
};

const toFocusItem = (thread, state) => {
  switch (state) {
    case 'needs':
      return { state, thread, label: needsLabel(thread.pendingKind), since: parseTime(thread.pendingSince) };
    case 'ready':
      return { state, thread, label: readyLabel(thread.runStatus), since: parseTime(thread.runCompletedAt) };
    case 'running':
      return { state, thread, label: runningLabel(thread.runningSubagents), since: parseTime(thread.runStartedAt) };
    default:
      return null;
  }
};

const STATE_ORDER = { needs: 0, ready: 1, running: 2 };

const compareFocusItems = (left, right) => {
  if (left.state !== right.state) {
    return STATE_ORDER[left.state] - STATE_ORDER[right.state];
  }

  const leftSince = left.since === null ? 0 : left.since;
  const rightSince = right.since === null ? 0 : right.since;
  return left.state === 'ready' ? rightSince - leftSince : leftSince - rightSince;
};

export const summarize = (threads, now) => {
  const counts = { needs: 0, running: 0, ready: 0, idle: 0, snoozed: 0 };
  const focusItems = [];

  for (const thread of threads) {
    const state = classifyThread(thread, now);
    counts[state] += 1;

    const item = toFocusItem(thread, state);
    if (item) {
      focusItems.push(item);
    }
  }

  focusItems.sort(compareFocusItems);
  return { counts, focusItems };
};

export const describeFocusItem = (item, now) => {
  const parts = [item.thread.project];

  if (item.since !== null) {
    parts.push(formatAge(now - item.since));
  }

  return parts.filter(Boolean).join(' · ');
};

export const describeIdle = (counts) => {
  const parts = [`${counts.idle} open`];

  if (counts.snoozed) {
    parts.push(`${counts.snoozed} snoozed`);
  }

  return parts.join(' · ');
};

export const rotationIndex = (itemCount, now) =>
  itemCount > 0 ? Math.floor(now / ROTATE_INTERVAL_MS) % itemCount : 0;
