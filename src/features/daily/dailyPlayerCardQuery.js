import { ResponseContractError } from '../../shared/api/responseContracts.js';
import { validatePlayerInjury } from '../../shared/playerInjury.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => count(value) && value <= 8_640_000_000_000_000;
const text = value => typeof value === 'string' && value.trim().length > 0;
const team = value => typeof value === 'string' && /^[A-Z]{2,3}$/.test(value);

export function validateDailyPlayerCard(card, playerId) {
  const invalid = () => { throw new ResponseContractError('The Daily player card is invalid or contains league-specific information.'); };
  if (!record(card) || card.context !== 'daily' || card.playerId !== String(playerId) ||
      !/^\d+$/.test(card.playerId) || !text(card.name) || !['F', 'D'].includes(card.position) ||
      !(card.nhlTeam === null || team(card.nhlTeam)) ||
      !(card.birthDate === null || (typeof card.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(card.birthDate) &&
        Number.isFinite(Date.parse(card.birthDate)) && new Date(card.birthDate).toISOString().slice(0, 10) === card.birthDate)) ||
      ['leagueId', 'ownership', 'contract', 'history', 'perCapDollar'].some(key => Object.hasOwn(card, key)) ||
      !record(card.value) || Object.hasOwn(card.value, 'perCapDollar') ||
      !(card.value.fantasyPointsPerGame === null || Number.isFinite(card.value.fantasyPointsPerGame))) invalid();
  if (card.statistics !== null) {
    const stats = card.statistics;
    if (!record(stats) || typeof stats.season !== 'string' || !/^\d{8}$/.test(stats.season) ||
        Number(stats.season.slice(4)) !== Number(stats.season.slice(0, 4)) + 1 ||
        !['gamesPlayed', 'goals', 'assists'].every(key => count(stats[key])) ||
        !Number.isSafeInteger(stats.fantasyPointsHundredths) || !timestamp(stats.sourceUpdatedAtMs)) invalid();
    const rate = stats.gamesPlayed > 0 ? stats.fantasyPointsHundredths / 100 / stats.gamesPlayed : null;
    if (rate === null ? card.value.fantasyPointsPerGame !== null :
      typeof card.value.fantasyPointsPerGame !== 'number' || Math.abs(rate - card.value.fantasyPointsPerGame) > 1e-9) invalid();
  } else if (card.value.fantasyPointsPerGame !== null) invalid();
  if (card.appearance !== null && (!record(card.appearance) || !Number.isInteger(card.appearance.jerseyNumber) ||
      card.appearance.jerseyNumber < 1 || card.appearance.jerseyNumber > 99 || !team(card.appearance.nhlTeam) ||
      card.appearance.nhlTeam !== card.nhlTeam)) invalid();
  if (card.injury !== null) validatePlayerInjury(card.injury);
  return true;
}

export function dailyPlayerCardQuery(httpClient, playerId, privacyEpoch = 0, userId = null) {
  const id = String(playerId);
  return {
    queryKey: ['daily', userId, 'players', 'card', id, privacyEpoch],
    queryFn: async ({ signal }) => {
      if (!httpClient) throw new Error('Daily player details are unavailable.');
      const response = await httpClient.request(`/api/v1/daily/players/${encodeURIComponent(id)}/card`, {
        authenticated: true, dataKind: 'object', signal,
        validateData: data => validateDailyPlayerCard(data, id),
      });
      validateDailyPlayerCard(response.data, id);
      return response.data;
    },
    staleTime: 0, gcTime: 0, meta: { private: true },
  };
}
