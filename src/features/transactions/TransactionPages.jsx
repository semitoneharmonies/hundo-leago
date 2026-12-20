import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatDateTime } from '../../shared/vancouverTime.js';
import { formatActivitySummary, formatSeason } from '../../shared/hundoFormat.js';
import { createIdempotencyKey } from "../../shared/api/idempotency.js";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  Navigate,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { routePaths } from "../../app/routePaths.js";
import { PlayerName } from '../players/PlayerName.jsx';
import { validateAuctionOffer } from "../auctions/auctionUi.js";
import { hasCommissionerAuthority } from "../../shared/leagueAuthority.js";
import { useCurrentTime } from "../../shared/useCurrentTime.js";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeading,
  StatusBadge,
  Surface,
} from "../../components/HundoUi.jsx";
import { leagueTeamsQuery, visibleLeaguesQuery } from "../leagues/leagueQueries.js";
import {
  leaguePlayerDetailQuery,
  playerKeys,
  playerSearchQuery,
} from "../players/playerQueries.js";
import { teamWorkspaceKeys, teamWorkspaceQuery } from "../rosters/teamWorkspaceQueries.js";
import { useSession } from "../session/sessionContext.js";
import {
  buildTradeAsset,
  centsToDollarInput,
  dollarsToCents,
} from "./transactionContracts.js";
import {
  acceptTrade,
  acknowledgeTrade,
  activityQuery,
  approveTrade,
  auctionsQuery,
  cancelTrade,
  createTrade,
  counterTrade,
  declineTrade,
  editTrade,
  draftTradePreviewQuery,
  previewTradeAcceptance,
  previewTradeReversal,
  putOwnBid,
  recoverTrade,
  startAuction,
  tradeQuery,
  tradesQuery,
  transactionKeys,
} from "./transactionQueries.js";
import { TradeBlockPanel } from "./TradeBlockPanel.jsx";
import { projectDraftTradeCap } from "./tradeCapPreview.js";
import { ThreeTeamTradeForm } from "./ThreeTeamTradeForm.jsx";
import { counterProposalDraft } from "./counterProposal.js";
import { canSenderEditTrade, isTradeVersionConflict, senderTradeDraft } from "./senderTradeEdit.js";
import { draftReviewAssets, proposalDraftInput } from "./tradeReview.js";
import { assertDeadCapBudget } from "./tradeDeadCap.js";
import comparisonStyles from "./TradeTeamComparison.module.css";
import { TradeFloor as AssetEditor, TradeRosters, TradeTeamHeading, TradeContractSummary, TradeRetentionBadge, PlayerMetrics, TradeAssetCard, TradePickBadge } from "./TradeFloor.jsx";
import { TradeOrientationGuard } from "./TradeOrientationGuard.jsx";
import { TradeToolbar, TradeFormatToggle } from "./TradeToolbar.jsx";
import { TradeNote, TradeNoteField } from "./TradeNote.jsx";
import { tradeNoteFields } from "./tradeNote.js";
import { TradeOfferContext } from "./tradeOfferContext.js";
import composerStyles from "./TradeToolbar.module.css";
import { TradeImpactSummary } from "./TradeInsights.jsx";
import { useTradeStandings } from "./useTradeStandings.js";
import { captureDraftAssetNames, useTradeDraftLibrary } from "./useTradeDraftLibrary.js";
import { projectedPick } from "./tradeFloorModel.js";
import { proposalPerformanceSides } from "./tradeProposalPerformance.js";
import { teamColourStyle } from "../../shared/teamIdentity.js";
import floorStyles from "./TradeInsights.module.css";

const card = { border: "1px solid #334155", borderRadius: 10, padding: 16, marginBottom: 14 };
const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" };
const input = { padding: 8, borderRadius: 6, border: "1px solid #475569", minWidth: 170 };
const ACTIVITY_STATE_FIELDS = Object.freeze([
  "ownershipKind",
  "rosterCategory",
  "positionGroup",
  "slotNumber",
  "contractType",
  "originalTermYears",
  "aavCents",
  "status",
]);

function key(prefix) {
  return createIdempotencyKey(prefix, globalThis.crypto, "-");
}

function money(cents) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
}

function workspaceCapUsage(workspace) {
  if (
    workspace?.cap?.complete === false ||
    !Number.isSafeInteger(workspace?.cap?.usageCents)
  ) {
    return null;
  }
  return workspace.cap.usageCents;
}

function capImpactTeam({ id, name, previewTeam = null, workspace }) {
  const currentCents = Number.isSafeInteger(previewTeam?.before?.cap?.usageCents)
    ? previewTeam.before.cap.usageCents
    : workspaceCapUsage(workspace);
  const projectedCents = Number.isSafeInteger(previewTeam?.cap?.usageCents)
    ? previewTeam.cap.usageCents
    : null;
  return {
    id,
    name,
    currentCents,
    changeCents:
      Number.isSafeInteger(currentCents) && Number.isSafeInteger(projectedCents)
        ? projectedCents - currentCents
        : null,
    projectedCents,
    rosterCounts: previewTeam?.rosterCounts,
    currentRosterCounts: previewTeam?.before?.rosterCounts,
  };
}

function time(value) {
  return formatDateTime(value);
}

function activityWords(value) {
  const words = value.replace(/[._-]+/gu, " ").trim();
  return words.length === 0
    ? value
    : `${words[0].toUpperCase()}${words.slice(1)}`;
}

function activityStateValue(field, value) {
  if (value === null) return "None";
  if (field === "aavCents") {
    return Number.isSafeInteger(value) && value >= 0 ? money(value) : null;
  }
  if (Number.isSafeInteger(value) || typeof value === "boolean") {
    return String(value);
  }
  if (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 200 &&
    ![...value].some((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f);
    })
  ) {
    return value;
  }
  return null;
}

function activityStateSummary(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const details = ACTIVITY_STATE_FIELDS.flatMap((field) => {
    if (!Object.hasOwn(value, field)) return [];
    const display = activityStateValue(field, value[field]);
    if (display === null) return [];
    if (field === "slotNumber") return [`Slot ${display}`];
    if (field === "originalTermYears") {
      return [`${display} ${display === "1" ? "year" : "years"}`];
    }
    if (field === "aavCents") return [`${display} AAV`];
    return [activityWords(display)];
  });
  return details.length > 0 ? details.join(" · ") : null;
}

function activityChangeSummary(metadata) {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const before = activityStateSummary(metadata.before);
  const after = activityStateSummary(metadata.after || metadata.authoritative);
  if (before && after) return `${before} → ${after}`;
  return after || before;
}

const ACTIVITY_FILTERS = Object.freeze([
  ["all", "All events"],
  ["trade", "Trades"],
  ["auction", "Auctions"],
  ["buyout", "Buyouts"],
  ["commissioner", "Commissioner edits"],
  ["team", "Teams and rosters"],
  ["competition", "Competition and drafts"],
  ["other", "Other events"],
]);

function isAuctionAward(item) {
  return item.type === "auction_signing_completed" ||
    (item.type === "free_agent_draft_player_awarded" &&
      item.related?.type === "auction_resolution");
}

function auctionContractSummary(item) {
  if (!isAuctionAward(item)) return null;
  const metadata = item.metadata || {};
  const winner = metadata.winner;
  const aav = winner?.finalAavCents ?? metadata.finalAavCents;
  const total = winner?.finalTotalValueCents ?? metadata.finalTotalValueCents;
  if (!Number.isSafeInteger(aav) || aav <= 0) {
    return null;
  }
  const term = winner?.finalTermYears ?? metadata.finalTermYears ??
    (Number.isSafeInteger(total) && total > 0 ? total / aav : null);
  if (!Number.isSafeInteger(term) || term <= 0) return null;
  return `${money(aav)} AAV × ${term} ${term === 1 ? "year" : "years"}`;
}

function activityCategory(type) {
  const value = String(type || "").toLowerCase();
  if (value.includes("trade")) return "trade";
  if (value.includes("auction")) return "auction";
  if (value.includes("buyout") || value === "contract_bought_out") return "buyout";
  if (value.includes("commissioner") || value.includes("correction")) {
    return "commissioner";
  }
  if (value.includes("team") || value.includes("roster") || value.includes("ownership")) {
    return "team";
  }
  if (
    value.includes("matchup") ||
    value.includes("standings") ||
    value.includes("draft") ||
    value.startsWith("fad_") ||
    value.startsWith("fad.")
  ) {
    return "competition";
  }
  return "other";
}

function namedTeam(teamNames, teamId, fallback = "A team") {
  return typeof teamId === "string" ? teamNames.get(teamId) || fallback : fallback;
}

function activityTitle(item, teamNames) {
  if (item.metadata?.detailsVisible === false) return item.summary;
  if (item.type === "season_rolled_over") return formatActivitySummary(item);
  if (item.type === "free_agent_draft_completed") return "Free Agent Draft ended.";
  const metadata = item.metadata || {};
  const category = activityCategory(item.type);
  const playerName =
    item.player?.name ||
    metadata.player?.name ||
    metadata.player?.fullName ||
    metadata.playerName ||
    metadata.playerDisplayName ||
    null;
  const itemTeamName =
    item.team?.name || namedTeam(teamNames, item.teamId, null);
  if (isAuctionAward(item) && playerName && itemTeamName) {
    const contract = auctionContractSummary(item);
    return `${itemTeamName} won ${playerName} in auction${contract ? ` for ${contract}` : ""}.`;
  }
  if (
    category !== "commissioner" &&
    [
      "auction_player_acquired",
      "contract_created",
      "fad_allocation_player_acquired",
      "fantasy_elc_created",
      "fantasy_elc_signed",
    ].includes(item.type) &&
    playerName &&
    itemTeamName
  ) {
    return `${playerName} signed with ${itemTeamName}.`;
  }
  if (category === "buyout" && playerName && itemTeamName) {
    return `${itemTeamName} bought out ${playerName}.`;
  }
  if (category === "commissioner" && playerName) {
    if (item.type === "commissioner_player_added") {
      return `Commissioner added ${playerName} to ${itemTeamName || "a team"}.`;
    }
    if (item.type === "commissioner_player_removed") {
      return `Commissioner removed ${playerName} from ${itemTeamName || "a team"}.`;
    }
    if (item.type === "commissioner_roster_corrected") {
      return `Commissioner corrected ${playerName}’s roster assignment.`;
    }
    if (item.type === "commissioner_contract_corrected") {
      return `Commissioner corrected ${playerName}’s contract.`;
    }
  }
  return item.summary;
}

const TRADE_ACTIVITY_STATUS = {
  trade_proposal_created: ["Offered Trade", "offered"],
  trade_proposal_rejected: ["Declined", "declined"],
  trade_proposal_cancelled: ["Cancelled", "cancelled"],
  trade_proposal_automatically_cancelled: ["Cancelled", "cancelled", "Conflicting offer"],
  trade_completed: ["Accepted", "accepted"],
  trade_proposal_edited: ["Edited offer", "offered"],
  trade_participant_accepted: ["Partially accepted", "pending"],
  trade_awaiting_commissioner_approval: ["Awaiting commissioner approval", "pending"],
  trade_proposal_expired: ["Expired", "expired"],
};

function activityTradeNames(item, teamNames) {
  const metadata = item.metadata || {};
  // Redacted entries carry only the permitted participants. Never infer additional ones.
  if (metadata.detailsVisible === false) return metadata.teams.map(team => team.name);
  if (item.tradeTeams) return item.tradeTeams.map(team => team.name);
  // Older activity pages predate tradeTeams. Asset order alone cannot establish the sender.
  if (!metadata.proposingTeamId) return [];
  const participantIds = [...new Set([
    metadata.proposingTeamId, metadata.receivingTeamId,
    ...(metadata.participantTeamIds || []),
    ...(metadata.participants || []).map(participant => participant.teamId),
    ...(metadata.assets || []).flatMap(asset => [asset.sourceTeamId, asset.destinationTeamId]),
  ].filter(id => typeof id === "string" && id))];
  return participantIds.map(id => teamNames.get(id));
}

function TradeActivityHeading({ item, teamNames }) {
  const status = TRADE_ACTIVITY_STATUS[item.type];
  const [sender, ...recipients] = activityTradeNames(item, teamNames);
  if (!status || !sender || !recipients.length || recipients.some(name => !name)) return item.summary;
  const [label, tone, qualifier] = status;
  return <span className="hl-activity-trade">
    <span className="hl-activity-trade-status" data-tone={tone}>{label}</span>
    <span className="hl-activity-trade-route">
      <span className="hl-visually-hidden">Offer from </span><bdi>{sender}</bdi>
      <span aria-hidden="true"> → </span><span className="hl-visually-hidden"> to </span>
      <bdi>{recipients.join(" and ")}</bdi>
      {qualifier && <span className="hl-activity-context"> · {qualifier}</span>}
    </span>
  </span>;
}

function activitySource(item) {
  const type = String(item.type || "").toLowerCase();
  if (type.includes("free_agent_draft") || type.startsWith("fad_")) {
    return "Via Free Agent Draft";
  }
  if (item.actor?.displayName) return `By ${item.actor.displayName}`;
  if (item.actor?.authority === "system") return "League automation";
  return "League update";
}

function activityTradeReceipts(item, teamNames) {
  if (activityCategory(item.type) !== "trade" || !Array.isArray(item.metadata?.assets)) {
    return [];
  }
  const receipts = new Map();
  const assets = item.metadata.assets.filter(asset => asset && typeof asset === "object").map(asset => ({
    ...asset,
    snapshot: asset.executionSnapshot || asset.snapshot || asset.proposalSnapshot || {},
    type: asset.assetType || asset.type || "asset",
  }));
  const retainedContract = retention => assets.find(asset =>
    asset.type === "contract" && asset.snapshot.contract?.id &&
    asset.snapshot.contract.id === retention.snapshot.contractId &&
    asset.sourceTeamId === retention.sourceTeamId &&
    asset.destinationTeamId === retention.destinationTeamId
  );
  const retentionLabel = retention => {
    const amount = retention.snapshot.retainedAavCents;
    const retainingTeam = namedTeam(teamNames,
      retention.snapshot.retainingTeamId || retention.sourceTeamId, "the sending team");
    return Number.isSafeInteger(amount) && amount > 0
      ? `${money(amount)} retained per season by ${retainingTeam}`
      : `Salary retained by ${retainingTeam}`;
  };
  for (const asset of assets) {
    const { snapshot, type } = asset;
    if (type === "requested_retention" && retainedContract(asset)) continue;
    const playerName = snapshot.player?.name || snapshot.player?.fullName || null;
    let title = playerName ||
      (type === "draft_pick"
        ? `${formatSeason(snapshot.targetSeasonLabel, "Future")} Round ${snapshot.roundNumber || "?"} pick`
        : type.includes("future_consideration")
          ? "Future Considerations"
          : activityWords(type));
    if (type === "contract") {
      const retentions = assets.filter(retention =>
        retention.type === "requested_retention" && retainedContract(retention) === asset);
      if (retentions.length) title += ` (${retentions.map(retentionLabel).join("; ")})`;
    } else if (type === "requested_retention") {
      title = `${playerName || "Player"} (${retentionLabel(asset)})`;
    }
    const destination = namedTeam(
      teamNames,
      asset.destinationTeamId,
      "Receiving team"
    );
    if (!receipts.has(destination)) receipts.set(destination, []);
    receipts.get(destination).push(title);
  }
  return [...receipts.entries()].map(([teamName, assets]) => ({
    teamName,
    assets,
  }));
}

function ActivityEntry({ item, teamNames }) {
  const category = isAuctionAward(item) ? "auction" : activityCategory(item.type);
  const receipts = activityTradeReceipts(item, teamNames);
  const teamName = item.team?.name || namedTeam(teamNames, item.teamId, null);
  const playerName = item.player?.name || null;
  const change = activityChangeSummary(item.metadata);
  const title = activityTitle(item, teamNames);
  const subject = [playerName, teamName].filter((name) => name && !title.includes(name)).join(" · ");
  const hasDetails = item.metadata?.detailsVisible !== false && category !== "buyout" && !isAuctionAward(item) && (change || item.reason || receipts.length > 0);
  return (
    <li className={`hl-activity-entry hl-activity-entry--${category}`}>
      <span aria-hidden="true" />
      <div className="hl-activity-line">
        <strong>{category === "trade" ? <TradeActivityHeading item={item} teamNames={teamNames} />
          : playerName && (item.player?.id || item.playerId)
          ? <PlayerName playerId={item.player?.id || item.playerId}>{title}</PlayerName>
          : title}{subject && category !== "trade" ? ` · ${subject}` : ""}</strong>
        <span className="hl-activity-context">
          <time
            className="hl-activity-time"
            dateTime={new Date(item.occurredAtMs).toISOString()}
          >
            {time(item.occurredAtMs)}
          </time>
        </span>
        {hasDetails && <details className="hl-activity-details">
          <summary>Details</summary>
          {category === "commissioner" && <span className="hl-activity-context">{activitySource(item)}</span>}
        {change && <p className="hl-activity-change">{change}</p>}
        {item.reason && <p className="hl-activity-reason">{item.reason}</p>}
        {receipts.length > 0 && (
          <div className="hl-activity-assets">
            {receipts.map(({ teamName: recipient, assets }) => (
              <p key={recipient}>
                <strong>{recipient} receives:</strong> {assets.join(", ")}
              </p>
            ))}
          </div>
        )}
        </details>}
      </div>
    </li>
  );
}

function ErrorMessage({ error }) {
  if (!error) return null;
  return <ErrorBlock error={error} />;
}

function useLeagueContext(leagueId) {
  const session = useSession();
  const leagues = useQuery({
    ...visibleLeaguesQuery(session.httpClient),
    enabled: session.status === "authenticated",
  });
  const league = leagues.data?.find(({ id }) => id === leagueId) || null;
  const teams = useQuery({
    ...leagueTeamsQuery(session.httpClient, leagueId),
    enabled: session.status === "authenticated" && Boolean(league),
  });
  const managedTeams = useMemo(() => {
    if (!teams.data || !session.user) return [];
    if (league?.membership.permissionCategory === "commissioner") return teams.data;
    return teams.data.filter((team) => team.currentManager?.userId === session.user.id);
  }, [league, session.user, teams.data]);
  const managerControlledTeams = useMemo(() => {
    if (!teams.data || !session.user) return [];
    return teams.data.filter(
      (team) => team.currentManager?.userId === session.user.id
    );
  }, [session.user, teams.data]);
  return {
    session,
    leagues,
    league,
    teams,
    managedTeams,
    managerControlledTeams,
  };
}

function LeaguePageState({ context, title, children, headingActions, className = "" }) {
  if (context.session.status === "unauthenticated") {
    return <Navigate to={routePaths.home} replace state={{ reason: "sign-in" }} />;
  }
  if (context.session.status === "unknown" || context.leagues.isPending) {
    return <main className="hl-page"><Surface><LoadingBlock>Checking secure league access…</LoadingBlock></Surface></main>;
  }
  if (context.leagues.isError) return <main className="hl-page"><Surface className="hl-state-surface"><ErrorMessage error={context.leagues.error} /></Surface></main>;
  if (!context.league) {
    return <main className="hl-page"><PageHeading eyebrow="Transactions" title={title} /><p className="hl-form-message is-error" role="alert">This league is not in your active memberships.</p></main>;
  }
  return (
    <main className={`hl-page hl-page--wide hl-transaction-page ${className}`}>
      <PageHeading
        eyebrow={context.league.name}
        title={title}
        actions={headingActions}
      />
      {children}
    </main>
  );
}

function StartAuctionForm({ context, leagueId }) {
  const [searchParams] = useSearchParams();
  const client = context.session.httpClient;
  const queryClient = useQueryClient();
  const [teamId, setTeamId] = useState("");
  const [playerSearch, setPlayerSearch] = useState("");
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [aavDollars, setAavDollars] = useState("1.50");
  const [termYears, setTermYears] = useState("1");
  const [clientError, setClientError] = useState(null);
  const [prefillConsumed, setPrefillConsumed] = useState(false);
  const prefilledPlayerId = searchParams.get("playerId");
  const prefilledPlayer = useQuery({
    ...leaguePlayerDetailQuery(
      client,
      leagueId,
      prefilledPlayerId || "invalid"
    ),
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      /^[a-f0-9-]{36}$/.test(prefilledPlayerId || ""),
  });
  const players = useQuery({
    ...playerSearchQuery(client, {
      query: playerSearch,
      status: "active",
      limit: 12,
      leagueId,
      auctionEligible: true,
    }),
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      playerSearch.trim().length > 0,
  });
  const mutation = useMutation({
    mutationFn: (body) => startAuction(client, leagueId, body, key("auction-start")),
    onSuccess: async () => {
      setPlayerSearch("");
      setSelectedPlayer(null);
      setSuggestionsOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionKeys.auctions(leagueId) }),
        queryClient.invalidateQueries({ queryKey: playerKeys.searches }),
      ]);
    },
  });
  useEffect(() => {
    if (!prefilledPlayer.data || selectedPlayer || prefillConsumed) return;
    setPrefillConsumed(true);
    if (prefilledPlayer.data.league.ownership) {
      setClientError(
        new Error("That player is already assigned in this league.")
      );
      return;
    }
    setSelectedPlayer(prefilledPlayer.data);
    setPlayerSearch(prefilledPlayer.data.fullName);
    setSuggestionsOpen(false);
  }, [prefillConsumed, prefilledPlayer.data, selectedPlayer]);
  if (context.teams.isPending) return <p>Loading authorized teams…</p>;
  if (context.managedTeams.length === 0) return <p>You do not currently control a team that can start an auction.</p>;
  const effectiveTeamId = teamId || context.managedTeams[0].id;
  const suggestions = players.data?.players || [];

  function choosePlayer(player) {
    setSelectedPlayer(player);
    setPlayerSearch(player.fullName);
    setSuggestionsOpen(false);
    setClientError(null);
  }

  function submit(event) {
    event.preventDefault();
    try {
      if (!selectedPlayer || selectedPlayer.fullName !== playerSearch) {
        throw new Error("Select an available player from the suggestions.");
      }
      const offer = validateAuctionOffer(aavDollars, termYears, { action: "start" });
      setClientError(null);
      mutation.mutate({
        teamId: effectiveTeamId,
        playerId: selectedPlayer.id,
        totalValueCents: offer.totalValueCents,
        termYears: offer.termYears,
      });
    } catch (error) {
      setClientError(error);
    }
  }

  return (
    <form className="hl-surface hl-feature-form" style={card} onSubmit={submit}>
      <h2>Start an auction</h2>
      <div className="hl-auction-form-grid" style={row}>
        {context.managedTeams.length > 1 ? (
          <label className="hl-auction-field hl-auction-field--team">
            Team<br />
            <select
              style={input}
              value={effectiveTeamId}
              onChange={(e) => setTeamId(e.target.value)}
            >
              {context.managedTeams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label
          className="hl-auction-field hl-auction-field--player"
          htmlFor="auction-player-search"
        >
          Player<br />
          <input
            id="auction-player-search"
            style={input}
            role="combobox"
            aria-autocomplete="list"
            aria-controls="auction-player-suggestions"
            aria-expanded={suggestionsOpen && playerSearch.trim().length > 0}
            autoComplete="off"
            required
            value={playerSearch}
            onChange={(event) => {
              setPlayerSearch(event.target.value);
              setSelectedPlayer(null);
              setSuggestionsOpen(true);
            }}
            onFocus={() => setSuggestionsOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSuggestionsOpen(false);
              if (
                event.key === "Enter" &&
                suggestionsOpen &&
                suggestions.length === 1
              ) {
                event.preventDefault();
                choosePlayer(suggestions[0]);
              }
            }}
          />
          {suggestionsOpen && playerSearch.trim().length > 0 && (
            <span
              id="auction-player-suggestions"
              role="listbox"
              aria-label="Available players"
              style={{ display: "grid", gap: 4, marginTop: 4 }}
            >
              {players.isPending ? (
                <span role="status">Searching available players…</span>
              ) : players.isError ? (
                <ErrorBlock
                  error={players.error}
                  fallback="Available players could not be searched."
                  impact="You cannot select a player for this auction yet."
                  recovery="Check the player name and try again."
                />
              ) : suggestions.length === 0 ? (
                <span>No available players match that name.</span>
              ) : suggestions.map((player) => (
                <button
                  className="hl-player-suggestion"
                  key={player.id}
                  type="button"
                  role="option"
                  aria-selected={selectedPlayer?.id === player.id}
                  onClick={() => choosePlayer(player)}
                  style={{ textAlign: "left" }}
                >
                  {player.fullName}
                  {player.provider?.normalizedPosition
                    ? ` (${player.provider.normalizedPosition})`
                    : ""}
                  {player.provider?.nhlTeamAbbreviation
                    ? ` — ${player.provider.nhlTeamAbbreviation}`
                    : ""}
                </button>
              ))}
            </span>
          )}
        </label>
        <label className="hl-auction-field">
          AAV (dollars per year)<br />
          <input
            style={input}
            type="number"
            inputMode="decimal"
            min="1.00"
            step="0.25"
            required
            value={aavDollars}
            onChange={(e) => setAavDollars(e.target.value)}
          />
        </label>
        <label className="hl-auction-field">
          Term<br />
          <select
            style={input}
            value={termYears}
            onChange={(e) => setTermYears(e.target.value)}
          >
            <option value="1">1 year</option>
            <option value="2">2 years</option>
            <option value="3">3 years</option>
          </select>
        </label>
        <button
          className="hl-button hl-button--primary hl-auction-submit"
          disabled={mutation.isPending || !selectedPlayer}
        >
          Start auction
        </button>
      </div>
      <ErrorMessage
        error={clientError || prefilledPlayer.error || mutation.error}
      />
    </form>
  );
}

function OwnBidForm({ auction, managedTeams, client, leagueId }) {
  const queryClient = useQueryClient();
  const availableTeams = managedTeams.filter((team) =>
    !auction.participants.some((participant) => participant.teamId === team.id) ||
    auction.ownBid?.teamId === team.id
  );
  const [teamId, setTeamId] = useState(auction.ownBid?.teamId || availableTeams[0]?.id || "");
  const [aav, setAav] = useState(centsToDollarInput(auction.ownBid?.aavCents || 150));
  const [term, setTerm] = useState(String(auction.ownBid?.termYears || 1));
  const [clientError, setClientError] = useState(null);
  const mutation = useMutation({
    mutationFn: () => putOwnBid(client, leagueId, auction.id, {
      teamId,
      totalValueCents: validateAuctionOffer(aav, term, { action: auction.ownBid ? "edit" : "join" }).totalValueCents,
      termYears: Number(term),
    }, { version: auction.ownBid?.version, idempotencyKey: key("auction-bid") }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: transactionKeys.auctions(leagueId) }),
  });
  if (availableTeams.length === 0) return null;

  function submit(event) {
    event.preventDefault();
    try {
      validateAuctionOffer(aav, term, { action: auction.ownBid ? "edit" : "join" });
      setClientError(null);
      mutation.mutate();
    } catch (error) {
      setClientError(error);
    }
  }

  return (
    <form className="hl-inline-form" onSubmit={submit}>
      <div className="hl-auction-form-grid" style={row}>
        {availableTeams.length > 1 ? (
          <label className="hl-auction-field hl-auction-field--team">
            Your team<br />
            <select
              style={input}
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
            >
              {availableTeams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="hl-auction-field">
          AAV (dollars per year)<br />
          <input
            style={input}
            type="number"
            inputMode="decimal"
            min={auction.ownBid ? "1.00" : "1.50"}
            step="0.25"
            required
            value={aav}
            onChange={(e) => setAav(e.target.value)}
          />
        </label>
        <label className="hl-auction-field">
          Term<br />
          <select
            style={input}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          >
            <option value="1">1 year</option>
            <option value="2">2 years</option>
            <option value="3">3 years</option>
          </select>
        </label>
        <button
          className="hl-button hl-button--primary hl-auction-submit"
          disabled={mutation.isPending}
        >
          {auction.ownBid ? "Update my bid" : "Join auction"}
        </button>
      </div>
      <ErrorMessage error={clientError || mutation.error} />
    </form>
  );
}

export function AuctionsPage() {
  const { leagueId } = useParams();
  const context = useLeagueContext(leagueId);
  const auctions = useQuery({
    ...auctionsQuery(context.session.httpClient, leagueId),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  return (
    <LeaguePageState context={context} title="Auctions">
      <p className="hl-inline-copy">Active bids are sealed. Only your own bid value and term are shown.</p>
      <StartAuctionForm context={context} leagueId={leagueId} />
      {auctions.isPending ? <Surface><LoadingBlock>Loading active auctions…</LoadingBlock></Surface> :
        auctions.isError ? <ErrorMessage error={auctions.error} /> :
        auctions.data.length === 0 ? <Surface><EmptyBlock title="No active auctions" /></Surface> : <div className="hl-card-grid">{auctions.data.map((auction) => (
          <article className="hl-surface hl-transaction-card" key={auction.id} style={card}>
            <h2><PlayerName leagueId={leagueId} playerId={auction.player.id}>{auction.player.fullName}</PlayerName> <small>({auction.player.positionGroup})</small></h2>
            <p>Closes {time(auction.bidClosesAtMs)} · {auction.participantCount} participating team(s)</p>
            <p>Participants: {auction.participants.map(({ teamName }) => teamName).join(", ")}</p>
            {auction.ownBid ? (
              <p>Your sealed bid: {money(auction.ownBid.aavCents)} AAV for {auction.ownBid.termYears} year(s). Manager edits remaining: {auction.ownBid.remainingManagerEdits ?? "refresh to update"}. Cooldown ends {auction.ownBid.cooldownEndsAtMs === undefined ? "after the required waiting period" : time(auction.ownBid.cooldownEndsAtMs)}.</p>
            ) : <p>You have no bid in this auction.</p>}
            <OwnBidForm auction={auction} managedTeams={context.managedTeams} client={context.session.httpClient} leagueId={leagueId} />
          </article>
        ))}</div>}
      <p className="hl-page-backlink"><Link to={routePaths.league(leagueId)}>Back to dashboard</Link></p>
    </LeaguePageState>
  );
}

const ASSET_TYPES = [
  ["player", "Player"],
  ["draft_pick", "Draft pick"],
  ["dead_cap", "Dead cap"],
];

function playerAssetReference(type, reference) {
  return `${type}:${reference}`;
}

function assetChoices(asset, workspace) {
  if (!workspace) return [];
  switch (asset.type) {
    case "player":
      return [
        ...workspace.tradeAssets.contracts.map((choice) => ({
          ...choice,
          id: playerAssetReference("contract", choice.id),
        })),
        ...workspace.tradeAssets.prospects.map((choice) => ({
          ...choice,
          id: playerAssetReference("prospect_right", choice.id),
        })),
      ];
    case "draft_pick":
      return workspace.tradeAssets.draftPicks;
    default:
      return [];
  }
}

function NewTradeForm({ context, leagueId, initialProposal = null, initialDraftId, counterTradeId = null, editing, onReviewChange, onLoadDraft, retryOnMount = true, toolbarTarget, formatControl }) {
  const formId = useId();
  const queryClient = useQueryClient();
  const draftStorage = useTradeDraftLibrary({ context, leagueId, format: "two", counterTradeId, editTradeId: editing?.tradeId, initialDraftId });
  const [draftLoadError, setDraftLoadError] = useState(null);
  const [note, setNote] = useState(initialProposal?.note ?? "");
  const standings = useTradeStandings(context, leagueId);
  const navigate = useNavigate();
  const submission = useRef(null);
  const submissionPending = useRef(false);
  const [reviewBody, setReviewBody] = useState(null);
  const [searchParams] = useSearchParams();
  const requestedAssetDirection = searchParams.get("assetDirection");
  const requestedAssetType = searchParams.get("assetType");
  const requestedAssetId = searchParams.get("assetId") || "";
  const requestedSourceTeamId = searchParams.get("sourceTeamId") || "";
  const requestedProposingTeamId =
    searchParams.get("proposingTeamId") || "";
  const requestedPlayerType = ["contract", "prospect_right"].includes(
    requestedAssetType
  )
    ? requestedAssetType
    : null;
  const initialAssetType = requestedPlayerType
    ? "player"
    : ASSET_TYPES.some(([value]) => value === requestedAssetType)
      ? requestedAssetType
      : "player";
  const initialAssetReference = requestedPlayerType
    ? playerAssetReference(requestedPlayerType, requestedAssetId)
    : requestedAssetId;
  const prefillRequestedAsset =
    requestedAssetDirection === "requested" && Boolean(requestedAssetId);
  const [proposingTeamId, setProposingTeamId] = useState(
    initialProposal?.proposingTeamId ?? requestedProposingTeamId
  );
  const [receivingTeamId, setReceivingTeamId] = useState(
    initialProposal?.receivingTeamId ?? (prefillRequestedAsset ? requestedSourceTeamId : "")
  );
  const [proposingAssets, setProposingAssets] = useState(initialProposal?.proposingAssets ?? [
    prefillRequestedAsset
      ? { type: "player", reference: "" }
      : {
          type: initialAssetType,
          reference: initialAssetReference,
        },
  ]);
  const [receivingAssets, setReceivingAssets] = useState(initialProposal?.receivingAssets ?? [
    prefillRequestedAsset
      ? {
          type: initialAssetType,
          reference: initialAssetReference,
        }
      : { type: "player", reference: "" },
  ]);
  const [clientError, setClientError] = useState(null);
  const proposer =
    context.managerControlledTeams.some(({ id }) => id === proposingTeamId)
      ? proposingTeamId
      : context.managerControlledTeams.length === 1 ? context.managerControlledTeams[0].id : "";
  const receiving =
    context.teams.data?.some(
      ({ id }) => id === receivingTeamId && id !== proposer
    )
      ? receivingTeamId
      : "";
  const proposerWorkspace = useQuery({
    ...teamWorkspaceQuery(
      context.session.httpClient,
      leagueId,
      proposer || "invalid"
    ),
    retryOnMount,
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      Boolean(proposer),
  });
  const receivingWorkspace = useQuery({
    ...teamWorkspaceQuery(
      context.session.httpClient,
      leagueId,
      receiving || "invalid"
    ),
    retryOnMount,
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      Boolean(receiving),
  });
  const draftCapPreview = projectDraftTradeCap({
    proposingAssets,
    proposingWorkspace: proposerWorkspace.data,
    receivingAssets,
    receivingWorkspace: receivingWorkspace.data,
  });
  let impactDraft = null;
  try {
    if (proposerWorkspace.data && receivingWorkspace.data && proposingAssets.length && receivingAssets.length) {
      assertDeadCapBudget(proposingAssets, proposerWorkspace.data);
      assertDeadCapBudget(receivingAssets, receivingWorkspace.data);
      impactDraft = { proposingTeamId: proposer, receivingTeamId: receiving,
        proposingAssets: buildSide(proposingAssets), receivingAssets: buildSide(receivingAssets) };
    }
  } catch { /* Incomplete selections keep current roster counts until a valid preview is available. */ }
  const impactFingerprint = impactDraft ? JSON.stringify(impactDraft) : null;
  const [settledImpact, setSettledImpact] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettledImpact(impactFingerprint), 250);
    return () => clearTimeout(timer);
  }, [impactFingerprint]);
  const liveImpact = useQuery({
    ...draftTradePreviewQuery(context.session.httpClient, leagueId, context.session.user?.id, impactDraft),
    enabled: Boolean(!reviewBody && impactFingerprint && impactFingerprint === settledImpact && context.league && context.session.status === "authenticated"),
  });
  const mutation = useMutation({
    mutationFn: ({ body, idempotencyKey }) => editing
      ? editTrade(context.session.httpClient, leagueId, editing.tradeId, body, { version: editing.version, idempotencyKey })
      : counterTradeId
      ? counterTrade(context.session.httpClient, leagueId, counterTradeId, body, idempotencyKey)
      : createTrade(context.session.httpClient, leagueId, body, idempotencyKey),
    onSuccess: (result) => {
      const cleared = draftStorage.clear();
      navigate(routePaths.trade(leagueId, result.proposal.id), { state: cleared ? null : { tradeDraftNotice: `${editing ? "Changes saved" : "Trade sent"}. This browser could not remove the saved draft.` } });
      if (counterTradeId) {
        void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, counterTradeId) });
        void queryClient.invalidateQueries({ queryKey: ["league", leagueId, "activity"] });
      }
      if (editing) {
        void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, editing.tradeId) });
        void queryClient.invalidateQueries({ queryKey: ["league", leagueId, "activity"] });
      }
      return queryClient.invalidateQueries({ queryKey: transactionKeys.trades(leagueId) });
    },
    onError: () => {
      submissionPending.current = false;
      if (editing) void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, editing.tradeId), exact: true });
    },
  });
  const sides = [
    { teamLabel: "Team A", teamId: proposer, team: proposerWorkspace.data?.team || context.teams.data?.find(team => team.id === proposer), workspace: proposerWorkspace.data, assets: proposingAssets, setAssets: setProposingAssets, pending: proposerWorkspace.isPending, error: proposerWorkspace.error },
    { teamLabel: "Team B", teamId: receiving, team: receivingWorkspace.data?.team || context.teams.data?.find(team => team.id === receiving), workspace: receivingWorkspace.data, assets: receivingAssets, setAssets: setReceivingAssets, pending: Boolean(receiving) && receivingWorkspace.isPending, error: receivingWorkspace.error },
  ];
  function saveDraft() {
    setDraftLoadError(null);
    draftStorage.save({ proposingTeamId: proposer, receivingTeamId: receiving, proposingAssets, receivingAssets, ...(note ? { note } : {}) }, captureDraftAssetNames(sides));
  }
  async function restoreDraft(entry) {
    setDraftLoadError(null);
    const checked = await draftStorage.verify(entry);
    if (checked.status !== "available") {
      setDraftLoadError(new Error(checked.status === "unavailable" ? checked.reasons.join(" ")
        : "Current asset availability could not be checked. Your saved draft is unchanged; try loading it again when rosters are available."));
      return;
    }
    if (entry.format !== "two") { onLoadDraft?.(entry); return; }
    const saved = entry.draft;
    if (!context.managerControlledTeams.some(team => team.id === saved.proposingTeamId) || (saved.receivingTeamId && !context.teams.data.some(team => team.id === saved.receivingTeamId))) {
      setDraftLoadError(new Error("A saved team is no longer available to this account. Choose current teams to start a new trade.")); return;
    }
    if ((counterTradeId || editing) && (saved.proposingTeamId !== proposer || saved.receivingTeamId !== receiving)) {
      setDraftLoadError(new Error("This saved draft no longer matches this proposal’s teams.")); return;
    }
    setProposingTeamId(saved.proposingTeamId); setReceivingTeamId(saved.receivingTeamId);
    setProposingAssets(saved.proposingAssets); setReceivingAssets(saved.receivingAssets); setClientError(null);
    setNote(saved.note ?? "");
    draftStorage.select(entry.id);
    setReviewBody(null); mutation.reset(); onReviewChange(false);
  }
  const draftControls = { drafts: draftStorage.drafts, onRestore: restoreDraft, checkingDraft: draftStorage.checkingId,
    onRemove: id => { setDraftLoadError(null); return draftStorage.clear(id); },
    draftMessage: draftStorage.message, draftError: draftStorage.error || draftLoadError };
  if (context.teams.isPending) return <p>Loading trade teams…</p>;
  if (context.managerControlledTeams.length === 0) return <p>You do not currently control a team that can propose a trade.</p>;
  function buildSide(items) {
    const built = items.flatMap((item) => {
      const asset = buildTradeAsset(item);
      if (
        asset.type !== "contract" ||
        !String(item.retainedAavDollars || "").trim()
      ) {
        return [asset];
      }
      return [
        asset,
        buildTradeAsset({
          type: "requested_retention",
          reference: asset.contractId,
          retainedAavCents: dollarsToCents(item.retainedAavDollars),
          retainedAavDollars: item.retainedAavDollars,
        }),
      ];
    });
    const contractIds = new Set(
      built
        .filter((asset) => asset.type === "contract")
        .map(({ contractId }) => contractId)
    );
    return built.flatMap((asset) => {
      if (
        asset.type !== "requested_retention" ||
        contractIds.has(asset.contractId)
      ) {
        return [asset];
      }
      contractIds.add(asset.contractId);
      return [
        { type: "contract", contractId: asset.contractId },
        asset,
      ];
    });
  }
  function submit(event) {
    event.preventDefault();
    if (submissionPending.current || mutation.isPending) return;
    try {
      if (!proposer || !receiving) throw new Error("Choose both teams before previewing the trade.");
      {
        for (const [assets, workspace] of [[proposingAssets, proposerWorkspace.data], [receivingAssets, receivingWorkspace.data]]) {
          assertDeadCapBudget(assets, workspace);
          if (assets.some(asset => asset.type !== "dead_cap" &&
              !assetChoices(asset, workspace).some(({ id }) => id === asset.reference))) {
            throw new Error("An offered item is no longer available. Choose a replacement or remove it before sending.");
          }
        }
      }
      const body = {
        proposingTeamId: proposer,
        receivingTeamId: receiving,
        proposingAssets: buildSide(proposingAssets),
        receivingAssets: buildSide(receivingAssets),
        ...tradeNoteFields(note, editing),
      };
      setClientError(null);
      setReviewBody(body);
      onReviewChange(true);
    } catch (error) {
      submissionPending.current = false;
      setClientError(error);
    }
  }
  function send() {
    if (submissionPending.current || mutation.isPending || !reviewBody || (editing && (!editing.canSave || isTradeVersionConflict(mutation.error)))) return;
    const fingerprint = JSON.stringify(reviewBody);
    if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, idempotencyKey: key(editing ? "trade-edit" : counterTradeId ? "trade-counter" : "trade-proposal") };
    submissionPending.current = true;
    mutation.mutate({ body: reviewBody, idempotencyKey: submission.current.idempotencyKey });
  }
  if (reviewBody) return <TradeProposalReview context={context} leagueId={leagueId} body={reviewBody}
    teams={sides.map(side => side.team).filter(Boolean)}
    workspaces={[proposerWorkspace.data, receivingWorkspace.data]} workspacesFetching={proposerWorkspace.isFetching || receivingWorkspace.isFetching}
    counterTradeId={counterTradeId} editing={editing} pending={mutation.isPending} error={clientError || proposerWorkspace.error || receivingWorkspace.error || mutation.error}
    onSaveDraft={saveDraft} draftControls={draftControls} sides={sides} standingsRows={standings.data?.rows} toolbarTarget={toolbarTarget}
    onSubmit={send} onEdit={() => { setReviewBody(null); mutation.reset(); onReviewChange(false); }} />;
  const previewAction = (atTop = false) => <button type="submit" form={formId} aria-label={atTop ? "Preview trade at top" : undefined} className={`hl-button hl-button--primary ${composerStyles.actionButton}`}
    disabled={mutation.isPending || proposerWorkspace.isPending || receivingWorkspace.isPending || !receiving}>Preview trade</button>;
  return (
    <form id={formId} className={composerStyles.form} onSubmit={submit}>
      {counterTradeId && <p>Counter proposal: edit the offer below. Sending it will decline the original offer.</p>}
      <TradeToolbar target={toolbarTarget} formatControl={formatControl} actions={previewAction(true)} onSave={saveDraft} {...draftControls} disabled={mutation.isPending} />
      <div className={floorStyles.floorGrid}>
        {sides.map((side, index) => <AssetEditor key={side.teamId || index} {...side}
          label={index === 0 ? "Proposing team sends" : "Receiving team sends"}
          selectionLabel={index === 0 ? "Proposing team" : "Receiving team"}
          teamOptions={index === 0 ? context.managerControlledTeams : context.teams.data.filter(team => team.id !== proposer)}
          teamSelectionDisabled={Boolean(counterTradeId || editing) || mutation.isPending}
          onTeamChange={index === 0 ? id => { setProposingTeamId(id); setReceivingTeamId(""); setProposingAssets([]); setReceivingAssets([]); }
            : id => { setReceivingTeamId(id); setReceivingAssets([]); }}
          standingsRows={standings.data?.rows} />)}
      </div>
      <TradeImpactSummary sides={sides} teams={sides.map(side => side.team).filter(Boolean)}
        description="Conditional estimate for the assets shown. It follows the established Active-roster, retained-salary, buyout, and zero-cap asset rules; the final server acceptance preview remains authoritative."
        pendingText={
          !receiving ? "Choose a receiving team to compare this trade."
          : proposerWorkspace.isPending || receivingWorkspace.isPending
            ? "Loading current cap totals…"
            : proposerWorkspace.isError || receivingWorkspace.isError
              ? "One or more current cap totals could not be loaded. No missing value has been estimated."
              : draftCapPreview.message
        }
        capTeams={[
          {
            id: proposer,
            name:
              proposerWorkspace.data?.team?.name ||
              context.teams.data?.find(({ id }) => id === proposer)?.name ||
              "Proposing team",
            ...draftCapPreview.teams[0],
            ...(liveImpact.data && !liveImpact.isError && impactFingerprint === settledImpact ? capImpactTeam({ id: proposer,
              workspace: proposerWorkspace.data, previewTeam: liveImpact.data.teams.find(team => team.teamId === proposer) }) : {}),
          },
          {
            id: receiving,
            name:
              receivingWorkspace.data?.team?.name ||
              context.teams.data?.find(({ id }) => id === receiving)?.name ||
              "Receiving team",
            ...draftCapPreview.teams[1],
            ...(liveImpact.data && !liveImpact.isError && impactFingerprint === settledImpact ? capImpactTeam({ id: receiving,
              workspace: receivingWorkspace.data, previewTeam: liveImpact.data.teams.find(team => team.teamId === receiving) }) : {}),
          },
        ]}
      />
      {counterTradeId && <Link className="hl-button hl-button--quiet" to={routePaths.trade(leagueId, counterTradeId)}>Back to original offer</Link>}
      <ErrorMessage error={clientError || proposerWorkspace.error || receivingWorkspace.error || mutation.error} />
      <TradeRosters sides={sides.filter(side => side.team)} standingsRows={standings.data?.rows} teams={context.teams.data} httpClient={context.session.httpClient} />
      <TradeNoteField value={note} onChange={setNote} />
      <div className={composerStyles.actionRow}>{previewAction()}</div>
      {standings.isError && <p role="status">Standings are unavailable. Projected pick numbers will appear when standings load.</p>}
    </form>
  );
}

function TradeComposer({ context, leagueId, onReviewChange, retryOnMount = true, toolbarTarget }) {
  const [format, setFormat] = useState("two");
  const [loadedDraft, setLoadedDraft] = useState(null);
  const loadDraft = entry => { setLoadedDraft(entry); setFormat(entry.format); onReviewChange(false); };
  if (context.teams.isPending) return <LoadingBlock>Loading trade teams…</LoadingBlock>;
  const formatControl = <TradeFormatToggle value={format} onChange={value => { setLoadedDraft(null); setFormat(value); }} />;
  const restored = { initialProposal: loadedDraft?.draft, initialDraftId: loadedDraft?.id, onLoadDraft: loadDraft };
  return format === "three" ? <ThreeTeamTradeForm key={loadedDraft?.id || format} {...restored} context={context} leagueId={leagueId} AssetEditor={AssetEditor} assetChoices={assetChoices} ImpactPreview={DraftImpactPreview} ReviewScreen={TradeProposalReview} onReviewChange={onReviewChange} toolbarTarget={toolbarTarget} formatControl={formatControl} />
    : <NewTradeForm key={loadedDraft?.id || format} {...restored} context={context} leagueId={leagueId} onReviewChange={onReviewChange} retryOnMount={retryOnMount} toolbarTarget={toolbarTarget} formatControl={formatControl} />;
}

function CounterTradeForm({ context, leagueId, tradeId, respondingTeamId, onReviewChange, toolbarTarget }) {
  const original = useQuery({
    ...tradeQuery(context.session.httpClient, leagueId, tradeId),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  if (original.isPending || context.teams.isPending) return <LoadingBlock>Loading the original offer…</LoadingBlock>;
  if (original.isError) return <ErrorMessage error={original.error} />;
  let initialProposal;
  try {
    initialProposal = counterProposalDraft(original.data, {
      leagueId, tradeId, respondingTeamId, managedTeamIds: context.managerControlledTeams.map(({ id }) => id),
    });
  } catch (error) {
    return <p role="alert">{error.message}</p>;
  }
  if (initialProposal.participants) return <ThreeTeamTradeForm key={`${context.session.user.id}:${leagueId}:${tradeId}`} context={context} leagueId={leagueId} initialProposal={initialProposal} counterTradeId={tradeId} AssetEditor={AssetEditor} assetChoices={assetChoices} ImpactPreview={DraftImpactPreview} ReviewScreen={TradeProposalReview} onReviewChange={onReviewChange} toolbarTarget={toolbarTarget} />;
  return <NewTradeForm key={`${context.session.user.id}:${leagueId}:${tradeId}`} context={context} leagueId={leagueId} initialProposal={initialProposal} counterTradeId={tradeId} onReviewChange={onReviewChange} toolbarTarget={toolbarTarget} />;
}

function SenderTradeEditForm({ context, leagueId, tradeId, onReviewChange, toolbarTarget }) {
  const original = useQuery({
    ...tradeQuery(context.session.httpClient, leagueId, tradeId),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  if (context.teams.isPending) return <LoadingBlock>Loading the proposal’s teams…</LoadingBlock>;
  if (context.teams.isError) return <ErrorMessage error={context.teams.error} />;
  if (!original.data) return original.isError ? <ErrorMessage error={original.error} /> : <LoadingBlock>Loading the sent proposal…</LoadingBlock>;
  return <SenderTradeEditor key={`${context.session.user.id}:${leagueId}:${tradeId}`} context={context} leagueId={leagueId} tradeId={tradeId}
    original={original} onReviewChange={onReviewChange} toolbarTarget={toolbarTarget} />;
}

function SenderTradeEditor({ context, leagueId, tradeId, original, onReviewChange, toolbarTarget }) {
  const [basis] = useState(() => original.data);
  const [initiallyAllowed] = useState(() => canSenderEditTrade(original.data, {
    userId: context.session.user?.id, managedTeamIds: context.managerControlledTeams.map(team => team.id),
  }));
  const nowMs = useCurrentTime();
  const authority = { userId: context.session.user?.id, managedTeamIds: context.managerControlledTeams.map(team => team.id), nowMs };
  if (basis.id !== tradeId || basis.leagueId !== leagueId || !initiallyAllowed) {
    return <p role="alert">Only the original sender can edit a pending proposal before any recipient accepts it.</p>;
  }
  let initialProposal;
  try { initialProposal = senderTradeDraft(basis); } catch (error) { return <ErrorMessage error={error} />; }
  const canSave = !original.isError && !original.isFetching && original.data.version === basis.version && canSenderEditTrade(original.data, authority);
  const editing = { tradeId, version: basis.version, canSave };
  const shared = { context, leagueId, initialProposal, editing, onReviewChange, toolbarTarget };
  return <>
    <p>Editing this sent proposal. Participants stay the same; changes are saved only after review.</p>
    {!canSave && <p className={composerStyles.senderEditNotice} role="alert">This proposal changed or can no longer be edited. Your edits are still here. Save a draft before refreshing the current proposal.</p>}
    <p><Link to={routePaths.trade(leagueId, tradeId)}>View current proposal</Link></p>
    {initialProposal.participants ? <ThreeTeamTradeForm {...shared} AssetEditor={AssetEditor} assetChoices={assetChoices} ImpactPreview={DraftImpactPreview} ReviewScreen={TradeProposalReview} />
      : <NewTradeForm {...shared} />}
  </>;
}

export function TradesPage() {
  return <TradeOrientationGuard><TradesPageContent /></TradeOrientationGuard>;
}

function TradesPageContent() {
  const { leagueId } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const counterTradeId = searchParams.get("counterTradeId");
  const editTradeId = searchParams.get("editTradeId");
  const context = useLeagueContext(leagueId);
  const [status, setStatus] = useState("pending");
  const [toolbarTarget, setToolbarTarget] = useState(null);
  const reviewScope = `${context.session.user?.id}:${leagueId}:${editTradeId || counterTradeId || ""}:${searchParams.get("counterTeamId") || ""}`;
  const [reviewingScope, setReviewingScope] = useState(null);
  const reviewing = reviewingScope === reviewScope;
  const setReviewing = value => setReviewingScope(value ? reviewScope : null);
  const trades = useQuery({
    ...tradesQuery(context.session.httpClient, leagueId),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  // Start the existing trade-block reads before mounting the composer and list.
  // Their child observers reuse these keys instead of adding another load stage.
  const workspaceReadsEnabled = context.session.status === "authenticated" && Boolean(context.league?.currentSeason);
  const workspaces = useQueries({
    queries: (workspaceReadsEnabled ? context.teams.data || [] : []).map((team) => teamWorkspaceQuery(
      context.session.httpClient, leagueId, team.id
    )),
  });
  const loadScope = `${context.session.user?.id}:${leagueId}:${context.league?.currentSeason?.id}`;
  const [readyScope, setReadyScope] = useState(null);
  const initialPending = context.teams.isPending || trades.isPending || workspaces.some((query) => query.isPending);
  useEffect(() => {
    if (location.hash !== "#trade-block" || initialPending || reviewing) return;
    const panel = document.getElementById("trade-block");
    panel?.scrollIntoView?.({ block: "start" });
    panel?.focus({ preventScroll: true });
  }, [location.hash, initialPending, reviewing, loadScope]);
  if (context.league && !initialPending && readyScope !== loadScope) setReadyScope(loadScope);
  const controlledIds = new Set(context.managerControlledTeams.map(team => team.id));
  const visible = (trades.data || []).filter((trade) =>
    trade.storageStatus !== "expired" &&
    (status === "all" ||
      (trade.storageStatus === "declined" && trade.participants?.some(p => controlledIds.has(p.teamId) && p.acknowledgedAtMs === null)) ||
      ["proposed", "awaiting_commissioner_approval"].includes(
        trade.storageStatus
      ))
  );
  const managedTeamIds = new Set(
    (context.teams.data || [])
      .filter(
        ({ currentManager }) =>
          currentManager?.userId === context.session.user?.id
      )
      .map(({ id }) => id)
  );
  if (readyScope !== loadScope && initialPending) return <LeaguePageState context={context} title="Trades">
    <Surface><LoadingBlock>Loading trades…</LoadingBlock></Surface>
  </LeaguePageState>;
  return (
    <TradeOfferContext.Provider value={{ trades: trades.data || [], managedTeamIds, leagueId }}>
    <LeaguePageState context={context} title="Trades" className={composerStyles.page} headingActions={<div ref={setToolbarTarget} />}>
      {editTradeId ? <SenderTradeEditForm context={context} leagueId={leagueId} tradeId={editTradeId} onReviewChange={setReviewing} toolbarTarget={toolbarTarget} />
        : counterTradeId
        ? <CounterTradeForm key={`${leagueId}:${counterTradeId}`} context={context} leagueId={leagueId} tradeId={counterTradeId} respondingTeamId={searchParams.get("counterTeamId")} onReviewChange={setReviewing} toolbarTarget={toolbarTarget} />
        : <TradeComposer key={`${context.session.user?.id}:${leagueId}`} context={context} leagueId={leagueId} onReviewChange={setReviewing} retryOnMount={!workspaceReadsEnabled} toolbarTarget={toolbarTarget} />}
      {!reviewing && <>
      <TradeBlockPanel
        retryOnMount={!workspaceReadsEnabled}
        currentUserId={context.session.user?.id}
        enabled={context.session.status === "authenticated" && Boolean(context.league?.currentSeason) && !context.teams.isPending}
        httpClient={context.session.httpClient}
        leagueId={leagueId}
        teams={context.teams.data || []}
      />
      <div className={floorStyles.toolbar} role="group" aria-label="Status">{[["pending", "Pending"], ["all", "All non-expired"]].map(([value, label]) => <button type="button" className="hl-button hl-button--quiet" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}</div>
      {trades.isPending ? <Surface><LoadingBlock>Loading trades…</LoadingBlock></Surface> : trades.isError ? <ErrorMessage error={trades.error} /> : visible.length === 0 ? <Surface><EmptyBlock title="No proposals in this view." /></Surface> : (
        <Surface><ul className="hl-trade-list">{visible.map((trade) => {
          const awaitingManagedTeam =
            trade.storageStatus === "proposed" &&
            (trade.participants ? trade.participants.some(p => managedTeamIds.has(p.teamId) && p.decision === "pending") : managedTeamIds.has(trade.receivingTeam.id));
          const awaitingCommissioner =
            trade.storageStatus === "awaiting_commissioner_approval";
          return (
            <li
              key={trade.id}
              className={awaitingManagedTeam || awaitingCommissioner ? "is-awaiting-you" : undefined}
            >
              <Link to={routePaths.trade(leagueId, trade.id)}>
                <span>
                  <strong>{tradeTeams(trade).map(team => team.name).join(" ↔ ")}</strong>
                  <small>
                    {awaitingManagedTeam
                      ? "Awaiting your response"
                      : awaitingCommissioner
                        ? "Awaiting commissioner approval"
                      : trade.detailsVisible === false ? "Details private until execution"
                      : "Open proposal details"}
                  </small>
                  {trade.detailsVisible !== false && trade.note && tradeTeams(trade).some(team => managedTeamIds.has(team.id)) &&
                    <span className={composerStyles.listNote}>{trade.note}</span>}
                </span>
                <StatusBadge tone={awaitingManagedTeam || awaitingCommissioner ? "live" : "neutral"}>
                  {trade.status}
                </StatusBadge>
              </Link>
            </li>
          );
        })}</ul></Surface>
      )}
      <p>Expired proposals are preserved in <Link to={routePaths.leagueActivity(leagueId)}>League Activity</Link>.</p>
      <p className="hl-page-backlink"><Link to={routePaths.league(leagueId)}>Back to dashboard</Link></p>
      </>}
    </LeaguePageState>
    </TradeOfferContext.Provider>
  );
}

function tradeTeams(proposal) {
  return proposal?.participants?.map(p => ({ id: p.teamId, name: p.name })) || [proposal?.proposingTeam, proposal?.receivingTeam].filter(Boolean);
}

function AssetSummary({ asset, requestedRetention = null, destination = null, source = null, player = null, pick = null, standingsRows }) {
  const snapshot = asset.snapshot;
  const contract = snapshot.contract || snapshot.fantasyElc;
  const remainingYears = contract?.remainingYears;
  const contractSalary = Number.isSafeInteger(contract?.aavCents)
    ? Math.max(0, contract.aavCents - (contract.retainedAavCents || 0)) : null;
  let title = activityWords(asset.type);
  let description = "";
  switch (asset.type) {
    case "contract":
      title = snapshot.player?.name || "Player contract";
      description = activityWords(snapshot.ownership?.rosterCategory || "Rostered");
      break;
    case "prospect_right":
      title = snapshot.player?.name || "Prospect";
      description = snapshot.fantasyElc
        ? "Signed prospect · fantasy ELC"
        : "Unsigned prospect rights";
      break;
    case "draft_pick":
      title = `${formatSeason(snapshot.targetSeasonLabel, "Future")} Round ${snapshot.roundNumber}`;
      description = `${projectedPick(pick || { round: snapshot.roundNumber, originalTeam: snapshot.originalTeam }, standingsRows).label} · projected from current standings`;
      break;
    case "retention_obligation":
      title = `${snapshot.player?.name || "Player"} retained salary`;
      description = `${money(snapshot.retainedAavCents || 0)} per season · ${snapshot.years?.length || 0} remaining year(s)`;
      break;
    case "requested_retention":
      title = "Requested salary retention";
      description = `${money(snapshot.retainedAavCents || 0)} retained on the included player contract`;
      break;
    case "buyout_obligation":
      title = "Dead cap";
      description = "Historical buyout transfer";
      break;
    case "dead_cap":
      title = "Dead cap";
      description = snapshot.years?.map(year => `${formatSeason(year.seasonLabel)}: ${money(snapshot.annualAmountCents)}`).join(" · ") || "Same amount each year";
      break;
    case "future_consideration":
    case "future_consideration_instruction":
      title = "Future Considerations";
      description = snapshot.description || "Historical agreement";
      break;
    default:
      description = "Tradeable league asset";
  }
  if (asset.summaryLabel) {
    title = asset.summaryLabel.replace(/\s*\bAAV\b/gu, "");
    description = "";
  }
  const route = <>{destination && <p>To {destination}</p>}{source && <p>From {source}</p>}</>;
  if (asset.type === "draft_pick") return <TradePickBadge
    round={pick?.round ?? snapshot.roundNumber} seasonLabel={formatSeason(pick?.targetSeason?.label || snapshot.targetSeasonLabel, "Future")}
    projection={projectedPick(pick || { round: snapshot.roundNumber, originalTeam: snapshot.originalTeam }, standingsRows)}
    originalTeam={pick?.originalTeam || snapshot.originalTeam} label={title}><div className={comparisonStyles.assetNotes}>{route}</div></TradePickBadge>;
  const isPlayer = ["contract", "prospect_right"].includes(asset.type);
  const displayPlayer = player || snapshot.player;
  return (
    <TradeAssetCard name={isPlayer ? <PlayerName playerId={snapshot.player?.id}>{title}</PlayerName> : title} label={title}
      nhlAbbreviation={isPlayer ? displayPlayer?.nhlTeamAbbreviation : undefined}
      kind={isPlayer ? (asset.type === "prospect_right" ? "Prospect" : "Player") : ["dead_cap", "buyout_obligation"].includes(asset.type) ? "Dead cap" : activityWords(asset.type)}
      footer={<div className={comparisonStyles.assetNotes}>{route}{description && <p>{description}</p>}</div>}>
      {isPlayer && <p className={comparisonStyles.playerMeta}>{displayPlayer?.normalizedPosition || displayPlayer?.position || "—"} · {displayPlayer?.nhlTeamAbbreviation || "—"}{player?.age != null ? ` · ${player.age} yrs` : ""}</p>}
      {["contract", "prospect_right"].includes(asset.type) && <TradeContractSummary
        salaryCents={contractSalary}
        years={remainingYears ?? contract?.originalTermYears}
        termLabel={remainingYears == null ? "Original term" : "Remaining"}
        unsigned={asset.type === "prospect_right" && !contract}
      />}
      {asset.type === "buyout_obligation" && <TradeContractSummary salaryCents={snapshot.annualPenaltyBasisCents} years={snapshot.remainingYears ?? snapshot.years?.length} />}
      {asset.type === "dead_cap" && <TradeContractSummary salaryCents={snapshot.annualAmountCents} years={snapshot.termYears} />}
      {isPlayer && <TradeRetentionBadge cents={requestedRetention?.snapshot.retainedAavCents} />}
      {isPlayer && <PlayerMetrics player={player} salaryCents={Number.isSafeInteger(contractSalary) ? Math.max(0, contractSalary - (requestedRetention?.snapshot.retainedAavCents || 0)) : undefined} />}
    </TradeAssetCard>
  );
}

function groupRequestedRetention(assets) {
  const requestedByContractId = new Map();
  for (const asset of assets) {
    const contractId =
      asset.type === "requested_retention"
        ? asset.snapshot?.contractId
        : null;
    if (contractId && !requestedByContractId.has(contractId)) {
      requestedByContractId.set(contractId, asset);
    }
  }

  const retentionByContractAssetId = new Map();
  const groupedRetentionIds = new Set();
  for (const asset of assets) {
    const contractId =
      asset.type === "contract" ? asset.snapshot?.contract?.id : null;
    const requestedRetention = contractId
      ? requestedByContractId.get(contractId)
      : null;
    if (requestedRetention) {
      retentionByContractAssetId.set(asset.id, requestedRetention);
      groupedRetentionIds.add(requestedRetention.id);
    }
  }

  return assets
    .filter((asset) => !groupedRetentionIds.has(asset.id))
    .map((asset) => ({
      asset,
      requestedRetention: retentionByContractAssetId.get(asset.id) || null,
    }));
}

function TradeTeamPanel({ team, assets, teams = null, direction = "sends", workspaces = [], standingsRows }) {
  const groupedAssets = groupRequestedRetention(assets);
  function summary({ asset, requestedRetention }) {
    return <AssetSummary key={asset.id} asset={asset} requestedRetention={requestedRetention}
      player={workspaces.flatMap(workspace => workspace?.players || []).find(player => player.playerId === asset.snapshot.player?.id || (asset.type === "contract" && player.contract?.id === asset.snapshot.contract?.id))}
      pick={workspaces.flatMap(workspace => workspace?.draftPicks || []).find(pick => pick.id === asset.snapshot.id)} standingsRows={standingsRows}
      destination={direction === "sends" ? teams?.find(team => team.id === asset.destinationTeamId)?.name : null}
      source={direction === "receives" ? teams?.find(team => team.id === asset.sourceTeamId)?.name : null} />;
  }
  const cards = groupedAssets.filter(({ asset }) => asset.type !== "draft_pick");
  const picks = groupedAssets.filter(({ asset }) => asset.type === "draft_pick");
  return (
    <section className={comparisonStyles.directionPanel} data-direction={direction} aria-label={`${team.name} ${direction}`}>
      <header className={comparisonStyles.directionHeading}>
        <h4><span aria-hidden="true">{direction === "sends" ? "↗" : "↙"}</span> {direction === "sends" ? "Sending" : "Receiving"}</h4>
        <span>{groupedAssets.length} {groupedAssets.length === 1 ? "asset" : "assets"}</span>
      </header>
      {assets.length === 0 ? (
        <p>{direction === "receives" ? "No assets received by this team." : "No assets from this team."}</p>
      ) : (
        <>{cards.length > 0 && <div className={comparisonStyles.cards}>{cards.map(summary)}</div>}
          {picks.length > 0 && <div className={comparisonStyles.picks} aria-label={`${team.name} ${direction} draft picks`}>{picks.map(summary)}</div>}</>
      )}
    </section>
  );
}

function teamResponse(proposal, teamId) {
  if (!proposal || proposal.detailsVisible === false) return null;
  const decision = proposal.participants?.find(participant => participant.teamId === teamId)?.decision;
  if (decision === "accepted" || decision === "declined") return decision;
  if (decision === "pending") return proposal.storageStatus === "proposed" ? "pending" : null;
  if (teamId === proposal.proposingTeam.id) return "accepted";
  if (["accepted", "completed", "reversed", "awaiting_commissioner_approval"].includes(proposal.storageStatus)) return "accepted";
  if (proposal.storageStatus === "declined") return "declined";
  return proposal.storageStatus === "proposed" ? "pending" : null;
}

function TradeBreakdown({ teams, assets, label = "Trade breakdown", workspaces = [], standingsRows, proposal }) {
  return <div className={comparisonStyles.comparison} data-sides={teams.length} style={{ "--trade-sides": teams.length }} role="group" aria-label={label}>
    {teams.map(team => <article key={team.id} className={comparisonStyles.teamGroup} style={teamColourStyle(team)}>
      <TradeTeamHeading team={team} response={teamResponse(proposal, team.id)} />
      <div className={comparisonStyles.directions}>
        <TradeTeamPanel team={team} teams={teams} workspaces={workspaces} standingsRows={standingsRows} assets={assets.filter(asset => asset.sourceTeamId === team.id)} />
        <TradeTeamPanel team={team} teams={teams} workspaces={workspaces} standingsRows={standingsRows} direction="receives" assets={assets.filter(asset => asset.destinationTeamId === team.id)} />
      </div>
    </article>)}
  </div>;
}

function TradeProposalReview({ context, leagueId, body, teams, workspaces, workspacesFetching, counterTradeId, editing, pending, error, onEdit, onSubmit, onSaveDraft, draftControls, sides, standingsRows, toolbarTarget }) {
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    (toolbarTarget?.closest(".hl-page-heading") || heading.current)?.scrollIntoView?.({ block: "start" });
  }, [toolbarTarget]);
  let assets, assetError;
  try { assets = draftReviewAssets(body, workspaces, leagueId); } catch (caught) { assetError = caught; }
  const teamIds = body.participants?.map(p => p.teamId) || [body.proposingTeamId, body.receivingTeamId];
  if (teams.length !== teamIds.length || teamIds.some(id => !teams.some(team => team.id === id))) {
    assetError = new Error("The selected teams could not be loaded. Return to the editor and try again.");
  }
  const { note, ...previewTerms } = body;
  const preview = useQuery({
    ...draftTradePreviewQuery(context.session.httpClient, leagueId, context.session.user?.id, previewTerms),
    enabled: Boolean(!assetError && context.league && context.session.status === "authenticated"),
  });
  const reviewActions = (atTop = false) => <>
    <button type="button" aria-label={atTop ? "Edit trade at top" : undefined} className={`hl-button hl-button--quiet ${composerStyles.actionButton}`} disabled={pending} onClick={onEdit}>Edit trade</button>
    <button type="button" aria-label={atTop ? (editing ? "Save changes at top" : counterTradeId ? "Submit counter proposal at top" : "Send trade at top") : undefined} className={`hl-button hl-button--primary ${composerStyles.actionButton}`} disabled={pending || workspacesFetching || Boolean(assetError) || !preview.data || preview.isFetching || preview.isError || (editing && (!editing.canSave || isTradeVersionConflict(error)))} onClick={onSubmit}>
      {pending ? (editing ? "Saving…" : "Sending…") : editing ? "Save changes" : counterTradeId ? "Submit counter proposal" : "Send trade"}
    </button>
  </>;
  return <Surface className={`hl-trade-detail ${comparisonStyles.review}`}>
    <TradeToolbar target={toolbarTarget} actions={reviewActions(true)} onSave={onSaveDraft} {...draftControls} disabled={pending} />
    <h2 tabIndex={-1} ref={heading}>Review trade</h2>
    <p>{editing ? "Review your changes to the sent proposal. Save changes updates this same proposal." : "This offer has not been sent. Review what each team sends and receives before submitting."}</p>
    {counterTradeId && <p>The original offer stays unchanged until you submit this counter proposal.</p>}
    <TradeNote note={note} />
    {assets && <TradeBreakdown teams={teams} assets={assets} workspaces={workspaces} standingsRows={standingsRows} />}
    {preview.isPending && !assetError && <LoadingBlock>Calculating cap and roster impact…</LoadingBlock>}
    {preview.data && !preview.isError && <DraftImpactPreview preview={preview.data} teams={teams} sides={sides} />}
    {preview.isFetching && preview.data && <LoadingBlock>Updating cap and roster impact…</LoadingBlock>}
    <ErrorMessage error={editing && isTradeVersionConflict(error) ? new Error("This proposal changed. Your edits are preserved. Refresh the current proposal and review its terms before editing again.") : assetError || preview.error || error} />
    {preview.isError && <button type="button" className="hl-button hl-button--quiet" disabled={preview.isFetching} onClick={() => preview.refetch()}>Retry preview</button>}
    <div className={composerStyles.actionRow}>{reviewActions()}</div>
    <p>Pick numbers are standings projections. * marks bottom-half first-round picks subject to the lottery.</p>
  </Surface>;
}

function tradeIssueDescription(issue, count) {
  const counts = Number.isSafeInteger(issue.count) && Number.isSafeInteger(issue.limit)
    ? ` ${issue.count}/${issue.limit}` : " over limit";
  switch (issue.code) {
    case "ACTIVE_FORWARD_LIMIT_EXCEEDED": return "Active F" + counts;
    case "ACTIVE_DEFENCE_LIMIT_EXCEEDED": return "Active D" + counts;
    case "BENCH_LIMIT_EXCEEDED": return "Bench" + counts;
    case "INJURED_RESERVE_LIMIT_EXCEEDED": return "IR" + counts;
    case "SALARY_CAP_EXCEEDED": return Number.isSafeInteger(issue.usageCents) && Number.isSafeInteger(issue.limitCents)
      ? `Cap ${money(issue.usageCents).replace(/\.00$/u, "")}/${money(issue.limitCents).replace(/\.00$/u, "")}`
      : "Cap exceeded";
    case "NORMAL_ROSTER_SLOT_UNPLACED": return `${count} unplaced ${count === 1 ? "player" : "players"}`;
    case "BENCH_AAV_LIMIT_EXCEEDED": return `${count} over bench salary limit`;
    case "ROSTER_SLOT_COLLISION": return "Roster slot conflict";
    case "ROSTERED_CONTRACT_INVALID": return "Invalid player contract";
    case "RETENTION_SLOT_LIMIT_EXCEEDED": return "Retention slots" + counts;
    default: return activityWords(issue.code);
  }
}

function AcceptancePreview({ preview, proposal, teams = tradeTeams(proposal) }) {
  const names = new Map([...tradeTeams(proposal), ...teams].map((team) => [team.id, team.name]));
  const order = new Map(teams.map((team, index) => [team.id, index]));
  const orderedPreview = [...preview.teams].sort((left, right) =>
    (order.get(left.teamId) ?? teams.length) - (order.get(right.teamId) ?? teams.length));
  return <div className={comparisonStyles.rosterWarnings} aria-label="Acceptance preview">
      {orderedPreview.map((team) => {
        const groups = new Map();
        for (const issue of team.issues) {
          const group = groups.get(issue.code) || [];
          if (!group.some((item) => JSON.stringify(item) === JSON.stringify(issue))) group.push(issue);
          groups.set(issue.code, group);
        }
        return <article key={team.teamId} className={team.generallyIllegal ? comparisonStyles.warningRow : comparisonStyles.clearRow} aria-label={`${names.get(team.teamId) || "Team"} roster warnings`}>
          <strong>{names.get(team.teamId) || "Team"}</strong>
          <span>{groups.size > 0 ? [...groups].map(([, issues]) => tradeIssueDescription(issues[0], issues.length)).join(" · ")
            : team.generallyIllegal ? "Roster issue found" : "No roster issue"}</span>
        </article>;
      })}
  </div>;
}

function DraftImpactPreview({ preview, teams, sides = [] }) {
  return <section aria-label="Draft impact preview">
    <TradeImpactSummary teams={teams} sides={sides} description="Current and projected totals include every asset in this offer, retained salary and transferred obligations."
      capTeams={teams.map(team => capImpactTeam({ id: team.id, name: team.name, previewTeam: preview.teams.find(p => p.teamId === team.id) }))} />
    <AcceptancePreview preview={preview} teams={teams} proposal={{ participants: teams.map(team => ({ teamId: team.id, name: team.name })) }} />
    <p>These totals are checked again when the trade is accepted.</p>
  </section>;
}

function tradeHistorySummary(event, proposal) {
  const respondingName = tradeTeams(proposal).find(team => team.id === event.metadata?.respondingTeamId)?.name || proposal.receivingTeam.name;
  switch (event.type) {
    case "proposal_edited": return `${proposal.proposingTeam.name} edited the proposal.`;
    case "participant_accepted": return `${respondingName} accepted. Waiting for the remaining team.`;
    case "proposal_created":
      return `${proposal.proposingTeam.name} sent the proposal to ${tradeTeams(proposal).filter(team => team.id !== proposal.proposingTeam.id).map(team => team.name).join(" and ")}.`;
    case "proposal_accepted":
      return event.metadata?.action === "approve"
        ? "The commissioner approved and completed the trade."
        : proposal.participants ? "All teams accepted and the trade completed." : `${proposal.receivingTeam.name} accepted the proposal.`;
    case "proposal_accepted_awaiting_commissioner_approval":
      return proposal.participants ? "All teams accepted. Commissioner approval is still required." : `${proposal.receivingTeam.name} accepted the proposal. Commissioner approval is still required.`;
    case "proposal_rejected":
      return `${respondingName} declined the proposal.`;
    case "proposal_cancelled":
      return `${proposal.proposingTeam.name} cancelled the proposal.`;
    case "proposal_expired":
      return "The proposal expired without being accepted.";
    case "proposal_completed":
    case "trade_completed":
      return "The trade completed and its assets moved.";
    default:
      return activityWords(event.type);
  }
}

export function TradeDetailPage() {
  return <TradeOrientationGuard><TradeDetailPageContent /></TradeOrientationGuard>;
}

function TradeDetailPageContent() {
  const location = useLocation();
  const { leagueId, tradeId } = useParams();
  const navigate = useNavigate();
  const context = useLeagueContext(leagueId);
  const nowMs = useCurrentTime();
  const standings = useTradeStandings(context, leagueId);
  const queryClient = useQueryClient();
  const trade = useQuery({
    ...tradeQuery(context.session.httpClient, leagueId, tradeId),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  const [approvalPreview, setAcceptancePreview] = useState(null);
  const [reversalPreview, setReversalPreview] = useState(null);
  const commandKeys = useRef(new Map());
  const proposal = trade.data;
  const detailsVisible = proposal?.detailsVisible !== false;
  const [selectedResponseTeam, setSelectedResponseTeam] = useState(null);
  const ownParticipants = proposal?.participants?.filter(p => context.managerControlledTeams.some(team => team.id === p.teamId)) || [];
  const ownParticipant = ownParticipants.find(p => p.teamId === selectedResponseTeam) || ownParticipants.find(p => p.teamId !== proposal.proposingTeam.id) || ownParticipants[0];
  const respondingTeamId = ownParticipant?.teamId;
  const proposingWorkspace = useQuery({
    ...teamWorkspaceQuery(
      context.session.httpClient,
      leagueId,
      proposal?.proposingTeam?.id || "invalid"
    ),
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      Boolean(proposal?.proposingTeam?.id) && detailsVisible,
  });
  const receivingWorkspace = useQuery({
    ...teamWorkspaceQuery(
      context.session.httpClient,
      leagueId,
      proposal?.receivingTeam?.id || "invalid"
    ),
    enabled:
      context.session.status === "authenticated" &&
      Boolean(context.league) &&
      Boolean(proposal?.receivingTeam?.id) && detailsVisible,
  });
  const thirdTeam = proposal?.participants?.[2];
  const thirdWorkspace = useQuery({ ...teamWorkspaceQuery(context.session.httpClient, leagueId, thirdTeam?.teamId || "invalid"), enabled: Boolean(detailsVisible && thirdTeam && context.league && context.session.status === "authenticated") });
  const refresh = async () => {
    setAcceptancePreview(null);
    setReversalPreview(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: transactionKeys.trades(leagueId) }),
      queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, tradeId) }),
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["league", leagueId, "activity"] }),
      ...tradeTeams(proposal).map(team => queryClient.invalidateQueries({ queryKey: teamWorkspaceKeys.detail(leagueId, team.id), exact: true })),
    ]);
  };
  const previewAcceptance = useMutation({ mutationFn: () => previewTradeAcceptance(context.session.httpClient, leagueId, tradeId), onSuccess: setAcceptancePreview });
  const command = useMutation({ mutationFn: ({ action, version = proposal.version, teamId = respondingTeamId }) => {
    const request = `${leagueId}:${tradeId}:${version}:${action}:${teamId || ""}`;
    if (!commandKeys.current.has(request)) commandKeys.current.set(request, key(`trade-${action}`));
    return ({ accept: acceptTrade, approve: approveTrade, decline: declineTrade, cancel: cancelTrade, acknowledge: acknowledgeTrade }[action])(context.session.httpClient, leagueId, tradeId, commandKeys.current.get(request), teamId, version);
  }, onSuccess: refresh });
  const previewReversal = useMutation({ mutationFn: () => previewTradeReversal(context.session.httpClient, leagueId, tradeId), onSuccess: (data) => setReversalPreview(data.preview) });
  const recovery = useMutation({ mutationFn: (action) => recoverTrade(context.session.httpClient, leagueId, tradeId, action, key(`trade-${action}`)), onSuccess: refresh });
  const commissioner = hasCommissionerAuthority(context.league?.membership);
  const managedIds = new Set(
    context.managerControlledTeams.map(({ id }) => id)
  );
  const pending = proposal?.storageStatus === "proposed";
  const canEdit = canSenderEditTrade(proposal, { userId: context.session.user?.id, managedTeamIds: [...managedIds], nowMs });
  const retiredAssets = proposal?.assets?.some(asset => asset.type.startsWith("future_consideration") || asset.type === "buyout_obligation");
  const awaitingCommissionerApproval =
    proposal?.storageStatus === "awaiting_commissioner_approval";
  const invitedParticipant = ownParticipant && ownParticipant.teamId !== proposal.proposingTeam.id;
  const canRespond = detailsVisible && pending && (proposal.participants ? invitedParticipant && ownParticipant.decision === "pending" : managedIds.has(proposal.receivingTeam.id));
  const canCounter = proposal?.participants ? ownParticipant && (proposal.storageStatus === "declined" || (pending && invitedParticipant)) : canRespond;
  const canAcknowledge = ownParticipant && proposal.storageStatus === "declined" && ownParticipant.acknowledgedAtMs === null;
  const canApprove = detailsVisible && awaitingCommissionerApproval && commissioner && !retiredAssets;
  const canCancel =
    (pending || awaitingCommissionerApproval) &&
    managedIds.has(proposal.proposingTeam.id);
  const canInspectAcceptance = detailsVisible && !retiredAssets && (pending || awaitingCommissionerApproval) &&
    (proposal?.participants ? invitedParticipant : managedIds.has(proposal?.receivingTeam?.id));
  const canInspectProposer = detailsVisible && !retiredAssets && (pending || awaitingCommissionerApproval) &&
    managedIds.has(proposal?.proposingTeam?.id) && !canInspectAcceptance;
  const acceptanceQuery = useQuery({
    queryKey: [...transactionKeys.trade(leagueId, tradeId), "acceptance-preview", proposal?.version, respondingTeamId, context.session.user?.id],
    queryFn: async () => {
      const result = await previewTradeAcceptance(context.session.httpClient, leagueId, tradeId, respondingTeamId);
      if (result.proposal?.id !== tradeId || (result.proposal.leagueId && result.proposal.leagueId !== leagueId)) {
        throw new Error("The acceptance preview does not belong to this proposal.");
      }
      const previewTeamIds = new Set(result.teams.map(({ teamId }) => teamId));
      if (result.teams.length !== tradeTeams(proposal).length || tradeTeams(proposal).some(team => !previewTeamIds.has(team.id)) ||
          (result.proposal.version !== undefined && result.proposal.version !== proposal.version)) {
        throw new Error("The proposal changed. Refresh it before confirming.");
      }
      return result;
    },
    enabled: Boolean(canInspectAcceptance),
    meta: { private: true, leagueId },
    retry: false,
  });
  const proposerImpact = useQuery({
    queryKey: [...transactionKeys.trade(leagueId, tradeId), "proposer-impact", proposal?.version, context.session.user?.id],
    queryFn: ({ signal }) => draftTradePreviewQuery(context.session.httpClient, leagueId, context.session.user.id, proposalDraftInput(proposal)).queryFn({ signal }),
    enabled: Boolean(canInspectProposer), meta: { private: true, leagueId }, retry: false,
  });
  const acceptancePreview = canInspectAcceptance ? (acceptanceQuery.isError ? null : acceptanceQuery.data) : approvalPreview;
  const impactPreview = acceptancePreview || (canInspectProposer && !proposerImpact.isError ? proposerImpact.data : null);
  const detailWorkspaces = [proposingWorkspace.data, receivingWorkspace.data, thirdWorkspace.data];
  const teamPriority = team => team.id === respondingTeamId ? 2 : managedIds.has(team.id) ? 1 : 0;
  const displayTeams = proposal ? tradeTeams(proposal)
    .map(team => context.teams.data?.find(item => item.id === team.id) || team)
    .sort((a, b) => teamPriority(b) - teamPriority(a)) : [];
  let detailPerformance;
  try {
    detailPerformance = proposalPerformanceSides(proposal, detailWorkspaces);
  } catch {
    // An incomplete legacy offer can still be read without inventing a projection.
    detailPerformance = { sides: displayTeams.map(team => ({ teamId: team.id, workspace: detailWorkspaces.find(workspace => workspace?.team.id === team.id), assets: [] })), showProjection: false };
  }
  const responseActions = (atTop = false) => (canRespond || canCounter) && <>
    {canRespond && <button type="button" aria-label={atTop ? "Accept at top" : undefined} className={`hl-button hl-button--primary ${composerStyles.actionButton}`}
      disabled={retiredAssets || command.isPending || !acceptancePreview || acceptanceQuery.isFetching || acceptanceQuery.isError || isTradeVersionConflict(command.error)}
      onClick={() => command.mutate({ action: "accept", version: proposal.version, teamId: respondingTeamId })}>Accept</button>}
    {(canRespond || (pending && invitedParticipant)) && <button type="button" aria-label={atTop ? "Decline at top" : undefined} className={`hl-button hl-button--quiet ${composerStyles.actionButton}`}
      disabled={command.isPending} onClick={() => command.mutate({ action: "decline" })}>Decline</button>}
    <button type="button" aria-label={atTop ? "Counter at top" : undefined} className={`hl-button hl-button--quiet ${composerStyles.actionButton}`} disabled={command.isPending}
      onClick={() => navigate(`${routePaths.leagueTrades(leagueId)}?counterTradeId=${encodeURIComponent(tradeId)}${respondingTeamId ? `&counterTeamId=${encodeURIComponent(respondingTeamId)}` : ""}`)}>Counter</button>
    {canAcknowledge && <button type="button" aria-label={atTop ? "OK at top" : undefined} className={`hl-button hl-button--primary ${composerStyles.actionButton}`} disabled={command.isPending}
      onClick={() => command.mutate({ action: "acknowledge" }, { onSuccess: () => navigate(routePaths.leagueTrades(leagueId)) })}>OK</button>}
  </>;
  return (
    <LeaguePageState context={context} title="Trade proposal" headingActions={(canEdit || responseActions(true)) && <div className={composerStyles.controls}>
      {canEdit && <button type="button" className={`hl-button hl-button--primary ${composerStyles.actionButton}`} disabled={command.isPending}
        onClick={() => navigate(`${routePaths.leagueTrades(leagueId)}?editTradeId=${encodeURIComponent(tradeId)}`)}>Edit trade</button>}
      {responseActions(true)}
    </div>}>
      {location.state?.tradeDraftNotice && <p role="status">{location.state.tradeDraftNotice}</p>}
      {detailsVisible && proposal?.senderEdit?.editCount > 0 && <p className={composerStyles.senderEditNotice} role="status">Edited by sender since original proposal</p>}
      {trade.isPending ? <Surface><LoadingBlock>Loading trade…</LoadingBlock></Surface> : trade.isError ? <ErrorMessage error={trade.error} /> : <Surface className={`hl-trade-detail ${comparisonStyles.review}`}>
        <h2>{detailsVisible ? "Trade details" : tradeTeams(proposal).map(team => team.name).join(" ↔ ")}</h2>
        <p><StatusBadge>{proposal.status}</StatusBadge> Created {time(proposal.createdAtMs)}.</p>
        {!detailsVisible ? <div className="hl-trade-action" role="status">
          <h3>Trade details are private until execution</h3>
          <p>Only the participating teams can see the offered assets. The league will see the full trade after it is executed.</p>
        </div> : <>
        {displayTeams.some(team => managedIds.has(team.id)) && <TradeNote note={proposal.note} sender={proposal.proposingTeam.name} />}
        {ownParticipants.length > 1 && <label className="hl-field">Respond as
          <select aria-label="Respond as" value={respondingTeamId} disabled={command.isPending} onChange={event => { setSelectedResponseTeam(event.target.value); command.reset(); setAcceptancePreview(null); }}>
            {ownParticipants.map(p => <option key={p.teamId} value={p.teamId}>{p.name}</option>)}
          </select>
        </label>}
        {proposal.participants && proposal.storageStatus === "declined" && <p role="status">This trade was declined. It cannot be accepted. You can send a counter proposal or press OK to clear it from your pending trades.</p>}
        {pending && invitedParticipant && ownParticipant.decision === "accepted" && <p role="status">You accepted. Waiting for the remaining team; no assets have moved.</p>}
        {awaitingCommissionerApproval && !retiredAssets && (
          <p className="hl-form-message is-warning" role="status">
            All invited teams accepted this proposal. No assets move until a commissioner reviews and approves it.
          </p>
        )}
        <TradeBreakdown teams={displayTeams} assets={proposal.assets} label={proposal.participants ? "Three-team trade breakdown" : "Trade breakdown"} workspaces={detailWorkspaces} standingsRows={standings.data?.rows} proposal={proposal} />
        <TradeImpactSummary
          teams={displayTeams}
          sides={detailPerformance.sides}
          showProjection={pending || awaitingCommissionerApproval}
          showPerformanceProjection={detailPerformance.showProjection}
          pendingText={
            proposingWorkspace.isPending || receivingWorkspace.isPending || (thirdTeam && thirdWorkspace.isPending)
              ? "Loading current cap totals…"
              : proposingWorkspace.isError || receivingWorkspace.isError || (thirdTeam && thirdWorkspace.isError)
                ? "One or more current cap totals could not be loaded. No missing value has been estimated."
                : impactPreview
                  ? null
                  : "Change and projected cap are unavailable until the server previews acceptance."
          }
          capTeams={displayTeams.map(team => capImpactTeam({ id: team.id, name: team.name,
            previewTeam: impactPreview?.teams.find(item => item.teamId === team.id),
            workspace: detailWorkspaces.find(workspace => workspace?.team.id === team.id) }))}
        />
        {!canRespond && !canApprove && impactPreview && <AcceptancePreview preview={impactPreview} proposal={proposal} teams={displayTeams} />}
        {canInspectProposer && <>
          <ErrorMessage error={proposerImpact.error} />
          {proposerImpact.isError && <button type="button" className="hl-button hl-button--quiet" onClick={() => proposerImpact.refetch()}>Retry preview</button>}
        </>}
        {canInspectAcceptance && !canRespond && <>
          <ErrorMessage error={acceptanceQuery.error} />
          {acceptanceQuery.isError && <button type="button" className="hl-button hl-button--quiet" onClick={() => acceptanceQuery.refetch()}>Retry preview</button>}
        </>}
        {canRespond && <div className="hl-trade-action">
          {acceptanceQuery.isFetching && <LoadingBlock>Checking current cap and roster placement…</LoadingBlock>}
          {acceptancePreview && <AcceptancePreview preview={acceptancePreview} proposal={proposal} teams={displayTeams} />}
          <ErrorMessage error={isTradeVersionConflict(command.error) ? new Error("The proposal changed. Refresh it and review the current terms before accepting.") : acceptanceQuery.error || command.error} />
          {isTradeVersionConflict(command.error) && <button type="button" className="hl-button hl-button--quiet" onClick={async () => { await refresh(); command.reset(); }}>Refresh proposal</button>}
          {acceptanceQuery.isError && <button type="button" className="hl-button hl-button--quiet" onClick={() => acceptanceQuery.refetch()}>Retry preview</button>}
        </div>}
        {canCounter && !canRespond && <div>
          <ErrorMessage error={command.error} />
        </div>}
        {detailsVisible && retiredAssets && (pending || awaitingCommissionerApproval) && <p role="alert">This offer contains an asset that is no longer supported and cannot be completed. Cancel it or send a counter proposal using players, picks and dead cap by amount and term.</p>}
        {canApprove && <div className="hl-trade-action">
          <h3>Commissioner approval</h3>
          <p>Review the current roster and cap impact before completing this trade.</p>
          <button className="hl-button hl-button--primary" disabled={previewAcceptance.isPending} onClick={() => previewAcceptance.mutate()}>Preview commissioner approval</button>
          {acceptancePreview && <div><AcceptancePreview preview={acceptancePreview} proposal={proposal} teams={displayTeams} /><button className="hl-button hl-button--primary" disabled={command.isPending} onClick={() => command.mutate({ action: "approve" })}>Approve and complete trade</button></div>}
          <ErrorMessage error={previewAcceptance.error || command.error} />
        </div>}
        {canCancel && <button className="hl-button hl-button--quiet" disabled={command.isPending} onClick={() => command.mutate({ action: "cancel" })}>Cancel proposal</button>}
        {commissioner && proposal.storageStatus === "completed" && <div className="hl-trade-action">
          <h3>Commissioner recovery</h3>
          <button className="hl-button hl-button--quiet" disabled={previewReversal.isPending} onClick={() => previewReversal.mutate()}>Preview exact reversal</button>
          {reversalPreview && <div><p>{reversalPreview.recoverable ? "Every affected asset can be safely restored." : `${reversalPreview.mismatches.length} asset change${reversalPreview.mismatches.length === 1 ? "" : "s"} prevent an automatic reversal. Mark this trade for commissioner correction instead.`}</p>{reversalPreview.recoverable ? <button className="hl-button hl-button--primary" disabled={recovery.isPending} onClick={() => recovery.mutate("reverse")}>Confirm exact reversal</button> : <button className="hl-button hl-button--primary" disabled={recovery.isPending} onClick={() => recovery.mutate("correction-required")}>Confirm correction required</button>}</div>}
          <ErrorMessage error={previewReversal.error || recovery.error} />
        </div>}
        <h3>Status history</h3>
        <ol className="hl-status-history">{proposal.history.map((event) => (
          <li key={event.id}>
            <strong>{tradeHistorySummary(event, proposal)}</strong>
            <time dateTime={new Date(event.occurredAtMs).toISOString()}>{time(event.occurredAtMs)}</time>
          </li>
        ))}</ol>
        {responseActions() && <div className={composerStyles.actionRow}>{responseActions()}</div>}
        </>}
      </Surface>}
      <p className="hl-page-backlink"><Link to={routePaths.leagueTrades(leagueId)}>Back to trades</Link></p>
    </LeaguePageState>
  );
}

export function ActivityPage() {
  const { leagueId } = useParams();
  return <LeagueActivity key={leagueId} leagueId={leagueId} />;
}

function LeagueActivity({ leagueId }) {
  const context = useLeagueContext(leagueId);
  const [cursor, setCursor] = useState(null);
  const [eventFilter, setEventFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("");
  const activity = useQuery({
    ...activityQuery(
      context.session.httpClient,
      leagueId,
      cursor,
      eventFilter,
      25,
      teamFilter
    ),
    enabled: context.session.status === "authenticated" && Boolean(context.league),
  });
  const teamNames = new Map(
    (context.teams.data || []).map((team) => [team.id, team.name])
  );
  return (
    <LeaguePageState context={context} title="League Activity">
      <Surface className="hl-activity-filter" aria-label="Filter league events">
        <h2>Filter league events</h2>
        <label className="hl-field">
          Event type
          <select
            value={eventFilter}
            onChange={(event) => {
              setEventFilter(event.target.value);
              setCursor(null);
            }}
          >
            {ACTIVITY_FILTERS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="hl-field">
          Team
          <select
            value={teamFilter}
            onChange={(event) => {
              setTeamFilter(event.target.value);
              setCursor(null);
            }}
          >
            <option value="">All teams</option>
            {[...teamNames].sort(([, a], [, b]) => a.localeCompare(b)).map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </label>
      </Surface>
      {activity.isPending ? <Surface><LoadingBlock>Loading activity...</LoadingBlock></Surface> : activity.isError ? <ErrorMessage error={activity.error} /> : <>
        {activity.data.activity.length === 0 ? <Surface><EmptyBlock title={eventFilter === "all" && !teamFilter ? "No activity on this page" : "No matching events"} /></Surface> : <Surface><ol className="hl-activity-timeline">{activity.data.activity.map((item) => <ActivityEntry key={item.id} item={item} teamNames={teamNames} />)}</ol></Surface>}
        <div className="hl-pagination">
        {activity.data.page.nextCursor && <button className="hl-button hl-button--quiet" onClick={() => setCursor(activity.data.page.nextCursor)}>Next page</button>}
        {cursor && <button className="hl-button hl-button--quiet" onClick={() => setCursor(null)}>First page</button>}
        </div>
      </>}
      <p className="hl-page-backlink"><Link to={routePaths.league(leagueId)}>Back to dashboard</Link></p>
    </LeaguePageState>
  );
}
