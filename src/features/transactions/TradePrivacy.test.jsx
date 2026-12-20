import { act, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render.jsx';
import { counterIds as ids } from '../../test/counterProposalFixture.js';
import { createTradePrivacyFixture, privateTrade } from '../../test/tradePrivacyFixture.js';
import { TradeDetailPage, ActivityPage } from './TransactionPages.jsx';
import { transactionKeys } from './transactionQueries.js';
import { validateTradeDetail } from './transactionContracts.js';

vi.mock('socket.io-client', () => ({ io: () => ({ onAny() {}, offAny() {}, disconnect() {} }) }));
const config = { appEnv: 'local', apiOrigin: 'http://localhost:4000', socketOrigin: 'http://localhost:4000', buildId: null };
function render(fixture, activity = false) {
  const leagueId = fixture.original.leagueId;
  return renderWithProviders(<Routes><Route path="/leagues/:leagueId/trades/:tradeId" element={<TradeDetailPage />} /><Route path="/leagues/:leagueId/activity" element={<ActivityPage />} /></Routes>,
    { initialEntries: [`/leagues/${leagueId}/${activity ? 'activity' : `trades/${ids.trade}`}`], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetch } });
}
describe('Trade fog of war', () => {
  for (const three of [false, true]) for (const leagueId of [ids.league, ids.otherLeague]) {
    it(`shows only teams for a hidden ${three ? 'three' : 'two'}-team trade in ${leagueId}`, async () => {
      const fixture = createTradePrivacyFixture({ three, leagueId }); render(fixture);
      await screen.findByRole('heading', { name: 'Trade details are private until execution' });
      expect(screen.getByRole('heading', { name: /Wolfy's ↔ Benning/ })).toBeVisible();
      for (const text of ['Mitch Marner', 'Drafted Prospect', 'Status history', 'Trade impact']) expect(screen.queryByText(text)).not.toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Team responses' })).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/: (Accepted|Awaiting Response|Denied)$/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Accept|Counter|Decline/ })).not.toBeInTheDocument();
      expect(fixture.requests.filter(r => r.pathname.endsWith('/roster') || r.pathname.endsWith('/acceptance-preview') || r.method === 'POST')).toHaveLength(0);
    });
  }
  it('keeps an uninvolved commissioner hidden on an unaccepted offer', async () => {
    const fixture = createTradePrivacyFixture({ role: 'commissioner' }); render(fixture);
    await screen.findByRole('heading', { name: 'Trade details are private until execution' });
    expect(screen.queryByRole('button', { name: /commissioner approval/i })).not.toBeInTheDocument();
  });
  it('keeps historical future-considerations visible to the commissioner but blocks completion', async () => {
    const fixture = createTradePrivacyFixture({ role: 'commissioner', status: 'awaiting_commissioner_approval', hidden: false });
    fixture.original.assets.push({ id: ids.future, type: 'future_consideration_instruction', sourceTeamId: ids.sendingTeam, destinationTeamId: ids.receivingTeam, snapshot: { description: 'Historical agreement' } });
    render(fixture);
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer supported');
    expect(screen.queryByRole('button', { name: 'Preview commissioner approval' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Mitch Marner').length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Trade details are private until execution' })).not.toBeInTheDocument();
  });
  it('reveals details after the executed trade is refetched', async () => {
    const fixture = createTradePrivacyFixture(), view = render(fixture);
    await screen.findByRole('heading', { name: 'Trade details are private until execution' });
    fixture.original.note = 'Not for public activity';
    fixture.original.storageStatus = 'completed'; fixture.original.status = 'Accepted'; fixture.hidden = false;
    await act(async () => view.queryClient.invalidateQueries({ queryKey: transactionKeys.trade(ids.league, ids.trade) }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Trade details are private until execution' })).not.toBeInTheDocument());
    expect(screen.getAllByText('Mitch Marner').length).toBeGreaterThan(0);
    expect(screen.queryByText('Not for public activity')).not.toBeInTheDocument();
  });
  it.each([false, true])('renders redacted activity with team names and no assets (three teams: %s)', async three => {
    const fixture = createTradePrivacyFixture({ three }); render(fixture, true);
    const row = (await screen.findByText('Offered Trade')).closest('li');
    expect(row).toHaveTextContent(/Wolfy's.*→.*Benning Did Nothing Wrong/);
    expect(row.textContent.includes('and Charlie')).toBe(three);
    expect(row.querySelector('details')).toBeNull();
    expect(screen.queryByText(/Mitch Marner/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('checks participant notes by Unicode length and rejects non-text values', () => {
    const { original } = createTradePrivacyFixture();
    const read = note => validateTradeDetail({ code: 'TRADE_PROPOSAL_FOUND', proposal: { ...original, note } });
    expect(read('🏒'.repeat(100))).toBe(true);
    expect(() => read('🏒'.repeat(101))).toThrow(/note/);
    expect(() => read({ note: 'x' })).toThrow(/note/);
  });
  it('rejects asset, response and metadata leaks in a private response', () => {
    const fixture = createTradePrivacyFixture();
    const proposal = privateTrade(fixture.original);
    expect(validateTradeDetail({ code: 'TRADE_PROPOSAL_FOUND', proposal })).toBe(true);
    for (const bad of [{ ...proposal, note: 'secret' }, { ...proposal, assets: fixture.original.assets }, { ...proposal, history: [{ metadata: { assets: [] } }] }, { ...proposal, secretSnapshot: {} }, { ...proposal, participants: fixture.original.participants }]) {
      expect(() => validateTradeDetail({ code: 'TRADE_PROPOSAL_FOUND', proposal: bad })).toThrow();
    }
  });
});
