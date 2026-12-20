import { ResponseContractError } from "../../shared/api/responseContracts.js";
import { validTradeNote } from "./tradeNote.js";

const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const TRADE_STATUSES = new Set([
  "proposed",
  "awaiting_commissioner_approval",
  "accepted",
  "declined",
  "cancelled",
  "expired",
  "completed",
  "reversed",
  "correction_required",
]);

function contract(condition, message) {
  if (!condition) throw new ResponseContractError(message);
}

function object(value, message) {
  contract(value !== null && typeof value === "object" && !Array.isArray(value), message);
  return value;
}

function id(value, message) {
  contract(ID.test(value || ""), message);
  return value;
}

function integer(value, message, { nullable = false, signed = false } = {}) {
  if (nullable && value === null) return value;
  contract(Number.isSafeInteger(value) && (signed || value >= 0), message);
  return value;
}

export function dollarsToCents(value) {
  const normalized = String(value ?? "").trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) {
    throw new Error(
      "Enter a dollar amount with no more than two decimal places."
    );
  }
  const dollars = Number(match[1]);
  const cents = Number((match[2] || "").padEnd(2, "0") || "0");
  const total = dollars * 100 + cents;
  if (!Number.isSafeInteger(total)) {
    throw new Error("The dollar amount is too large.");
  }
  return total;
}

export function centsToDollarInput(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("The stored auction amount is invalid.");
  }
  return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}

export function auctionDollarsToCents(
  value,
  { termYears, joining = false } = {}
) {
  if (!Number.isSafeInteger(termYears) || termYears < 1 || termYears > 3) {
    throw new Error("Choose an auction term from one to three years.");
  }
  const total = dollarsToCents(value);
  if (termYears > 1 && total % 100 !== 0) {
    throw new Error(
      "Two- and three-year auction totals must be whole dollars."
    );
  }
  const minimum = joining
    ? { 1: 150, 2: 300, 3: 500 }[termYears]
    : termYears * 100;
  if (total < minimum) {
    throw new Error(
      `The minimum ${joining ? "joining bid" : "opening bid"} is ${centsToDollarInput(minimum)} dollars.`
    );
  }
  return total;
}

function validateAuction(auction) {
  object(auction, "The auction is invalid.");
  id(auction.id, "The auction ID is invalid.");
  id(auction.leagueId, "The auction league is invalid.");
  id(auction.seasonId, "The auction season is invalid.");
  object(auction.player, "The auction player is invalid.");
  id(auction.player.id, "The auction player ID is invalid.");
  contract(typeof auction.player.fullName === "string" && auction.player.fullName.length > 0,
    "The auction player name is invalid.");
  integer(auction.openedAtMs, "The auction open time is invalid.");
  integer(auction.bidClosesAtMs, "The auction close time is invalid.");
  integer(auction.participantCount, "The auction participant count is invalid.");
  contract(Array.isArray(auction.participants), "The auction participants are invalid.");
  for (const participant of auction.participants) {
    object(participant, "An auction participant is invalid.");
    contract(
      Object.keys(participant).sort().join(",") === "teamId,teamName",
      "An auction participant exposed sealed bid data."
    );
    id(participant.teamId, "An auction participant team is invalid.");
    contract(typeof participant.teamName === "string", "An auction participant name is invalid.");
  }
  if (auction.ownBid !== null) {
    object(auction.ownBid, "The caller's auction bid is invalid.");
    id(auction.ownBid.id, "The caller's bid ID is invalid.");
    id(auction.ownBid.teamId, "The caller's bid team is invalid.");
    for (const field of ["totalValueCents", "termYears", "aavCents", "editCount", "version"]) {
      integer(auction.ownBid[field], `The caller's bid ${field} is invalid.`);
    }
    if (auction.ownBid.remainingManagerEdits !== undefined) {
      integer(auction.ownBid.remainingManagerEdits, "The caller's remaining edits are invalid.");
      integer(auction.ownBid.cooldownEndsAtMs, "The caller's cooldown end is invalid.");
    }
  }
  return true;
}

export function validateAuctionList(data) {
  contract(data?.code === "ACTIVE_AUCTIONS_FOUND", "The auction-list code is invalid.");
  contract(Array.isArray(data.auctions), "The auction list is invalid.");
  for (const auction of data.auctions) validateAuction(auction);
  return true;
}

export function validateAuctionDetail(data) {
  contract(data?.code === "ACTIVE_AUCTION_FOUND", "The auction-detail code is invalid.");
  return validateAuction(data.auction);
}

function validateTradeSummary(trade) {
  object(trade, "The trade proposal is invalid.");
  if (trade.detailsVisible !== undefined) contract(typeof trade.detailsVisible === "boolean", "The trade visibility is invalid.");
  if (trade.detailsVisible === false) {
    const allowed = new Set(['detailsVisible', 'id', 'leagueId', 'seasonId', 'proposingTeam', 'receivingTeam', 'status', 'storageStatus', 'createdAtMs', 'expiresAtMs', 'effectiveDeadlineAtMs', 'version', 'participants', 'assets', 'history']);
    contract(Object.keys(trade).every(key => allowed.has(key)), "A private trade exposed extra details.");
    for (const key of ['assets', 'history']) contract(trade[key] === undefined || (Array.isArray(trade[key]) && trade[key].length === 0), "A private trade exposed assets or history.");
  }
  id(trade.id, "The trade ID is invalid.");
  id(trade.leagueId, "The trade league is invalid.");
  id(trade.seasonId, "The trade season is invalid.");
  for (const side of ["proposingTeam", "receivingTeam"]) {
    object(trade[side], `The ${side} is invalid.`);
    id(trade[side].id, `The ${side} ID is invalid.`);
    contract(typeof trade[side].name === "string" && trade[side].name.length > 0,
      `The ${side} name is invalid.`);
  }
  contract(TRADE_STATUSES.has(trade.storageStatus), "The trade status is invalid.");
  if (trade.note !== undefined) contract(validTradeNote(trade.note), "The trade note is invalid.");
  if (trade.senderEdit !== undefined) {
    object(trade.senderEdit, "The sender edit details are invalid.");
    contract(Object.keys(trade.senderEdit).every(key => ["editCount", "lastEditedAtMs"].includes(key)), "The sender edit details are invalid.");
    contract(Number.isSafeInteger(trade.senderEdit.editCount) && trade.senderEdit.editCount > 0, "The sender edit count is invalid.");
    contract(Number.isSafeInteger(trade.senderEdit.lastEditedAtMs) && trade.senderEdit.lastEditedAtMs > 0, "The sender edit time is invalid.");
  }
  if (trade.participants !== undefined) {
    contract(Array.isArray(trade.participants) && trade.participants.length === 3, "The trade participants are invalid.");
    const teamIds = new Set();
    for (const participant of trade.participants) {
      id(participant.teamId, "A trade participant ID is invalid.");
      contract(!teamIds.has(participant.teamId), "The trade participants are duplicated.");
      teamIds.add(participant.teamId);
      contract(typeof participant.name === "string" && participant.name.length > 0, "A trade participant name is invalid.");
      if (trade.detailsVisible === false) {
        contract(Object.keys(participant).sort().join(',') === 'name,teamId', "A private trade exposed a participant response.");
      } else {
        contract(["pending", "accepted", "declined"].includes(participant.decision), "A trade response is invalid.");
        for (const field of ["respondedAtMs", "acknowledgedAtMs"]) contract(participant[field] === null || Number.isSafeInteger(participant[field]), "A trade response time is invalid.");
      }
    }
    contract(trade.participants[0].teamId === trade.proposingTeam.id && trade.participants[1].teamId === trade.receivingTeam.id, "The trade participant order is invalid.");
  }
  for (const field of ["createdAtMs", "expiresAtMs", "effectiveDeadlineAtMs", "version"]) {
    integer(trade[field], `The trade ${field} is invalid.`);
  }
  return true;
}

export function validateTradeList(data) {
  contract(data?.code === "TRADE_PROPOSALS_FOUND", "The trade-list code is invalid.");
  contract(Array.isArray(data.proposals), "The trade list is invalid.");
  for (const trade of data.proposals) validateTradeSummary(trade);
  return true;
}

export function validateTradeDetail(data) {
  contract(data?.code === "TRADE_PROPOSAL_FOUND", "The trade-detail code is invalid.");
  validateTradeSummary(data.proposal);
  contract(Array.isArray(data.proposal.assets), "The trade assets are invalid.");
  for (const asset of data.proposal.assets) {
    object(asset, "A trade asset is invalid.");
    id(asset.id, "A trade asset ID is invalid.");
    contract(typeof asset.type === "string" && asset.type.length > 0, "A trade asset type is invalid.");
    object(asset.snapshot, "A trade asset snapshot is invalid.");
  }
  contract(Array.isArray(data.proposal.history), "The trade history is invalid.");
  return true;
}

export function validateAcceptancePreview(data) {
  contract(data?.code === "TRADE_ACCEPTANCE_PREVIEWED", "The acceptance-preview code is invalid.");
  contract(typeof data.generallyIllegal === "boolean", "The acceptance warning is invalid.");
  contract(Array.isArray(data.assets), "The acceptance assets are invalid.");
  contract(Array.isArray(data.teams), "The acceptance team preview is invalid.");
  for (const team of data.teams) {
    object(team, "An acceptance team preview is invalid.");
    id(team.teamId, "An acceptance-preview team ID is invalid.");
    if (team.before !== undefined) {
      object(team.before, "The current team preview is invalid.");
      object(team.before.cap, "The current team cap is invalid.");
      integer(team.before.cap.usageCents, "The current cap usage is invalid.");
    }
    object(team.cap, "An acceptance-preview team cap is invalid.");
    integer(
      team.cap.salaryCapCents,
      "The acceptance-preview salary cap is invalid."
    );
    integer(
      team.cap.usageCents,
      "The acceptance-preview cap usage is invalid."
    );
    integer(
      team.cap.spaceCents,
      "The acceptance-preview cap space is invalid.",
      { signed: true }
    );
    contract(
      typeof team.generallyIllegal === "boolean",
      "An acceptance-preview team warning is invalid."
    );
    contract(
      Array.isArray(team.issues),
      "The acceptance-preview team issues are invalid."
    );
    for (const issue of team.issues) {
      object(issue, "An acceptance-preview issue is invalid.");
      contract(
        typeof issue.code === "string" && issue.code.length > 0,
        "An acceptance-preview issue code is invalid."
      );
    }
  }
  contract(
    data.generallyIllegal === data.teams.some((team) => team.generallyIllegal),
    "The acceptance-preview warning summary is inconsistent."
  );
  return true;
}

export function validateDraftTradePreview(data) {
  contract(data?.code === "TRADE_PROPOSAL_PREVIEWED", "The draft-preview code is invalid.");
  id(data.leagueId, "The draft-preview league is invalid.");
  validateAcceptancePreview({ ...data, code: "TRADE_ACCEPTANCE_PREVIEWED", assets: [] });
  for (const team of data.teams) {
    contract(Boolean(team.before), "The draft-preview current totals are missing.");
    for (const counts of [team.before.rosterCounts, team.rosterCounts]) {
      object(counts, "The draft-preview roster counts are missing.");
      for (const key of ["activeForwards", "activeDefence", "bench", "injuredReserve", "prospects"]) integer(counts[key], "The draft-preview roster count is invalid.");
    }
  }
  return true;
}

export function validateReversalPreview(data) {
  contract(data?.code === "TRADE_REVERSAL_PREVIEWED", "The reversal-preview code is invalid.");
  object(data.preview, "The reversal preview is invalid.");
  contract(typeof data.preview.recoverable === "boolean", "The recoverability flag is invalid.");
  contract(Array.isArray(data.preview.mismatches), "The reversal mismatches are invalid.");
  return true;
}

function hasActivityControlCharacter(value) {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0);
    return codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f);
  });
}

function activityText(value, message, { nullable = false, maximum = 500 } = {}) {
  if (nullable && value === null) return value;
  contract(
    typeof value === "string" &&
      value.length >= 1 &&
      value.length <= maximum &&
      value.trim() === value &&
      !hasActivityControlCharacter(value),
    message
  );
  return value;
}

function activityId(value, message, { nullable = false } = {}) {
  if (nullable && value === null) return value;
  return id(value, message);
}

function validateActivityMetadata(metadata) {
  if (metadata === null) return;
  object(metadata, "The activity metadata is invalid.");
  if (metadata.detailsVisible === false) {
    contract(Object.keys(metadata).sort().join(',') === 'detailsVisible,proposalId,teams', "A private trade activity exposed extra details.");
    id(metadata.proposalId, "The private trade activity ID is invalid.");
    contract(Array.isArray(metadata.teams), "The private trade teams are invalid.");
    for (const team of metadata.teams) {
      contract(Object.keys(team).sort().join(',') === 'id,name', "A private trade activity exposed team details.");
      id(team.id, "A private trade team ID is invalid.");
      contract(typeof team.name === 'string', "A private trade team name is invalid.");
    }
  }
  if (Object.hasOwn(metadata, "correctionId")) {
    id(metadata.correctionId, "The activity correction ID is invalid.");
  }
  for (const field of ["before", "after", "authoritative"]) {
    if (Object.hasOwn(metadata, field) && metadata[field] !== null) {
      object(metadata[field], `The activity ${field} metadata is invalid.`);
    }
  }
  if (Object.hasOwn(metadata, "warnings")) {
    contract(
      Array.isArray(metadata.warnings) && metadata.warnings.length <= 100,
      "The activity warnings are invalid."
    );
    for (const warning of metadata.warnings) {
      object(warning, "An activity warning is invalid.");
      activityText(
        warning.code,
        "An activity warning code is invalid.",
        { maximum: 100 }
      );
    }
  }
}

export function validateActivityPage(data) {
  contract(data?.code === "LEAGUE_ACTIVITY_FOUND", "The activity code is invalid.");
  contract(Array.isArray(data.activity), "The activity list is invalid.");
  object(data.page, "The activity page is invalid.");
  for (const item of data.activity) {
    object(item, "An activity item is invalid.");
    id(item.id, "An activity ID is invalid.");
    id(item.leagueId, "An activity league ID is invalid.");
    activityId(item.seasonId, "An activity season ID is invalid.", {
      nullable: true,
    });
    activityText(item.type, "An activity type is invalid.", { maximum: 100 });
    if (Object.hasOwn(item, "tradeTeams")) {
      const teams = item.tradeTeams;
      contract(Array.isArray(teams) && [2, 3].includes(teams.length), "The trade activity teams are invalid.");
      const seen = new Set();
      for (const team of teams) {
        object(team, "A trade activity team is invalid.");
        contract(Object.keys(team).sort().join(",") === "id,name", "A trade activity exposed extra team details.");
        id(team.id, "A trade activity team ID is invalid.");
        activityText(team.name, "A trade activity team name is invalid.", { maximum: 100 });
        contract(!seen.has(team.id), "A trade activity team is duplicated.");
        seen.add(team.id);
      }
    }
    object(item.actor, "An activity actor is invalid.");
    activityId(item.actor.userId, "An activity actor user ID is invalid.", {
      nullable: true,
    });
    activityText(
      item.actor.authority,
      "An activity actor authority is invalid.",
      { nullable: item.metadata?.detailsVisible === false, maximum: 100 }
    );
    if (Object.hasOwn(item.actor, "displayName")) {
      activityText(
        item.actor.displayName,
        "An activity actor name is invalid.",
        { nullable: true, maximum: 100 }
      );
    }
    activityId(item.teamId, "An activity team ID is invalid.", {
      nullable: true,
    });
    activityId(item.playerId, "An activity player ID is invalid.", {
      nullable: true,
    });
    if (Object.hasOwn(item, "team")) {
      contract(item.team === null || typeof item.team === "object", "The activity team is invalid.");
      if (item.team) {
        activityId(item.team.id, "The activity team ID is invalid.");
        activityText(item.team.name, "The activity team name is invalid.", {
          nullable: true,
          maximum: 100,
        });
        contract(item.team.id === item.teamId, "The activity team scope is invalid.");
      }
    }
    if (Object.hasOwn(item, "player")) {
      contract(item.player === null || typeof item.player === "object", "The activity player is invalid.");
      if (item.player) {
        activityId(item.player.id, "The activity player ID is invalid.");
        activityText(item.player.name, "The activity player name is invalid.", {
          nullable: true,
          maximum: 100,
        });
        contract(item.player.id === item.playerId, "The activity player scope is invalid.");
      }
    }
    if (item.related !== null) {
      object(item.related, "An activity related record is invalid.");
      activityText(
        item.related.type,
        "An activity related-record type is invalid.",
        { maximum: 100 }
      );
      id(item.related.id, "An activity related-record ID is invalid.");
    }
    activityText(item.summary, "An activity summary is invalid.");
    activityText(item.reason, "An activity reason is invalid.", {
      nullable: true,
    });
    validateActivityMetadata(item.metadata);
    integer(item.occurredAtMs, "An activity time is invalid.");
  }
  integer(data.page.limit, "The activity page limit is invalid.");
  contract(data.page.limit >= 1 && data.page.limit <= 100,
    "The activity page limit is invalid.");
  contract(data.page.nextCursor === null || typeof data.page.nextCursor === "string",
    "The activity cursor is invalid.");
  return true;
}

export function buildTradeAsset({
  type,
  reference,
  retainedAavCents,
  annualAmountCents,
  termYears,
  baseSeasonId,
}) {
  const value = String(reference || "").trim();
  switch (type) {
    case "player": {
      const separator = value.indexOf(":");
      const playerAssetType = value.slice(0, separator);
      const playerAssetId = value.slice(separator + 1);
      if (separator < 1 || !["contract", "prospect_right"].includes(playerAssetType)) {
        throw new ResponseContractError("Choose a player to trade.");
      }
      return playerAssetType === "contract"
        ? {
            type: "contract",
            contractId: id(playerAssetId, "The contract ID is invalid."),
          }
        : {
            type: "prospect_right",
            playerId: id(playerAssetId, "The player ID is invalid."),
          };
    }
    case "contract": return { type, contractId: id(value, "The contract ID is invalid.") };
    case "prospect_right": return { type, playerId: id(value, "The player ID is invalid.") };
    case "draft_pick": return { type, draftPickId: id(value, "The draft-pick ID is invalid.") };
    case "dead_cap":
      contract(Number.isSafeInteger(annualAmountCents) && annualAmountCents > 0 && annualAmountCents % 25 === 0, "Choose a dead-cap amount in $0.25 increments.");
      contract(Number.isSafeInteger(termYears) && termYears > 0, "Choose a valid dead-cap term.");
      return { type, annualAmountCents, termYears, baseSeasonId: id(baseSeasonId, "The dead-cap season is invalid.") };
    case "requested_retention": {
      const cents = Number(retainedAavCents);
      contract(Number.isSafeInteger(cents) && cents > 0, "The retained AAV is invalid.");
      return { type, contractId: id(value, "The retained contract ID is invalid."), retainedAavCents: cents };
    }
    case "buyout_obligation":
      throw new ResponseContractError("Remove this old buyout selection and add dead cap by amount and term.");
    case "future_considerations":
    case "future_consideration":
    case "future_consideration_instruction":
      throw new ResponseContractError("Future Considerations are no longer supported. Remove this asset before continuing.");
    default:
      throw new ResponseContractError("The trade asset type is unsupported.");
  }
}
