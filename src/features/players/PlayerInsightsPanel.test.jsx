import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createPlayerInsightsFixture } from '../../test/playerInsightsPanelFixture.js';
import { PlayerInsightsPanel } from './PlayerInsightsPanel.jsx';

function setup(data = createPlayerInsightsFixture(), props = {}) {
  return { user: userEvent.setup(), ...render(<PlayerInsightsPanel data={data} playerName="Test Skater" {...props} />) };
}

async function showSnapshot(user) {
  await user.click(screen.getByRole('tab', { name: 'Trends' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'advanced');
}

function expectSnapshot(container, values) {
  for (const [stat, value] of Object.entries(values)) {
    const field = container.querySelector(`[data-stat="${stat}"]`);
    expect(field).toBeVisible();
    expect(field.textContent).toBe(String(value));
  }
}

describe('shared player insights panel', () => {
  it('formats the NHL season key without changing the returned insight data', () => {
    const data = createPlayerInsightsFixture(), before = structuredClone(data);
    setup(data);
    expect(screen.getByText(/^2026-27/)).toBeVisible();
    expect(data).toEqual(before);
  });

  it('uses the last 20 by default and updates every stat for inclusive full, historical and single-game selections', async () => {
    const data = createPlayerInsightsFixture({ count: 37 });
    const before = structuredClone(data);
    const { user, container } = setup(data);
    await showSnapshot(user);
    const first = screen.getByRole('slider', { name: 'First game' });
    const last = screen.getByRole('slider', { name: 'Last game' });
    for (const handle of [first, last]) {
      expect(handle).toHaveAttribute('min', '1');
      expect(handle).toHaveAttribute('max', '37');
      expect(handle).toHaveAttribute('step', '1');
    }
    expect(first.value).toBe('18');
    expect(last.value).toBe('37');
    expect(container).toHaveTextContent('Games 18–37');
    expect(screen.queryByRole('button', { name: 'Last 20 games' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Inspect games' })).not.toBeInTheDocument();
    expectSnapshot(container, { gp: 20, goals: 20, assists: 10, points: 30, fp: '37.60', fpg: '1.88', corsi: '50.31%', pdo: '102.60' });

    fireEvent.change(first, { target: { value: '37' } });
    expect(container).toHaveTextContent('Game 37');
    expectSnapshot(container, { gp: 1, goals: 0, assists: 0, points: 0, fp: '1.25', fpg: '1.25', corsi: '52.78%', pdo: '—' });

    fireEvent.change(first, { target: { value: '1' } });
    expectSnapshot(container, { gp: 37, goals: 36, assists: 18, points: 54, fp: '66.60', fpg: '1.80', corsi: '50.96%', pdo: '102.66' });
    fireEvent.change(last, { target: { value: '15' } });
    fireEvent.change(first, { target: { value: '5' } });
    expect(container).toHaveTextContent('Games 5–15');
    expectSnapshot(container, { gp: 11, goals: 12, assists: 5, points: 17, fp: '18.80', fpg: '1.71', corsi: '51.25%', pdo: '101.89' });

    fireEvent.change(last, { target: { value: '5' } });
    expectSnapshot(container, { gp: 1, goals: 1, assists: 0, points: 1, fp: '0.00', fpg: '0.00', corsi: '48.00%', pdo: '97.00' });
    fireEvent.change(last, { target: { value: '6' } });
    fireEvent.change(first, { target: { value: '6' } });
    expectSnapshot(container, { gp: 1, goals: 2, assists: 1, points: 3, fp: '-0.45', fpg: '-0.45', corsi: '44.19%', pdo: '97.00' });
    expect(data).toEqual(before);
  });

  it('keeps advanced ranges independent from FP and supports either metric separately', async () => {
    const { user, container } = setup();
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.click(screen.getByRole('button', { name: '15', exact: true }));
    const view = screen.getByRole('combobox', { name: 'Trend view' });
    await user.selectOptions(view, 'advanced');
    expect(screen.queryByRole('button', { name: '15', exact: true })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider', { name: 'Last game' }), { target: { value: '6' } });
    const metric = screen.getByRole('combobox', { name: 'Advanced metric' });
    expect(metric).toHaveValue('both');
    await user.selectOptions(metric, 'pdo');
    expect(metric).toHaveFocus();
    expectSnapshot(container, { gp: 1, pdo: '97.00' });
    expect(container.querySelector('[data-stat="corsi"]')).not.toBeInTheDocument();
    await user.selectOptions(metric, 'corsi');
    expectSnapshot(container, { gp: 1, corsi: '44.19%' });
    expect(container.querySelector('[data-stat="pdo"]')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    await user.selectOptions(view, 'form');
    expect(screen.getByRole('button', { name: '15', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('5-game average')).toBeVisible();
  });

  it('uses only this regular season even if fewer than 20 appearances are available', async () => {
    const data = createPlayerInsightsFixture({ count: 7 });
    data.games[0].gameId = '2026030001';
    data.games[1].gameId = '2025020001';
    const { user, container } = setup(data);
    await showSnapshot(user);
    expect(screen.getByRole('slider', { name: 'First game' }).value).toBe('1');
    const last = screen.getByRole('slider', { name: 'Last game' });
    expect(last.value).toBe('5');
    expect(last).toHaveAttribute('max', '5');
    expectSnapshot(container, { gp: 5, goals: 4, assists: 2, points: 6, fp: '9.40', fpg: '1.88', corsi: '48.95%', pdo: '103.50' });
  });

  it('shows actual zeroes in a one-game season without an invalid slider or division by zero', async () => {
    const data = createPlayerInsightsFixture({ count: 1 });
    Object.assign(data.games[0].advancedStats, { corsiFor: 0, corsiAgainst: 8, corsiPercentage: 0,
      onIceShootingPercentage: 0, onIceSavePercentage: 0, pdo: 0 });
    const { user, container } = setup(data);
    await showSnapshot(user);
    for (const handle of screen.queryAllByRole('slider')) expect(handle).toBeDisabled();
    expectSnapshot(container, { gp: 1, fp: '-0.45', fpg: '-0.45', corsi: '0.00%', pdo: '0.00' });
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('retains the six scoring stats and range controls even without advanced reports', async () => {
    const data = createPlayerInsightsFixture({ count: 5 });
    delete data.advancedCoverage;
    data.games.forEach(game => { delete game.advancedStats; });
    const { user, rerender, container } = setup(data);
    await showSnapshot(user);
    expect(screen.getByText(/not available yet/i)).toBeVisible();
    expectSnapshot(container, { gp: 5, goals: 4, assists: 2, points: 6, fp: '9.40', fpg: '1.88' });
    fireEvent.change(screen.getByRole('slider', { name: 'Last game' }), { target: { value: '3' } });
    expectSnapshot(container, { gp: 3, goals: 3, assists: 1, points: 4, fp: '6.30', fpg: '2.10' });
    rerender(<PlayerInsightsPanel data={{ ...data, advancedCoverage: { status: 'unavailable', message: 'Advanced reports are being checked.' } }} />);
    expect(screen.getByText('Advanced reports are being checked.')).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'form');
    expect(screen.getByRole('img', { name: /Fantasy points per appearance/ })).toBeVisible();
    expect(screen.getByText('5-game average')).toBeVisible();
  });

  it('distinguishes complete reports with undefined metrics and labels their own oldest update time', async () => {
    const data = createPlayerInsightsFixture({ count: 20 });
    const oldestCapture = Date.parse('2026-10-01T12:00:00Z');
    data.games.forEach(game => { game.advancedStats = { corsiFor: 0, corsiAgainst: 0, corsiPercentage: null,
      onIceShootingPercentage: null, onIceSavePercentage: null, pdo: null, sourceUpdatedAtMs: oldestCapture }; });
    data.advancedCoverage = { ...data.advancedCoverage, sourceUpdatedAtMs: oldestCapture };
    const { user, container } = setup(data);
    await showSnapshot(user);
    expectSnapshot(container, { gp: 20, corsi: '—', pdo: '—' });
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    const updated = screen.getByText(/5-on-5 data updated/);
    expect(updated).toHaveTextContent('America/Vancouver');
    expect(updated.querySelector('time')).toHaveAttribute('datetime', '2026-10-01T12:00:00.000Z');
    expect(screen.getByText(/^Stats updated/)).toBeVisible();
  });

  it('offers all 32 named NHL opponents, including teams with no appearances', () => {
    setup();
    const select = screen.getByRole('combobox', { name: 'Opponent', exact: true });
    expect(select).toHaveValue('');
    const options = within(select).getAllByRole('option');
    expect(options).toHaveLength(33);
    expect(options[0]).toHaveTextContent('All NHL teams');
    expect(new Set(options.map(option => option.value)).size).toBe(33);
    expect(options.slice(1).map(option => option.value)).toEqual([
      'ANA', 'BOS', 'BUF', 'CAR', 'CBJ', 'CGY', 'CHI', 'COL', 'DAL', 'DET', 'EDM', 'FLA', 'LAK', 'MIN', 'MTL', 'NJD',
      'NSH', 'NYI', 'NYR', 'OTT', 'PHI', 'PIT', 'SEA', 'SJS', 'STL', 'TBL', 'TOR', 'UTA', 'VAN', 'VGK', 'WPG', 'WSH',
    ]);
    expect(within(select).getByRole('option', { name: 'Utah Mammoth (UTA)' })).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: 'Anaheim Ducks (ANA)' })).toBeInTheDocument();
  });

  it('filters the whole season before paging and totals all appearances against the selected team', async () => {
    const data = createPlayerInsightsFixture({ count: 40 });
    data.games.forEach((game, index) => {
      // All twelve matching appearances are older than the unfiltered first page.
      game.opponent = index >= 18 && index < 30 ? 'EDM' : 'SEA';
      game.fantasyPointsHundredths = index === 18 ? -100 : 200;
    });
    const { user } = setup(data);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), 'EDM');
    expect(screen.getByText('1–10 of 12')).toBeVisible();
    const table = screen.getByRole('table');
    expect(table).not.toHaveTextContent('SEA');
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('Season vs Edmonton Oilers · 12 appearances')).toBeVisible();
    expect(screen.getByText('21.00 FP')).toBeVisible();
    expect(screen.getByText('· 1.75 FP/GP')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Older ›' }));
    expect(screen.getByText('11–12 of 12')).toBeVisible();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('21.00 FP')).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), 'SEA');
    expect(screen.getByText('1–10 of 28')).toBeVisible();
    expect(screen.getByRole('button', { name: '‹ Newer' })).toBeDisabled();
  });

  it('shows unmatched opponents clearly, resets paging and keeps Trends on the full season', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Older ›' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), 'ANA');
    expect(screen.getByRole('status')).toHaveTextContent('No completed appearances against the Anaheim Ducks this season.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Game log pages' })).not.toBeInTheDocument();
    expect(screen.queryByText(/1–0/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.click(screen.getByRole('button', { name: 'Season', exact: true }));
    expect(screen.getByText('Season to date · 25 completed appearances')).toBeVisible();
    expect(screen.getByRole('img', { name: /Fantasy points per appearance/ })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Opponent', exact: true })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Games' }));
    expect(screen.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue('ANA');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), '');
    expect(screen.getByText('1–10 of 25')).toBeVisible();
    expect(screen.getByText('This page · 10 appearances')).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('matches the canonical NHL code when a provider alias is present', async () => {
    const data = createPlayerInsightsFixture({ count: 1 });
    data.games[0].opponent = 'LA';
    const { user } = setup(data);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), 'LAK');
    expect(screen.getByText('Season vs Los Angeles Kings · 1 appearance')).toBeVisible();
    expect(screen.getByRole('table')).toBeVisible();
  });

  it('preserves a filter for refreshed player data and resets it for a different player', async () => {
    const first = createPlayerInsightsFixture();
    const second = createPlayerInsightsFixture({ playerId: 'another-player', count: 3 });
    const { user, rerender } = setup(first);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent', exact: true }), 'EDM');
    rerender(<PlayerInsightsPanel data={{ ...first, sourceUpdatedAtMs: first.sourceUpdatedAtMs + 1000 }} />);
    expect(screen.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue('EDM');
    rerender(<PlayerInsightsPanel data={second} />);
    expect(screen.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue('');
    expect(screen.getByText('1–3 of 3')).toBeVisible();
    rerender(<PlayerInsightsPanel data={first} />);
    expect(screen.getByRole('combobox', { name: 'Opponent', exact: true })).toHaveValue('');
  });

  it('shows ten completed appearances, authoritative FP, older pages and all stat categories', async () => {
    const { user } = setup();
    expect(screen.getByRole('table')).toHaveTextContent('0.00');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('1–10 of 25')).toBeVisible();
    expect(screen.getAllByText('-0.45')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Older ›' }));
    expect(screen.getByText('11–20 of 25')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Older ›' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Older ›' }));
    expect(screen.getByText('21–25 of 25')).toBeVisible();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Older ›' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'All scoring stats' }));
    expect(screen.getByRole('columnheader', { name: 'EVG' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'PT' })).toBeVisible();
    expect(screen.queryByRole('tab', { name: 'Injuries' })).not.toBeInTheDocument();
  });

  it('supports keyboard tabs, retained control focus, all periods and selectable stat trends', async () => {
    const { user } = setup();
    screen.getByRole('tab', { name: 'Games' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Trends' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Trends' })).toHaveFocus();
    expect(screen.getByRole('img', { name: /Fantasy points per appearance/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: '50', exact: true }));
    expect(screen.getByText('Last 50 · 25 completed appearances available')).toBeVisible();
    expect(screen.getByRole('button', { name: '50', exact: true })).toHaveFocus();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'stats');
    expect(screen.getByRole('combobox', { name: 'Trend view' })).toHaveFocus();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Statistic' }), 'blockedShots');
    expect(screen.getByRole('img', { name: /Blocked shots per appearance/ })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Statistic' })).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Game details' })).toBeVisible();
  });

  it('distinguishes unavailable equal-window comparisons and handles negative FP charts', async () => {
    const { user, container } = setup();
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    const negativeBars = container.querySelectorAll('rect[data-negative="true"]');
    expect(negativeBars.length).toBeGreaterThan(0);
    expect([...negativeBars].every(bar => Number(bar.getAttribute('height')) > 0)).toBe(true);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'compare');
    expect(screen.getByRole('img', { name: /Recent 10 appearances.*Previous 10/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: '15', exact: true }));
    expect(screen.getByText('An equal comparison needs 30 completed appearances; 25 are available.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Season', exact: true }));
    expect(screen.getByText('Choose a game window to compare recent and previous appearances.')).toBeVisible();
  });

  it('keeps missing coverage, loading, failure and verified empty seasons distinct', async () => {
    const retry = vi.fn(), back = vi.fn(), data = createPlayerInsightsFixture();
    const { rerender, user } = setup(data, { isPending: true, onRetry: retry, onBack: back });
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    rerender(<PlayerInsightsPanel error={new Error('Network failure')} onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    const unavailable = { ...data, games: [], coverage: { status: 'unavailable', message: 'Some completed games are still being checked.' } };
    rerender(<PlayerInsightsPanel data={unavailable} onRetry={retry} onBack={back} />);
    expect(screen.getByRole('status')).toHaveTextContent('Some completed games are still being checked.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to player card' }));
    expect(back).toHaveBeenCalledOnce();
    rerender(<PlayerInsightsPanel data={createPlayerInsightsFixture({ count: 0 })} />);
    expect(screen.getByText('No completed appearances are recorded for this season.')).toBeVisible();
    expect(screen.queryByText(/not available yet/)).not.toBeInTheDocument();
  });
});
