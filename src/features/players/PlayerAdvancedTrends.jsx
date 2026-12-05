import { useEffect, useId, useRef, useState } from 'react';
import { formatGameDate, formatInsightNumber as number, opponentLabel } from './playerInsightsModel.js';
import { advancedLineSegments, advancedReferenceOffset, advancedTrendModel } from './playerAdvancedTrendsModel.js';
import styles from './PlayerAdvancedTrends.module.css';

const metrics = {
  corsi: { title: 'Corsi · CF%', reference: 50, suffix: '%' },
  pdo: { title: 'PDO', reference: 100, suffix: '' },
};

function referenceLabel(value, metric) {
  const offset = advancedReferenceOffset(value, metric);
  const reference = metric === 'corsi' ? '50%' : '100';
  if (offset === null) return 'No value reported';
  if (offset === 0) return `At the ${reference} reference`;
  return `${number(Math.abs(offset))} pts ${offset > 0 ? 'above' : 'below'} ${reference}`;
}

function SelectedValues({ selected, metric }) {
  return <div className={styles.exactValues} aria-live="polite">
    {(metric === 'both' || metric === 'corsi') && <section data-series="corsi" aria-label="Selected game Corsi">
      <span className={styles.valueLabel}><i />Corsi <small>Shot attempts</small></span>
      <strong>{selected.corsi === null ? 'Not available' : `${number(selected.corsi)}%`}</strong>
      <span className={styles.valueContext}>{referenceLabel(selected.corsi, 'corsi')}</span>
    </section>}
    {(metric === 'both' || metric === 'pdo') && <section data-series="pdo" aria-label="Selected game PDO">
      <span className={styles.valueLabel}><i />PDO <small>Shooting + saves</small></span>
      <strong>{selected.pdo === null ? 'Not available' : number(selected.pdo)}</strong>
      <span className={styles.valueContext}>{referenceLabel(selected.pdo, 'pdo')}</span>
    </section>}
  </div>;
}

function AdvancedChart({ model, metric, selected, onSelectGame, gameControlId }) {
  const titleId = useId(), descriptionId = useId();
  const ref = useRef(null);
  const [width, setWidth] = useState(360);
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(entries => {
      const measured = entries[0]?.contentRect.width;
      if (measured > 0) setWidth(Math.max(230, Math.round(measured)));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const combined = metric === 'both';
  const series = combined ? ['corsi', 'pdo'] : [metric];
  const title = combined ? 'Corsi and PDO' : metrics[metric].title;
  const height = combined ? 216 : 178, left = 34, right = 12, top = combined ? 29 : 16, bottom = 31;
  const x = index => left + (width - left - right) * (index + 0.5) / model.rows.length;
  const comparisonY = value => top + (model.domains.comparison.max - value) / (model.domains.comparison.max - model.domains.comparison.min) * (height - top - bottom);
  const selectedIndex = model.rows.findIndex(row => row.game.gameId === selected.game.gameId);
  const selectAtPointer = event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const pointerX = (event.clientX - bounds.left) / bounds.width * width;
    const index = Math.max(0, Math.min(model.rows.length - 1, Math.floor((pointerX - left) / (width - left - right) * model.rows.length)));
    onSelectGame(model.rows[index].game.gameId);
  };
  const dateIndices = [...new Set([0, Math.floor((model.rows.length - 1) / 2), model.rows.length - 1])];
  const hasValues = series.some(key => (key === 'corsi' ? model.corsiValues : model.pdoValues) > 0);
  return <section ref={ref} className={styles.chartSection} data-metric={metric} aria-label={`${title} graph`}>
    <div className={styles.chartHeading}><h4>{title}</h4><span>{series.map(key => `${key === 'corsi' ? 'CF%' : 'PDO'} ${key === 'corsi' ? model.corsiValues : model.pdoValues}/${model.rows.length}`).join(' · ')} values</span></div>
    <label className={styles.gameLabel} htmlFor={gameControlId}>Inspect a game</label>
    <select className={styles.gameSelect} id={gameControlId} aria-label="Advanced game details" value={selected.game.gameId} onChange={event => onSelectGame(event.target.value)}>
      {[...model.rows].reverse().map(row => <option key={row.game.gameId} value={row.game.gameId}>{formatGameDate(row.game.date)} {opponentLabel(row.game)}</option>)}
    </select>
    <SelectedValues selected={selected} metric={metric} />
    {combined && <div className={styles.chartIntro}><p>Percentage points above / below reference.</p><span>Reference line: <strong>Corsi 50% · PDO 100</strong></span></div>}
    <svg className={`${styles.chart} ${combined ? styles.combinedChart : ''}`} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${titleId} ${descriptionId}`}
      onPointerDown={selectAtPointer} onPointerMove={event => { if (event.pointerType === 'mouse') selectAtPointer(event); }}>
      <title id={titleId}>{title} per game · player on-ice, 5-on-5</title>
      <desc id={descriptionId}>{model.rows.length} completed appearances. {combined ? 'Blue solid Corsi and amber dashed PDO share one scale: percentage points from their own reference, Corsi minus 50% and PDO minus 100. Zero aligns both references; higher does not mean better for both metrics.' : `Dashed reference at ${metrics[metric].reference}${metrics[metric].suffix}.`} Missing values leave independent gaps. Move over or tap the chart to inspect a game, or use the game selector above for keyboard access.</desc>
      {combined && <g className={styles.comparisonScale}>
        <rect className={styles.plotBackground} x={left} y={top} width={width - left - right} height={height - top - bottom} rx="5" />
        <text className={styles.zoneLabel} x={left} y={15}>Above reference</text>
        {[model.domains.comparison.max, 0, model.domains.comparison.min].map(value => <g key={value}>
          <line className={value === 0 ? styles.sharedReference : styles.grid} data-reference={value === 0 ? 'shared' : undefined}
            x1={left} x2={width - right} y1={comparisonY(value)} y2={comparisonY(value)} />
          <text x={left - 7} y={comparisonY(value) + 4} textAnchor="end">{value > 0 ? `+${value}` : value}</text>
        </g>)}
        <text className={styles.zoneLabel} x={width - right} y={height - bottom - 8} textAnchor="end">Below reference</text>
      </g>}
      <line className={styles.selectionLine} x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={height - bottom} />
      {series.map(key => {
        const info = metrics[key], domain = model.domains[key];
        const y = value => combined ? comparisonY(advancedReferenceOffset(value, key)) : top + (domain.max - value) / (domain.max - domain.min) * (height - top - bottom);
        const ticks = [...new Set([domain.min, info.reference, domain.max])];
        const segments = advancedLineSegments(model.rows.map(row => row[key]));
        return <g key={key} data-series={key} data-scale={combined ? 'reference-offset' : 'actual'} className={styles.series}>
          {!combined && ticks.map(value => <g key={value}>
            <line className={value === info.reference ? styles.reference : styles.grid} data-reference={value === info.reference ? value : undefined}
              x1={left} x2={width - right} y1={y(value)} y2={y(value)} />
            <text className={styles.tick} x={left - 7} y={y(value) + 4} textAnchor="end">{value}{key === 'corsi' ? '%' : ''}</text>
          </g>)}
          {segments.map(segment => <path key={segment[0].index} className={styles.line} data-segment="true"
            d={segment.map((point, index) => `${index ? 'L' : 'M'}${x(point.index)} ${y(point.value)}`).join(' ')} />)}
          {model.rows.map((row, index) => row[key] === null ? null : <circle key={row.game.gameId} className={styles.point}
            data-game-id={row.game.gameId} data-selected={row.game.gameId === selected.game.gameId} data-value={row[key]} cx={x(index)} cy={y(row[key])}
            r={row.game.gameId === selected.game.gameId ? 5 : model.rows.length > 25 ? 2 : 3}>
            <title>{formatGameDate(row.game.date)} {opponentLabel(row.game)}: {number(row[key])}{info.suffix} {key === 'corsi' ? 'CF' : 'PDO'}</title>
          </circle>)}
        </g>;
      })}
      {dateIndices.map(index => <text key={index} x={x(index)} y={height - 11}
        textAnchor={index === 0 ? 'start' : index === model.rows.length - 1 ? 'end' : 'middle'}>{formatGameDate(model.rows[index].game.date)}</text>)}
    </svg>
    <p className={styles.chartNote}>{!hasValues ? 'No metric values available in these appearances.' : combined
      ? 'Move over or tap the graph to see the actual values above.'
      : `Per-game values · reference ${metrics[metric].reference}${metrics[metric].suffix} · tap a game to inspect`}</p>
  </section>;
}

export function PlayerAdvancedTrends({ data, window }) {
  const [metric, setMetric] = useState('both');
  const [selectedGameId, setSelectedGameId] = useState(null);
  const id = useId();
  const coverage = data.advancedCoverage;
  const model = advancedTrendModel(data.games, window);
  const selected = model.rows.find(row => row.game.gameId === selectedGameId) || model.rows.at(-1);
  const unavailable = !coverage || coverage.status === 'unavailable';
  return <div className={styles.advanced}>
    <p className={styles.explanation}>Player on-ice, 5-on-5 · Only while this player is on the ice.</p>
    <div className={styles.metricControl}><label htmlFor={`${id}-metric`}>Advanced metric</label>
      <select id={`${id}-metric`} value={metric} onChange={event => setMetric(event.target.value)}>
        <option value="both">Both</option><option value="corsi">Corsi · CF%</option><option value="pdo">PDO</option>
      </select>
    </div>
    {unavailable ? <p className={styles.notice} role="status">{coverage?.message || 'Player-specific 5-on-5 Corsi and PDO are not available yet.'}</p>
      : !model.rows.length ? <p className={styles.notice} role="status">No completed appearances are available for these graphs.</p> : <>
        <p className={styles.coverage} aria-live="polite">{window === 'season' ? 'Season to date' : `Last ${window}`} · {model.rows.length} appearances{model.limitedWindow ? ' available' : ''} · Reports {model.reportedGames}/{model.rows.length}</p>
        {coverage.status === 'partial' && <p className={styles.notice}>{coverage.message || 'Some 5-on-5 reports are unavailable. Missing values leave gaps.'}</p>}
        <AdvancedChart model={model} metric={metric} selected={selected} onSelectGame={setSelectedGameId} gameControlId={`${id}-game`} />
        <p className={styles.note}>Higher PDO does not necessarily mean better play. Gaps mark unavailable values.</p>
        <details className={styles.help}><summary>How to read this graph</summary>
          <p>Corsi is the share of shot attempts for this player’s side while they are on the ice. At 50%, attempts are evenly split.</p>
          <p>PDO adds on-ice shooting% and save%. Its reference is 100; it describes shooting and saving results, not a player rating.</p>
          <p>With Both selected, the lines show percentage points from those references. For example, Corsi 60% and PDO 110 both plot at +10. Compare how each line moves over time.</p>
          {selected.game.advancedStats != null && <p>Selected game: {selected.game.advancedStats.corsiFor} attempts for · {selected.game.advancedStats.corsiAgainst} against. On-ice shooting {Number.isFinite(selected.game.advancedStats.onIceShootingPercentage) ? `${number(selected.game.advancedStats.onIceShootingPercentage)}%` : '—'} · save {Number.isFinite(selected.game.advancedStats.onIceSavePercentage) ? `${number(selected.game.advancedStats.onIceSavePercentage)}%` : '—'}.</p>}
        </details>
      </>}
    {coverage?.sourceUpdatedAtMs != null && <p className={styles.updated}>5-on-5 data updated <time dateTime={new Date(coverage.sourceUpdatedAtMs).toISOString()}>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(coverage.sourceUpdatedAtMs)}</time> · {data.timeZone}</p>}
  </div>;
}
