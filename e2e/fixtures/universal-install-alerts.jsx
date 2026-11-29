// Match main.jsx: shared base styles load before lazy route/component styles.
import '../../src/App.css';
import '../../src/styles/theme-a.css';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import TopBar from '../../src/components/TopBar.jsx';
import { NavigationMotionProvider } from '../../src/components/NavigationMotionProvider.jsx';
import { DailyHeader } from '../../src/features/daily/DailyHeader.jsx';
import { DailyNotifications } from '../../src/features/daily/DailyNotifications.jsx';
import { InstallPage } from '../../src/features/install/InstallPage.jsx';
import { PublicTipJarPage } from '../../src/features/tipJar/TipJarPage.jsx';
import { PublicMrBoniPage } from '../../src/features/mrBoni/MrBoniPage.jsx';
import { SessionContext } from '../../src/features/session/sessionContext.js';
import '../../src/components/DesktopSidebar.css';
import '../../src/features/daily/daily.css';

// Synthetic data only. No backend, account, subscription, or league is modified.
const fixture = {
  requests: [],
  preferences: { enabled: true, roomCreated: true, reminder: true, start: true, idle: true, end: true, win: true },
  notifications: [{ id: 'new-room-notice', type: 'daily_room_created', readAtMs: null, createdAtMs: Date.now(),
    messageData: { roomId: 'sample-room', roomName: 'Saturday Ice', auctionStartsAt: new Date(Date.now() + 3600000).toISOString() } }],
};
const httpClient = {
  resourceUrl: value => value,
  async request(path, options = {}) {
    fixture.requests.push({ path, method: options.method || 'GET', body: options.body });
    const pathname = new URL(path, window.location.origin).pathname;
    let data;
    if (pathname.startsWith('/api/v1/games/') && options.method && options.method !== 'GET') {
      throw new Error('This navigation preview does not accept gameplay writes.');
    }
    if (pathname === '/api/v1/leagues') data = { code: 'LEAGUES_FOUND', leagues: [] };
    else if (pathname === '/api/v1/notifications') data = { code: 'NOTIFICATIONS_FOUND', notifications: [], page: { limit: 25, nextCursor: null } };
    else if (pathname === '/api/v1/games/tip-jar/leaderboard') data = { rulesetVersion: 'campaign-v1', entries: [] };
    else if (pathname === '/api/v1/games/mr-boni/leaderboard') data = { rulesetVersion: 'resurface-v1', entries: [] };
    else if (pathname === '/api/v1/admin/analytics') throw Object.assign(new Error('This sample account is not an administrator.'), { status: 403 });
    else if (pathname === '/api/v1/push/settings') data = { available: false, preferences: {
      trade_received: true, trade_accepted: true, trade_closed: true, auction_bid: true, auction_result: true,
      auction_closing: true, roster_illegal: true, roster_lock: true, schedule_changed: true, announcement: true,
      fad_action: true, commissioner_action: true,
    } };
    else if (pathname === '/api/v1/daily/notification-settings') {
      if (options.method === 'POST') fixture.preferences = { ...options.body.preferences };
      data = { preferences: { ...fixture.preferences } };
    } else if (pathname === '/api/v1/daily/notifications/read') {
      fixture.notifications = fixture.notifications.map(item => options.body.all || options.body.ids?.includes(item.id)
        ? { ...item, readAtMs: Date.now() } : item);
      data = { updated: true };
    } else if (pathname === '/api/v1/daily/notifications') data = {
      notifications: fixture.notifications.map(item => ({ ...item })),
      unreadCount: fixture.notifications.filter(item => item.readAtMs === null).length,
    };
    else throw new Error(`Unexpected synthetic request: ${path}`);
    options.validateData?.(data);
    return { data, meta: { serverNowMs: Date.now() } };
  },
};
const session = { status: 'authenticated', user: { id: '00000000-0000-4000-8000-000000000001', displayName: 'Daily Tester' },
  httpClient, signOut: async () => {} };
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
window.installAlertsFixture = fixture;
window.installAlertsQueryClient = client;

export function Placeholder({ room = false }) {
  return <section className="hl-page hl-page--wide"><h1>{room ? 'Saturday Ice' : 'Local preview'}</h1>
    <p>Sample account with no Leago memberships. All notification changes stay in this preview.</p>
    <p><Link to="/leagues">Leago menu</Link>{' · '}<Link to="/daily">Daily menu</Link>{' · '}
      <Link to="/daily/notifications">Daily notifications</Link>{' · '}<Link to="/install">Install page</Link></p>
  </section>;
}

export function Preview() {
  const { pathname } = useLocation();
  const daily = pathname.startsWith('/daily');
  const content = <>
    {daily ? <DailyHeader /> : <TopBar />}
    <Routes>
        <Route path="/install" element={<InstallPage />} />
        <Route path="/games/tip-jar" element={<PublicTipJarPage />} />
        <Route path="/games/mr-boni" element={<PublicMrBoniPage />} />
        <Route path="/daily/notifications" element={<main className="hd-content"><DailyNotifications session={session} /></main>} />
        <Route path="/daily/rooms/:roomId" element={<Placeholder room />} />
        <Route path="*" element={<Placeholder />} />
    </Routes>
  </>;
  return <NavigationMotionProvider><div className={`hl-app-shell${daily ? ' hd-site' : ''}`}>
    {daily ? content : <div className="hl-app-shell__content">{content}</div>}
  </div></NavigationMotionProvider>;
}

if (!window.location.hash) window.location.hash = '/daily';
createRoot(document.getElementById('root')).render(<HashRouter><QueryClientProvider client={client}>
  <SessionContext.Provider value={session}><Preview /></SessionContext.Provider>
</QueryClientProvider></HashRouter>);
