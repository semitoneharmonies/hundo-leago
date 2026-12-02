import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import { DailyScoreboard } from './HundoDailyRoomScreens.jsx';
import { DailyHelp } from './DailyHelp.jsx';
import { DailyScoringGuide } from './DailyScoringGuide.jsx';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

function manager(id, name, spent, hockeyPoints, capBonusPoints, capBonusPercent) {
  return { id, name, spent, hockeyPoints, capBonusPoints, capBonusPercent, points: hockeyPoints + capBonusPoints,
    statsStatus: 'collected', roster: [{ id: id + '-player', name: name + ' Skater', team: 'VAN', position: 'F',
      price: spent, points: hockeyPoints, statsStatus: 'collected' }] };
}
const full = manager('full', 'Full cap', 100, 40, 0, 0);
const value = manager('value', 'Value team', 60, 38, 3.8, 10);

describe('Daily cap bonus presentation', () => {
  it('ranks by server total with separate bonus and total columns without changing player FP or salary', () => {
    const room = { phase: 'finished', capBonusRatePercent: 0.25, members: [full, value], winners: [{ id: value.id, name: value.name, points: 41.8 }] };
    render(<MemoryRouter><DailyScoreboard room={room} viewer={{ id: 'value' }}/></MemoryRouter>);
    const standings = screen.getByRole('table', { name: 'Manager rankings' });
    const first = standings.querySelector('tbody > tr');
    expect(first).toHaveTextContent('Value team');
    expect(first).toHaveTextContent('$60');
    expect(within(first).getByText('41.80')).toBeVisible();
    expect(within(first).getByText('+10%')).toBeVisible();
    expect(within(first).getByText('+3.80')).toBeVisible();
    expect(first.lastElementChild).toHaveTextContent(/^41\.80$/);
    const winner = screen.getByRole('status');
    expect(within(winner).getByText('Room winner')).toBeVisible();
    expect(within(winner).getByText('Value team')).toBeVisible();
    expect(winner).toHaveTextContent('41.80 FP');
    const roster = screen.getByRole('table', { name: 'Your roster slots' });
    expect(within(roster).getByRole('row', { name: /F1 Value team Skater/ })).toHaveTextContent('38.00');
    expect(roster.querySelectorAll('tfoot tr')).toHaveLength(1);
    expect(roster.querySelector('tfoot')).toHaveTextContent('Team total$60+10%41.80 FP');
    expect(within(roster).queryByRole('columnheader', { name: 'Cap bonus' })).not.toBeInTheDocument();
    fireEvent.click(within(first).getByRole('button', { name: 'Value team (you)' }));
    const expanded = standings.querySelector('.hds-roster-rows');
    expect(within(expanded).getByRole('row', { name: /F1 Stats collected Value team Skater/ })).toHaveTextContent('38.00');
    expect(standings.querySelectorAll('table')).toHaveLength(0);
    expect(standings.querySelectorAll('thead')).toHaveLength(1);
    expect(standings.querySelector('tfoot')).toBeNull();
  });

  it.each([undefined, 0])('keeps legacy scores and roster footers unchanged for rate %s', capBonusRatePercent => {
    const room = { phase: 'locked', capBonusRatePercent, members: [full], winners: [] };
    render(<MemoryRouter><DailyScoreboard room={room} viewer={{ id: 'full' }}/></MemoryRouter>);
    expect(screen.queryByLabelText(/Score breakdown for/)).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Cap bonus' })).toBeVisible();
    expect(screen.queryByText('+0%')).not.toBeInTheDocument();
    const roster = screen.getByRole('table', { name: 'Your roster slots' });
    expect(roster.querySelectorAll('tfoot tr')).toHaveLength(1);
    expect(within(roster).getByRole('row', { name: 'Team total $100 40.00 FP' })).toBeVisible();
  });

  it('updates provisional hockey and bonus components together without inventing a winner', () => {
    const room = { phase: 'locked', capBonusRatePercent: 0.25, members: [value], winners: [] };
    const view = render(<MemoryRouter><DailyScoreboard room={room} viewer={{ id: 'value' }}/></MemoryRouter>);
    const next = { ...value, hockeyPoints: 39, capBonusPoints: 3.9, points: 42.9 };
    view.rerender(<MemoryRouter><DailyScoreboard room={{ ...room, members: [next] }} viewer={{ id: 'value' }}/></MemoryRouter>);
    const first = screen.getByRole('table', { name: 'Manager rankings' }).querySelector('tbody > tr');
    expect(within(first).getByText('+3.90')).toBeVisible();
    expect(first.lastElementChild).toHaveTextContent(/^42\.90$/);
    expect(screen.queryByText('Room winner')).not.toBeInTheDocument();
  });

  it('explains per-dollar savings, the team-level example and protection for existing rooms in both guides', () => {
    render(<><DailyHelp/><DailyScoringGuide/></>);
    fireEvent.click(screen.getByRole('button', { name: 'What is Hundo Daily?' }));
    const help = screen.getByRole('dialog', { name: 'What is Hundo Daily?' });
    expect(help).toHaveTextContent('0% to 0.5% per $1 unspent, with 0.25% as the default');
    expect(help).toHaveTextContent('spend $60 and save $40 for a 10% boost');
    expect(help).toHaveTextContent('Rapid (10 minutes maximum with 60-second player auctions)');
    expect(help).toHaveTextContent('Once active player auctions finish, a room can close early when every manager either has a full roster or cannot afford the current minimum.');
    expect(help).toHaveTextContent('Existing rooms keep the scoring rules they were created with');
    fireEvent.click(screen.getByRole('button', { name: 'Scoring breakdown' }));
    const guide = screen.getByRole('dialog', { name: 'Scoring breakdown' });
    expect(guide).toHaveTextContent('0.25%');
    expect(guide).toHaveTextContent('30 hockey FP + 3 bonus FP = 33 total FP');
    expect(guide).toHaveTextContent('Individual player FP stays unchanged');
    expect(guide).toHaveTextContent('Existing rooms retain their original scoring rules');
  });
});
