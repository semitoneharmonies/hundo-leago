import { useId, useMemo, useState } from 'react';
import { dateTimeFormatter } from '../../shared/vancouverTime.js';
import { formatGameDate, formatInsightNumber as number, opponentLabel } from './playerInsightsModel.js';
import { advancedSeasonGames, snapshotModel } from './playerAdvancedTrendsModel.js';
import slider from './AavRangeFilter.module.css';
import styles from './PlayerAdvancedTrends.module.css';

function GameRange({ games, start, end, onChange }) {
  const help = useId();
  const first = games[start - 1], last = games[end - 1];
  const label = index => `Game ${index}, ${formatGameDate(games[index - 1].date)} ${opponentLabel(games[index - 1])}`;
  // Reserve space for the second thumb even when the two handles select one game.
  const position = index => `calc((100% - var(--handle-gap)) * ${(index - 1) / (games.length - 1)})`;
  return <div role="group" aria-label="Current season games">
    <div className={styles.dates}>
      <strong>{start === end ? `Game ${start}` : `Games ${start}–${end}`}</strong>
      <span>{start === end ? `${formatGameDate(first.date)} ${opponentLabel(first)}`
        : `${formatGameDate(first.date)} – ${formatGameDate(last.date)}`}</span>
    </div>
    {games.length > 1 && <>
      <div className={`${slider.slider} ${styles.slider}`} style={{
        '--aav-minimum': position(start), '--aav-maximum': `calc(var(--handle-gap) + ${position(end)})`,
      }}>
        <div className={slider.track} aria-hidden="true"><div className={slider.selection} /></div>
        <input type="range" aria-label="First game" min={1} max={games.length} step={1} value={start}
          aria-valuetext={label(start)} aria-valuemax={end} aria-describedby={help}
          onChange={e => onChange(Math.min(e.target.valueAsNumber, end), end)} />
        <input type="range" aria-label="Last game" min={1} max={games.length} step={1} value={end}
          aria-valuetext={label(end)} aria-valuemin={start} aria-describedby={help}
          onChange={e => onChange(start, Math.max(e.target.valueAsNumber, start))} />
      </div>
      <div className={styles.ends} id={help}><span>Game 1</span><span>Latest · Game {games.length}</span></div>
    </>}
  </div>;
}

const stats = [
  ['gp', 'GP', 'Games played'], ['goals', 'G', 'Goals'], ['assists', 'A', 'Assists'],
  ['points', 'PTS', 'Points'], ['fp', 'FP', 'Fantasy points'], ['fpg', 'FPG', 'Fantasy points per game'],
];

function ScoringSummary({ snapshot }) {
  return <dl className={styles.stats} aria-label="Selected game statistics">
    {stats.map(([key, short, full]) => {
      const value = key === 'gp' ? snapshot.count : snapshot[key];
      return <div key={key}>
        <dt><abbr title={full} aria-label={full}>{short}</abbr></dt>
        <dd data-stat={key}>{key === 'fp' || key === 'fpg' ? number(value) : value ?? '—'}</dd>
      </div>;
    })}
  </dl>;
}

function ShotShare({ snapshot: { corsi, corsiGames, count, corsiFor, corsiAgainst } }) {
  return <section className={styles.metric} aria-label="Corsi">
    <div className={styles.heading}>
      <h4>Corsi</h4><small>{corsiGames}/{count} GP</small>
      <strong data-stat="corsi">{corsi === null ? '—' : `${number(corsi)}%`}</strong>
    </div>
    {corsi === null ? <p className={styles.missing}>No shot-attempt share available.</p> : <>
      <div className={styles.share} aria-hidden="true">
        <div style={{ width: `${corsi}%` }} />
      </div>
      <div className={styles.labels}>
        <span>For <b>{number(corsi)}%</b> · {corsiFor}</span>
        <span>Against <b>{number(100 - corsi)}%</b> · {corsiAgainst}</span>
      </div>
    </>}
  </section>;
}

function PdoGauge({ snapshot: { pdo, pdoGames, count } }) {
  // Expand symmetrically for unusual single-game values, including 0 and 200.
  const offset = pdo === null ? 0 : pdo - 100;
  const span = Math.max(10, Math.ceil(Math.abs(offset) / 10) * 10);
  const change = offset / span * 50;
  return <section className={`${styles.metric} ${styles.pdo}`} aria-label="Average game PDO">
    <div className={styles.heading}>
      <h4>Avg. game PDO</h4><small>{pdoGames}/{count} GP</small>
      <strong data-stat="pdo">{number(pdo)}</strong>
    </div>
    {pdo === null ? <p className={styles.missing}>No PDO available.</p> : <>
      <div className={styles.gauge} aria-hidden="true">
        <div style={{ left: `${50 + Math.min(change, 0)}%`, width: `${Math.abs(change)}%` }} />
        <i style={{ left: `${50 + change}%` }} />
      </div>
      <div className={styles.labels}><span>{100 - span}</span><span>100 reference</span><span>{100 + span}</span></div>
    </>}
  </section>;
}

export function PlayerAdvancedTrends({ data, metric }) {
  const games = useMemo(() => advancedSeasonGames(data), [data]);
  const [range, setRange] = useState(null);
  if (!games.length) return <p className={styles.notice} role="status">No completed appearances this season.</p>;
  const end = Math.min(range?.end ?? games.length, games.length);
  const start = Math.min(range?.start ?? Math.max(1, end - 19), end);
  const snapshot = snapshotModel(games, start, end);
  const coverage = data.advancedCoverage;
  const unavailable = !coverage || coverage.status === 'unavailable';
  return <div className={styles.snapshot}>
    <GameRange games={games} start={start} end={end}
      onChange={(first, last) => setRange({ start: first, end: last === games.length ? null : last })} />
    <div aria-live="polite" aria-atomic="true">
      <ScoringSummary snapshot={snapshot} />
      {unavailable ? <p className={styles.notice} role="status">{coverage?.message || 'Player-specific 5-on-5 Corsi and PDO are not available yet.'}</p> : <>
        {metric !== 'pdo' && <ShotShare snapshot={snapshot} />}
        {metric !== 'corsi' && <PdoGauge snapshot={snapshot} />}
        {snapshot.reports < snapshot.count && <p className={styles.notice}>
          {snapshot.reports} of {snapshot.count} selected games have 5-on-5 reports. Missing games still count toward scoring.
        </p>}
      </>}
    </div>
    {!unavailable && <details className={styles.help}><summary>How to read this snapshot</summary>
      <p>Drag either handle by one game at a time. Both endpoints count. Scoring covers every appearance in the range. FPG is fantasy points divided by games played.</p>
      <p>Corsi is the share of 5-on-5 shot attempts for the player’s team while the player was on the ice. At 50%, attempts are evenly split.</p>
      <p>Game PDO adds on-ice shooting and save percentages. Each available game gets equal weight. A higher PDO doesn’t necessarily mean better play.</p>
      <p>Each fraction shows how many selected games contributed to that metric. Missing or undefined values are excluded.</p>
    </details>}
    {coverage?.sourceUpdatedAtMs != null && <p className={styles.updated}>5-on-5 data updated <time dateTime={new Date(coverage.sourceUpdatedAtMs).toISOString()}>{dateTimeFormatter('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(coverage.sourceUpdatedAtMs)}</time> · {data.timeZone}</p>}
  </div>;
}
