import { screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/render.jsx";
import { createCounterFixture, counterIds as ids } from "../../test/counterProposalFixture.js";
import { TradeDetailPage, TradesPage } from "./TransactionPages.jsx";
import { counterProposalDraft } from "./counterProposal.js";

vi.mock("socket.io-client", () => ({ io: () => ({ onAny() {}, offAny() {}, disconnect() {} }) }));
const config = { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null };
function renderCounter(fixture, initialPath = `/leagues/${ids.league}/trades/${ids.trade}`) {
  return renderWithProviders(<Routes>
    <Route path="/leagues/:leagueId/trades" element={<TradesPage />} />
    <Route path="/leagues/:leagueId/trades/:tradeId" element={<TradeDetailPage />} />
  </Routes>, { initialEntries: [initialPath], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetch } });
}
const writes = fixture => fixture.requests.filter(request => request.method === "POST" && !request.pathname.endsWith("/trades/preview"));
async function reviewCounter(view) {
  const preview = await screen.findByRole("button", { name: "Preview trade" });
  await waitFor(() => expect(preview).toBeEnabled());
  await view.user.click(preview);
  const submit = screen.getByRole("button", { name: "Submit counter proposal" });
  await waitFor(() => expect(submit).toBeEnabled());
  return submit;
}

describe("Counter Proposal", () => {
  it("reverses every supported asset and keeps retention on the original retaining team", () => {
    const fixture = createCounterFixture();
    const draft = counterProposalDraft(fixture.original, { leagueId: ids.league, tradeId: ids.trade, managedTeamIds: [ids.receivingTeam] });
    expect(draft.proposingTeamId).toBe(ids.receivingTeam);
    expect(draft.receivingTeamId).toBe(ids.sendingTeam);
    expect(draft.proposingAssets).toEqual([
      { type: "draft_pick", reference: ids.pick }, { type: "dead_cap", reference: fixture.original.assets.find(asset => asset.type === "dead_cap").id, annualAmountCents: 125, termYears: 1, baseSeasonId: ids.season },
    ]);
    expect(draft.receivingAssets).toEqual([
      { type: "player", reference: `contract:${ids.contract}`, retainedAavDollars: "1.25" },
      { type: "player", reference: `prospect_right:${ids.prospect}` },
    ]);
  });
  it("opens without writing, keeps edits after failure, then sends one atomic counter command", async () => {
    const fixture = createCounterFixture();
    fixture.original.note = "Original sender only";
    const view = renderCounter(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Counter" }));
    const field = await screen.findByRole("textbox", { name: /Notes/ });
    expect(field).toHaveValue("");
    await view.user.type(field, "New terms");
    const proposing = await screen.findByRole("region", { name: "Proposing team sends" });
    const receiving = screen.getByRole("region", { name: "Receiving team sends" });
    expect(within(proposing).getByRole("heading", { name: "Benning Did Nothing Wrong" })).toBeInTheDocument();
    expect(within(receiving).getByRole("heading", { name: "Wolfy's" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Proposing team" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Receiving team" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Retained salary for Mitch Marner")).toHaveValue(1.25);
    expect(screen.getByRole("region", { name: "Proposing team sends" })).toHaveTextContent("Dead cap");
    expect(writes(fixture)).toHaveLength(0);
    const amount = within(screen.getByRole("region", { name: "Proposing team sends" })).getByLabelText("Dead cap amount per year");
    await view.user.clear(amount);
    await view.user.type(amount, "1.00");
    fixture.failNext = true;
    await view.user.click(await reviewCounter(view));
    await screen.findByText("The trade request could not be completed.");
    expect(fixture.original.storageStatus).toBe("proposed");
    expect(screen.getByRole("group", { name: "Trade breakdown" })).toHaveTextContent("$1.00 × 1");
    await view.user.click(screen.getByRole("button", { name: "Submit counter proposal" }));
    await waitFor(() => expect(fixture.counter).not.toBeNull());
    const requests = writes(fixture);
    expect(requests).toHaveLength(2);
    expect(requests.every(request => request.pathname === `/api/v1/leagues/${ids.league}/trades/${ids.trade}/counter`)).toBe(true);
    expect(requests[0].headers.get("Idempotency-Key")).toBe(requests[1].headers.get("Idempotency-Key"));
    expect(requests[1].body).toMatchObject({ note: "New terms", proposingTeamId: ids.receivingTeam, receivingTeamId: ids.sendingTeam,
      proposingAssets: [{ type: "draft_pick", draftPickId: ids.pick }, { type: "dead_cap", annualAmountCents: 100, termYears: 1, baseSeasonId: ids.season }],
      receivingAssets: [{ type: "contract", contractId: ids.contract }, { type: "requested_retention", contractId: ids.contract, retainedAavCents: 125 },
        { type: "prospect_right", playerId: ids.prospect }] });
    expect(fixture.original.storageStatus).toBe("declined");
  });
  it("returning to the original offer leaves it pending", async () => {
    const fixture = createCounterFixture();
    const view = renderCounter(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Counter" }));
    await view.user.click(await screen.findByRole("link", { name: "Back to original offer" }));
    expect(await screen.findByRole("button", { name: "Counter" })).toBeInTheDocument();
    expect(writes(fixture)).toHaveLength(0);
    expect(fixture.original.storageStatus).toBe("proposed");
  });
  for (const role of ["sender", "commissioner"]) it(`does not allow ${role} to counter`, async () => {
    const fixture = createCounterFixture({ role });
    renderCounter(fixture);
    await screen.findByRole("heading", { name: "Trade details", exact: true });
    const breakdown = screen.getByRole("group", { name: "Trade breakdown" });
    expect(within(breakdown).getByRole("heading", { name: "Wolfy's", exact: true })).toBeInTheDocument();
    expect(within(breakdown).getByRole("heading", { name: "Benning Did Nothing Wrong", exact: true })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Counter" })).not.toBeInTheDocument();
  });
  it("rejects a forged counter link for another team's manager", async () => {
    renderCounter(createCounterFixture({ role: "sender" }), `/leagues/${ids.league}/trades?counterTradeId=${ids.trade}`);
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the receiving team's manager");
    expect(screen.queryByRole("button", { name: "Preview trade" })).not.toBeInTheDocument();
  });
  it("does not preload a different league or a closed original", () => {
    const options = { leagueId: ids.league, tradeId: ids.trade, managedTeamIds: [ids.receivingTeam] };
    expect(() => counterProposalDraft(createCounterFixture({ leagueId: ids.otherLeague }).original, options)).toThrow();
    expect(() => counterProposalDraft(createCounterFixture({ status: "declined" }).original, options)).toThrow();
  });
  it("requires unavailable items to be replaced or removed before sending", async () => {
    const fixture = createCounterFixture({ unavailable: true });
    const view = renderCounter(fixture, `/leagues/${ids.league}/trades?counterTradeId=${ids.trade}`);
    await screen.findByText(/This player is no longer available/);
    await view.user.click(screen.getByRole("button", { name: "Preview trade" }));
    expect(writes(fixture)).toHaveLength(0);
  });
  it("uses the selected league in a second league context", async () => {
    const fixture = createCounterFixture({ leagueId: ids.otherLeague });
    const view = renderCounter(fixture, `/leagues/${ids.otherLeague}/trades/${ids.trade}`);
    await view.user.click(await screen.findByRole("button", { name: "Counter" }));
    await view.user.click(await reviewCounter(view));
    await waitFor(() => expect(writes(fixture)).toHaveLength(1));
    expect(writes(fixture)[0].pathname).toContain(`/leagues/${ids.otherLeague}/`);
  });
});
