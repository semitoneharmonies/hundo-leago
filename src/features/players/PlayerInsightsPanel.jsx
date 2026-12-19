import { dateTimeFormatter } from '../../shared/vancouverTime.js';
import { formatSeason } from '../../shared/hundoFormat.js';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { canonicalNhlTeam } from '../../shared/nhlTeams.js';
import { ADVANCED_WINDOWS } from './playerAdvancedTrendsModel.js';
import { PlayerAdvancedTrends } from './PlayerAdvancedTrends.jsx';
import { average, formatGameDate, formatInsightNumber as number, gamePage, INSIGHT_METRICS, INSIGHT_WINDOWS,
  metricValue, opponentLabel, trendModel } from './playerInsightsModel.js';
import styles from './PlayerInsightsPanel.module.css';

// Keep the game-log choices aligned with the existing Players catalogue.
const opponentTeams = [
  ['ANA', 'Anaheim Ducks'], ['BOS', 'Boston Bruins'], ['BUF', 'Buffalo Sabres'],
  ['CAR', 'Carolina Hurricanes'], ['CBJ', 'Columbus Blue Jackets'], ['CGY', 'Calgary Flames'],
  ['CHI', 'Chicago Blackhawks'], ['COL', 'Colorado Avalanche'], ['DAL', 'Dallas Stars'],
  ['DET', 'Detroit Red Wings'], ['EDM', 'Edmonton Oilers'], ['FLA', 'Florida Panthers'],
  ['LAK', 'Los Angeles Kings'], ['MIN', 'Minnesota Wild'], ['MTL', 'Montreal Canadiens'],
  ['NJD', 'New Jersey Devils'], ['NSH', 'Nashville Predators'], ['NYI', 'New York Islanders'],
  ['NYR', 'New York Rangers'], ['OTT', 'Ottawa Senators'], ['PHI', 'Philadelphia Flyers'],
  ['PIT', 'Pittsburgh Penguins'], ['SEA', 'Seattle Kraken'], ['SJS', 'San Jose Sharks'],
  ['STL', 'St. Louis Blues'], ['TBL', 'Tampa Bay Lightning'], ['TOR', 'Toronto Maple Leafs'],
  ['UTA', 'Utah Mammoth'], ['VAN', 'Vancouver Canucks'], ['VGK', 'Vegas Golden Knights'],
  ['WPG', 'Winnipeg Jets'], ['WSH', 'Washington Capitals'],
];

const extraStats = [
  ['evenStrengthGoals', 'EVG', 'Even-strength goals'], ['powerPlayGoals', 'PPG', 'Power-play goals'],
  ['shortHandedGoals', 'SHG', 'Short-handed goals'], ['gameWinningGoals', 'GWG', 'Game-winning goals'],
  ['primaryAssists', 'A1', 'Primary assists'], ['secondaryAssists', 'A2', 'Secondary assists'],
  ['takeaways', 'TK', 'Takeaways'], ['giveaways', 'GV', 'Giveaways'],
  ['penaltiesDrawn', 'PD', 'Penalties drawn'], ['penaltiesTaken', 'PT', 'Penalties taken'],
];

function useChartWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(360);
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(entries => {
      const next = entries[0]?.contentRect.width;
      if (next > 0) setWidth(Math.max(230, Math.round(next)));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function GameLog({ data, opponent, onOpponentChange }) {
  const [pageIndex, setPageIndex] = useState(0);
  const [allStats, setAllStats] = useState(false);
  const filterId = useId();
  const teamName = opponentTeams.find(([code]) => code === opponent)?.[1];
  const matchingGames = opponent ? data.games.filter(game => canonicalNhlTeam(game.opponent) === opponent) : data.games;
  const page = gamePage(matchingGames, pageIndex);
  const summaryGames = opponent ? matchingGames : page.rows;
  const points = summaryGames.map(row => metricValue(row, 'fantasyPoints'));
  const total = points.every(Number.isFinite) ? points.reduce((sum, value) => sum + value, 0) : null;
  return <>
    <div className={styles.opponentFilter}>
      <label htmlFor={filterId}>Opponent</label>
      <select id={filterId} value={opponent} onChange={event => { setPageIndex(0); onOpponentChange(event.target.value); }}>
        <option value="">All NHL teams</option>
        {opponentTeams.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
      </select>
    </div>
    <div className={styles.controls}>
      <p>{page.page === 0 ? 'Latest games played' : 'Earlier games played'}</p>
      <label className={styles.check}><input type="checkbox" checked={allStats} onChange={event => setAllStats(event.target.checked)} />All scoring stats</label>
    </div>
    {!matchingGames.length ? <p className={styles.message} role="status">No completed appearances against the {teamName} this season.</p> : <>
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Scrollable game statistics">
      <table className={styles.gameTable}>
        <caption className={styles.srOnly}>Completed appearances{opponent ? ` against the ${teamName}` : ''}, newest first. Fantasy points use {data.scoring.label.toLowerCase()}.</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Opponent</th><th scope="col"><abbr title="Goals">G</abbr></th><th scope="col"><abbr title="Assists">A</abbr></th>
          <th scope="col"><abbr title="Shots on goal">SOG</abbr></th><th scope="col"><abbr title="Hits">HIT</abbr></th><th scope="col"><abbr title="Blocked shots">BLK</abbr></th>
          {allStats && extraStats.map(([key, label, title]) => <th scope="col" key={key}><abbr title={title}>{label}</abbr></th>)}
          <th scope="col"><abbr title="Fantasy points">FP</abbr></th></tr></thead>
        <tbody>{page.rows.map(game => <tr key={game.gameId}>
          <th scope="row"><time dateTime={game.date}>{formatGameDate(game.date)}</time></th><td>{opponentLabel(game)}</td>
          <td>{game.goals}</td><td>{game.assists}</td><td>{game.scoringStats.shotsOnGoal}</td><td>{game.scoringStats.hits}</td><td>{game.scoringStats.blockedShots}</td>
          {allStats && extraStats.map(([key]) => <td key={key}>{game.scoringStats[key]}</td>)}
          <td>{number(metricValue(game, 'fantasyPoints'))}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className={styles.summary} aria-live="polite"><span>{opponent ? `Season vs ${teamName} · ${matchingGames.length} appearance${matchingGames.length === 1 ? '' : 's'}` : `This page · ${page.rows.length} appearance${page.rows.length === 1 ? '' : 's'}`}</span><strong>{number(total)} FP <span>· {number(average(points))} FP/GP</span></strong></div>
    <p className={styles.note}>FP includes all scoring categories. Absences are not zero-point appearances. Scroll the table sideways to see every column.</p>
    <nav className={styles.pager} aria-label="Game log pages">
      <button type="button" disabled={page.page === 0} onClick={() => setPageIndex(page.page - 1)}>‹ Newer</button>
      <span aria-live="polite">{page.page * 10 + 1}–{Math.min(page.page * 10 + 10, page.total)} of {page.total}</span>
      <button type="button" disabled={page.page === page.lastPage} onClick={() => setPageIndex(page.page + 1)}>Older ›</button>
    </nav>
    </>}
  </>;
}

function TrendChart({ model, metric }) {
  const [ref, width] = useChartWidth();
  const titleId = useId(), descriptionId = useId();
  const height = 204, left = 35, right = 12, top = 15, bottom = 35;
  const span = model.domain.max - model.domain.min;
  const y = value => top + (model.domain.max - value) / span * (height - top - bottom);
  const x = index => left + (width - left - right) * (index + 0.5) / model.rows.length;
  const barWidth = Math.max(1, (width - left - right) / model.rows.length * 0.58);
  const ticks = [...new Set([model.domain.min, 0, model.domain.max])];
  const path = model.rows.map((row, index) => row.rollingAverage === null ? ''
    : `${index === 0 || model.rows[index - 1].rollingAverage === null ? 'M' : 'L'}${x(index)} ${y(row.rollingAverage)}`).join(' ');
  const labels = [...new Set([0, Math.floor((model.rows.length - 1) / 2), model.rows.length - 1])];
  return <div ref={ref} className={styles.chartWrap}>
    <svg className={styles.chart} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${titleId} ${descriptionId}`}>
      <title id={titleId}>{metric.label} per appearance and trailing five-game average</title>
      <desc id={descriptionId}>Bars show each completed appearance. The solid line averages five actual appearances, including games before the selected window. The dashed line is the season average. {model.rows.length} games shown. Exact values are available in the game details selector below.</desc>
      {ticks.map(value => <g key={value}><line className={value === 0 ? styles.zeroLine : styles.gridLine} x1={left} x2={width - right} y1={y(value)} y2={y(value)} /><text x={left - 7} y={y(value) + 4} textAnchor="end">{value}</text></g>)}
      {model.seasonAverage !== null && <line className={styles.baseline} x1={left} x2={width - right} y1={y(model.seasonAverage)} y2={y(model.seasonAverage)} />}
      {model.rows.map((row, index) => row.value === null ? null : <rect key={row.game.gameId} className={styles.gameBar} data-negative={row.value < 0}
        x={x(index) - barWidth / 2} y={Math.min(y(0), y(row.value))} width={barWidth} height={Math.max(1, Math.abs(y(row.value) - y(0)))}>
        <title>{formatGameDate(row.game.date)} {opponentLabel(row.game)}: {number(row.value)} {metric.shortLabel}</title>
      </rect>)}
      <path className={styles.averageLine} d={path} />
      {model.rows.map((row, index) => row.rollingAverage === null ? null : <circle key={row.game.gameId} className={styles.averagePoint} cx={x(index)} cy={y(row.rollingAverage)} r={2.5} />)}
      {labels.map(index => <text key={index} x={x(index)} y={height - 13} textAnchor={index === 0 ? 'start' : index === model.rows.length - 1 ? 'end' : 'middle'}>{formatGameDate(model.rows[index].game.date)}</text>)}
    </svg>
    <div className={styles.legend}><span><i className={styles.barKey} />Per game</span><span><i className={styles.averageKey} />5-game average</span><span><i className={styles.baselineKey} />Season average</span></div>
  </div>;
}

function ComparisonChart({ model, window }) {
  const [ref, width] = useChartWidth();
  const titleId = useId();
  const left = 5, right = 8, span = model.domain.max - model.domain.min;
  const x = value => left + (value - model.domain.min) / span * (width - left - right);
  const comparable = model.previousAverage !== null;
  return <div ref={ref} className={styles.chartWrap}>
    <svg className={styles.comparisonChart} viewBox={`0 0 ${width} 174`} role="img" aria-labelledby={titleId}>
      <title id={titleId}>Recent {model.rows.length} appearances: {number(model.currentAverage)} FP per game. {comparable ? `Previous ${model.previous.length}: ${number(model.previousAverage)} FP per game.` : 'Not enough earlier games for an equal-window comparison.'}</title>
      <line className={styles.zeroLine} x1={x(0)} x2={x(0)} y1={28} y2={143} />
      {[{ label: `Recent ${model.rows.length}`, value: model.currentAverage, y: 37, current: true },
        { label: `Previous ${model.rows.length}`, value: model.previousAverage, y: 105, current: false }].map(row => <g key={row.label}>
        <text x={left} y={row.y - 11}>{row.label}</text><text x={width - right} y={row.y - 11} textAnchor="end">{row.value === null ? 'Unavailable' : `${number(row.value)} FP/GP`}</text>
        {row.value !== null && <rect className={row.current ? styles.currentComparison : styles.previousComparison} x={Math.min(x(0), x(row.value))} y={row.y} width={Math.max(1, Math.abs(x(row.value) - x(0)))} height={23} rx={3} />}
      </g>)}
      <text x={left} y={166}>{model.domain.min}</text><text x={width - right} y={166} textAnchor="end">{model.domain.max} FP/game</text>
    </svg>
    {!comparable && <p className={styles.notice}>{window === 'season' ? 'Choose a game window to compare recent and previous appearances.'
      : `An equal comparison needs ${model.rows.length * 2} completed appearances; ${model.availableGames} are available.`}</p>}
    {comparable && <p className={styles.note}>Recent: {formatGameDate(model.rows[0].game.date)}–{formatGameDate(model.rows.at(-1).game.date)}. Previous: {formatGameDate(model.previous[0].date)}–{formatGameDate(model.previous.at(-1).date)}.</p>}
  </div>;
}

function Trends({ data }) {
  const [window, setWindow] = useState(10);
  const [advancedWindow, setAdvancedWindow] = useState(20);
  const [advancedMetric, setAdvancedMetric] = useState('both');
  const [kind, setKind] = useState('form');
  const [stat, setStat] = useState('shotsOnGoal');
  const [selectedGameId, setSelectedGameId] = useState(null);
  const id = useId();
  const advanced = kind === 'advanced';
  const ranges = advanced ? ADVANCED_WINDOWS : INSIGHT_WINDOWS;
  const metric = INSIGHT_METRICS.find(item => item.key === (kind === 'stats' ? stat : 'fantasyPoints'));
  const model = trendModel(data.games, window, metric.key);
  const selected = model.rows.find(row => row.game.gameId === selectedGameId) || model.rows.at(-1);
  const difference = model.difference === null ? '—' : `${model.difference > 0 ? '+' : ''}${number(model.difference)}`;
  return <>
    <div className={styles.range} role="group" aria-label="Games to display" data-advanced={advanced}>
      {ranges.map(value => {
        const label = value === 'season' ? 'Season' : value;
        const advancedLabel = value === 'season' ? 'Full season' : `Last ${value} games`;
        return <button type="button" key={value} aria-pressed={(advanced ? advancedWindow : window) === value}
          aria-label={advanced ? advancedLabel : undefined} onClick={() => advanced ? setAdvancedWindow(value) : setWindow(value)}>
          {advanced && value !== 'season' ? `Last ${value}` : label}
        </button>;
      })}
    </div>
    <div className={advanced ? styles.advancedControls : undefined}>
      <div>
        <label className={styles.selectLabel} htmlFor={`${id}-view`}>Trend view</label>
        <select id={`${id}-view`} className={styles.select} value={kind} onChange={event => setKind(event.target.value)}>
          <option value="form">FP form · games + rolling average</option><option value="stats">Stat trends</option><option value="compare">Recent vs previous</option><option value="advanced">Advanced · 5-on-5</option>
        </select>
      </div>
      {advanced && <div>
        <label className={styles.selectLabel} htmlFor={`${id}-metric`}>Advanced metric</label>
        <select id={`${id}-metric`} className={styles.select} value={advancedMetric} onChange={event => setAdvancedMetric(event.target.value)}>
          <option value="both">Both</option><option value="corsi">Corsi · CF%</option><option value="pdo">Avg. PDO</option>
        </select>
      </div>}
    </div>
    {advanced ? <PlayerAdvancedTrends data={data} window={advancedWindow} metric={advancedMetric} /> : <>
    {kind === 'stats' && <div className={styles.statControl}><label htmlFor={`${id}-stat`}>Statistic</label><select id={`${id}-stat`} value={stat} onChange={event => setStat(event.target.value)}>
      {INSIGHT_METRICS.filter(item => item.key !== 'fantasyPoints').map(item => <option value={item.key} key={item.key}>{item.label}</option>)}
    </select></div>}
    <p className={styles.windowLabel} aria-live="polite">{window === 'season' ? 'Season to date' : `Last ${window}`} · {model.rows.length} completed appearances{model.limitedWindow ? ' available' : ''}</p>
    <div className={styles.metrics} aria-live="polite">
      <div><span>{metric.shortLabel} per game</span><strong>{number(model.currentAverage)}</strong></div>
      <div><span>{kind === 'compare' ? 'Change vs previous window' : 'Season average'}</span><strong>{kind === 'compare' ? difference : number(model.seasonAverage)}</strong>
        {kind === 'compare' && model.percentageChange !== null && <small>{model.percentageChange > 0 ? '+' : ''}{number(model.percentageChange, 1)}% FP/GP</small>}
        {kind === 'compare' && model.difference !== null && <small>FP per game</small>}
      </div>
    </div>
    {kind === 'compare' ? <ComparisonChart model={model} window={window} /> : <>
      <TrendChart model={model} metric={metric} />
      <label className={styles.selectLabel} htmlFor={`${id}-game`}>Game details</label>
      <select id={`${id}-game`} className={styles.select} value={selected.game.gameId} onChange={event => setSelectedGameId(event.target.value)}>
        {[...model.rows].reverse().map(row => <option key={row.game.gameId} value={row.game.gameId}>{formatGameDate(row.game.date)} {opponentLabel(row.game)}</option>)}
      </select>
      <p className={styles.gameDetail} aria-live="polite"><strong>{number(selected.value)} {metric.shortLabel}</strong> · 5-game average {number(selected.rollingAverage)}{selected.rollingAverage === null ? ' (five appearances needed)' : ` ${metric.shortLabel}/GP`}</p>
    </>}
    <p className={styles.note}>{kind === 'compare' ? 'Equal numbers of actual appearances. A percentage is shown only when the previous average is positive.'
      : 'Games are equally spaced by appearance. The five-game average includes earlier games outside this window. Absences are not zero-point games.'}</p>
    </>}
  </>;
}

function PlayerInsightsView({ data, isPending = false, error = null, onRetry, playerName = 'Player', onBack }) {
  const [tab, setTab] = useState('games');
  const [opponent, setOpponent] = useState('');
  const id = useId();
  const tabRefs = useRef([]);
  const complete = data?.coverage?.status === 'complete';
  let content;
  if (isPending) content = <p className={styles.message} role="status">Loading game-by-game statistics…</p>;
  else if (error) content = <div className={styles.message}><p role="alert">Game-by-game statistics could not be loaded.</p>{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>;
  else if (!complete) content = <div className={styles.message}><p role="status">{data?.coverage?.message || 'Complete game-by-game statistics are not available yet.'}</p><p>Trends will appear when all completed appearances are available.</p>{onRetry && <button type="button" onClick={onRetry}>Check again</button>}</div>;
  else if (!data.games.length) content = <p className={styles.message}>No completed appearances are recorded for this season.</p>;
  else content = tab === 'games' ? <GameLog data={data} opponent={opponent} onOpponentChange={setOpponent} /> : <Trends data={data} />;
  const season = formatSeason(data?.season, 'Season to date');
  return <section className={styles.panel} aria-label={`${playerName} game log and trends`}>
    <header className={styles.header}><div><h3>{playerName}</h3><p>{season}{data?.scoring?.label ? ` · ${data.scoring.label}` : ''}</p></div>
      {onBack && <button type="button" onClick={onBack} aria-label="Back to player card"><ArrowLeft size={16} aria-hidden="true" /><span>Card</span></button>}
    </header>
    <div className={styles.tabs} role="tablist" aria-label="Player analysis">
      {['games', 'trends'].map((key, index) => <button type="button" key={key} id={`${id}-${key}-tab`} role="tab" ref={node => { tabRefs.current[index] = node; }}
        aria-selected={tab === key} aria-controls={`${id}-body`} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index;
          setTab(next === 0 ? 'games' : 'trends'); tabRefs.current[next]?.focus();
        }}>{key === 'games' ? 'Games' : 'Trends'}</button>)}
    </div>
    <div id={`${id}-body`} className={styles.body} role="tabpanel" aria-labelledby={`${id}-${tab}-tab`} tabIndex={0}>{content}</div>
    {data?.sourceUpdatedAtMs != null && <footer className={styles.footer}>Stats updated {dateTimeFormatter('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(data.sourceUpdatedAtMs)} · {data.timeZone}</footer>}
  </section>;
}

export function PlayerInsightsPanel(props) {
  const { data } = props;
  const playerContext = [data?.scoring?.context, data?.leagueId, data?.playerId, data?.season].join(':');
  return <PlayerInsightsView key={playerContext} {...props} />;
}
