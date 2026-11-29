import { describe, expect, it } from 'vitest';
import { collectionStatus, bonusPointsText, bonusPercentText } from './dailyScorePresentation.js';

const now = 1000;
const games = [{ homeTeam: 'VAN', awayTeam: 'EDM', startsAtMs: 2000 }, { homeTeam: 'BOS', awayTeam: 'TOR', startsAtMs: 500 }];

describe('Daily stats collection wording', () => {
  it('distinguishes a player’s future game from another game already underway', () => {
    expect(collectionStatus({ team: 'VAN', statsStatus: 'pending' }, { games }, now)).toBe('notStarted');
    expect(collectionStatus({ team: 'BOS', statsStatus: 'pending' }, { games }, now)).toBe('collecting');
    expect(collectionStatus({ team: 'VAN', statsStatus: 'pending' }, { games }, 2000)).toBe('collecting');
  });
  it('checks all roster teams before calling a manager’s games not started', () => {
    expect(collectionStatus({ statsStatus: 'pending', roster: [{ team: 'VAN' }] }, { games }, now)).toBe('notStarted');
    expect(collectionStatus({ statsStatus: 'pending', roster: [{ team: 'VAN' }, { team: 'BOS' }] }, { games }, now)).toBe('collecting');
  });
  it('uses the first game only as a conservative fallback for older responses', () => {
    expect(collectionStatus({ statsStatus: 'pending' }, { firstGameAt: new Date(2000).toISOString() }, now)).toBe('notStarted');
    expect(collectionStatus({ statsStatus: 'pending' }, { firstGameAt: new Date(500).toISOString() }, now)).toBe('collecting');
    expect(collectionStatus({ statsStatus: 'pending' }, {}, now)).toBe('collecting');
    expect(collectionStatus({ statsStatus: 'pending', team: 'BOS' }, { games, firstGameAt: new Date(2000).toISOString() }, now)).toBe('collecting');
  });
  it.each([
    [{ statsStatus: 'partial' }, 'collecting'],
    [{ statsStatus: 'pending', live: { provisional: true } }, 'collecting'],
    [{ statsStatus: 'collected' }, 'collected'],
    [{ statsStatus: 'unavailable' }, 'unavailable'],
    [{}, 'unavailable'],
  ])('preserves collection evidence for %j', (row, expected) => {
    expect(collectionStatus(row, {}, now)).toBe(expected);
  });
  it('formats supplied bonus values without recalculating missing legacy values', () => {
    expect(bonusPointsText(3.8)).toBe('+3.80');
    expect(bonusPointsText(0)).toBe('+0.00');
    expect(bonusPercentText(10)).toBe('+10%');
    expect(bonusPercentText(0.25)).toBe('+0.25%');
    expect(bonusPointsText(undefined)).toBe('—');
    expect(bonusPercentText(undefined)).toBe('—');
  });
});
