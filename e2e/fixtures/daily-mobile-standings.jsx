// Match the application cascade without a session, network API or writable store.
import '../../src/index.css';
import '../../src/App.css';
import '../../src/styles/theme-a.css';
import '../../src/features/daily/HundoDailyRoomScreens.css';
import '../../src/features/daily/DailyRecentWinners.css';
import { createRoot } from 'react-dom/client';
import { DailyStandingsTable } from '../../src/features/daily/DailyStandingsTable.jsx';
import { DailyWinnerBanner } from '../../src/features/daily/DailyWinnerBanner.jsx';
import { SCORING_CATEGORIES } from '../../src/shared/scoringCategories.js';

const stats = Object.fromEntries(SCORING_CATEGORIES.map(({ key }, index) => [key, [12, 23, 0, 3, 45, 67, 123, 99, 100, 12, 345, 67, 89][index]]));
const longManager = 'The Extremely Long Harbour Lights Hockey Department';
const longPlayer = 'Aleksander Maximilian van Nieuwendyk-Smythe';
const roster = [longPlayer, 'Negative Point Skater', 'Zero Point Skater', 'Jules Rivers', 'Noel Frost', 'Kai Stone', 'Rory Hale'].map((name, index) => ({
  id: 'synthetic-player-' + index, name, team: index % 2 ? 'SEA' : 'VAN', opponent: index % 2 ? 'VAN' : 'SEA',
  position: index === 3 || index === 4 ? 'D' : 'F', price: [35, 15, 10, 5, 5, 3, 2][index],
  points: [1234.56, -123.45, 0, 12.34, 4.5, 20.01, 19.99][index], statsStatus: 'collected', scoringStats: stats,
  gamesCollected: 1, gamesExpected: 1, injury: { status: 'healthy' }, seasonStatistics: { gamesPlayed: 24, goals: 12, assists: 23, fantasyPointsHundredths: 123456 },
}));
const hockeyPoints = Math.round(roster.reduce((total, player) => total + player.points, 0) * 100) / 100;
const bonus = Math.round(hockeyPoints * .0625 * 100) / 100;
const points = Math.round((hockeyPoints + bonus) * 100) / 100;
const leader = { id: 'leader', name: longManager, spent: 75, points, hockeyPoints, capBonusPoints: bonus, capBonusPercent: 6.25,
  statsStatus: 'collected', scoringStats: stats, gamesCollected: 1, gamesExpected: 1, roster };
const tied = { ...leader, id: 'tied', name: 'Tied Harbour Manager', roster: roster.map(player => ({ ...player, id: 'tied-' + player.id })) };
const empty = { ...leader, id: 'empty', name: 'Empty Roster Manager', spent: 0, points: 0, hockeyPoints: 0, capBonusPoints: 0, capBonusPercent: 25,
  statsStatus: 'pending', scoringStats: null, gamesCollected: 0, roster: [] };
const negative = { ...leader, id: 'negative', name: 'Negative Total Manager', spent: 15, points: -123.45, hockeyPoints: -123.45,
  capBonusPoints: 0, capBonusPercent: 21.25, roster: [roster[1]] };
const legacy = { id: 'legacy', name: 'Legacy Unknown Manager', spent: null, points: null,
  roster: [{ id: 'legacy-player', name: 'Unknown Player', team: 'VAN', position: 'F', price: null, points: null }] };
const room = { id: 'synthetic-standings', name: 'Synthetic standings', phase: 'locked', date: '2026-12-02', capBonusRatePercent: .25,
  firstGameAt: '2026-12-01T02:00:00Z', members: [negative, leader, legacy, empty, tied], winners: [],
  games: [{ id: 'synthetic-game', awayTeam: 'SEA', homeTeam: 'VAN', startsAtMs: Date.parse('2026-12-01T02:00:00Z') }] };
const history = { ...room, id: 'synthetic-history', phase: 'finished', winners: [{ id: leader.id }, { id: tied.id }] };
const noBonus = { ...room, id: 'synthetic-no-bonus', capBonusRatePercent: 0, members: [{ ...leader, capBonusPoints: 0, capBonusPercent: 0, points: hockeyPoints }] };
const rooms = { room, history, noBonus };
const before = JSON.stringify(rooms);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); }
  return value;
}
freeze(rooms);
window.dailyMobileStandingsFixture = { longManager, longPlayer, total: points.toFixed(2), bonus: '+' + bonus.toFixed(2),
  expectedNames: [longManager + ' (you)', tied.name, empty.name, negative.name, legacy.name],
  sourceUnchanged: () => JSON.stringify(rooms) === before };

createRoot(document.getElementById('root')).render(<main className="hds-skin" style={{ maxWidth: 1440, margin: '0 auto', padding: 12, boxSizing: 'border-box' }}>
  <h1 style={{ fontSize: '1.1rem', margin: '0 0 12px' }}>Synthetic Daily standings</h1>
  <section aria-label="Recent winner examples" className="hd-recent-winners">
    <DailyWinnerBanner roomName="Late Night Classic" winners={[{ id: 'single', name: 'Harbour Lights', points: 41.8, comment: 'Put it on your résumé.' }]}/>
    <DailyWinnerBanner roomName="Pacific Showdown" winners={[
      { id: 'tie-one', name: 'Harbour Lights', points: 55.55, comment: 'Put it on your résumé.' },
      { id: 'tie-two', name: 'Bench Warmers', points: 55.55, comment: 'Don’t spend it all at once.' },
    ]}/>
  </section>
  <section aria-label="Long winner examples" className="hd-recent-winners">
    <DailyWinnerBanner roomName="The Extremely Long PacificCoastChampionshipClassicInvitational · Practice" winners={[
      { id: 'long-one', name: longManager, points: -1234.56, comment: 'A very long saved winner comment must remain readable and belong to its winner on the smallest phone.' },
      { id: 'long-two', name: 'Another Equally Long Harbour Lights Hockey Department', points: -1234.56, comment: 'Both tied winners and their own comments remain visible.' },
      { id: 'long-three', name: 'UnbrokenChampionshipWinningManagerName', points: -1234.56, comment: 'A third tied winner keeps their own comment too.' },
    ]}/>
    <DailyWinnerBanner roomName="Legacy Classic" winners={[{ id: 'legacy-winner', name: 'No Comment Manager', points: 0 }]}/>
  </section>
  <section aria-label="Current standings example" style={{ marginBottom: 24 }}>
    <h2 style={{ fontSize: '1rem' }}>Current standings</h2>
    <DailyStandingsTable room={room} viewer={{ id: leader.id }} ariaLabel="Current synthetic standings"/>
  </section>
  <section aria-label="Historical standings example" style={{ marginBottom: 24 }}>
    <h2 style={{ fontSize: '1rem' }}>Compact history</h2>
    <DailyStandingsTable room={history} viewer={{ id: leader.id }} detailed={false} ariaLabel="Historical synthetic standings"/>
  </section>
  <section aria-label="No cap bonus example">
    <h2 style={{ fontSize: '1rem' }}>No cap bonus</h2>
    <DailyStandingsTable room={noBonus} viewer={{ id: leader.id }} ariaLabel="No bonus synthetic standings"/>
  </section>
</main>);
