import { MatchupCard } from "../../components/MatchupCard.jsx";
import { LeagueNhlGames, MatchupViewSwitch } from "../competition/LeagueNhlGames.jsx";
import { competitionWeek } from "../competition/competitionWeek.js";
import { PlayoffLink } from "../competition/Playoffs.jsx";
import "./LeagueDashboard.css";
import "../../styles/mobile-player-tables.css";
import { RosterActions } from "../rosters/RosterActions.jsx";
import { useRosterActions } from "../rosters/useRosterActions.js";
import { lazy, Suspense, useState } from "react";
import { useDesktopLayout } from "../../shared/useDesktopLayout.js";
import {
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { routePaths } from "../../app/routePaths.js";
import { PlayerName } from '../players/PlayerName.jsx';
import { SCORING_CATEGORIES, scoringDescription } from "../../shared/scoringCategories.js";
import { ScoringStatGuide } from "../../components/ScoringStatGuide.jsx";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeading,
  PanelHeading,
  PositionTag,
  StatusBadge,
  Surface,
  TableScroll,
  TeamMark,
  TextLink,
} from "../../components/HundoUi.jsx";
import {
  dateRange,
  fantasyPoints,
  formatSeason,
  formatActivitySummary,
  money,
  relativeTime,
} from "../../shared/hundoFormat.js";
import {
  teamColourClass,
  teamColourStyle,
} from "../../shared/teamIdentity.js";
import {
  currentMatchupWeekQuery,
  standingsQuery,
} from "../competition/competitionQueries.js";
import { teamWorkspaceQuery } from "../rosters/teamWorkspaceQueries.js";
import { TradeBlockPanel } from "../transactions/TradeBlockPanel.jsx";
import {
  tradesQuery,
} from "../transactions/transactionQueries.js";
import { auctionListQuery } from "../auctions/auctionQueries.js";
import { loadLazyNamedRoute } from "../../shared/lazyRoute.js";
import { auctionBidAction } from "../auctions/auctionUi.js";
import { useRealtime } from "../../shared/realtime/realtimeContext.js";
import {
  adminUsersQuery,
  inviteLeagueUser,
  invitableUsersQuery,
  leagueKeys,
  leagueMembershipsQuery,
  proposeTeamManagerAssignment,
  removeLeagueMembership,
  removeTeamManagerAssignment,
} from "./leagueQueries.js";
import { AccountSearch } from "./AccountSearch.jsx";
import { dashboardActivityQuery, dashboardMatchupQueries, dashboardTeamQueries } from "./dashboardQueries.js";
import { bidderCountLabel } from "./dashboardLabels.js";
import { createIntentKey } from "../accounts/accountApi.js";
import {
  PLATFORM_ADMINISTRATOR_AUTHORITY,
  effectiveLeagueAuthority,
  hasCommissionerAuthority,
} from "../../shared/leagueAuthority.js";

function countRoster(players) {
  return (players || []).reduce(
    (totals, player) => {
      totals[player.rosterCategory] =
        (totals[player.rosterCategory] || 0) + 1;
      return totals;
    },
    {
      Active: 0,
      Bench: 0,
      "Injured Reserve": 0,
      Prospect: 0,
    }
  );
}

function fantasyPointsPerGame(hundredths, gamesPlayed) {
  if (!Number.isSafeInteger(hundredths) || !Number.isSafeInteger(gamesPlayed)) {
    return "—";
  }
  if (gamesPlayed === 0) return "0.00";
  return (hundredths / 100 / gamesPlayed).toFixed(2);
}

function dashboardSeasonLabel(currentSeason) {
  const label = formatSeason(currentSeason?.label, "");
  return label ? `${label} season` : undefined;
}

function DashboardHeading({ to, action, ...heading }) {
  const content = <PanelHeading {...heading} action={action ? <span className="hl-text-link">{action} <span aria-hidden="true">→</span></span> : undefined} />;
  return to ? <Link className="hl-dashboard-header-link" to={to} aria-labelledby={heading.id}>{content}</Link> : content;
}

function MatchupScoreboard({ leagueId, seasonId, teams, week, managedTeam, httpClient, isPending, error, playoffs, games }) {
  return <Surface className="hl-dashboard-matchup" aria-labelledby="dashboard-matchup-title">
    {games ? <PanelHeading title="Today’s games" id="dashboard-matchup-title"
      action={<TextLink to={routePaths.leagueMatchups(leagueId) + "?view=games"}>All games</TextLink>}/> :
    <PanelHeading eyebrow="League matchups" title={week ? competitionWeek(week) : isPending || error ? "Current competition" : "No current matchup week"}
      description={week ? dateRange(week.startsAtMs, week.endsAtMs) : undefined}
      id="dashboard-matchup-title" action={<TextLink to={routePaths.leagueMatchups(leagueId)}>All matchups</TextLink>} />}
    {seasonId && <MatchupViewSwitch/>}
    {games ? <LeagueNhlGames leagueId={leagueId} httpClient={httpClient} dashboard/> : <>
    <PlayoffLink playoffs={playoffs} leagueId={leagueId} />
    {isPending ? <LoadingBlock>Loading the current matchup week…</LoadingBlock>
      : error ? <ErrorBlock error={error} fallback="The current matchup week could not be loaded." />
      : !week ? <EmptyBlock title="No matchup is active">The schedule page will show upcoming or completed weeks when available.</EmptyBlock>
      : <>
        <ul className="hl-dashboard-matchups">
          {week.matchups.map((matchup) => <li key={matchup.id}>
            <MatchupCard leagueId={leagueId} seasonId={seasonId} week={week} matchup={matchup}
              teams={teams} httpClient={httpClient} managedTeamId={managedTeam?.id} retryOnMount={false} />
          </li>)}
        </ul>
        {week.matchups.length === 0 && <EmptyBlock title="No pairings this week" />}
        {week.byes.map((bye) => <p className="hl-inline-notice" key={bye.id}>{bye.team.name} has a bye.</p>)}
      </>}
    </>}
  </Surface>;
}

function TeamStatus({
  leagueId,
  managedTeam,
  roster,
  standingsRow,
  pending,
  error,
}) {
  if (!managedTeam) {
    return (
      <Surface
        className="hl-dashboard-team"
        aria-labelledby="dashboard-team-title"
      >
        <PanelHeading
          eyebrow="League role"
          title="League overview"
          id="dashboard-team-title"
          action={
            <TextLink to={routePaths.leagueTeams(leagueId)}>
              All teams
            </TextLink>
          }
        />
        <EmptyBlock title="No team is assigned to this account">
          League-wide information remains available. Team operations appear
          only for an assigned manager.
        </EmptyBlock>
      </Surface>
    );
  }
  if (pending) {
    return (
      <Surface className="hl-dashboard-team">
        <LoadingBlock>Loading team status…</LoadingBlock>
      </Surface>
    );
  }
  if (error) {
    return (
      <Surface className="hl-dashboard-team">
        <ErrorBlock error={error} fallback="Team status could not be loaded." />
      </Surface>
    );
  }
  if (!roster) {
    return (
      <Surface className="hl-dashboard-team">
        <EmptyBlock title="Roster projection unavailable">
          Open the team roster for current details.
        </EmptyBlock>
      </Surface>
    );
  }
  const counts = countRoster(roster.players);
  const overCap = roster.cap.capSpaceCents < 0;
  return (
    <Surface
      className={`hl-dashboard-team${overCap ? " has-warning" : ""}`}
      aria-labelledby="dashboard-team-title"
    >
      {overCap && (
        <div className="hl-action-banner">
          <AlertTriangle aria-hidden="true" />
          <strong>Cap review required</strong>
        </div>
      )}
      <PanelHeading
        eyebrow="Your team"
        title={managedTeam.name}
        id="dashboard-team-title"
        action={
          <TextLink to={routePaths.teamRoster(leagueId, managedTeam.id)}>
            Full roster
          </TextLink>
        }
      />
      <div className="hl-team-record">
        <div>
          <span>Standing</span>
          <strong>{standingsRow ? `#${standingsRow.rank}` : "—"}</strong>
        </div>
        <div>
          <span>Record</span>
          <strong>
            {standingsRow
              ? `${standingsRow.wins}-${standingsRow.losses}-${standingsRow.ties}`
              : "—"}
          </strong>
        </div>
      </div>
      <div className="hl-cap-summary">
        <div>
          <span>Salary cap</span>
          <strong>
            {money(roster.cap.capUsageCents)} /{" "}
            {money(roster.cap.capLimitCents)}
          </strong>
        </div>
        <div
          className="hl-cap-summary__bar"
          role="progressbar"
          aria-label={`${money(
            roster.cap.capUsageCents
          )} used of ${money(roster.cap.capLimitCents)}`}
          aria-valuemin="0"
          aria-valuemax={roster.cap.capLimitCents}
          aria-valuenow={Math.min(
            roster.cap.capUsageCents,
            roster.cap.capLimitCents
          )}
        >
          <span
            style={{
              width: `${Math.min(
                100,
                (roster.cap.capUsageCents / roster.cap.capLimitCents) * 100
              )}%`,
            }}
          />
        </div>
        <small className={overCap ? "is-warning" : ""}>
          {overCap
            ? `${money(Math.abs(roster.cap.capSpaceCents))} over cap`
            : `${money(roster.cap.capSpaceCents)} available`}
        </small>
      </div>
      <dl className="hl-team-facts">
        <div>
          <dt>Active</dt>
          <dd>{counts.Active}</dd>
        </div>
        <div>
          <dt>Bench</dt>
          <dd>{counts.Bench}</dd>
        </div>
        <div>
          <dt>IR</dt>
          <dd>{counts["Injured Reserve"]}</dd>
        </div>
        <div>
          <dt>Prospects</dt>
          <dd>{counts.Prospect}</dd>
        </div>
        <div>
          <dt>Retained</dt>
          <dd>{money(roster.cap.retainedSalaryTotalCents)}</dd>
        </div>
        <div>
          <dt>Buyouts</dt>
          <dd>{money(roster.cap.buyoutPenaltyTotalCents)}</dd>
        </div>
      </dl>
    </Surface>
  );
}

function CommissionerLeaguePanel({
  leagueId,
  teams,
  auctions,
  trades,
}) {
  const pendingTrades = trades.filter(
    ({ storageStatus }) => storageStatus === "proposed"
  ).length;
  return (
    <Surface
      className="hl-dashboard-team hl-commissioner-overview"
      aria-labelledby="commissioner-overview-title"
    >
      <PanelHeading
        eyebrow="League control"
        title="Commissioner overview"
        id="commissioner-overview-title"
        action={
          <TextLink to={routePaths.leagueCommissioner(leagueId)}>
            Commissioner tools
          </TextLink>
        }
      />
      <dl className="hl-team-facts">
        <div>
          <dt>Teams</dt>
          <dd>{teams.length}</dd>
        </div>
        <div>
          <dt>Managed</dt>
          <dd>{teams.filter(({ currentManager }) => currentManager).length}</dd>
        </div>
        <div>
          <dt>Live auctions</dt>
          <dd>{auctions.length}</dd>
        </div>
        <div>
          <dt>Pending trades</dt>
          <dd>{pendingTrades}</dd>
        </div>
      </dl>
      <p className="hl-dashboard-team__note">
        This account governs league operations. It does not control a team
        roster while acting as commissioner.
      </p>
    </Surface>
  );
}

export function CommissionerMembersPanel({ league, teams, session, retryOnMount = true }) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [message, setMessage] = useState("");
  const memberships = useQuery({
    ...leagueMembershipsQuery(session.httpClient, league.id), retryOnMount,
  });
  const invitableUsers = useQuery({
    ...invitableUsersQuery(session.httpClient, league.id), retryOnMount,
  });
  const administrator = effectiveLeagueAuthority(league.membership) === PLATFORM_ADMINISTRATOR_AUTHORITY;
  const allAccounts = useQuery({
    ...adminUsersQuery(session.httpClient),
    enabled: administrator,
    retryOnMount,
  });
  const availableTeams = teams.filter(({ currentManager }) => !currentManager);
  const assignableMembers = (memberships.data || []).filter(
    ({ status, permissionCategory, isProtectedPlatformAdministrator }) =>
      status === "active" &&
      ["manager", "commissioner"].includes(permissionCategory) &&
      isProtectedPlatformAdministrator !== true
  );
  const selectedMember = assignableMembers.find(({ user }) => user.id === userId);
  const teamRequired = Boolean(selectedMember) || league.status !== "setup";
  const usersLoading = memberships.isPending || invitableUsers.isPending || (administrator && allAccounts.isPending);
  const usersError = memberships.error || invitableUsers.error || (administrator && allAccounts.error);
  const accountMap = new Map((invitableUsers.data || []).map((user) => [user.id, { ...user, detail: "New to this league" }]));
  for (const member of memberships.data || []) {
    if (!accountMap.has(member.user.id)) accountMap.set(member.user.id, {
      ...member.user,
      detail: member.status === "invited" ? "Invitation pending" : member.status === "active" ? "League member" : "Former league member",
      disabled: !assignableMembers.some(({ user }) => user.id === member.user.id),
    });
  }
  if (administrator) for (const user of allAccounts.data || []) {
    const existing = accountMap.get(user.id);
    const protectedAccount = user.isPlatformAdministrator === true;
    const unavailable = user.status !== "active";
    accountMap.set(user.id, {
      ...user,
      detail: protectedAccount ? "Protected administrator" : unavailable ? user.status.replaceAll("_", " ") : existing?.detail || "New to this league",
      disabled: protectedAccount || unavailable || existing?.disabled === true,
    });
  }
  const accountOptions = [...accountMap.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const inviteMutation = useMutation({
    mutationFn: () =>
      selectedMember
        ? proposeTeamManagerAssignment(
            session.httpClient,
            league.id,
            teamId,
            userId,
            createIntentKey("team-manager-assignment")
          )
        : inviteLeagueUser(
            session.httpClient,
            league.id,
            teamId
              ? { userId, workflow: "manage_team", teamId }
              : { userId, workflow: "create_team" },
            createIntentKey("league-invitation")
          ),
    onSuccess: async (result) => {
      setMessage(
        result.code === "TEAM_MANAGER_ASSIGNMENT_PROPOSED"
          ? "Team assignment sent. The user must accept it in Notifications. Their other teams stay assigned."
          : "Invitation sent. The user must accept it before joining."
      );
      setUserId("");
      setTeamId("");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: leagueKeys.invitableUsers(league.id),
        }),
        queryClient.invalidateQueries({
          queryKey: leagueKeys.memberships(league.id),
        }),
        queryClient.invalidateQueries({
          queryKey: leagueKeys.teams(league.id),
        }),
      ]);
    },
    onError: () => setMessage(""),
  });
  const removeMutation = useMutation({
    mutationFn: (membership) =>
      removeLeagueMembership(
        session.httpClient,
        league.id,
        membership.id,
        membership.version
      ),
    onSuccess: async (_result, membership) => {
      setMessage(`${membership.user.displayName} was removed from the league.`);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: leagueKeys.memberships(league.id),
        }),
        queryClient.invalidateQueries({
          queryKey: leagueKeys.invitableUsers(league.id),
        }),
        queryClient.invalidateQueries({
          queryKey: leagueKeys.teams(league.id),
        }),
      ]);
    },
    onError: () => setMessage(""),
  });
  const unassignMutation = useMutation({
    mutationFn: (team) =>
      removeTeamManagerAssignment(
        session.httpClient,
        league.id,
        team.id,
        team.currentManager.assignmentId,
        team.currentManager.version,
        createIntentKey("team-manager-unassign")
      ),
    onSuccess: async (_result, team) => {
      setMessage(
        `${team.currentManager.displayName} was unassigned from ${team.name}. Their league membership and other team assignments are unchanged.`
      );
      await queryClient.invalidateQueries({
        queryKey: leagueKeys.teams(league.id),
      });
    },
    onError: () => setMessage(""),
  });

  return (
    <Surface
      className="hl-dashboard-members"
      aria-labelledby="commissioner-members-title"
    >
      <PanelHeading
        eyebrow="League access"
        title="Members and team access"
        id="commissioner-members-title"
      />
      <form
        className="hl-commissioner-invite"
        onSubmit={(event) => {
          event.preventDefault();
          if (usersLoading || usersError || !userId || (teamRequired && !teamId)) return;
          setMessage("");
          inviteMutation.mutate();
        }}
      >
        <AccountSearch
          accounts={accountOptions}
          value={userId}
          onChange={setUserId}
          disabled={usersLoading || Boolean(usersError) || inviteMutation.isPending}
        />
        <label className="hl-field">
          Team
          <select
            value={teamId}
            required={teamRequired}
            disabled={inviteMutation.isPending}
            onChange={(event) => setTeamId(event.target.value)}
          >
            {!teamRequired && (
              <option value="">User creates a team</option>
            )}
            {teamRequired && (
              <option value="">Choose an unassigned team</option>
            )}
            {availableTeams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="hl-button hl-button--primary"
          type="submit"
          disabled={
            inviteMutation.isPending ||
            usersLoading ||
            Boolean(usersError) ||
            !userId ||
            (teamRequired && !teamId)
          }
        >
          {inviteMutation.isPending
            ? "Sending…"
            : selectedMember ? "Send team assignment" : "Invite user"}
        </button>
      </form>
      {usersError && (
        <ErrorBlock error={usersError} fallback="Accounts could not be loaded. Refresh the page to try again." />
      )}
      <section
        className="hl-commissioner-access-section"
        aria-labelledby="commissioner-team-managers-title"
      >
        <div className="hl-commissioner-access-heading">
          <h3 id="commissioner-team-managers-title">Team managers</h3>
          <p>
            Unassigning one team keeps the user in the league and preserves
            their other team assignments.
          </p>
        </div>
        <ul className="hl-commissioner-member-list">
          {teams.map((team) => (
            <li key={team.id}>
              <span>
                <strong>{team.name}</strong>
                <small>
                  {team.currentManager
                    ? `Managed by ${team.currentManager.displayName}`
                    : "No manager assigned"}
                </small>
              </span>
              {team.currentManager?.isProtectedPlatformAdministrator === true ? (
                <StatusBadge tone="neutral">Protected administrator</StatusBadge>
              ) : team.currentManager ? (
                <button
                  type="button"
                  className="hl-button hl-button--danger"
                  aria-label={`Unassign ${team.currentManager.displayName} from ${team.name}`}
                  disabled={unassignMutation.isPending}
                  onClick={() => {
                    if (
                      globalThis.confirm(
                        `Unassign ${team.currentManager.displayName} from ${team.name}? They will remain a member of ${league.name} and keep any other team assignments.`
                      )
                    ) {
                      setMessage("");
                      unassignMutation.mutate(team);
                    }
                  }}
                >
                  {unassignMutation.isPending &&
                  unassignMutation.variables?.id === team.id
                    ? "Unassigning..."
                    : "Unassign"}
                </button>
              ) : (
                <StatusBadge tone="neutral">Unassigned</StatusBadge>
              )}
            </li>
          ))}
        </ul>
      </section>
      <div className="hl-commissioner-access-heading">
        <h3>League members</h3>
        <p>Removing a member also ends all of their team assignments.</p>
      </div>
      {memberships.isPending ? (
        <LoadingBlock>Loading league members…</LoadingBlock>
      ) : memberships.isError ? (
        <ErrorBlock
          error={memberships.error}
          fallback="League members could not be loaded."
        />
      ) : (
        <ul className="hl-commissioner-member-list">
          {memberships.data
            .filter(({ status }) => status === "active" || status === "invited")
            .map((membership) => {
            const protectedMember =
              membership.user.id === session.user.id ||
              membership.permissionCategory === "commissioner" ||
              membership.isProtectedPlatformAdministrator === true;
            return (
              <li key={membership.id}>
                <span>
                  <strong>{membership.user.displayName}</strong>
                  <small>
                    {membership.permissionCategory} · {membership.status}
                  </small>
                </span>
                {membership.isProtectedPlatformAdministrator === true && (
                  <StatusBadge tone="neutral">
                    Protected administrator
                  </StatusBadge>
                )}
                {!protectedMember && (
                  <button
                    type="button"
                    className="hl-button hl-button--danger"
                    disabled={removeMutation.isPending}
                    onClick={() => {
                      if (
                        globalThis.confirm(
                          `Remove ${membership.user.displayName} from ${league.name}? Their active team assignment will also end.`
                        )
                      ) {
                        setMessage("");
                        removeMutation.mutate(membership);
                      }
                    }}
                  >
                    {membership.status === "invited"
                      ? "Cancel invitation"
                      : "Remove from league"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {message && <p className="hl-form-message">{message}</p>}
      {(inviteMutation.error ||
        removeMutation.error ||
        unassignMutation.error) && (
        <ErrorBlock
          error={
            inviteMutation.error ||
            removeMutation.error ||
            unassignMutation.error
          }
          fallback="The league access change could not be completed."
        />
      )}
    </Surface>
  );
}

function MobileRosterTable({ leagueId, players }) {
  return <TableScroll label="Dashboard roster">
    <table className="hl-data-table hl-dashboard-player-table hl-dashboard-player-table--portrait">
      <colgroup>{[23, 5, 12, 7, 8, 5, 5, 5, 5, 13, 12].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
      <thead><tr>{["Player", "Age", "AAV", "Term", "NHL", "GP", "G", "A", "P", "FP", "FPG"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{players.slice(0, 10).map(player => <tr key={player.id}>
        <th className="hl-player-col-name" scope="row">
          <PlayerName leagueId={leagueId} playerId={player.id}>{player.name}</PlayerName>
        </th>
        <td>{player.age ?? "—"}</td>
        <td>{money(player.aavCents)}</td>
        <td>{player.years ?? "—"}</td>
        <td>{player.nhlTeam || "—"}</td>
        <td>{player.gamesPlayed ?? "—"}</td>
        <td>{player.goals ?? "—"}</td>
        <td>{player.assists ?? "—"}</td>
        <td>{player.points ?? "—"}</td>
        <td className="is-highlight">{fantasyPoints(player.fantasyPoints)}</td>
        <td>{player.fantasyPointsPerGame}</td>
      </tr>)}</tbody>
    </table>
  </TableScroll>;
}

function RosterSnapshot({ leagueId, managedTeam, roster, httpClient, pending, error }) {
  const isDesktop = useDesktopLayout();
  const [saveMessage, setSaveMessage] = useState("");
  const { actionMutation, runRosterAction } = useRosterActions({ httpClient, leagueId, teamId: managedTeam?.id, setSaveMessage });
  const players = (roster?.players || [])
        .map((player) => ({
          rosterPlayer: player,
          id: player.playerReference,
          name: player.name,
          position: player.normalizedPosition,
          category: player.rosterCategory,
          aavCents: player.aavCents,
          years: player.remainingContractYears,
          age: player.age,
          nhlTeam: player.nhlTeamAbbreviation ?? null,
          gamesPlayed: player.seasonStatistics?.gamesPlayed ?? null,
          goals: player.seasonStatistics?.goals ?? null,
          assists: player.seasonStatistics?.assists ?? null,
          points: player.seasonStatistics?.nhlPoints ?? null,
          scoringStats: player.seasonStatistics?.scoringStats ?? null,
          scoringWeights: player.seasonStatistics?.scoringWeights,
          fantasyPoints:
            player.seasonStatistics?.fantasyPointsHundredths ?? null,
          fantasyPointsPerGame: fantasyPointsPerGame(
            player.seasonStatistics?.fantasyPointsHundredths,
            player.seasonStatistics?.gamesPlayed
          ),
          dataStatus: player.seasonStatistics ? "available" : "missing",
        })).sort((a, b) => {
          if (a.fantasyPoints === null) return b.fantasyPoints === null ? a.name.localeCompare(b.name) : 1;
          if (b.fantasyPoints === null) return -1;
          return b.fantasyPoints - a.fantasyPoints || a.name.localeCompare(b.name);
        });

  return (
    <Surface
      className="hl-dashboard-roster"
      aria-labelledby="dashboard-roster-title"
    >
      <div
        className={
          managedTeam
            ? teamColourClass("hl-dashboard-roster__identity", managedTeam)
            : "hl-dashboard-roster__identity"
        }
        style={managedTeam ? teamColourStyle(managedTeam) : undefined}
      >
        <DashboardHeading
          eyebrow="Season statistics · Top 10 by total FP"
          title={managedTeam ? `${managedTeam.name} roster` : "Managed roster"}
          id="dashboard-roster-title"
          to={managedTeam ? routePaths.teamRoster(leagueId, managedTeam.id) : undefined}
          action={managedTeam ? "Full roster" : undefined}
        />
      </div>
      {!managedTeam ? (
        <EmptyBlock title="No managed team">
          Roster details are available from the Teams page.
        </EmptyBlock>
      ) : pending ? <LoadingBlock>Loading your roster…</LoadingBlock>
        : error ? <ErrorBlock error={error} fallback="The roster could not be loaded." />
        : players.length === 0 ? (
        <EmptyBlock title="No players available">
          Roster or scoring data has not been published yet.
        </EmptyBlock>
      ) : (
        isDesktop ? <>
        {actionMutation.isError && <ErrorBlock error={actionMutation.error} fallback="The roster action could not be completed." />}
        {saveMessage && <p className="hl-form-message" role="status">{saveMessage}</p>}
        <ScoringStatGuide weights={players.find(p=>p.scoringWeights)?.scoringWeights} />
        <TableScroll label="Dashboard roster">
          <table className="hl-data-table hl-player-row-table hl-dashboard-player-table hl-expanded-player-table hl-mobile-dense-table">
            <thead>
              <tr>
                <th className="hl-player-col-order" scope="col">Order</th>
                <th className="hl-player-col-position" scope="col">Pos</th>
                <th className="hl-player-col-name" scope="col">Player</th>
                <th className="hl-player-col-aav" scope="col">AAV / FA</th>
                <th className="hl-player-col-years" scope="col">Years</th>
                <th className="hl-player-col-age" scope="col">Age</th>
                <th className="hl-player-col-nhl" scope="col">NHL</th>
                <th className="hl-player-col-stat" scope="col">GP</th>
                <th className="hl-player-col-stat" scope="col">G</th>
                <th className="hl-player-col-stat" scope="col">A</th>
                <th className="hl-player-col-stat" scope="col">P</th>
                {SCORING_CATEGORIES.map(({ key, abbreviation }) => (
                  <th className="hl-player-col-stat" scope="col" key={key} title={scoringDescription(key, players.find(p=>p.scoringWeights)?.scoringWeights)}>{abbreviation}</th>
                ))}
                <th className="hl-player-col-stat" scope="col">FP</th>
                <th className="hl-player-col-stat" scope="col">FPG</th>
                <th className="hl-player-col-actions" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {players.slice(0, 10).map((player) => (
                <tr key={player.id}>
                  <td className="hl-player-col-order">
                    <span className="hl-player-row-placeholder" aria-hidden="true">
                      —
                    </span>
                  </td>
                  <td className="hl-player-col-position">
                    <PositionTag
                      position={player.position}
                      category={player.category}
                    />
                  </td>
                  <th className="hl-player-col-name" scope="row">
                    <PlayerName leagueId={leagueId} playerId={player.id}>
                      {player.name}
                    </PlayerName>
                    {player.dataStatus === "missing" && (
                      <small>Data unavailable</small>
                    )}
                  </th>
                  <td className="hl-player-col-aav is-mono">
                    {money(player.aavCents)}
                  </td>
                  <td className="hl-player-col-years">
                    {player.years ?? "—"}
                  </td>
                  <td className="hl-player-col-age">{player.age ?? "—"}</td>
                  <td className="hl-player-col-nhl">
                    {player.nhlTeam || "—"}
                  </td>
                  <td className="hl-player-col-stat">{player.gamesPlayed ?? "—"}</td>
                  <td className="hl-player-col-stat">{player.goals ?? "—"}</td>
                  <td className="hl-player-col-stat">{player.assists ?? "—"}</td>
                  <td className="hl-player-col-stat">{player.points ?? "—"}</td>
                  {SCORING_CATEGORIES.map(({ key, label }) => (
                    <td className="hl-player-col-stat" key={key} title={label}>{player.scoringStats?.[key] ?? "—"}</td>
                  ))}
                  <td className="hl-player-col-stat is-highlight">
                    {fantasyPoints(player.fantasyPoints)}
                  </td>
                  <td className="hl-player-col-stat">
                    {player.fantasyPointsPerGame}
                  </td>
                  <td className="hl-player-col-actions hl-roster-actions-cell">
                    {roster.canManage && <RosterActions leagueId={leagueId} teamId={managedTeam.id}
                      player={player.rosterPlayer} pending={actionMutation.isPending}
                      onAction={runRosterAction} prospectDecisionAllowed />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        </> : <MobileRosterTable leagueId={leagueId} players={players} />
      )}
    </Surface>
  );
}

const DashboardBidDialog = lazy(() => loadLazyNamedRoute({
  loadModule: () => import("../auctions/AuctionPages.jsx"),
  exportName: "DashboardBidDialog",
}));

function AuctionsPanel({ league, session, auctions, pending, error }) {
  const [selectedId, setSelectedId] = useState(null);
  const visible = auctions.slice(0, 3);
  const selected = visible.find((auction) => auction.auctionId === selectedId);
  const canBid = session.status === "authenticated" && league.status !== "frozen";
  return (
    <Surface
      className="hl-dashboard-list hl-dashboard-auctions"
      aria-labelledby="dashboard-auctions-title"
    >
      <DashboardHeading
        eyebrow="Sealed bidding"
        title="Open auctions"
        id="dashboard-auctions-title"
        to={routePaths.leagueAuctions(league.id)}
        action="All auctions"
      />
      {pending ? (
        <LoadingBlock>Loading auctions…</LoadingBlock>
      ) : error ? (
        <ErrorBlock error={error} fallback="Auctions could not be loaded." />
      ) : auctions.length === 0 ? (
        <EmptyBlock title="No open auctions" />
      ) : (
        <ul className="hl-compact-list">
          {visible.map((auction) => {
            const viewerBid =
              auction.viewerTeams.find(({ bid }) => bid !== null)?.bid || null;
            const actions = auction.viewerTeams.filter((team) => team.eligible).map(auctionBidAction);
            const disabled = !canBid || !actions.some((action) => !action.disabled);
            const bidLabel = viewerBid ? "Rebid" : "Bid";
            const closesAt =
              auction.sourceKind === "ordinary_weekly"
                ? auction.resolvesAtMs
                : auction.targetRolloverAtMs;
            return (
              <li key={auction.auctionId}>
                <div>
                  <PositionTag position={auction.player.positionGroup} />
                  <span>
                    <strong><PlayerName leagueId={league.id} playerId={auction.player.playerId || auction.player.id}>{auction.player.fullName}</PlayerName></strong>
                    <small>{relativeTime(closesAt)}</small>
                    {disabled && actions.length > 0 && <small>{canBid ? actions[0].label : "Bidding paused"}</small>}
                  </span>
                </div>
                <span className="hl-compact-list__value">
                  {viewerBid ? money(viewerBid.aavCents) : "No bid"}
                  <small>
                    {viewerBid
                      ? `Your bid · ${viewerBid.termYears} ${viewerBid.termYears === 1 ? "year" : "years"}`
                      : bidderCountLabel(auction.participatingTeamCount)}
                  </small>
                </span>
                {actions.length > 0 && (
                  <button type="button" className="hl-button hl-button--primary"
                    aria-label={`${bidLabel} on ${auction.player.fullName}`} aria-haspopup="dialog"
                    disabled={disabled} title={disabled ? actions[0].reason : undefined}
                    onClick={() => setSelectedId(auction.auctionId)}>
                    {bidLabel}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {selected && canBid && !pending && !error && selected.viewerTeams.some((team) => team.eligible) && (
        <Suspense fallback={<LoadingBlock>Loading bid form…</LoadingBlock>}>
          <DashboardBidDialog key={selected.auctionId} auction={selected} league={league}
            session={session} onClose={() => setSelectedId(null)} />
        </Suspense>
      )}
    </Surface>
  );
}

function TradesPanel({ leagueId, trades, pending, error, managedTeamId = null }) {
  const pendingTrades = trades.filter(
    ({ storageStatus }) => storageStatus === "proposed"
  );
  return (
    <Surface
      className="hl-dashboard-list"
      aria-labelledby="dashboard-trades-title"
    >
      <PanelHeading
        eyebrow="Proposals"
        title="Pending trades"
        id="dashboard-trades-title"
        action={
          <TextLink to={routePaths.leagueTrades(leagueId)}>
            All trades
          </TextLink>
        }
      />
      {pending ? (
        <LoadingBlock>Loading trades…</LoadingBlock>
      ) : error ? (
        <ErrorBlock error={error} fallback="Trades could not be loaded." />
      ) : pendingTrades.length === 0 ? (
        <EmptyBlock title="No pending proposals" />
      ) : (
        <ul className="hl-compact-list">
          {pendingTrades.slice(0, 3).map((trade) => (
            <li
              key={trade.id}
              className={
                managedTeamId &&
                (trade.participants?.map(({ teamId }) => teamId) || [trade.proposingTeam.id, trade.receivingTeam.id]).includes(
                  managedTeamId
                )
                  ? "is-managed-team"
                  : undefined
              }
            >
              <div>
                <ArrowLeftRight aria-hidden="true" />
                <span>
                  <strong>{trade.proposingTeam.name}</strong>
                  <small>to {trade.participants?.filter(({ teamId }) => teamId !== trade.proposingTeam.id).map(({ name }) => name).join(" and ") || trade.receivingTeam.name}</small>
                </span>
              </div>
              <Link to={routePaths.trade(leagueId, trade.id)}>
                Review trade
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Surface>
  );
}

function ActivityPanel({ leagueId, activity, pending, error }) {
  return (
    <Surface
      className="hl-dashboard-activity"
      aria-labelledby="dashboard-activity-title"
    >
      <DashboardHeading
        title="League history log"
        id="dashboard-activity-title"
        to={routePaths.leagueActivity(leagueId)}
        action="Full log"
      />
      {pending ? (
        <LoadingBlock>Loading league activity…</LoadingBlock>
      ) : error ? (
        <ErrorBlock
          error={error}
          fallback="League activity could not be loaded."
        />
      ) : activity.length === 0 ? (
        <EmptyBlock title="No activity yet" />
      ) : (
        <ol className="hl-activity-list">
          {activity.slice(0, 5).map((item) => (
            <li key={item.id}>
              <span aria-hidden="true" />
              <p>{formatActivitySummary(item)}</p>
              <time dateTime={new Date(item.occurredAtMs).toISOString()}>
                {relativeTime(item.occurredAtMs)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Surface>
  );
}

function TeamsPanel({ leagueId, teams, currentUserId, httpClient }) {
  return (
    <Surface
      className="hl-dashboard-teams"
      aria-labelledby="dashboard-teams-title"
    >
      <PanelHeading
        title="League teams"
        id="dashboard-teams-title"
        action={
          <TextLink to={routePaths.leagueTeams(leagueId)}>
            Team index
          </TextLink>
        }
      />
      {teams.length === 0 ? (
        <EmptyBlock title="No teams have been created" />
      ) : (
        <div className="hl-team-grid">
          {teams.map((team) => {
            const managed = team.currentManager?.userId === currentUserId;
            return (
              <Link
                key={team.id}
                to={routePaths.teamRoster(leagueId, team.id)}
                aria-label={team.name}
                className={teamColourClass("hl-team-grid__team", team)}
                style={teamColourStyle(team)}
              >
                <TeamMark
                  team={team}
                  logoUrl={
                    team.logoReference
                      ? httpClient.resourceUrl(team.logoReference)
                      : null
                  }
                  className="hl-team-grid__mark"
                />
                <span>
                  <strong>{team.name}</strong>
                  <small>
                    {managed
                      ? "Managed by you"
                      : team.currentManager?.displayName ||
                        "Manager unassigned"}
                  </small>
                </span>
                {managed && (
                  <StatusBadge tone="success">Your team</StatusBadge>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </Surface>
  );
}

function dashboardRoster(workspace) {
  if (workspace.cap.complete !== true) {
    throw new Error("The team cap projection is incomplete.");
  }
  return {
    canManage: workspace.canManage,
    cap: {
      capUsageCents: workspace.cap.usageCents,
      capLimitCents: workspace.cap.limitCents,
      capSpaceCents: workspace.cap.spaceCents,
      retainedSalaryTotalCents: workspace.cap.retainedSalaryCents,
      buyoutPenaltyTotalCents: workspace.cap.buyoutPenaltyCents,
    },
    players: workspace.players.map((player) => ({
      ...player,
      playerReference: player.playerId,
      aavCents: player.contract?.aavCents ?? null,
      remainingContractYears: player.contract?.remainingYears ?? 0,
      seasonStatistics: player.statistics,
    })),
  };
}

export function LeagueDashboard({ league, teams, session }) {
  const leagueId = league.id;
  const [params] = useSearchParams();
  const realtime = useRealtime();
  const seasonId = league.currentSeason?.id || null;
  const commissioner = hasCommissionerAuthority(league.membership);
  const platformAdministrator =
    effectiveLeagueAuthority(league.membership) ===
    PLATFORM_ADMINISTRATOR_AUTHORITY;
  const managedTeam = commissioner
    ? null
    : teams.find(
        ({ currentManager }) => currentManager?.userId === session.user.id
      ) || null;
  const enabled = Boolean(seasonId);
  const games = enabled && params.get("view") === "games";

  const currentWeek = useQuery({
    ...currentMatchupWeekQuery(
      session.httpClient,
      leagueId,
      seasonId || "pending"
    ),
    enabled: enabled && !games,
    refetchInterval: 60_000,
  });
  const week = currentWeek.data?.week || null;
  const standings = useQuery({
    ...standingsQuery(session.httpClient, leagueId, seasonId || "pending"),
    enabled,
  });
  const roster = useQuery({
    ...teamWorkspaceQuery(
      session.httpClient,
      leagueId,
      managedTeam?.id || "pending"
    ),
    enabled: enabled && Boolean(managedTeam),
    select: dashboardRoster,
  });
  const auctions = useInfiniteQuery({
    ...auctionListQuery(session.httpClient, leagueId, {
      statuses: ["active"],
      limit: 3,
    }),
    enabled,
  });
  const auctionItems =
    auctions.data?.pages.flatMap((page) => page.items) || [];
  const trades = useQuery({
    ...tradesQuery(session.httpClient, leagueId),
    enabled,
  });
  const activity = useQuery({
    ...dashboardActivityQuery(session.httpClient, leagueId),
    enabled,
  });
  const standingsRow = managedTeam
    ? standings.data?.rows.find(({ teamId }) => teamId === managedTeam.id) ||
      null
    : null;

  // Start the reads owned by nested panels before revealing any dashboard
  // content. Their existing query keys share the same results on mount.
  const panelQueries = useQueries({
    queries: [
      ...(enabled ? dashboardTeamQueries(session.httpClient, leagueId, teams) : []),
      ...(enabled && !games ? dashboardMatchupQueries(session.httpClient, leagueId, seasonId, week) : []),
      ...(commissioner ? [
        leagueMembershipsQuery(session.httpClient, leagueId),
        invitableUsersQuery(session.httpClient, leagueId),
      ] : []),
      ...(platformAdministrator ? [adminUsersQuery(session.httpClient)] : []),
    ],
  });
  const initialPending = (enabled && !games && currentWeek.isPending)
    || (enabled && [standings, auctions, trades, activity].some((query) => query.isPending))
    || (enabled && Boolean(managedTeam) && roster.isPending)
    || panelQueries.some((query) => query.isPending);
  const readinessScope = `${session.user.id}:${leagueId}:${seasonId || "none"}`;
  const [readyScope, setReadyScope] = useState(null);
  // A failed read is settled and its panel displays its normal error. Once
  // revealed, background refreshes or a panel retry must not hide the page.
  if (!initialPending && readyScope !== readinessScope) setReadyScope(readinessScope);
  if (initialPending && readyScope !== readinessScope) {
    return <Surface><LoadingBlock>Loading {league.name} dashboard…</LoadingBlock></Surface>;
  }

  return (
    <div className="hl-dashboard">
      <PageHeading
        eyebrow={`${
          platformAdministrator
            ? "Platform administrator"
            : commissioner
              ? "Commissioner"
              : league.membership.permissionCategory
        } workspace`}
        title={league.name}
        description={
          dashboardSeasonLabel(league.currentSeason)
        }
        id="league-title"
        actions={
          <>
            <StatusBadge
              className={league.status === "active" ? "hl-dashboard-active-status" : undefined}
              tone={league.status === "active" ? "success" : "neutral"}
            >
              {league.status}
            </StatusBadge>
            {commissioner && (
              <Link
                className="hl-button hl-button--secondary"
                to={routePaths.leagueCommissioner(leagueId)}
              >
                <ShieldCheck aria-hidden="true" />
                {platformAdministrator
                  ? "Administrator tools"
                  : "Commissioner tools"}
              </Link>
            )}
          </>
        }
      />

      {league.status === 'frozen' && <div className="hl-inline-notice" role="status">
        <AlertTriangle aria-hidden="true" /><div><strong>League competition is paused</strong>
          <span>Manager transactions are paused. Saved deadlines remain unchanged; the commissioner will review processing before resuming.</span></div>
      </div>}

      {!seasonId && (
        <div className="hl-inline-notice" role="status">
          <CalendarDays aria-hidden="true" />
          <div>
            <strong>No active season is configured</strong>
            <span>
              Teams remain available, but competition and transaction summaries
              are not loaded.
            </span>
          </div>
        </div>
      )}

      {!commissioner && (
        <div className="hl-dashboard__team-strip">
          <TeamStatus
            leagueId={leagueId}
            managedTeam={managedTeam}
            roster={roster.data}
            standingsRow={standingsRow}
            pending={enabled && (roster.isPending || standings.isPending)}
            error={roster.error || standings.error}
          />
        </div>
      )}

      <div className={`hl-dashboard__hero${commissioner ? " hl-dashboard__hero--commissioner" : ""}`}>
        <MatchupScoreboard leagueId={leagueId} seasonId={seasonId} teams={teams} week={week}
          playoffs={standings.data?.playoffs} games={games}
          managedTeam={managedTeam} httpClient={session.httpClient}
          isPending={enabled && currentWeek.isPending} error={currentWeek.error} />
        {commissioner ? (
          <CommissionerLeaguePanel
            leagueId={leagueId}
            teams={teams}
            auctions={auctionItems}
            trades={trades.data || []}
          />
        ) : (
        <RosterSnapshot
          leagueId={leagueId}
          managedTeam={managedTeam}
          roster={roster.data}
          httpClient={session.httpClient}
          pending={enabled && Boolean(managedTeam) && roster.isPending}
          error={roster.error}
        />
        )}
      </div>

      <section className="hl-dashboard__summary" aria-label="Team and auction overview">
        <TeamsPanel
          leagueId={leagueId}
          teams={teams}
          currentUserId={commissioner ? null : session.user.id}
          httpClient={session.httpClient}
        />
        <AuctionsPanel
          key={`${readinessScope}:${realtime.privacyEpoch}`}
          league={league}
          session={session}
          auctions={auctionItems}
          pending={enabled && (auctions.isPending || realtime.status === "reauthorizing")}
          error={auctions.error}
        />
      </section>

      <section className="hl-dashboard__transactions" aria-label="Trades, trade block and history">
        <TradesPanel
          leagueId={leagueId}
          trades={trades.data || []}
          pending={enabled && trades.isPending}
          error={trades.error}
          managedTeamId={managedTeam?.id || null}
        />
        <TradeBlockPanel
          retryOnMount={false}
          currentUserId={session.user?.id}
          enabled={enabled}
          httpClient={session.httpClient}
          leagueId={leagueId}
          showTradesLink
          showTeamLogos={false}
          compact
          teams={teams}
        />
        <ActivityPanel
          leagueId={leagueId}
          activity={activity.data?.activity || []}
          pending={enabled && activity.isPending}
          error={activity.error}
        />
      </section>

      {commissioner && (
        <CommissionerMembersPanel league={league} teams={teams} session={session} retryOnMount={false} />
      )}
    </div>
  );
}
