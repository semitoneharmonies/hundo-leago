import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/AppProviders.jsx';
import { PlayerName } from '../../src/features/players/PlayerName.jsx';
import { DailyPlayerName } from '../../src/features/daily/DailyPlayerName.jsx';
import { createPlayerInsightsFixture } from '../../src/test/playerInsightsFixture.js';
import '../../src/index.css';

const parameters = new URLSearchParams(location.search);
const fixture = createPlayerInsightsFixture(parameters.has('advanced-season') ? 83 : 25);
let failOnce = parameters.has('error');
window.playerInsightRequests = [];
const client = { async request(path, options = {}) {
  window.playerInsightRequests.push({ path, method: options.method || 'GET' });
  if (options.method && options.method !== 'GET') throw new Error('Read-only fixture');
  const daily = path.startsWith('/api/v1/daily/');
  if (path.endsWith('/card')) return { data: daily ? fixture.dailyCard : fixture.leagueCard };
  if (path.endsWith('/game-log')) {
    if (failOnce) { failOnce = false; throw new Error('Fixture temporarily unavailable'); }
    const data = fixture.log(daily ? 'daily' : 'league');
    if (parameters.has('unavailable')) {
      data.games = []; data.coverage = { status: 'unavailable', expectedGames: 25,
        returnedGames: 0, message: 'Complete season game data is not available yet.' };
      if (data.advancedCoverage) data.advancedCoverage = { ...data.advancedCoverage, status: 'unavailable', expectedGames: 25,
        availableGames: 0, sourceUpdatedAtMs: null, message: 'Complete season game data is not available yet.' };
    }
    if (parameters.has('advanced-unavailable')) {
      data.games = data.games.map(game => ({ ...game, advancedStats: null }));
      data.advancedCoverage = { scope: 'player-on-ice', strength: '5v5', status: 'unavailable', expectedGames: data.games.length,
        availableGames: 0, sourceUpdatedAtMs: null, message: 'Player-specific 5-on-5 data is not available yet.' };
    }
    if (parameters.has('advanced-legacy')) {
      delete data.advancedCoverage;
      data.games = data.games.map(game => { const copy = { ...game }; delete copy.advancedStats; return copy; });
    }
    return { data };
  }
  throw new Error('Unknown fixture request');
} };

export function Preview() {
  const bid = useRef(null);
  const [submitted, setSubmitted] = useState(0);
  return <main style={{ padding: 20, color: 'var(--hl-foreground)' }}>
    <h1>Player analysis · local fixture</h1>
    <p>Fictional statistics; no hosted requests.</p>
    <p><PlayerName playerId={fixture.leagueCard.playerId} leagueId={fixture.leagueCard.leagueId}>Leago player</PlayerName></p>
    <p><DailyPlayerName player={fixture.dailyPlayer} /></p>
    <button type="button" onClick={() => bid.current.showModal()}>Open Daily bid fixture</button>
    <p>Submitted bids: {submitted}</p>
    <dialog ref={bid} aria-label="Daily bid fixture" onCancel={event => { event.preventDefault(); bid.current.close(); }}>
      <form onSubmit={event => { event.preventDefault(); setSubmitted(n => n + 1); }}>
        <h2>Daily bid fixture</h2><DailyPlayerName player={fixture.dailyPlayer} />
        <label>Bid amount <input type="number" defaultValue="12" /></label>
        <button type="submit">Submit bid</button>
        <button type="button" onClick={() => bid.current.close()}>Cancel bid</button>
      </form>
    </dialog>
  </main>;
}
createRoot(document.getElementById('root')).render(<StrictMode><AppProviders Router={MemoryRouter} enableSession={false}
  playerCardHttpClient={client} config={{ appEnv: 'local', apiOrigin: location.origin, socketOrigin: location.origin }}><Preview /></AppProviders></StrictMode>);
