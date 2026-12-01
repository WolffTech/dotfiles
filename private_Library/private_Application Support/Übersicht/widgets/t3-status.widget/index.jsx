import { run } from 'uebersicht';
import {
  describeFocusItem,
  describeIdle,
  parseSnapshot,
  rotationIndex,
  summarize,
} from './T3Status.helpers.mjs';

export const command = 't3-status.widget/scripts/t3-status.sh';

export const refreshFrequency = 2500;

const T3_BUNDLE_ID = 'com.t3tools.t3code';
const COUNT_TILES = [
  { key: 'needs', value: (counts) => counts.needs },
  { key: 'running', value: (counts) => counts.running },
  { key: 'ready', value: (counts) => counts.ready },
  { key: 'open', value: (counts) => counts.idle + counts.snoozed },
];
const MAX_PAGER_DOTS = 6;

const openT3 = () => run(`open -b ${T3_BUNDLE_ID}`);

const Counts = ({ counts }) => (
  <div className="counts">
    {COUNT_TILES.map((tile) => {
      const value = counts ? tile.value(counts) : null;
      const classes = ['count', tile.key, value ? 'active' : 'zero'].join(' ');
      return (
        <div key={tile.key} className={classes}>
          {value === null ? '–' : value}
          <i />
        </div>
      );
    })}
  </div>
);

const Pager = ({ index, total }) => {
  if (total < 2) {
    return null;
  }

  if (total > MAX_PAGER_DOTS) {
    return <span className="pager-text">{`${index + 1}/${total}`}</span>;
  }

  return (
    <span className="pager">
      {Array.from({ length: total }, (_, dot) => (
        <i key={dot} className={dot === index ? 'on' : ''} />
      ))}
    </span>
  );
};

const Card = ({ counts, title, label, labelTone, detail, index = 0, total = 0, isRunning = false }) => (
  <div className="card" onClick={openT3}>
    <Counts counts={counts} />
    <div className="focus">
      <span className="title">{title}</span>
      <span className="detail">
        {label && <em className={labelTone}>{label}</em>}
        {label && detail && ' · '}
        {detail}
      </span>
      <Pager index={index} total={total} />
      {isRunning && <i className="sweep" />}
    </div>
  </div>
);

export const render = ({ output }) => {
  const snapshot = parseSnapshot(output);

  if (snapshot.kind === 'error') {
    return <Card title="Can't read T3 state" detail={snapshot.message} />;
  }

  if (snapshot.kind === 'offline') {
    return <Card title="T3 Code isn't running" detail="Click to open" />;
  }

  const now = Date.now();
  const { counts, focusItems } = summarize(snapshot.threads, now);

  if (focusItems.length === 0) {
    return <Card counts={counts} title="All clear" detail={describeIdle(counts)} />;
  }

  const index = rotationIndex(focusItems.length, now);
  const item = focusItems[index];

  return (
    <Card
      counts={counts}
      title={item.thread.title}
      label={item.label}
      labelTone={item.state}
      detail={describeFocusItem(item, now)}
      index={index}
      total={focusItems.length}
      isRunning={item.state === 'running'}
    />
  );
};

export const className = `
  left: 8px;
  bottom: 8px;
  font-family: 'Realtime', 'JetBrainsMono Nerd Font', -apple-system, sans-serif;

  --surface: rgba(14, 16, 24, 0.62);
  --edge: #ffffff14;
  --shadow: 0 10px 24px 2px #0005;
  --text: #fff;
  --strong: rgba(255, 255, 255, 0.85);
  --muted: rgba(255, 255, 255, 0.6);
  --faint: rgba(255, 255, 255, 0.5);
  --bar: rgba(255, 255, 255, 0.4);
  --dot: #ffffff40;

  --run: #5ab0ff;
  --need: #ffb547;
  --ready: #5fd38d;
  --run-ink: #cfe6ff;
  --need-ink: #ffd79a;
  --ready-ink: #c9f2d8;

  @media (prefers-color-scheme: light) {
    --surface: rgba(248, 249, 252, 0.74);
    --edge: rgba(0, 0, 0, 0.08);
    --shadow: 0 8px 22px 0 rgba(30, 40, 60, 0.16);
    --text: #16181f;
    --strong: rgba(22, 24, 31, 0.85);
    --muted: rgba(22, 24, 31, 0.6);
    --faint: rgba(22, 24, 31, 0.5);
    --bar: rgba(22, 24, 31, 0.35);
    --dot: rgba(22, 24, 31, 0.2);

    --run: #1f6fd1;
    --need: #b26a00;
    --ready: #1d8a4a;
    --run-ink: #1a5aa8;
    --need-ink: #8a5200;
    --ready-ink: #17703c;
  }

  color: var(--text);

  .card {
    display: flex;
    height: 40px;
    width: 450px;
    border-radius: 10px;
    overflow: hidden;
    cursor: pointer;
    background: var(--surface);
    box-shadow: var(--shadow), inset 0 0 0 1px var(--edge);
  }

  .counts {
    display: flex;
    border-right: 1px solid var(--edge);
  }

  .count {
    width: 34px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .count i {
    width: 14px;
    height: 2px;
    border-radius: 2px;
  }

  .count.zero {
    opacity: 0.35;
  }

  .count.needs { color: var(--need-ink); }
  .count.needs i { background: var(--need); }
  .count.needs.active { animation: t3-pulse 1.2s ease-in-out 3; }
  .count.running { color: var(--run-ink); }
  .count.running i { background: var(--run); }
  .count.ready { color: var(--ready-ink); }
  .count.ready i { background: var(--ready); }
  .count.open { color: var(--strong); border-left: 1px solid var(--edge); }
  .count.open i { background: var(--bar); }

  .focus {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 0 30px 0 12px;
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
  }

  .detail {
    font-size: 10px;
    color: var(--muted);
  }

  .detail em {
    font-style: normal;
  }

  .detail em.needs { color: var(--need); }
  .detail em.running { color: var(--run); }
  .detail em.ready { color: var(--ready); }

  .pager {
    position: absolute;
    right: 8px;
    top: 7px;
    display: flex;
    gap: 3px;
  }

  .pager i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--dot);
  }

  .pager i.on {
    background: var(--text);
  }

  .pager-text {
    position: absolute;
    right: 8px;
    top: 5px;
    font-size: 9px;
    color: var(--faint);
  }

  .sweep {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    overflow: hidden;
  }

  .sweep::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 50%;
    height: 100%;
    background: linear-gradient(90deg, transparent, var(--run), transparent);
    animation: t3-sweep 3.2s ease-in-out infinite;
  }

  @keyframes t3-pulse {
    50% { opacity: 0.45; }
  }

  @keyframes t3-sweep {
    from { transform: translateX(-100%); }
    to { transform: translateX(200%); }
  }
`;
