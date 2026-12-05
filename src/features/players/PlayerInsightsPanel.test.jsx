import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createPlayerInsightsFixture } from '../../test/playerInsightsPanelFixture.js';
import { PlayerInsightsPanel } from './PlayerInsightsPanel.jsx';

function setup(data = createPlayerInsightsFixture(), props = {}) {
  return { user: userEvent.setup(), ...render(<PlayerInsightsPanel data={data} playerName="Test Skater" {...props} />) };
}

function advancedFixture() {
  const data = createPlayerInsightsFixture({ count: 6 });
  const values = [[0, 0], [null, null], [60, 110], [50, 100], [40, null], [70, 105]];
  data.games.forEach((game, index) => {
    const [corsi, pdo] = values[index];
    game.advancedStats = index === 1 ? null : { corsiFor: corsi, corsiAgainst: 100 - corsi,
      corsiPercentage: corsi, pdo, onIceShootingPercentage: pdo === null ? null : pdo / 2,
      onIceSavePercentage: pdo === null ? null : pdo / 2, sourceUpdatedAtMs: data.sourceUpdatedAtMs };
  });
  data.advancedCoverage = { scope: 'player-on-ice', strength: '5v5', status: 'partial', expectedGames: 6,
    availableGames: 5, sourceUpdatedAtMs: data.sourceUpdatedAtMs, message: 'One report is unavailable.' };
  return data;
}

describe('shared player insights panel', () => {
  it('overlays Corsi and PDO around one shared reference with actual values and independent missing-value gaps', async () => {
    const { user, container } = setup(advancedFixture());
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'advanced');
    expect(screen.getByRole('combobox', { name: 'Advanced metric' })).toHaveValue('both');
    expect(screen.getByText(/Player on-ice, 5-on-5/)).toBeVisible();
    const combined = screen.getByRole('img', { name: /Corsi and PDO per game/ });
    expect(combined).toBeVisible();
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByText('Corsi 50% · PDO 100')).toBeVisible();
    expect(screen.getByText('Percentage points above / below reference.')).toBeVisible();
    expect(screen.queryByText(/left axis|right axis/)).not.toBeInTheDocument();
    expect(screen.getByText('One report is unavailable.')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Selected game Corsi' })).toHaveTextContent('0.00%');
    expect(screen.getByRole('region', { name: 'Selected game PDO' })).toHaveTextContent('0.00');
    expect(container.querySelector('[data-metric="both"]')).toContainElement(combined);
    const corsi = combined.querySelector('[data-series="corsi"]'), pdo = combined.querySelector('[data-series="pdo"]');
    expect(corsi).toHaveAttribute('data-scale', 'reference-offset');
    expect(pdo).toHaveAttribute('data-scale', 'reference-offset');
    const reference = combined.querySelector('[data-reference="shared"]');
    expect(reference).toBeInTheDocument();
    expect(corsi.querySelector('circle[data-value="50"]')).toHaveAttribute('cy', reference.getAttribute('y1'));
    expect(pdo.querySelector('circle[data-value="100"]')).toHaveAttribute('cy', reference.getAttribute('y1'));
    expect(corsi.querySelector('circle[data-value="60"]').getAttribute('cy')).toBe(pdo.querySelector('circle[data-value="110"]').getAttribute('cy'));
    expect(corsi.querySelectorAll('circle')).toHaveLength(5);
    expect(pdo.querySelectorAll('circle')).toHaveLength(4);
    expect(corsi.querySelectorAll('[data-segment]')).toHaveLength(2);
    expect(pdo.querySelectorAll('[data-segment]')).toHaveLength(3);
    expect(corsi.querySelector('circle[data-value="0"]')).toBeInTheDocument();
    expect(pdo.querySelector('circle[data-value="0"]')).toBeInTheDocument();
    for (const point of pdo.querySelectorAll('circle')) {
      const sameGame = corsi.querySelector(`circle[data-game-id="${point.dataset.gameId}"]`);
      expect(sameGame.getAttribute('cx')).toBe(point.getAttribute('cx'));
    }
    const corsiMaximum = corsi.querySelector('circle[data-value="70"]');
    const pdoNearMaximum = pdo.querySelector('circle[data-value="105"]');
    expect(corsiMaximum.getAttribute('cy')).not.toBe(pdoNearMaximum.getAttribute('cy'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Advanced game details' }), advancedFixture().games[2].gameId);
    expect(screen.getByRole('region', { name: 'Selected game Corsi' })).toHaveTextContent('60.00%');
    expect(screen.getByRole('region', { name: 'Selected game Corsi' })).toHaveTextContent('10.00 pts above 50%');
    expect(screen.getByRole('region', { name: 'Selected game PDO' })).toHaveTextContent('110.00');
    expect(screen.getByRole('region', { name: 'Selected game PDO' })).toHaveTextContent('10.00 pts above 100');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Advanced game details' }), advancedFixture().games[1].gameId);
    expect(screen.getByRole('region', { name: 'Selected game Corsi' })).toHaveTextContent('Not available');
    expect(screen.getByRole('region', { name: 'Selected game PDO' })).toHaveTextContent('Not available');
    expect(screen.queryByText('Season average')).not.toBeInTheDocument();
    expect(screen.queryByText('5-game average')).not.toBeInTheDocument();
  });

  it('applies existing appearance windows to advanced charts and supports either metric separately', async () => {
    const { user, container } = setup(advancedFixture());
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'advanced');
    await user.click(screen.getByRole('button', { name: '5', exact: true }));
    expect(screen.getByText('Last 5 · 5 appearances · Reports 4/5')).toBeVisible();
    expect(container.querySelector('svg [data-series="corsi"]').querySelectorAll('circle')).toHaveLength(4);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Advanced metric' }), 'pdo');
    expect(screen.getByRole('combobox', { name: 'Advanced metric' })).toHaveFocus();
    expect(screen.queryByRole('img', { name: /Corsi · CF% per game/ })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /PDO per game/ })).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Advanced metric' }), 'corsi');
    expect(screen.queryByRole('img', { name: /PDO per game/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '50', exact: true }));
    expect(screen.getByText('Last 50 · 6 appearances available · Reports 5/6')).toBeVisible();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('keeps old or unavailable advanced data isolated from working fantasy-point trends', async () => {
    const data = createPlayerInsightsFixture();
    delete data.advancedCoverage;
    data.games.forEach(game => { delete game.advancedStats; });
    const { user, rerender } = setup(data);
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'advanced');
    expect(screen.getByRole('status')).toHaveTextContent('Player-specific 5-on-5 Corsi and PDO are not available yet.');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    rerender(<PlayerInsightsPanel data={{ ...data, advancedCoverage: { status: 'unavailable', message: 'Advanced reports are being checked.' } }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Advanced reports are being checked.');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'form');
    expect(screen.getByRole('img', { name: /Fantasy points per appearance/ })).toBeVisible();
    expect(screen.getByText('5-game average')).toBeVisible();
  });

  it('distinguishes complete reports with undefined metrics and labels their own oldest update time', async () => {
    const data = advancedFixture();
    const oldestCapture = Date.parse('2026-10-01T12:00:00Z');
    data.games.forEach(game => { game.advancedStats = { corsiFor: 0, corsiAgainst: 0, corsiPercentage: null,
      onIceShootingPercentage: null, onIceSavePercentage: null, pdo: null, sourceUpdatedAtMs: oldestCapture }; });
    data.advancedCoverage = { ...data.advancedCoverage, status: 'complete', availableGames: 6, message: null, sourceUpdatedAtMs: oldestCapture };
    const { user } = setup(data);
    await user.click(screen.getByRole('tab', { name: 'Trends' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Trend view' }), 'advanced');
    expect(screen.getByText('Last 10 · 6 appearances available · Reports 6/6')).toBeVisible();
    expect(screen.getByText('CF% 0/6 · PDO 0/6 values')).toBeVisible();
    expect(screen.getByText('No metric values available in these appearances.')).toBeVisible();
    expect(screen.getByRole('img', { name: /Corsi and PDO per game/ }).querySelectorAll('circle')).toHaveLength(0);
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
