import { describe, expect, it, vi } from 'vitest';
import { ResponseContractError } from '../../shared/api/responseContracts.js';
import { dailyPlayerCardQuery, validateDailyPlayerCard } from './dailyPlayerCardQuery.js';

const id = '8478402';
function fixture() {
  return { context: 'daily', playerId: id, name: 'Example Player', birthDate: '1997-01-13', position: 'F', nhlTeam: 'EDM',
    appearance: { nhlTeam: 'EDM', jerseyNumber: 97 },
    injury: { status: 'healthy', source: null, observedAtMs: null, needsReview: false, stale: false },
    statistics: { season: '20262027', gamesPlayed: 5, goals: 3, assists: 4, fantasyPointsHundredths: 1565, sourceUpdatedAtMs: Date.parse('2026-11-22T12:00:00Z') },
    value: { fantasyPointsPerGame: 3.13 } };
}

describe('Daily player card contract', () => {
  it('accepts scoped card details, signed FP and explicitly unknown data', () => {
    expect(validateDailyPlayerCard(fixture(), id)).toBe(true);
    const card = fixture();card.statistics.fantasyPointsHundredths = -50;card.value.fantasyPointsPerGame = -0.1;
    expect(validateDailyPlayerCard(card, id)).toBe(true);
    expect(validateDailyPlayerCard({ ...fixture(), birthDate: null, nhlTeam: null, appearance: null, injury: null, statistics: null, value: { fantasyPointsPerGame: null } }, id)).toBe(true);
  });

  it.each(['leagueId', 'ownership', 'contract', 'history', 'perCapDollar'])('rejects the league-only field %s even if null', key => {
    expect(() => validateDailyPlayerCard({ ...fixture(), [key]: null }, id)).toThrow(ResponseContractError);
  });

  it.each([
    ['wrong player', c => { c.playerId = '8478403'; }],
    ['numeric identity instead of canonical string', c => { c.playerId = Number(id); }],
    ['wrong context', c => { c.context = 'league'; }],
    ['invalid date', c => { c.birthDate = '1997-02-30'; }],
    ['wrong jersey team', c => { c.appearance.nhlTeam = 'VAN'; }],
    ['unverified rate', c => { c.value.fantasyPointsPerGame = 99; }],
    ['rate without stats', c => { c.statistics = null; }],
    ['invalid injury', c => { c.injury.status = 'probably'; }],
    ['league value', c => { c.value.perCapDollar = 2; }],
  ])('rejects %s', (_name, mutate) => {
    const card = fixture();mutate(card);
    expect(() => validateDailyPlayerCard(card, id)).toThrow(ResponseContractError);
  });
});

describe('Daily card query', () => {
  it('reads the dedicated endpoint and validates both real-client and stub-client envelopes', async () => {
    const card = fixture(), request = vi.fn(async () => ({ data: card }));
    const query = dailyPlayerCardQuery({ request }, id, 3, 'user-a');
    const signal = new AbortController().signal;
    await expect(query.queryFn({ signal })).resolves.toBe(card);
    expect(request).toHaveBeenCalledWith(`/api/v1/daily/players/${id}/card`, expect.objectContaining({ authenticated: true, dataKind: 'object', signal, validateData: expect.any(Function) }));
    expect(request.mock.calls[0][1]).not.toHaveProperty('method');
    expect(request.mock.calls[0][1]).not.toHaveProperty('body');
    expect(query).toMatchObject({ staleTime: 0, gcTime: 0, meta: { private: true } });
    request.mockResolvedValue({ data: { ...card, history: {} } });
    await expect(query.queryFn({ signal })).rejects.toThrow(ResponseContractError);
  });

  it('keeps accounts, players and authorization epochs separate', () => {
    const query = dailyPlayerCardQuery(null, id, 1, 'user-a');
    expect(query.queryKey).not.toEqual(dailyPlayerCardQuery(null, id, 1, 'user-b').queryKey);
    expect(query.queryKey).not.toEqual(dailyPlayerCardQuery(null, id, 2, 'user-a').queryKey);
    expect(query.queryKey).not.toEqual(dailyPlayerCardQuery(null, '8478403', 1, 'user-a').queryKey);
  });
});
