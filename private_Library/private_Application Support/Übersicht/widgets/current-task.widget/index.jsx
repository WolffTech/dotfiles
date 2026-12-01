import { describeIdle, describeTask, parseState, timeOnTask } from './CurrentTask.helpers.mjs';

const stateFilePath = "$HOME/Library/Application Support/Übersicht/current-task.json";

export const command = `if [ -f "${stateFilePath}" ]; then cat "${stateFilePath}"; fi`;

export const refreshFrequency = 5000;

const openUrl = (url) => {
  window.open(url, '_blank', 'noopener,noreferrer');
};

const TimeTile = ({ time }) => {
  if (!time) {
    return (
      <div className="tile time none">
        <b>–</b>
        <i />
      </div>
    );
  }

  return (
    <div className={['tile', 'time', time.isStale ? 'stale' : ''].join(' ')}>
      <b>{time.text}</b>
      <i />
    </div>
  );
};

const Card = ({ view: { tile, title, label, detail }, time, url = '', isIdle = false }) => {
  const isLink = Boolean(url);

  return (
    <div
      className={['card', isLink ? 'link' : '', isIdle ? 'idle' : ''].join(' ')}
      onClick={isLink ? () => openUrl(url) : undefined}
    >
      <div className={`tile kind ${tile.tone}`}>
        <b>{tile.text}</b>
        <i />
      </div>
      <div className="focus">
        <span className="title">{title}</span>
        {(label || detail) && (
          <span className="detail">
            {label && <em className={label.tone}>{label.text}</em>}
            {label && detail && ' · '}
            {detail}
          </span>
        )}
      </div>
      <TimeTile time={time} />
    </div>
  );
};

export const render = ({ output }) => {
  const state = parseState(output);

  if (state.kind !== 'active') {
    return <Card view={describeIdle(state)} time={null} isIdle />;
  }

  const { task } = state;
  return <Card view={describeTask(task)} time={timeOnTask(task.capturedAt, Date.now())} url={task.url} />;
};

export const className = `
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  font-family: 'JetBrainsMono NF', 'JetBrainsMono Nerd Font', monospace;

  --surface: rgba(14, 16, 24, 0.62);
  --edge: #ffffff14;
  --shadow: 0 10px 24px 2px #0005;
  --text: #fff;
  --strong: rgba(255, 255, 255, 0.85);
  --dim: rgba(255, 255, 255, 0.7);
  --muted: rgba(255, 255, 255, 0.6);
  --ghost: rgba(255, 255, 255, 0.35);
  --bar: rgba(255, 255, 255, 0.4);
  --bar-faint: rgba(255, 255, 255, 0.2);

  --need: #ffb547;
  --run: #5ab0ff;
  --ready: #5fd38d;
  --change: #b48cff;
  --problem: #ff7a90;
  --issue: #ff5a52;
  --neutral: rgba(255, 255, 255, 0.5);

  --need-ink: #ffd79a;
  --run-ink: #cfe6ff;
  --ready-ink: #c9f2d8;
  --change-ink: #e3d4ff;
  --problem-ink: #ffc9d2;
  --issue-ink: #ffbdb8;

  @media (prefers-color-scheme: light) {
    --surface: rgba(248, 249, 252, 0.74);
    --edge: rgba(0, 0, 0, 0.08);
    --shadow: 0 8px 22px 0 rgba(30, 40, 60, 0.16);
    --text: #16181f;
    --strong: rgba(22, 24, 31, 0.85);
    --dim: rgba(22, 24, 31, 0.7);
    --muted: rgba(22, 24, 31, 0.6);
    --ghost: rgba(22, 24, 31, 0.35);
    --bar: rgba(22, 24, 31, 0.35);
    --bar-faint: rgba(22, 24, 31, 0.18);

    --need: #b26a00;
    --run: #1f6fd1;
    --ready: #1d8a4a;
    --change: #7647d1;
    --problem: #c7334f;
    --issue: #d02f27;
    --neutral: rgba(22, 24, 31, 0.5);

    --need-ink: #8a5200;
    --run-ink: #1a5aa8;
    --ready-ink: #17703c;
    --change-ink: #5f3aa8;
    --problem-ink: #a3263f;
    --issue-ink: #a82520;
  }

  color: var(--text);

  .card {
    display: flex;
    height: 40px;
    width: max-content;
    min-width: 320px;
    max-width: min(900px, calc(100vw - 940px));
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface);
    box-shadow: var(--shadow), inset 0 0 0 1px var(--edge);
  }

  .card.link {
    cursor: pointer;
  }

  .tile {
    width: 44px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    line-height: 1;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .tile b {
    font-size: 13px;
    letter-spacing: 0.04em;
  }

  .tile i {
    width: 14px;
    height: 2px;
    border-radius: 2px;
  }

  .tile.kind {
    border-right: 1px solid var(--edge);
  }

  .tile.incident { color: var(--need-ink); }
  .tile.incident i { background: var(--need); }
  .tile.request { color: var(--run-ink); }
  .tile.request i { background: var(--run); }
  .tile.change { color: var(--change-ink); }
  .tile.change i { background: var(--change); }
  .tile.problem { color: var(--problem-ink); }
  .tile.problem i { background: var(--problem); }
  .tile.pull { color: var(--ready-ink); }
  .tile.pull i { background: var(--ready); }
  .tile.issue { color: var(--issue-ink); }
  .tile.issue i { background: var(--issue); }
  .tile.none { color: var(--ghost); }
  .tile.none i { background: var(--bar-faint); }

  .tile.time {
    border-left: 1px solid var(--edge);
    color: var(--strong);
  }

  .tile.time b {
    font-size: 11px;
  }

  .tile.time i { background: var(--bar); }
  .tile.time.stale { color: var(--need-ink); }
  .tile.time.stale i { background: var(--need); }
  .tile.time.none { color: var(--ghost); }
  .tile.time.none i { background: var(--bar-faint); }

  .focus {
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
    text-align: center;
  }

  .title {
    font-size: 14px;
    font-weight: 500;
  }

  .idle .title {
    color: var(--dim);
  }

  .detail {
    font-size: 10px;
    color: var(--muted);
  }

  .detail em {
    font-style: normal;
  }

  .detail em.incident { color: var(--need); }
  .detail em.request { color: var(--run); }
  .detail em.change { color: var(--change); }
  .detail em.problem { color: var(--problem); }
  .detail em.pull { color: var(--ready); }
  .detail em.issue { color: var(--issue); }
  .detail em.none { color: var(--neutral); }
`;
