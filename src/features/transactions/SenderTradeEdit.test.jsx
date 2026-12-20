import { screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/render.jsx";
import { createSenderTradeEditFixture } from "../../test/senderTradeEditFixture.js";
import { tradeFloorIds as ids } from "../../test/tradeFloorFixture.js";
import { TradeDetailPage, TradesPage } from "./TransactionPages.jsx";
import { transactionKeys } from "./transactionQueries.js";
import { createQueryClient } from "../../shared/query/queryClient.js";

vi.mock("socket.io-client", () => ({ io: () => ({ onAny() {}, offAny() {}, disconnect() {} }) }));
const config = { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null };
const detailPath = `/leagues/${ids.league}/trades/${ids.proposal}`;
const editPath = `/leagues/${ids.league}/trades?editTradeId=${ids.proposal}`;
function renderTrade(fixture, path = detailPath, queryClient) {
  return renderWithProviders(<Routes><Route path="/leagues/:leagueId/trades" element={<TradesPage />} /><Route path="/leagues/:leagueId/trades/:tradeId" element={<TradeDetailPage />} /></Routes>,
    { initialEntries: [path], queryClient, enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetch } });
}
const writes = fixture => fixture.requests.filter(r => ["PUT", "POST"].includes(r.method) && !r.pathname.endsWith("/preview"));
async function changeAndReview(view) {
  await view.user.click(await screen.findByRole("button", { name: "Increase retention for Jamie Drysdale" }));
  await view.user.click(screen.getByRole("button", { name: "Preview trade at top" }));
  const save = await screen.findByRole("button", { name: "Save changes at top" });
  await waitFor(() => expect(save).toBeEnabled());
  return save;
}
describe("editing a sent proposal", () => {
  beforeEach(() => localStorage.clear());
  it.each([2, 3])("shows a note to a recipient in the %s-team offer list and on the proposal", async teamCount => {
    const fixture = await createSenderTradeEditFixture({ teamCount, viewer: "recipient" });
    const note = "Could you do this by Friday?";
    fixture.proposal.note = note;
    const view = renderTrade(fixture, `/leagues/${ids.league}/trades`);
    await view.user.click(await screen.findByText(note));
    expect(await screen.findByText(`Note from ${fixture.proposal.proposingTeam.name}`)).toBeVisible();
    expect(screen.getByText(note)).toBeVisible();
    expect(writes(fixture)).toHaveLength(0);
  });
  it.each([2, 3])("allows explicit clearing of a note in a %s-team sender edit", async teamCount => {
    const fixture = await createSenderTradeEditFixture({ teamCount });
    fixture.proposal.note = "Old terms";
    const view = renderTrade(fixture, editPath);
    const field = await screen.findByRole("textbox", { name: /Notes/ });
    expect(field).toHaveValue("Old terms");
    await view.user.clear(field);
    const save = await changeAndReview(view);
    expect(screen.queryByText("Your note")).not.toBeInTheDocument();
    await view.user.click(save);
    await waitFor(() => expect(writes(fixture)[0].body.note).toBe(""));
  });
  it.each([2, 3])("updates the same %s-team proposal with locked participants only after review", async teamCount => {
    const fixture = await createSenderTradeEditFixture({ teamCount });
    fixture.proposal.note = "Keeping the same note";
    const view = renderTrade(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Edit trade", exact: true }));
    await screen.findByRole("button", { name: "Increase retention for Jamie Drysdale" });
    expect(screen.queryByRole("combobox", { name: /Receiving team|Invited team|Proposing team/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Three-team trade" })).not.toBeInTheDocument();
    const save = await changeAndReview(view);
    expect(screen.queryByRole("button", { name: "Send trade", exact: true })).not.toBeInTheDocument();
    expect(writes(fixture)).toHaveLength(0);
    await view.user.click(save);
    await screen.findByText("Edited by sender since original proposal");
    expect(fixture.proposal.id).toBe(ids.proposal);
    expect(fixture.proposal.version).toBe(2);
    expect(writes(fixture)).toHaveLength(1);
    const request = writes(fixture)[0];
    expect(request.method).toBe("PUT");
    expect(request.body.note).toBe("Keeping the same note");
    expect(request.headers["if-match"]).toBe('"1"');
    expect(request.headers["idempotency-key"]).toBeTruthy();
    const sides = request.body.participants || [{ teamId: request.body.proposingTeamId, assets: request.body.proposingAssets }, { teamId: request.body.receivingTeamId, assets: request.body.receivingAssets }];
    expect(sides.map(side => side.teamId)).toEqual(ids.teams.slice(0, teamCount));
    expect(sides[0].assets).toContainEqual(expect.objectContaining({ type: "requested_retention", retainedAavCents: 25 }));
    expect(screen.getByText("Own Goal Hat Trick edited the proposal.")).toBeInTheDocument();
  });
  it.each(["Pending", "Completed"])("shows the edited flag to recipients when %s", async status => {
    const fixture = await createSenderTradeEditFixture({ viewer: "recipient", edited: true });
    fixture.proposal.status = status; fixture.proposal.storageStatus = status === "Completed" ? "completed" : "proposed";
    renderTrade(fixture);
    await screen.findByText("Edited by sender since original proposal");
    expect(screen.queryByRole("button", { name: "Edit trade", exact: true })).not.toBeInTheDocument();
    expect(writes(fixture)).toHaveLength(0);
  });
  it("waits for current manager authority before mounting a directly linked editor", async () => {
    const fixture = await createSenderTradeEditFixture(), originalFetch = fixture.fetch;
    let release, waitingForTeams = false;
    const gate = new Promise(resolve => { release = resolve; });
    fixture.fetch = async (url, options) => { if (new URL(url).pathname.endsWith("/teams")) { waitingForTeams = true; await gate; } return originalFetch(url, options); };
    const queryClient = createQueryClient();
    queryClient.setQueryData(transactionKeys.trade(ids.league, ids.proposal), fixture.proposal);
    renderTrade(fixture, editPath, queryClient);
    await waitFor(() => expect(waitingForTeams).toBe(true));
    expect(screen.queryByText(/Only the original sender/)).not.toBeInTheDocument();
    release();
    await screen.findByRole("button", { name: "Increase retention for Jamie Drysdale" });
    expect(writes(fixture)).toHaveLength(0);
  });
  it("preserves edited terms on a version conflict and prevents another save against changed terms", async () => {
    const fixture = await createSenderTradeEditFixture(), view = renderTrade(fixture, editPath);
    const save = await changeAndReview(view);
    fixture.proposal = { ...fixture.proposal, version: 2, senderEdit: { editCount: 1, lastEditedAtMs: 1000 } };
    await view.user.click(save);
    await screen.findByText(/Your edits are still here/);
    expect(save).toBeDisabled();
    await view.user.click(screen.getByRole("button", { name: "Edit trade at top" }));
    expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0.25);
    expect(writes(fixture)).toHaveLength(1);
    expect(fixture.proposal.version).toBe(2);
  });
  it("retries a failed save with the same idempotency key and preserved terms", async () => {
    const fixture = await createSenderTradeEditFixture(), view = renderTrade(fixture, editPath);
    const save = await changeAndReview(view);
    fixture.failNextWrite = true;
    await view.user.click(save);
    await screen.findByText("Try saving again.");
    await waitFor(() => expect(save).toBeEnabled());
    await view.user.click(save);
    await screen.findByText("Edited by sender since original proposal");
    const requests = writes(fixture);
    expect(requests).toHaveLength(2);
    expect(requests[1].headers["idempotency-key"]).toBe(requests[0].headers["idempotency-key"]);
    expect(requests[1].body).toEqual(requests[0].body);
    expect(fixture.proposal.version).toBe(2);
  });
  it("keeps saved sender edits separate from existing new-offer drafts", async () => {
    const fixture = await createSenderTradeEditFixture();
    let view = renderTrade(fixture, `/leagues/${ids.league}/trades`);
    await view.user.selectOptions(await screen.findByRole("combobox", { name: "Receiving team" }), ids.teams[1]);
    await view.user.click(await screen.findByRole("button", { name: "Add Jamie Drysdale to trade" }));
    await view.user.click(await screen.findByRole("button", { name: "Add Darren Raddysh to trade" }));
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    const key = Object.keys(localStorage).find(key => key.startsWith("hundo:trade-draft:v2:"));
    const originalDraft = localStorage.getItem(key);
    view.unmount(); view = renderTrade(fixture, editPath);
    await screen.findByRole("button", { name: "Increase retention for Jamie Drysdale" });
    expect(screen.queryByRole("button", { name: "Load draft" })).not.toBeInTheDocument();
    const save = await changeAndReview(view);
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    expect(localStorage.getItem(key)).toBe(originalDraft);
    expect(Object.keys(localStorage).filter(key => key.startsWith("hundo:trade-draft:v2:"))).toHaveLength(2);
    await view.user.click(save);
    await screen.findByText("Edited by sender since original proposal");
    expect(localStorage.getItem(key)).toBe(originalDraft);
    view.unmount(); view = renderTrade(fixture, `/leagues/${ids.league}/trades`);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    await screen.findByRole("button", { name: "Increase retention for Jamie Drysdale" });
    expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0);
    expect(writes(fixture)).toHaveLength(1);
  });
  it("fences acceptance to the displayed version until the recipient refreshes and reviews", async () => {
    const fixture = await createSenderTradeEditFixture({ viewer: "recipient", edited: true }), view = renderTrade(fixture);
    const accept = await screen.findByRole("button", { name: "Accept at top" });
    await waitFor(() => expect(accept).toBeEnabled());
    fixture.proposal = { ...fixture.proposal, version: 3, senderEdit: { editCount: 2, lastEditedAtMs: 2000 } };
    await view.user.click(accept);
    await screen.findByText("The proposal changed. Refresh it and review the current terms before accepting.");
    expect(accept).toBeDisabled();
    expect(writes(fixture)[0].headers["if-match"]).toBe('"2"');
    expect(fixture.proposal.storageStatus).toBe("proposed");
    await view.user.click(screen.getByRole("button", { name: "Refresh proposal" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Accept at top" })).toBeEnabled());
    await view.user.click(screen.getByRole("button", { name: "Accept at top" }));
    await waitFor(() => expect(fixture.proposal.storageStatus).toBe("completed"));
    expect(writes(fixture)[1].headers["if-match"]).toBe('"3"');
    expect(writes(fixture)[1].headers["idempotency-key"]).not.toBe(writes(fixture)[0].headers["idempotency-key"]);
  });
  it.each(["recipient", "replacement", "accepted", "expired", "declined", "cancelled", "completed", "approval"])("blocks direct edits for %s without a write", async scenario => {
    const fixture = await createSenderTradeEditFixture({ teamCount: 3, viewer: scenario === "recipient" ? "recipient" : "sender" });
    if (scenario === "replacement") fixture.teams[0].currentManager.userId = fixture.viewerId = ids.teams[8];
    if (scenario === "accepted") fixture.proposal.participants[1].decision = "accepted";
    if (scenario === "expired") fixture.proposal.effectiveDeadlineAtMs = 1;
    if (["declined", "cancelled", "completed"].includes(scenario)) { fixture.proposal.storageStatus = scenario; fixture.proposal.status = scenario[0].toUpperCase() + scenario.slice(1); }
    if (scenario === "approval") fixture.proposal.status = "Awaiting Commissioner Approval";
    renderTrade(fixture, editPath);
    await screen.findByText(/Only the original sender can edit/);
    expect(screen.queryByRole("button", { name: "Preview trade at top" })).not.toBeInTheDocument();
    expect(writes(fixture)).toHaveLength(0);
  });
});
