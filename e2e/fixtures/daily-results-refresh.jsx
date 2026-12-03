// Match production: shared styles precede route/component styles.
import '../../src/App.css';
import '../../src/styles/theme-a.css';
// AppShell loads these before the lazy Daily route, including mobile wordmark rules.
import '../../src/components/HundoBrand.css';
import '../../src/components/MobileNavigation.css';
import '../../src/components/DesktopSidebar.css';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { NavigationMotionProvider } from '../../src/components/NavigationMotionProvider.jsx';
import { SessionContext } from '../../src/features/session/sessionContext.js';
import { DailyPage } from '../../src/features/daily/DailyPage.jsx';
import { SCORING_CATEGORIES } from '../../src/shared/scoringCategories.js';

const now = Date.now();
const hour = 3_600_000;
const day = 24 * hour;
const today = new Date(now - 7 * hour).toISOString().slice(0, 10);
const at = offset => new Date(now + offset).toISOString();
// URL-controlled cases keep browser review reproducible without changing app state.
const scenario = new URLSearchParams(window.location.search);
const longExample = scenario.get('long') === '1';
const viewer = { id: 'synthetic-daily-viewer', displayName: longExample ? 'Harbour Lights Hockey Department' : 'Harbour Lights' };
const stats = Object.fromEntries(SCORING_CATEGORIES.map(({ key }, index) => [key, index % 3]));
const playerNames = ['Sol Mercer', 'Reed Carter', 'Jules Rivers', 'Noel Frost', 'Kai Stone', 'Rory Hale', 'Ari North'];

function manager(id, name, { spent = 60, points = 41.8, status = 'collected', team = 'VAN' } = {}) {
  return {
    id, name, spent, points, hockeyPoints: 38, capBonusPoints: 3.8, capBonusPercent: 10,
    statsStatus: status, scoringStats: stats, gamesCollected: status === 'collected' ? 1 : 0, gamesExpected: 1,
    roster: playerNames.map((playerName, index) => ({
      id: `${id}-player-${index}`, name: playerName, team, position: index === 3 || index === 4 ? 'D' : 'F',
      price: [20, 10, 10, 5, 5, 5, 5][index], points: [10, 8, 6, 5, 4, 3, 2][index],
      statsStatus: status, scoringStats: stats,
    })),
  };
}

const winner = manager(viewer.id, viewer.displayName);
const runnerUp = manager('runner-up', 'Bench Warmers', { spent: 70, points: 36 });
const third = manager('third', 'Ice Breakers', { spent: 82, points: 29 });
const finishedRoom = {
  id: 'finished-room', name: longExample ? 'Sunday School’s Competitive Fantasy Hockey Winners Club' : 'Championship Ice', date: today, mode: 'regular', phase: 'finished',
  commissionerId: viewer.id, commissionerName: viewer.displayName, memberCount: 3, capacity: 8,
  joined: true, canClose: false, allowSpectatorChat: false, capBonusRatePercent: 0.25,
  finishedAt: at(-hour),
  auctionStartsAt: at(-5 * hour), auctionEndsAt: at(-4 * hour), firstGameAt: at(-3 * hour),
  games: [{ id: 'completed-game', awayTeam: 'VAN', homeTeam: 'CGY', startsAtMs: now - 3 * hour }],
  members: [runnerUp, winner, third], winners: [{ id: winner.id, name: winner.name, points: winner.points,
    comment: longExample ? 'Don’t spend all your winnings on hookers and blow. Or do, Hundo doesn’t care.' : 'Put it on your résumé.' }],
};
const liveRoom = {
  ...finishedRoom, id: 'live-room', name: 'Late Ice', phase: 'locked', joined: false,
  members: [winner, manager('collecting', 'In Progress', { status: 'partial', points: 24 }),
    manager('pregame', 'Pacific Puck Club', { status: 'pending', team: 'SEA', points: null })],
  winners: [], games: [...finishedRoom.games, { id: 'later-game', awayTeam: 'SEA', homeTeam: 'ANA', startsAtMs: now + hour }],
  live: { status: 'fresh', provisionalGameCount: 1, updatedAtMs: now, lastAttemptAtMs: now },
};
const waitingRoom = {
  ...finishedRoom, id: 'waiting-room', name: 'Tonight’s Auction', phase: 'waiting', joined: false,
  memberCount: 1, members: [runnerUp], winners: [], auctionStartsAt: at(2 * hour), auctionEndsAt: at(3 * hour), firstGameAt: at(4 * hour),
  availablePlayers: [], auctions: [], rules: { minBid: 1, cap: 100 },
};
const archivedWinners = [
  { id: 'archive-first', name: 'North Shore', points: 41.8, comment: 'Congratu-fucking-lations.' },
  { id: 'archive-second', name: 'Evening Crew', points: 41.8, comment: 'Don’t spend all your winnings on hookers and blow. Or do, Hundo doesn’t care.' },
];
// Include stale cached data deliberately: the UI must omit the already expired banner.
const recentRooms = [
  { id: finishedRoom.id, name: finishedRoom.name, mode: 'regular', finishedAt: finishedRoom.finishedAt,
    expiresAt: at(23 * hour), archived: false, winners: finishedRoom.winners },
  { id: 'history-2', name: 'November Classic 02', mode: 'regular', finishedAt: at(-23 * hour),
    expiresAt: at(hour), archived: true, winners: archivedWinners },
  { id: 'history-3', name: 'November Classic 03', mode: 'regular', finishedAt: at(-day),
    expiresAt: at(0), archived: true, winners: finishedRoom.winners },
];
const historyRooms = Array.from({ length: 21 }, (_, index) => ({
  id: `history-${index + 1}`, name: `November Classic ${String(index + 1).padStart(2, '0')}`,
  date: new Date(now - (index + 1) * day - 7 * hour).toISOString().slice(0, 10), phase: 'finished', mode: 'regular',
  winners: index === 1 ? archivedWinners : finishedRoom.winners,
}));
const names = ['Zulu Zamboni', 'Amber Ice', 'Marina Goals', 'Cedar Blades', 'Polar Pucks', 'Birch Bench', 'Silver Skates', 'Delta Draft', 'Violet Rink', 'Ember Edge', 'West Coast', 'Frost Line'];
const leaders = names.map((username, index) => ({
  userId: `leader-${index}`, username, wins: 12 - index, participations: 20 + index * 3,
  winPercentage: Math.round((12 - index) / (20 + index * 3) * 1000) / 10, averageTeamSalary: 58 + index * 3,
}));
const fixture = { requests: [], unexpected: [], rooms: scenario.get('rooms') === 'empty' ? [] : [waitingRoom, liveRoom, finishedRoom] };
const needsSetup = scenario.get('setup') === '1';
fixture.profile = { appearance: needsSetup ? null : { patternTemplate: 'even-two', primaryColour: '#123456', secondaryColour: '#abcdef', tertiaryColour: null } };
fixture.notificationSettings = { preferences: { enabled: false }, configured: !needsSetup };
if (!needsSetup) localStorage.setItem('hundo:observed-install:v1', 'installed');
if (scenario.get('refinements') === '1') {
  const tomorrow = new Date(Date.parse(today + 'T12:00:00Z') + day).toISOString().slice(0, 10);
  const clubs = ['VAN', 'SEA', 'CGY', 'EDM', 'WPG', 'TOR', 'OTT', 'MTL', 'BOS', 'BUF', 'DET', 'FLA', 'TBL', 'CAR', 'CBJ', 'NYR', 'NYI', 'NJD', 'PHI', 'PIT', 'WSH', 'COL', 'DAL', 'MIN', 'NSH', 'STL', 'CHI', 'ANA', 'LAK', 'SJS', 'UTA', 'VGK'];
  const games = Array.from({ length: 16 }, (_, index) => ({ id: `slate-game-${index}`, awayTeam: clubs[index * 2], homeTeam: clubs[index * 2 + 1],
    startsAtMs: now + index * hour, gameState: ['FUT', 'LIVE', 'FINAL', 'OFF'][index % 4], statsCollected: index % 4 === 3 }));
  Object.assign(waitingRoom, { members: [winner, runnerUp, third, manager('fourth', 'Northern Harbour Hockey Club')], memberCount: 4, games });
  Object.assign(liveRoom, { joined: true, games, auctionStartsAt: today + 'T07:30:00Z' });
  Object.assign(finishedRoom, { joined: false });
  const earlier = { ...waitingRoom, id: 'earlier-joined', name: 'Earlier Joined', joined: true, auctionStartsAt: today + 'T06:30:00Z' };
  const nextDay = { ...waitingRoom, id: 'next-day-joined', name: 'Next Day Joined', joined: true, date: tomorrow,
    auctionStartsAt: tomorrow + 'T20:00:00Z', auctionEndsAt: tomorrow + 'T20:30:00Z', firstGameAt: tomorrow + 'T23:00:00Z', auctionFormat: 'rapid' };
  fixture.rooms = [waitingRoom, nextDay, liveRoom, earlier, finishedRoom];
  fixture.slateOptions = [{ date: today, day: 'today', status: 'open', games }, { date: tomorrow, day: 'tomorrow', status: 'open', games }];
}
const httpClient = {
  resourceUrl: value => value,
  async request(path, options = {}) {
    const method = options.method || 'GET';
    fixture.requests.push({ path, method });
    const { pathname, searchParams } = new URL(path, window.location.origin);
    let data;
    if (method === 'POST' && scenario.get('refinements') === '1' && pathname.endsWith('/join')) {
      const room = fixture.rooms.find(item => item.id === pathname.split('/').at(-2));
      if (!room) throw new Error('Synthetic join room not found.');
      room.joined = true;
      return { data: { room: structuredClone(room) }, meta: { serverNowMs: Date.now() } };
    }
    if (method !== 'GET') {
      fixture.unexpected.push(`${method} ${path}`);
      throw new Error('This read-only synthetic preview accepts no writes.');
    }
    if (pathname === '/api/v1/daily/notifications') data = { notifications: [], unreadCount: 0 };
    else if (pathname === '/api/v1/daily/profile') data = { profile: fixture.profile };
    else if (pathname === '/api/v1/daily/notification-settings') data = fixture.notificationSettings;
    else if (pathname === '/api/v1/daily/reminders') data = { reminders: [] };
    else if (pathname === '/api/v1/daily/recent-winners') data = { rooms: scenario.get('winner') === 'single' ? recentRooms.slice(0, 1) : recentRooms };
    else if (pathname === '/api/v1/daily/rooms') {
      const slate = { date: today, day: 'today', status: 'open', auctionStartsAt: at(2 * hour), firstGameAt: at(4 * hour) };
      data = { rooms: fixture.rooms, slate, slateOptions: fixture.slateOptions ?? [slate], practiceSlate: { ...slate, status: 'available' } };
    } else if (pathname === '/api/v1/daily/history') {
      const offset = Number(searchParams.get('offset') || 0), limit = Number(searchParams.get('limit') || 20);
      data = { rooms: historyRooms.slice(offset, offset + limit), totalRooms: historyRooms.length,
        nextOffset: offset + limit < historyRooms.length ? offset + limit : null };
    } else if (pathname.startsWith('/api/v1/daily/history/')) {
      const summary = historyRooms.find(room => room.id === pathname.split('/').at(-1));
      if (summary) data = { room: { ...finishedRoom, ...summary, joined: false,
        ...(summary.id === 'history-2' ? { members: archivedWinners.map(entry => manager(entry.id, entry.name)) } : {}) } };
    } else if (pathname === '/api/v1/daily/leaderboard') {
      const sort = searchParams.get('sort') || 'wins', direction = searchParams.get('direction') || 'desc';
      const sign = direction === 'asc' ? 1 : -1;
      const entries = [...leaders].sort((a, b) => sign * (sort === 'username' ? a.username.localeCompare(b.username) : a[sort] - b[sort])).slice(0, 10);
      data = { entries, totalParticipants: leaders.length, sort, direction };
    } else if (pathname.endsWith('/chat')) data = { messages: [], readOnly: true };
    else if (pathname.startsWith('/api/v1/daily/rooms/')) {
      const room = fixture.rooms.find(item => item.id === pathname.split('/').at(-1));
      if (room) data = { room };
    }
    if (!data) {
      fixture.unexpected.push(`${method} ${path}`);
      throw new Error(`Unexpected synthetic request: ${path}`);
    }
    options.validateData?.(data);
    return { data: structuredClone(data), meta: { serverNowMs: Date.now() } };
  },
};
const session = { status: 'authenticated', user: viewer, httpClient, signOut: async () => {} };
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
window.dailyResultsFixture = fixture;
window.dailyResultsClient = client;
localStorage.setItem(`hundo-daily-sound:${viewer.id}`, 'off');
localStorage.setItem(`hundo-daily-auctioneer:${viewer.id}`, 'off');

if (!window.location.hash) window.location.hash = '/daily';
createRoot(document.getElementById('root')).render(<HashRouter><QueryClientProvider client={client}>
  <SessionContext.Provider value={session}><NavigationMotionProvider><Routes>
    <Route path="/daily" element={<DailyPage/>}/>
    <Route path="/daily/create" element={<DailyPage screen="create"/>}/>
    <Route path="/daily/rooms/:roomId" element={<DailyPage/>}/>
    <Route path="/daily/history" element={<DailyPage screen="history"/>}/>
  </Routes></NavigationMotionProvider></SessionContext.Provider>
</QueryClientProvider></HashRouter>);
