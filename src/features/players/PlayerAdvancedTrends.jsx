import { dateTimeFormatter } from '../../shared/vancouverTime.js';
import { useEffect, useId, useRef, useState } from 'react';
import { formatGameDate, formatInsightNumber as number } from './playerInsightsModel.js';
import { advancedLineSegments, advancedReferenceOffset, advancedTrendModel } from './playerAdvancedTrendsModel.js';
import styles from './PlayerAdvancedTrends.module.css';

const metrics = {
  corsi: { title: 'Corsi · CF%', reference: 50, suffix: '%' },
  pdo: { title: 'Avg. game PDO', reference: 100, suffix: '' },
};

function referenceLabel(value, metric) {
  const offset = advancedReferenceOffset(value, metric);
  const reference = metric === 'corsi' ? '50%' : '100';
  if (offset === null) return 'Too few values';
  if (offset === 0) return `At the ${reference} reference`;
  return `${number(Math.abs(offset))} pts ${offset > 0 ? 'above' : 'below'} ${reference}`;
}

function SelectedValues({ selected, metric }) {
  return <div className={styles.exactValues} aria-live="polite">
    {(metric === 'both' || metric === 'corsi') && <section data-series="corsi" aria-label="Selected Corsi">
      <span className={styles.valueLabel}><i />Corsi <small>{selected.corsiGames}/{selected.count} games</small></span>
      <strong>{selected.corsi === null ? 'Not available' : `${number(selected.corsi)}%`}</strong>
      <span className={styles.valueContext}>{referenceLabel(selected.corsi, 'corsi')}</span>
    </section>}
    {(metric === 'both' || metric === 'pdo') && <section data-series="pdo" aria-label="Selected average game PDO">
      <span className={styles.valueLabel}><i />Avg. game PDO <small>{selected.pdoGames}/{selected.count} games</small></span>
      <strong>{selected.pdo === null ? 'Not available' : number(selected.pdo)}</strong>
      <span className={styles.valueContext}>{referenceLabel(selected.pdo, 'pdo')}</span>
    </section>}
  </div>;
}

function AdvancedChart({ model, metric, rangeLabel }) {
  const [range, setRange] = useState('summary');
  const selected = model.rows.find(row => row.range === range) ?? model.summary;
  const controlId = useId();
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
  const title = combined ? 'Corsi and Avg. game PDO' : metrics[metric].title;
  const single = model.rows.length === 1;
  const canInspect = !single || model.remainingGames > 0;
  const height = single ? 142 : 156, left = 34, right = 12, top = 16, bottom = 28;
  const x = index => left + (width - left - right) * (index + 0.5) / model.rows.length;
  const comparisonY = value => top + (model.domains.comparison.max - value) / (model.domains.comparison.max - model.domains.comparison.min) * (height - top - bottom);
  const selectedIndex = model.rows.indexOf(selected);
  const selectAtPointer = event => {
    if (!canInspect) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const pointerX = (event.clientX - bounds.left) / bounds.width * width;
    const index = Math.max(0, Math.min(model.rows.length - 1, Math.floor((pointerX - left) / (width - left - right) * model.rows.length)));
    setRange(model.rows[index].range);
  };
  const hasValues = series.some(key => model.rows.some(row => row[key] !== null));
  return <section ref={ref} className={styles.chartSection} data-metric={metric} aria-label={`${title} graph`}>
    {canInspect && <div className={styles.inspector}>
      <label className={styles.gameLabel} htmlFor={controlId}>Inspect games</label>
      <select className={styles.gameSelect} id={controlId} value={selected.range ?? 'summary'} onChange={event => setRange(event.target.value)}>
        <option value="summary">{rangeLabel}</option>
        {[...model.rows].reverse().map(row => <option key={row.range} value={row.range}>
          Games {row.range} · {formatGameDate(row.firstDate)} – {formatGameDate(row.lastDate)}
        </option>)}
      </select>
    </div>}
    <SelectedValues selected={selected} metric={metric} />
    <div className={styles.chartIntro}>
      <span>{single ? `Games ${model.rows[0].range}` : '20-game blocks'}</span>
      {combined && <span>Reference · <strong>Corsi 50% · PDO 100</strong></span>}
    </div>
    <svg className={styles.chart} style={{ height }} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${titleId} ${descriptionId}`}
      onPointerDown={selectAtPointer} onPointerMove={event => { if (event.pointerType === 'mouse') selectAtPointer(event); }}>
      <title id={titleId}>{title} in 20-game blocks · player on-ice, 5-on-5</title>
      <desc id={descriptionId}>Each block covers 20 completed appearances. {combined ? 'Blue Corsi and amber average game PDO share one scale in percentage points above or below 50% and 100 respectively.' : `Dashed reference at ${metrics[metric].reference}${metrics[metric].suffix}.`} Missing values leave gaps. {canInspect && 'Choose a block with the selector above or tap the graph.'}</desc>
      {combined && <g className={styles.comparisonScale}>
        <rect className={styles.plotBackground} x={left} y={top} width={width - left - right} height={height - top - bottom} rx="5" />
        {[model.domains.comparison.max, 0, model.domains.comparison.min].map(value => <g key={value}>
          <line className={value === 0 ? styles.sharedReference : styles.grid} data-reference={value === 0 ? 'shared' : undefined}
            x1={left} x2={width - right} y1={comparisonY(value)} y2={comparisonY(value)} />
          <text x={left - 7} y={comparisonY(value) + 4} textAnchor="end">{value > 0 ? `+${value}` : value}</text>
        </g>)}
      </g>}
      {!single && selectedIndex >= 0 && <line className={styles.selectionLine} x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={height - bottom} />}
      {series.map(key => {
        const info = metrics[key], domain = model.domains[key];
        const y = value => combined ? comparisonY(advancedReferenceOffset(value, key)) : top + (domain.max - value) / (domain.max - domain.min) * (height - top - bottom);
        const center = single && combined ? x(0) + (key === 'corsi' ? -1 : 1) * (width - left - right) / 4 : x(0);
        const ticks = [...new Set([domain.min, info.reference, domain.max])];
        const segments = advancedLineSegments(model.rows.map(row => row[key]));
        return <g key={key} data-series={key} data-scale={combined ? 'reference-offset' : 'actual'} className={styles.series}>
          {!combined && ticks.map(value => <g key={value}>
            <line className={value === info.reference ? styles.reference : styles.grid} data-reference={value === info.reference ? value : undefined}
              x1={left} x2={width - right} y1={y(value)} y2={y(value)} />
            <text className={styles.tick} x={left - 7} y={y(value) + 4} textAnchor="end">{value}{key === 'corsi' ? '%' : ''}</text>
          </g>)}
          {single ? <>
            {model.rows[0][key] !== null && <line className={styles.bar} x1={center} x2={center}
              y1={y(info.reference)} y2={y(model.rows[0][key])} />}
            <text className={styles.tick} x={center} y={height - 10} textAnchor="middle">{key === 'corsi' ? 'Corsi' : 'Avg. PDO'}</text>
          </> : segments.map(segment => <path key={segment[0].index} className={styles.line} data-segment="true"
            d={segment.map((point, index) => `${index ? 'L' : 'M'}${x(point.index)} ${y(point.value)}`).join(' ')} />)}
          {model.rows.map((row, index) => row[key] === null ? null : <circle key={row.range} className={styles.point}
            data-block={row.range} data-selected={single || row === selected} data-value={row[key]}
            cx={single ? center : x(index)} cy={y(row[key])} r={single || row === selected ? 5 : 4}>
            <title>Games {row.range} · {info.title} {number(row[key])}{info.suffix}</title>
          </circle>)}
        </g>;
      })}
      {!single && model.rows.map((row, index) => <text key={row.range} x={x(index)} y={height - 11}
        textAnchor="middle">{row.range}</text>)}
    </svg>
    <p className={styles.chartNote}>{!hasValues ? 'Too few reported values to plot these blocks.' : <>
      {combined && 'The scale shows percentage points from the reference. '}
      {canInspect && 'Tap a block to inspect it.'}
    </>}</p>
    <details className={styles.help}><summary>How to read this graph</summary>
      <p>Corsi is the share of all 5-on-5 shot attempts by the player’s team while the player was on the ice. At 50%, attempts are evenly split.</p>
      <p>Each game’s PDO adds on-ice shooting and save percentages. We average the reported game values equally because on-ice shot totals aren’t available. Higher PDO doesn’t necessarily mean better play.</p>
      <p>The counts show how many games contributed to each value. Missing reports stay in their original block. A metric needs at least two usable games to display.</p>
      <p>With Both selected, the scale shows percentage points from each reference. Corsi 60% and average game PDO 110 both plot at +10. The reference line marks 50% and 100.</p>
      {selected.corsi !== null && <p>Selected shot attempts · {selected.corsiFor} for · {selected.corsiAgainst} against</p>}
    </details>
  </section>;
}

export function PlayerAdvancedTrends({ data, window, metric }) {
  const coverage = data.advancedCoverage;
  const model = advancedTrendModel(data, window);
  const rangeLabel = window === 'season' || model.limitedWindow ? `Full season · ${model.summary.count} games` : `Last ${window} games`;
  const unavailable = !coverage || coverage.status === 'unavailable';
  return <div className={styles.advanced}>
    {unavailable ? <p className={styles.notice} role="status">{coverage?.message || 'Player-specific 5-on-5 Corsi and PDO are not available yet.'}</p>
      : !model.rows.length ? <p className={styles.notice} role="status">The graph starts after 20 games. This player has played {model.availableGames} this season.</p> : <>
        <p className={styles.coverage} aria-live="polite">
          {model.limitedWindow && `Only ${model.availableGames} games played this season. `}
          {model.summary.count === 20 && !model.limitedWindow && `${formatGameDate(model.rows[0].firstDate)} – ${formatGameDate(model.rows[0].lastDate)} · `}
          {model.summary.reports}/{model.summary.count} reports
          {model.remainingGames > 0 && ` · ${model.remainingGames === 1 ? 'Game 1' : `Games 1–${model.remainingGames}`} in summary only`}
        </p>
        {coverage.status === 'partial' && model.summary.reports < model.summary.count && <p className={styles.notice}>{coverage.message || 'Some 5-on-5 reports are unavailable. Missing values leave gaps.'}</p>}
        <AdvancedChart key={`${window}-${model.availableGames}`} model={model} metric={metric} rangeLabel={rangeLabel} />
      </>}
    {coverage?.sourceUpdatedAtMs != null && <p className={styles.updated}>5-on-5 data updated <time dateTime={new Date(coverage.sourceUpdatedAtMs).toISOString()}>{dateTimeFormatter('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(coverage.sourceUpdatedAtMs)}</time> · {data.timeZone}</p>}
  </div>;
}
