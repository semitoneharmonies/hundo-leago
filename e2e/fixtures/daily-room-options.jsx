// Production stylesheet order; all room data and writes below are synthetic.
import '../../src/App.css';
import '../../src/styles/theme-a.css';
import '../../src/components/HundoBrand.css';
import '../../src/components/MobileNavigation.css';
import '../../src/components/DesktopSidebar.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { NavigationMotionProvider } from '../../src/components/NavigationMotionProvider.jsx';
import { SessionContext } from '../../src/features/session/sessionContext.js';
import { DailyPage } from '../../src/features/daily/DailyPage.jsx';

const minute = 60_000, hour = 60 * minute, day = 24 * hour;
const today = '2026-11-30';
// Match the app's permanent UTC-7 Pacific display, including older device tz data.
const midnight = Date.parse(today + 'T07:00:00Z');
const noon = midnight + 12 * hour;
const loadedAt = performance.now();
const serverNow = () => noon + Math.floor(performance.now() - loadedAt);
const iso = value => new Date(value).toISOString();
const viewer = { id: 'synthetic-room-host', displayName: 'Harbour Lights' };
const chatDemo = new URLSearchParams(window.location.search).get('chatDemo') === '1';
const matchups = [['VAN', 'SEA'], ['TOR', 'MTL'], ['BOS', 'NYR'], ['EDM', 'CGY'], ['COL', 'DAL'], ['LAK', 'ANA'], ['WPG', 'MIN']];

function optionsFor(lastPuckDrop, duration, interval) {
  const first = (Math.floor(noon / interval) + 1) * interval;
  return Array.from({ length: Math.max(0, Math.floor((lastPuckDrop - duration - first) / interval) + 1) }, (_, index) => iso(first + index * interval));
}
const slateOptions = Array.from({ length: 8 }, (_, offset) => {
  const date = iso(Date.parse(today + 'T12:00:00Z') + offset * day).slice(0, 10);
  const start = midnight + offset * day;
  const games = matchups.map(([awayTeam, homeTeam], index) => ({
    id: `synthetic-${date}-game-${index + 1}`, awayTeam, homeTeam,
    startsAtMs: start + (index === 0 ? 11 : index < 3 ? 16 : 17) * hour,
    gameState: offset === 0 && index === 0 ? 'LIVE' : 'FUT',
  }));
  const auctionStartOptions = optionsFor(games.at(-1).startsAtMs, 30 * minute, 15 * minute);
  const rapidAuctionStartOptions = optionsFor(games.at(-1).startsAtMs, 10 * minute, 5 * minute);
  return { date, day: offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : 'future', status: 'open', games,
    firstGameAt: iso(games[0].startsAtMs), auctionStartsAt: auctionStartOptions[0], auctionStartOptions, rapidAuctionStartOptions };
});

const fixture = { nowMs: noon, today, slateOptions, rooms: [], requests: [], writes: [], unexpected: [],
  chatMessages: {}, chatSequence: 1, audioOscillatorsStarted: 0 };
const startRange = (options, stepMinutes) => options.length
  ? { first: options[0], last: options.at(-1), stepMinutes } : null;
function lobbyData(compactStarts) {
  const { date, firstGameAt, auctionStartsAt } = slateOptions[0];
  return { rooms: fixture.rooms, creationDefaults: { date: today, ordinal: fixture.rooms.length + 1 }, slate: { date, firstGameAt, auctionStartsAt },
    slateOptions: compactStarts ? slateOptions.map(({ auctionStartOptions, rapidAuctionStartOptions, ...slate }) => ({ ...slate,
      auctionStartRange: startRange(auctionStartOptions, 15), rapidAuctionStartRange: startRange(rapidAuctionStartOptions, 5) })) : slateOptions,
    practiceSlate: { date, firstGameAt, status: 'available' } };
}
const createdByKey = new Map();
function unexpected(message) {
  fixture.unexpected.push(message);
  throw new Error(message);
}
function createSyntheticRoom(body, idempotencyKey) {
  if (!idempotencyKey) return unexpected('Synthetic create requires an idempotency key.');
  const signature = JSON.stringify(body);
  if (createdByKey.has(idempotencyKey)) {
    const prior = createdByKey.get(idempotencyKey);
    if (prior.signature !== signature) return unexpected('Synthetic idempotency key reused with different input.');
    return prior.room;
  }
  const allowed = ['name', 'nameIsDefault', 'capacity', 'slateDate', 'auctionStartsAt', 'allowSpectatorChat', 'auctionFormat', 'capBonusRatePercent', 'mode'];
  const slate = slateOptions.find(option => option.date === body?.slateDate);
  const practice = body?.mode === 'practice';
  const format = body?.auctionFormat;
  const rate = body?.capBonusRatePercent;
  if (!body || Object.keys(body).some(key => !allowed.includes(key)) || !slate ||
    typeof body.name !== 'string' || !body.name.trim() || body.name.length > 60 ||
    body.nameIsDefault !== undefined && typeof body.nameIsDefault !== 'boolean' ||
    !Number.isSafeInteger(body.capacity) || body.capacity < 1 || typeof body.allowSpectatorChat !== 'boolean' ||
    !['standard', 'rapid'].includes(format) || practice && format !== 'standard' || body.mode !== undefined && !practice ||
    !Number.isFinite(rate) || rate < 0 || rate > 0.5 || Math.abs(rate * 20 - Math.round(rate * 20)) > 1e-9) {
    return unexpected('Synthetic create input does not match the agreed API contract.');
  }
  const duration = (format === 'rapid' ? 10 : 30) * minute;
  const start = practice ? serverNow() : Date.parse(body.auctionStartsAt);
  const slots = format === 'rapid' ? slate.rapidAuctionStartOptions : slate.auctionStartOptions;
  if (!practice && (!slots.includes(body.auctionStartsAt) || start <= serverNow())) return unexpected('Synthetic create selected an unavailable start.');
  const endsAt = start + duration;
  const games = practice ? slate.games : slate.games.filter(game => game.startsAtMs >= endsAt && game.gameState === 'FUT');
  if (!games.length) return unexpected('Synthetic create has no eligible games.');
  const room = {
    id: `synthetic-created-${fixture.rooms.length + 1}`, name: body.name.trim(), date: slate.date,
    mode: practice ? 'practice' : 'scheduled', phase: practice ? 'auction' : 'waiting', joined: true,
    capacity: body.capacity, memberCount: 1, commissionerId: viewer.id, commissionerName: viewer.displayName,
    canClose: false, allowSpectatorChat: body.allowSpectatorChat, capBonusRatePercent: rate, auctionFormat: format,
    auctionStartsAt: iso(start), auctionEndsAt: iso(endsAt), firstGameAt: iso(games[0].startsAtMs), games,
    auctionDurationMinutes: duration / minute, playerAuctionSeconds: format === 'rapid' ? 60 : 120,
    members: [{ id: viewer.id, name: viewer.displayName, remainingCap: 100, availableCap: 100, reserved: 0, spent: 0, roster: [] }],
    winners: [], availablePlayers: [], auctions: [],
    bidLimits: { F: { maxAmount: 94, reason: null }, D: { maxAmount: 94, reason: null } },
    rules: { minBid: 1, cap: 100, lotSeconds: format === 'rapid' ? 60 : 120 },
  };
  fixture.rooms.push(room);
  createdByKey.set(idempotencyKey, { signature, room });
  return room;
}
if (chatDemo) {
  const room = createSyntheticRoom({ name: 'Chat sound preview', capacity: 10, slateDate: today,
    auctionStartsAt: '2026-11-30T22:30:00.000Z', allowSpectatorChat: false, auctionFormat: 'standard', capBonusRatePercent: 0.25 }, 'chat-demo-room');
  fixture.chatMessages[room.id] = [{ id: 'synthetic-chat-1', userId: 'synthetic-guest', username: 'Coastline',
    text: 'Existing history should stay silent.', createdAtMs: noon - minute, reactions: [] }];
}
const httpClient = {
  resourceUrl: value => value,
  async request(path, options = {}) {
    const method = options.method || 'GET';
    fixture.requests.push({ path, method });
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin) return unexpected('External synthetic request: ' + path);
    let data;
    if (method === 'POST' && url.pathname === '/api/v1/daily/rooms') {
      const room = createSyntheticRoom(options.body, options.idempotencyKey);
      fixture.writes.push({ path, body: structuredClone(options.body), idempotencyKey: options.idempotencyKey, roomId: room.id });
      data = { room };
    } else if (method !== 'GET') return unexpected(method + ' ' + path);
    else if (url.pathname === '/api/v1/daily/rooms') data = lobbyData(url.searchParams.get('compactStarts') === '1');
    else if (url.pathname === '/api/v1/daily/notifications') data = { notifications: [], unreadCount: 0 };
    else if (url.pathname === '/api/v1/daily/reminders') data = { reminders: [] };
    else if (url.pathname === '/api/v1/daily/recent-winners') data = { rooms: [] };
    else if (url.pathname === '/api/v1/daily/history') data = { rooms: [], totalRooms: 0, nextOffset: null };
    else if (url.pathname === '/api/v1/daily/leaderboard') data = { entries: [], totalParticipants: 0, sort: 'wins', direction: 'desc' };
    else if (/^\/api\/v1\/daily\/rooms\/[^/]+\/chat$/.test(url.pathname)) data = {
      messages: fixture.chatMessages[url.pathname.split('/').at(-2)] || [], readOnly: !chatDemo };
    else if (/^\/api\/v1\/daily\/rooms\/[^/]+$/.test(url.pathname)) {
      const room = fixture.rooms.find(item => item.id === url.pathname.split('/').at(-1));
      if (room) data = { room };
    }
    if (!data) return unexpected(method + ' ' + path);
    options.validateData?.(data);
    return { data: structuredClone(data), meta: { serverNowMs: serverNow() } };
  },
};
// Fail closed if a component bypasses the synthetic client. Vite/local assets remain available.
const localFetch = window.fetch.bind(window);
window.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname.startsWith('/api/')) {
    fixture.unexpected.push('Unexpected fetch: ' + url.href);
    return Promise.reject(new Error('This preview never contacts a backend.'));
  }
  return localFetch(input, options);
};
window.dailyRoomOptionsFixture = fixture;
localStorage.setItem(`hundo-daily-sound:${viewer.id}`, 'off');
localStorage.setItem(`hundo-daily-auctioneer:${viewer.id}`, 'off');
const session = { status: 'authenticated', user: viewer, httpClient, signOut: async () => {} };
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
if (chatDemo) {
  const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  if (NativeAudioContext) window.AudioContext = class extends NativeAudioContext {
    createOscillator() {
      const oscillator = super.createOscillator(), start = oscillator.start.bind(oscillator);
      oscillator.start = (...args) => {
        const result = start(...args);
        fixture.audioOscillatorsStarted++;
        window.dispatchEvent(new Event('synthetic-chat-audio'));
        return result;
      };
      return oscillator;
    }
  };
}
export function ChatDemoControls() {
  const { pathname } = useLocation();
  const roomId = pathname.match(/^\/daily\/rooms\/([^/]+)$/)?.[1];
  const [oscillators, setOscillators] = useState(fixture.audioOscillatorsStarted);
  const [actions, setActions] = useState(0);
  useEffect(() => {
    const update = () => setOscillators(fixture.audioOscillatorsStarted);
    window.addEventListener('synthetic-chat-audio', update);
    return () => window.removeEventListener('synthetic-chat-audio', update);
  }, []);
  if (!chatDemo) return null;
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['daily', viewer.id, `/rooms/${roomId}/chat`], exact: true });
    setActions(value => value + 1);
  };
  const addMessage = own => {
    const sequence = ++fixture.chatSequence;
    fixture.chatMessages[roomId] = [...(fixture.chatMessages[roomId] || []), {
      id: `synthetic-chat-${sequence}`, userId: own ? viewer.id : 'synthetic-guest',
      username: own ? viewer.displayName : 'Coastline', text: `${own ? 'Own' : 'Incoming'} test message ${sequence}`,
      createdAtMs: serverNow(), reactions: [],
    }];
    refresh();
  };
  const reactionOnly = () => {
    fixture.chatMessages[roomId] = (fixture.chatMessages[roomId] || []).map((message, index) => index ? message : {
      ...message, reactions: message.reactions.length ? [] : [{ userId: viewer.id, username: viewer.displayName, reaction: 'like' }],
    });
    refresh();
  };
  return <aside aria-label="Synthetic chat controls" style={{ padding: 12, margin: 12, border: '1px solid #7b6ba8', borderRadius: 8 }}>
    <strong>Synthetic chat controls · no backend writes</strong>
    <p>Use Sound FX on to unlock audio. Existing history, own messages, reactions, and repeat responses should stay silent.</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button type="button" disabled={!roomId} onClick={() => addMessage(false)}>Add incoming test message</button>
      <button type="button" disabled={!roomId} onClick={() => addMessage(true)}>Add own test message</button>
      <button type="button" disabled={!roomId} onClick={reactionOnly}>Update reaction only</button>
      <button type="button" disabled={!roomId} onClick={refresh}>Refresh same messages</button>
    </div>
    <p><output aria-label="Audio oscillators scheduled">Audio oscillators scheduled: {oscillators}</output> · Synthetic actions: {actions}</p>
  </aside>;
}
if (!window.location.hash) window.location.hash = chatDemo ? '/daily/rooms/synthetic-created-1' : '/daily/create';
createRoot(document.getElementById('root')).render(<HashRouter><QueryClientProvider client={client}>
  <SessionContext.Provider value={session}><NavigationMotionProvider><ChatDemoControls/><Routes>
    <Route path="/daily" element={<DailyPage/>}/>
    <Route path="/daily/create" element={<DailyPage screen="create"/>}/>
    <Route path="/daily/practice" element={<DailyPage screen="practice"/>}/>
    <Route path="/daily/rooms/:roomId" element={<DailyPage/>}/>
  </Routes></NavigationMotionProvider></SessionContext.Provider>
</QueryClientProvider></HashRouter>);
