export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const TICKET_PATTERN = /^((INC|RITM|REQ|CHG|PRB|SCTASK|TASK)\d+)\s+(.+)$/i;
const TICKET_TONES = {
  INC: 'incident',
  RITM: 'request',
  REQ: 'request',
  SCTASK: 'request',
  TASK: 'request',
  CHG: 'change',
  PRB: 'problem',
};
const TICKET_TILE_TEXT = {
  SCTASK: 'TASK',
};
const GITHUB_KINDS = {
  pull: { tileText: 'PR', tone: 'pull' },
  issues: { tileText: 'ISS', tone: 'issue' },
};
const PLAIN_TASK_TONE = 'none';

const parseTime = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

export const getSafeUrl = (url) => {
  if (!url) {
    return '';
  }

  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:' ? parsedUrl.href : '';
  } catch {
    return '';
  }
};

export const parseState = (output) => {
  if (!output || !output.trim()) {
    return { kind: 'none' };
  }

  let state;
  try {
    state = JSON.parse(output);
  } catch {
    return { kind: 'none' };
  }

  if (!state || typeof state !== 'object') {
    return { kind: 'none' };
  }

  if (state.status === 'cleared') {
    return { kind: 'cleared', clearedAt: parseTime(state.clearedAt) };
  }

  const isLegacyTask = state.status === undefined;
  if (state.status !== 'active' && !isLegacyTask) {
    return { kind: 'none' };
  }

  const taskText = typeof state.taskText === 'string' ? state.taskText.trim() : '';
  if (!taskText) {
    return { kind: 'none' };
  }

  return {
    kind: 'active',
    task: {
      taskText,
      url: getSafeUrl(typeof state.url === 'string' ? state.url.trim() : ''),
      capturedAt: parseTime(state.capturedAt),
    },
  };
};

const hostOf = (url) => (url ? new URL(url).host : '');

const parseGitHubLink = (url) => {
  if (!url) {
    return null;
  }

  const parsedUrl = new URL(url);
  const host = parsedUrl.host.toLowerCase();
  if (host !== 'github.com' && !host.endsWith('.github.com')) {
    return null;
  }

  const [owner, repo, kind, number] = parsedUrl.pathname.split('/').filter(Boolean);
  if (!GITHUB_KINDS[kind] || !/^\d+$/.test(number || '')) {
    return null;
  }

  return { repo: `${owner}/${repo}`, kind: GITHUB_KINDS[kind], number };
};

const withoutTrailingNumber = (text, number) => {
  const suffix = ` #${number}`;
  return text.endsWith(suffix) ? text.slice(0, -suffix.length) : text;
};

export const describeTask = ({ taskText, url }) => {
  const ticket = taskText.match(TICKET_PATTERN);
  if (ticket) {
    const [, number, prefix, description] = ticket;
    const type = prefix.toUpperCase();
    const tone = TICKET_TONES[type];
    return {
      tile: { text: TICKET_TILE_TEXT[type] || type, tone },
      title: description,
      label: { text: number.toUpperCase(), tone },
      detail: hostOf(url),
    };
  }

  const github = parseGitHubLink(url);
  if (github) {
    return {
      tile: { text: github.kind.tileText, tone: github.kind.tone },
      title: withoutTrailingNumber(taskText, github.number),
      label: { text: `${github.repo} #${github.number}`, tone: github.kind.tone },
      detail: '',
    };
  }

  return {
    tile: { text: '–', tone: PLAIN_TASK_TONE },
    title: taskText,
    label: { text: 'Current task', tone: PLAIN_TASK_TONE },
    detail: hostOf(url),
  };
};

export const describeIdle = (state) => ({
  tile: { text: '–', tone: PLAIN_TASK_TONE },
  title: 'No current task',
  label: { text: state.kind === 'cleared' ? 'Cleared' : 'Nothing captured', tone: PLAIN_TASK_TONE },
  detail: '',
});

export const idleTime = (state, now) => {
  const time = state.kind === 'cleared' ? timeOnTask(state.clearedAt, now) : null;
  return time && { ...time, isStale: false };
};

export const timeOnTask = (startedAt, now) => {
  if (startedAt === null) {
    return null;
  }

  const elapsedMs = Math.max(0, now - startedAt);
  const totalMinutes = Math.floor(elapsedMs / 60000);
  const totalHours = Math.floor(totalMinutes / 60);
  const isStale = elapsedMs >= STALE_AFTER_MS;

  if (totalHours < 1) {
    return { text: `${totalMinutes}m`, isStale };
  }

  if (totalHours < 24) {
    const minutes = String(totalMinutes % 60).padStart(2, '0');
    return { text: `${totalHours}h${minutes}`, isStale };
  }

  return { text: `${Math.floor(totalHours / 24)}d`, isStale };
};
