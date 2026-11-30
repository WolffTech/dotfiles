import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  classifyThread,
  describeFocusItem,
  formatAge,
  parseSnapshot,
  summarize,
} from '../T3Status.helpers.mjs';

const now = Date.parse('2026-11-30T15:00:00.000Z');

const thread = (overrides) => ({
  id: 'thread',
  title: 'Thread',
  project: 'project',
  runStatus: 'completed',
  runStartedAt: '2026-11-30T14:00:00.000Z',
  runCompletedAt: '2026-11-30T14:10:00.000Z',
  lastVisitedAt: '2026-11-30T14:20:00.000Z',
  snoozedUntil: null,
  pendingKind: null,
  pendingSince: null,
  runningSubagents: 0,
  ...overrides,
});

test('a pending request wins over a running run', () => {
  assert.equal(classifyThread(thread({ runStatus: 'running', pendingKind: 'approval' }), now), 'needs');
});

test('active run statuses count as running', () => {
  for (const runStatus of ['queued', 'preparing', 'starting', 'running', 'waiting']) {
    assert.equal(classifyThread(thread({ runStatus, runCompletedAt: null }), now), 'running');
  }
});

test('a run finished after the last visit is ready', () => {
  assert.equal(classifyThread(thread({ lastVisitedAt: '2026-11-30T14:05:00.000Z' }), now), 'ready');
  assert.equal(classifyThread(thread({ lastVisitedAt: null }), now), 'ready');
});

test('a run finished before the last visit is idle', () => {
  assert.equal(classifyThread(thread({}), now), 'idle');
});

test('a cancelled run never counts as ready', () => {
  assert.equal(classifyThread(thread({ runStatus: 'cancelled', lastVisitedAt: null }), now), 'idle');
});

test('snoozing hides unread threads until the snooze expires', () => {
  const unread = { lastVisitedAt: null };
  assert.equal(classifyThread(thread({ ...unread, snoozedUntil: '2026-11-30T16:00:00.000Z' }), now), 'snoozed');
  assert.equal(classifyThread(thread({ ...unread, snoozedUntil: '2026-11-30T14:00:00.000Z' }), now), 'ready');
});

test('focus order is needs oldest first, then newest ready, then longest running', () => {
  const { counts, focusItems } = summarize(
    [
      thread({ id: 'run-new', runStatus: 'running', runStartedAt: '2026-11-30T14:50:00.000Z', runCompletedAt: null }),
      thread({ id: 'ready-old', lastVisitedAt: null, runCompletedAt: '2026-11-30T13:00:00.000Z' }),
      thread({ id: 'needs-new', pendingKind: 'user_input', pendingSince: '2026-11-30T14:58:00.000Z' }),
      thread({ id: 'run-old', runStatus: 'running', runStartedAt: '2026-11-30T14:00:00.000Z', runCompletedAt: null }),
      thread({ id: 'needs-old', pendingKind: 'approval', pendingSince: '2026-11-30T14:30:00.000Z' }),
      thread({ id: 'ready-new', lastVisitedAt: null, runCompletedAt: '2026-11-30T14:55:00.000Z' }),
      thread({ id: 'idle' }),
    ],
    now,
  );

  assert.deepEqual(
    focusItems.map((item) => item.thread.id),
    ['needs-old', 'needs-new', 'ready-new', 'ready-old', 'run-old', 'run-new'],
  );
  assert.deepEqual(counts, { needs: 2, running: 2, ready: 2, idle: 1, snoozed: 0 });
});

test('focus descriptions name the state, project, and age', () => {
  const [item] = summarize(
    [thread({ runStatus: 'running', runCompletedAt: null, runningSubagents: 2, runStartedAt: '2026-11-30T13:48:00.000Z' })],
    now,
  ).focusItems;

  assert.equal(item.label, 'Running · 2 subagents');
  assert.equal(describeFocusItem(item, now), 'project · 1h 12m');
});

test('ages round down to whole units', () => {
  assert.equal(formatAge(59_000), 'now');
  assert.equal(formatAge(14 * 60_000), '14m');
  assert.equal(formatAge(120 * 60_000), '2h');
  assert.equal(formatAge(50 * 3_600_000), '2d');
});

test('snapshots report errors, offline servers, and thread lists', () => {
  assert.deepEqual(parseSnapshot('{"error":"Could not query T3 state"}'), {
    kind: 'error',
    message: 'Could not query T3 state',
  });
  assert.deepEqual(parseSnapshot('{"serverRunning":false,"threads":[]}'), { kind: 'offline' });
  assert.deepEqual(parseSnapshot('{"serverRunning":true,"threads":[]}'), { kind: 'online', threads: [] });
  assert.equal(parseSnapshot('').kind, 'error');
});
