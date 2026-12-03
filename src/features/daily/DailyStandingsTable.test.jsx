import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DailyStandingsTable } from './DailyStandingsTable.jsx';
import { SCORING_CATEGORIES } from '../../shared/scoringCategories.js';

const scoringStats = Object.fromEntries(SCORING_CATEGORIES.map(({ key }) => [key, 0]));
const player = { id: 'p', name: 'Zero Skater', position: 'F', team: 'VAN', price: 60, points: 0, statsStatus: 'collected', scoringStats };
const value = { id: 'value', name: 'Value team', spent: 60, points: 41.8, hockeyPoints: 38, capBonusPoints: 3.8, capBonusPercent: 10, statsStatus: 'collected', scoringStats, roster: [player] };
const full = { ...value, id: 'full', name: 'Full cap', spent: 100, points: 40, capBonusPoints: 0, capBonusPercent: 0, roster: [{ ...player, id: 'd', name: 'Defence Skater', position: 'D' }] };
const room = { phase: 'finished', capBonusRatePercent: 0.25, members: [full, value], winners: [{ id: 'value' }] };

describe('Daily contiguous standings', () => {
  it('expands each roster into the same columns and keeps only one header and no duplicated totals', () => {
    render(<DailyStandingsTable room={room} viewer={{ id: 'value' }}/>);
    const table = screen.getByRole('table', { name: 'Manager rankings' });
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.slice(-5).map(cell => cell.textContent)).toEqual(['PT', 'FP', 'Salary', 'Cap bonus', 'Total FP']);
    const managerRows = table.querySelectorAll('.hds-manager-row');
    expect(managerRows[0]).toHaveTextContent('Value team (you)');
    expect(managerRows[0].querySelector('.hds-base-fp')).toHaveTextContent(/^38\.00$/);
    expect(managerRows[0].lastElementChild.textContent).toBe('41.80');
    expect(managerRows[0]).toHaveAttribute('data-accent', 'true');
    const toggle = screen.getByRole('button', { name: 'Value team (you)' });
    const roster = document.getElementById(toggle.getAttribute('aria-controls'));
    expect(roster).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(roster).toBeVisible();
    expect(within(roster).getAllByRole('row')).toHaveLength(7);
    for (const row of within(roster).getAllByRole('row')) expect(row.querySelectorAll(':scope > :not(.hds-mobile-stat-strip)')).toHaveLength(headers.length);
    const playerRow = within(roster).getByRole('row', { name: /F1 Stats collected Zero Skater/ });
    expect(playerRow.querySelector('[data-label="Salary"]')).toHaveTextContent('$60');
    expect(playerRow.querySelector('[data-label="Total FP"]')).toHaveTextContent('0.00');
    expect(playerRow.querySelector('[data-label="Cap bonus"]')).toBeNull();
    expect(playerRow.querySelector('.hds-player-cap-spacer')).toBeEmptyDOMElement();
    const mobileStats = playerRow.querySelector('.hds-mobile-stats-scroll');
    expect(mobileStats).toHaveAttribute('tabindex', '0');
    expect([...mobileStats.querySelectorAll('dt')].map(cell => cell.textContent)).toEqual(['Slot', ...SCORING_CATEGORIES.map(category => category.abbreviation)]);
    expect([...mobileStats.querySelectorAll('dd')].map(cell => cell.textContent)).toEqual(['F1', ...SCORING_CATEGORIES.map(() => '0')]);
    const managerStats = managerRows[0].querySelector('.hds-mobile-stats');
    expect([...managerStats.querySelectorAll('dt')].map(cell => cell.textContent)).toEqual(['Rank', ...SCORING_CATEGORIES.map(category => category.abbreviation), 'FP']);
    expect(managerStats.querySelector(':scope > div:last-child > dd')).toHaveTextContent('38.00');
    expect(within(roster).getAllByText('Empty slot')).toHaveLength(6);
    expect(table.querySelectorAll('table')).toHaveLength(0);
    expect(table.querySelectorAll('thead')).toHaveLength(1);
    expect(table.querySelector('tfoot')).toBeNull();
    expect(screen.queryByText(/Roster for|Team total/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Full cap' }));
    expect(table.querySelectorAll('.hds-roster-rows:not([hidden])')).toHaveLength(2);
    expect(within(table).getByRole('row', { name: /D1 Stats collected Defence Skater/ })).toBeVisible();
    fireEvent.click(toggle);
    expect(roster).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Full cap' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('supports compact historical rooms with aligned expandable roster rows and tied ranks', () => {
    render(<DailyStandingsTable room={{ ...room, members: [value, { ...full, points: 41.8 }], winners: [{ id: 'value' }, { id: 'full' }] }} detailed={false} ariaLabel="Past room standings"/>);
    const table = screen.getByRole('table', { name: 'Past room standings' });
    expect(table).toHaveClass('hds-standings-compact');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(7);
    expect([...table.querySelectorAll('.hds-manager-row')].map(row => row.firstElementChild.textContent)).toEqual(['1', '1']);
    fireEvent.click(screen.getByRole('button', { name: 'Value team' }));
    expect(within(table).getByRole('row', { name: /Zero Skater/ }).querySelectorAll(':scope > :not(.hds-mobile-stat-strip)')).toHaveLength(7);
    expect(screen.queryByRole('columnheader', { name: 'EVG' })).not.toBeInTheDocument();
  });

  it('preserves legacy totals without inventing bonus, category or collection evidence', () => {
    const legacy = { id: 'legacy', name: 'Legacy manager', spent: 12, points: 7.5, roster: [{ ...player, statsStatus: undefined, scoringStats: undefined }] };
    render(<DailyStandingsTable room={{ phase: 'finished', members: [legacy] }}/>);
    const table = screen.getByRole('table');
    const row = table.querySelector('.hds-manager-row');
    expect(row.lastElementChild.textContent).toBe('7.50');
    expect(row.querySelector('.hds-cap-bonus').textContent).toBe('—');
    expect(row.querySelector('.hds-base-fp').textContent).toBe('—');
    expect(row.querySelector('.hds-salary-bonus')).toBeNull();
    expect(within(row).getByRole('img', { name: 'Stats unavailable' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Legacy manager' }));
    expect(within(table).queryByRole('img', { name: 'Stats collected' })).not.toBeInTheDocument();
    expect(within(table).getAllByRole('img', { name: 'Stats unavailable' })).toHaveLength(2);
  });
});
