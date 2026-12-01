import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeIdle, describeTask, idleTime, parseState, timeOnTask } from '../CurrentTask.helpers.mjs';

const now = Date.parse('2026-11-30T15:00:00.000Z');
const minutes = (count) => count * 60 * 1000;

const activeTask = (state) => {
  const parsed = parseState(JSON.stringify(state));
  assert.equal(parsed.kind, 'active');
  return parsed.task;
};

test('a cleared state is distinct from a missing or unreadable one', () => {
  assert.deepEqual(parseState('{"status":"cleared","clearedAt":"2026-11-30T15:00:00Z"}'), {
    kind: 'cleared',
    clearedAt: Date.parse('2026-11-30T15:00:00Z'),
  });
  assert.deepEqual(parseState(''), { kind: 'none' });
  assert.deepEqual(parseState('not json'), { kind: 'none' });
  assert.deepEqual(parseState('{"status":"active","taskText":"  "}'), { kind: 'none' });
});

test('a legacy state without status is treated as active', () => {
  const task = activeTask({ taskText: 'Patch hosts', url: '', capturedAt: '2026-11-30T14:00:00Z' });
  assert.deepEqual(task, { taskText: 'Patch hosts', url: '', capturedAt: Date.parse('2026-11-30T14:00:00Z') });
});

test('unsafe links are dropped', () => {
  const task = activeTask({ status: 'active', taskText: 'Task', url: 'javascript:alert(1)' });
  assert.equal(task.url, '');
});

test('ServiceNow tickets show their type as the tile and number as the label', () => {
  const view = describeTask({
    taskText: 'INC0048213 VPN tunnel dropping',
    url: 'https://coretek.service-now.com/incident.do?sys_id=1',
  });
  assert.deepEqual(view, {
    tile: { text: 'INC', tone: 'incident' },
    title: 'VPN tunnel dropping',
    label: { text: 'INC0048213', tone: 'incident' },
    detail: 'coretek.service-now.com',
  });
});

test('ticket types map to their tones', () => {
  const toneOf = (number) => describeTask({ taskText: `${number} Work`, url: '' }).tile;
  assert.deepEqual(toneOf('RITM0012345'), { text: 'RITM', tone: 'request' });
  assert.deepEqual(toneOf('sctask0012345'), { text: 'TASK', tone: 'request' });
  assert.deepEqual(toneOf('CHG0019977'), { text: 'CHG', tone: 'change' });
  assert.deepEqual(toneOf('PRB0001234'), { text: 'PRB', tone: 'problem' });
});

test('GitHub pull requests and issues show the repo and number', () => {
  const pull = describeTask({
    taskText: 'Add status widget #42',
    url: 'https://github.com/wolfftech/dotfiles/pull/42',
  });
  assert.deepEqual(pull, {
    tile: { text: 'PR', tone: 'pull' },
    title: 'Add status widget',
    label: { text: 'wolfftech/dotfiles #42', tone: 'pull' },
    detail: '',
  });

  const issue = describeTask({ taskText: 'Fix it #7', url: 'https://github.com/a/b/issues/7' });
  assert.deepEqual(issue.tile, { text: 'ISS', tone: 'issue' });
});

test('plain tasks get the neutral tile and no label line', () => {
  const view = describeTask({ taskText: 'SME: network overhaul', url: '' });
  assert.deepEqual(view, {
    tile: { text: '–', tone: 'none' },
    title: 'SME: network overhaul',
    label: null,
    detail: '',
  });
});

test('time on task scales from minutes to days and goes stale after a day', () => {
  assert.equal(timeOnTask(null, now), null);
  assert.deepEqual(timeOnTask(now + minutes(5), now), { text: '0m', isStale: false });
  assert.deepEqual(timeOnTask(now - minutes(12), now), { text: '12m', isStale: false });
  assert.deepEqual(timeOnTask(now - minutes(72), now), { text: '1h12', isStale: false });
  assert.deepEqual(timeOnTask(now - minutes(23 * 60 + 59), now), { text: '23h59', isStale: false });
  assert.deepEqual(timeOnTask(now - minutes(24 * 60), now), { text: '1d', isStale: true });
  assert.deepEqual(timeOnTask(now - minutes(52 * 24 * 60 + 30), now), { text: '52d', isStale: true });
});

test('a cleared task shows only No current task, an empty state says nothing was captured, and idle time never goes stale', () => {
  const cleared = { kind: 'cleared', clearedAt: now - minutes(3 * 24 * 60) };
  assert.deepEqual(describeIdle(cleared), describeTask({ taskText: 'No current task', url: '' }));
  assert.deepEqual(describeIdle({ kind: 'none' }).label, { text: 'Nothing captured', tone: 'none' });
  assert.deepEqual(idleTime(cleared, now), { text: '3d', isStale: false });
  assert.equal(idleTime({ kind: 'cleared', clearedAt: null }, now), null);
  assert.equal(idleTime({ kind: 'none' }, now), null);
});
