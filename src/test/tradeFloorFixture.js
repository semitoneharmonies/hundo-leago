const id = value => `10000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
export const tradeFloorIds = { league: id(1), season: id(2), futureSeason: id(3), user: id(4), proposal: id(5), teams: Array.from({ length: 10 }, (_, index) => id(100 + index)) };

// Synthetic local-only data. No request is forwarded to a real backend.
export function createTradeFloorFixture() {
  const ids = tradeFloorIds;
  const teams = ids.teams.map((teamId, index) => ({
    id: teamId, leagueId: ids.league, name: ["Own Goal Hat Trick", "Benning Did Nothing Wrong", "Wolfy's"][index] || `League Team ${index + 1}`,
    status: "active", primaryColour: ["#ec6b20", "#004a86", "#632794"][index] || "#16324f",
    secondaryColour: ["#162944", "#39b88b", "#e6c44a"][index] || "#f7f7f7",
    tertiaryColour: "#f7f7f7", patternTemplate: "even-three", logoReference: null,
    createdAtMs: 1, updatedAtMs: 1, version: 1,
    currentManager: { assignmentId: id(200 + index), userId: index === 0 ? ids.user : id(300 + index), displayName: `Manager ${index + 1}`, acceptedAtMs: 1, version: 1 },
  }));
  const names = [
    [["Jamie Drysdale", "D", "PHI", 24, 375, 36, 24], ["Connor McDavid", "F", "EDM", 29, 1400, 72, 30], ["Leon Draisaitl", "F", "EDM", 31, 1150, 65, 29], ["Quinn Hughes", "D", "VAN", 27, 900, 45, 25], ["Jack Hughes", "F", "NJD", 25, 800, 58, 20], ["Dakota Joshua", "F", "VAN", 30, 100, 8, 18]],
    [["Darren Raddysh", "D", "TBL", 30, 900, 32, 8], ["Nathan MacKinnon", "F", "COL", 31, 1500, 75, 30], ["Cale Makar", "D", "COL", 28, 1300, 62, 28], ["Connor Bedard", "F", "CHI", 21, 700, 38, 22], ["Cole Caufield", "F", "MTL", 25, 600, 46, 27], ["Brock Boeser", "F", "VAN", 29, 550, 20, 20]],
    [["Sidney Crosby", "F", "PIT", 39, 1000, 51, 27], ["Cale Fleury", "D", "SEA", 28, 125, 9, 10], ["Kirill Kaprizov", "F", "MIN", 29, 1200, 66, 25], ["Rasmus Dahlin", "D", "BUF", 26, 800, 42, 26], ["Tim Stutzle", "F", "OTT", 24, 650, 56, 28], ["Macklin Celebrini", "F", "SJS", 20, 300, 38, 20]],
  ];
  const workspaces = new Map(teams.map((team, index) => {
    const players = (names[index] || []).map(([name, position, nhlTeamAbbreviation, age, salary, fp, gamesPlayed], offset) => ({
      ownershipId: id(1000 + index * 100 + offset), ownershipVersion: 1, playerId: id(2000 + index * 100 + offset), name,
      normalizedPosition: position, nhlTeamAbbreviation, age, rosterCategory: offset === 5 ? "Bench" : "Active", ownershipKind: "Rostered",
      slotNumber: offset + 1, displayOrder: offset + 1, onTradeBlock: false,
      contract: { id: id(3000 + index * 100 + offset), version: 1, type: "Standard", originalTotalValueCents: salary * 2, originalTermYears: 2, remainingYears: 2, aavCents: salary, retainedAavCents: 0 },
      statistics: { gamesPlayed, goals: 10, assists: 12, nhlPoints: 22, fantasyPointsHundredths: fp * 100 },
    }));
    const draftPicks = index < 3 ? [1, 2].map(round => ({ id: id(4000 + index * 10 + round), version: 1,
      targetSeason: { id: ids.futureSeason, label: "2027-28" }, round, position: 99,
      originalTeam: { id: teams[9 - index].id, name: teams[9 - index].name } })) : [];
    const usage = players.filter(player => player.rosterCategory === "Active").reduce((sum, player) => sum + player.contract.aavCents, 0) + (index < 3 ? 125 : 0);
    return [team.id, { code: "TEAM_WORKSPACE_FOUND", canManage: index === 0, orderVersion: 0,
      league: { id: ids.league, name: "Amigo Leago" }, season: { id: ids.season, label: "2026-27" }, team, players, draftPicks,
      cap: { limitCents: 10000, usageCents: usage, spaceCents: 10000 - usage, activePlayerCents: usage - (index < 3 ? 125 : 0), retainedSalaryCents: 0, buyoutPenaltyCents: index < 3 ? 125 : 0, retentionSlotsUsed: 0, retentionSlotLimit: 3, complete: true, issues: [] },
      tradeAssets: { contracts: players.map(player => ({ id: player.contract.id, label: `${player.name} · $${(player.contract.aavCents / 100).toFixed(2)} AAV · 2y`, playerId: player.playerId, aavCents: player.contract.aavCents })),
        prospects: [], draftPicks: draftPicks.map(pick => ({ id: pick.id, label: `2027-28 Round ${pick.round} · originally ${pick.originalTeam.name}` })), retentions: [],
        buyouts: [], futureConsiderations: [], deadCap: { baseSeasonId: ids.season, years: [
          { seasonId: ids.season, seasonLabel: "2026-27", seasonOrder: 1, amountCents: index < 3 ? 125 : 0 },
          { seasonId: ids.futureSeason, seasonLabel: "2027-28", seasonOrder: 2, amountCents: index < 3 ? 125 : 0 },
        ] } },
    }];
  }));
  const standings = { code: "MATCHUP_STANDINGS_FOUND", health: {}, finalizedResultCount: 25, sourceResultVersion: 1, results: [], rows: teams.map((team, index) => ({
    teamId: team.id, teamDisplayName: team.name, rank: index + 1, gamesPlayed: 5, wins: 5 - Math.floor(index / 2), losses: Math.floor(index / 2), ties: 0,
    standingsPoints: 10 - index, pointsPercentageHundredths: 100 - index * 10,
    fantasyPointsForHundredths: 120000 - index * 1000, fantasyPointsAgainstHundredths: 100000, fantasyPointsDifferentialHundredths: 20000 - index * 1000,
  })) };
  const fixture = { teams, workspaces, standings, requests: [], submittedBody: null, proposal: null };
  const envelope = (data, status = 200) => new Response(JSON.stringify({ data, meta: { requestId: "trade-floor-fixture" } }), { status, headers: { "content-type": "application/json" } });
  const root = `/api/v1/leagues/${ids.league}`;
  function participants(body) {
    return body.participants || [{ teamId: body.proposingTeamId, assets: body.proposingAssets }, { teamId: body.receivingTeamId, assets: body.receivingAssets }];
  }
  function preview(body) {
    const sides = participants(body), usage = new Map(sides.map(side => [side.teamId, workspaces.get(side.teamId).cap.usageCents]));
    for (const side of sides) for (const item of side.assets) {
      const destination = item.destinationTeamId || sides.find(candidate => candidate.teamId !== side.teamId).teamId;
      const player = workspaces.get(side.teamId).players.find(player => player.contract.id === item.contractId);
      if (item.type === "contract" && player?.rosterCategory === "Active") {
        usage.set(side.teamId, usage.get(side.teamId) - player.contract.aavCents);
        usage.set(destination, usage.get(destination) + player.contract.aavCents);
      }
      if (item.type === "requested_retention") {
        usage.set(side.teamId, usage.get(side.teamId) + item.retainedAavCents);
        usage.set(destination, usage.get(destination) - item.retainedAavCents);
      }
      if (item.type === "dead_cap") { usage.set(side.teamId, usage.get(side.teamId) - item.annualAmountCents); usage.set(destination, usage.get(destination) + item.annualAmountCents); }
    }
    const counts = { activeForwards: 3, activeDefence: 2, bench: 1, injuredReserve: 0, prospects: 0 };
    return sides.map(side => ({ teamId: side.teamId, before: { cap: { usageCents: workspaces.get(side.teamId).cap.usageCents }, rosterCounts: counts },
      cap: { salaryCapCents: 10000, usageCents: usage.get(side.teamId), spaceCents: 10000 - usage.get(side.teamId) }, rosterCounts: counts, generallyIllegal: false, issues: [] }));
  }
  fixture.fetch = async (url, options = {}) => {
    const pathname = new URL(url).pathname, method = options.method || "GET", body = options.body ? JSON.parse(options.body) : null;
    fixture.requests.push({ pathname, method, body });
    if (pathname === "/api/v1/session") return envelope({ csrfToken: "T".repeat(43), session: { id: id(7), userId: ids.user, status: "active", createdAtMs: 1, lastUsedAtMs: 1, idleExpiresAtMs: 2, absoluteExpiresAtMs: 3, version: 1 }, user: { id: ids.user, displayName: "Trade Builder Review", status: "active", version: 1 } });
    if (pathname === "/api/v1/leagues") return envelope({ code: "LEAGUES_FOUND", leagues: [{ id: ids.league, name: "Amigo Leago", status: "active", timezone: "America/Vancouver", currentSeason: { id: ids.season, label: "2026-27", version: 1 }, membership: { id: id(8), permissionCategory: "manager", status: "active", version: 1 }, version: 1 }] });
    if (pathname === `${root}/teams`) return envelope({ code: "TEAMS_FOUND", teams });
    for (const team of teams) if (pathname === `${root}/teams/${team.id}/roster`) return envelope(workspaces.get(team.id));
    if (pathname === `${root}/seasons/${ids.season}/standings`) return envelope(standings);
    if (pathname === `${root}/trades/preview` && method === "POST") return envelope({ code: "TRADE_PROPOSAL_PREVIEWED", leagueId: ids.league, generallyIllegal: false, teams: preview(body) });
    if (pathname === `${root}/trades` && method === "POST") {
      fixture.submittedBody = body;
      const sides = participants(body);
      const assets = sides.flatMap((side, sideIndex) => side.assets.map((asset, index) => {
        const workspace = workspaces.get(side.teamId), player = workspace.players.find(player => player.contract.id === asset.contractId);
        const pick = workspace.draftPicks.find(pick => pick.id === asset.draftPickId);
        return { id: id(6000 + sideIndex * 100 + index), type: asset.type, sourceTeamId: side.teamId, destinationTeamId: asset.destinationTeamId || sides.find(candidate => candidate.teamId !== side.teamId).teamId,
          snapshot: player ? { type: asset.type, player: { id: player.playerId, name: player.name }, contract: player.contract, contractId: asset.contractId, retainedAavCents: asset.retainedAavCents, ownership: { rosterCategory: player.rosterCategory } }
            : pick ? { type: asset.type, id: pick.id, targetSeasonLabel: pick.targetSeason.label, roundNumber: pick.round, positionNumber: pick.position, originalTeamId: pick.originalTeam.id }
              : asset.type === "dead_cap" ? { ...asset, years: workspace.tradeAssets.deadCap.years.slice(0, asset.termYears).map(year => ({ ...year, amountCents: asset.annualAmountCents })) }
                : { type: asset.type, description: asset.description || "Local fixture asset" } };
      }));
      fixture.proposal = { id: ids.proposal, leagueId: ids.league, seasonId: ids.season,
        ...(body.note ? { note: body.note } : {}),
        proposingTeam: teams.find(team => team.id === sides[0].teamId), receivingTeam: teams.find(team => team.id === sides[1].teamId), proposingUserId: ids.user,
        storageStatus: "proposed", status: "Pending", createdAtMs: 1, expiresAtMs: 8e12, effectiveDeadlineAtMs: 8e12, version: 1, assets, history: [],
        ...(sides.length === 3 ? { participants: sides.map((side, index) => ({ teamId: side.teamId, name: teams.find(team => team.id === side.teamId).name, decision: index === 0 ? "accepted" : "pending", respondedAtMs: index === 0 ? 1 : null, acknowledgedAtMs: null })) } : {}) };
      return envelope({ code: "TRADE_PROPOSAL_CREATED", proposal: { id: ids.proposal } }, 201);
    }
    if (pathname === `${root}/trades`) return envelope({ code: "TRADE_PROPOSALS_FOUND", proposals: fixture.proposal ? [fixture.proposal] : [] });
    if (pathname === `${root}/trades/${ids.proposal}`) return envelope({ code: "TRADE_PROPOSAL_FOUND", proposal: fixture.proposal });
    if (pathname.endsWith("/acceptance-preview") && fixture.submittedBody) return envelope({ code: "TRADE_ACCEPTANCE_PREVIEWED", generallyIllegal: false, assets: [], teams: preview(fixture.submittedBody) });
    if (pathname === "/api/v1/notifications") return envelope({ code: "NOTIFICATIONS_FOUND", notifications: [], page: { nextCursor: null } });
    throw new Error(`Unexpected local trade fixture request: ${method} ${pathname}`);
  };
  return fixture;
}
