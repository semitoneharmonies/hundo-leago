import { screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/render.jsx";
import { createTradeFloorFixture, tradeFloorIds as ids } from "../../test/tradeFloorFixture.js";
import { createCounterFixture, counterIds } from "../../test/counterProposalFixture.js";
import { TradesPage } from "./TransactionPages.jsx";

vi.mock("socket.io-client", () => ({ io: () => ({ onAny() {}, offAny() {}, disconnect() {} }) }));
const config = { appEnv: "local", apiOrigin: "http://localhost:4000", socketOrigin: "http://localhost:4000", buildId: null };
const writes = fixture => fixture.requests.filter(request => request.method === "POST" && !request.pathname.endsWith("/trades/preview"));
function renderDrafts(fixture, path = `/leagues/${ids.league}/trades`) {
  return renderWithProviders(<Routes><Route path="/leagues/:leagueId/trades" element={<TradesPage />} /><Route path="/leagues/:leagueId/trades/:tradeId" element={<p>Trade sent</p>} /></Routes>,
    { initialEntries: [path], enableSession: true, config, sessionOptions: { fetchImpl: fixture.fetch } });
}
async function addTwoTeamPlayers(view) {
  await view.user.selectOptions(await screen.findByRole("combobox", { name: "Receiving team" }), ids.teams[1]);
  for (const name of ["Jamie Drysdale", "Darren Raddysh"]) await view.user.click(await screen.findByRole("button", { name: `Add ${name} to trade` }));
}

describe("saved trade alternatives", () => {
  beforeEach(() => localStorage.clear());

  it("saves from preview, numbers same-team alternatives, and restores the selected snapshot after returning", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await addTwoTeamPlayers(view);
    await view.user.click(screen.getByRole("button", { name: "Increase retention for Jamie Drysdale" }));
    await view.user.click(screen.getByRole("button", { name: "Preview trade at top" }));
    await screen.findByRole("heading", { name: "Review trade" });
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    const toolbar = screen.getByRole("button", { name: "Save draft", exact: true }).parentElement;
    expect(within(toolbar).getByRole("status")).toHaveTextContent("Draft saved");
    expect(within(toolbar).getByRole("button", { name: "Load draft" })).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Edit trade at top" }));
    await view.user.click(screen.getByRole("button", { name: "Increase retention for Jamie Drysdale" }));
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    view.unmount(); view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    const menu = screen.getByRole("menu", { name: "Saved trade drafts" });
    expect(within(menu).getAllByRole("menuitem", { name: /^Remove draft / })).toHaveLength(2);
    expect(within(menu).getByRole("menuitem", { name: /^Benning Did Nothing Wrong 2/ })).toBeInTheDocument();
    await view.user.click(within(menu).getByRole("menuitem", { name: /^Benning Did Nothing Wrong 1/ }));
    await waitFor(() => expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0.25));
    expect(writes(fixture)).toHaveLength(0);
  });

  it("preserves a 100-character Unicode note in a saved draft and only sends it with the reviewed offer", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await addTwoTeamPlayers(view);
    const note = "a".repeat(99) + "🏒";
    const field = screen.getByRole("textbox", { name: /Notes/ });
    await view.user.click(field);
    await view.user.paste("Pick\tand cap\u2028for a winger");
    expect(field).toHaveValue("Pick and cap\nfor a winger");
    await view.user.clear(field);
    await view.user.paste(note + "overflow");
    expect(screen.getByRole("textbox", { name: /Notes/ })).toHaveValue(note);
    expect(screen.getByText("100/100")).toBeVisible();
    await view.user.click(screen.getByRole("button", { name: "Save draft" }));
    view.unmount();
    view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: /Notes/ })).toHaveValue(note));
    await view.user.click(screen.getByRole("button", { name: "Preview trade at top" }));
    expect(await screen.findByText(note)).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "Send trade" })).toBeEnabled());
    expect(fixture.requests.filter(request => request.body?.note)).toHaveLength(0);
    await view.user.click(screen.getByRole("button", { name: "Send trade" }));
    await waitFor(() => expect(writes(fixture)[0].body.note).toBe(note));
  });

  it("removes only the selected draft without loading or resetting the current trade, including the last draft", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await addTwoTeamPlayers(view);
    const save = screen.getByRole("button", { name: "Save draft" });
    const increase = screen.getByRole("button", { name: "Increase retention for Jamie Drysdale" });
    await view.user.click(save);
    await view.user.click(increase);
    await view.user.click(save);
    await view.user.click(increase);
    await view.user.click(screen.getByRole("button", { name: "Load draft" }));
    await view.user.click(screen.getByRole("menuitem", { name: /Remove draft .* 1$/ }));
    expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0.50);
    expect(screen.getByRole("button", { name: "Load draft" })).toHaveFocus();
    view.unmount();
    view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    await waitFor(() => expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0.25));
    await view.user.click(screen.getByRole("button", { name: /^Remove draft / }));
    expect(screen.queryByRole("button", { name: "Load draft" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save draft" })).toHaveFocus();
    expect(screen.getByRole("spinbutton", { name: "Retained salary for Jamie Drysdale" })).toHaveValue(0.25);
    expect(Object.keys(localStorage).filter(key => key.startsWith("hundo:trade-draft:"))).toEqual([]);
    expect(writes(fixture)).toHaveLength(0);
  });

  it("finds a three-team preview draft from the default two-team builder and preserves its routes", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Three-team trade" }));
    await view.user.type(screen.getByRole("textbox", { name: /Notes/ }), "Any changes?");
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Invited team 1" }), ids.teams[1]);
    await view.user.selectOptions(screen.getByRole("combobox", { name: "Invited team 2" }), ids.teams[2]);
    for (const name of ["Jamie Drysdale", "Darren Raddysh", "Sidney Crosby"]) await view.user.click(await screen.findByRole("button", { name: `Add ${name} to trade` }));
    for (const [name, target] of [["Jamie Drysdale", "Wolfy's"], ["Darren Raddysh", "Own Goal Hat Trick"], ["Sidney Crosby", "Benning Did Nothing Wrong"]]) {
      await view.user.click(within(screen.getByRole("group", { name: `Destination for ${name}` })).getByRole("button", { name: target, exact: true }));
    }
    await view.user.click(screen.getByRole("button", { name: "Preview trade at top" }));
    await screen.findByRole("heading", { name: "Review trade" });
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    view.unmount(); view = renderDrafts(fixture);
    expect(await screen.findByRole("button", { name: "Two-team trade" })).toHaveAttribute("aria-pressed", "true");
    await view.user.click(screen.getByRole("button", { name: "Load draft" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Three-team trade" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByRole("textbox", { name: /Notes/ })).toHaveValue("Any changes?");
    expect(within(screen.getByRole("group", { name: "Destination for Jamie Drysdale" })).getByRole("button", { name: "Wolfy's", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("article", { name: "Sidney Crosby", exact: true })).toBeInTheDocument();
    expect(writes(fixture)).toHaveLength(0);
  });

  it("keeps an unavailable snapshot red and explains the lost asset without changing the builder or stored draft", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await addTwoTeamPlayers(view);
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    view.unmount();
    const workspace = fixture.workspaces.get(ids.teams[0]);
    const player = workspace.players.find(item => item.name === "Jamie Drysdale");
    workspace.players = workspace.players.filter(item => item !== player);
    workspace.tradeAssets.contracts = workspace.tradeAssets.contracts.filter(item => item.id !== player.contract.id);
    const storageKey = Object.keys(localStorage).find(key => key.startsWith("hundo:trade-draft:v2:"));
    const saved = localStorage.getItem(storageKey);
    view = renderDrafts(fixture);
    const load = await screen.findByRole("button", { name: "Load draft" });
    await waitFor(() => expect(load.className).toMatch(/unavailableDraft/));
    await view.user.click(load);
    expect(await screen.findByRole("alert")).toHaveTextContent("Jamie Drysdale is no longer available from Own Goal Hat Trick");
    expect(screen.queryByRole("article", { name: "Darren Raddysh", exact: true })).not.toBeInTheDocument();
    expect(localStorage.getItem(storageKey)).toBe(saved);
    await view.user.click(screen.getByRole("button", { name: /^Remove draft / }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(writes(fixture)).toHaveLength(0);
  });

  it("restores a partly built draft with no recipient", async () => {
    const fixture = createTradeFloorFixture();
    let view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Add Jamie Drysdale to trade" }));
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    view.unmount(); view = renderDrafts(fixture);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    await screen.findByRole("article", { name: "Jamie Drysdale", exact: true });
    expect(screen.getByRole("combobox", { name: "Receiving team" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Preview trade at top" })).toBeDisabled();
    expect(writes(fixture)).toHaveLength(0);
  });

  it("preserves a counter draft's original offer context when saved from preview", async () => {
    const fixture = createCounterFixture();
    const path = `/leagues/${counterIds.league}/trades?counterTradeId=${counterIds.trade}`;
    let view = renderDrafts(fixture, path);
    await view.user.click(await screen.findByRole("button", { name: "Preview trade at top" }));
    await screen.findByRole("heading", { name: "Review trade" });
    await view.user.click(screen.getByRole("button", { name: "Save draft", exact: true }));
    view.unmount(); view = renderDrafts(fixture, path);
    await view.user.click(await screen.findByRole("button", { name: "Load draft" }));
    await waitFor(() => expect(screen.queryByText("Checking saved draft against current rosters…")).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Receiving team" })).not.toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Retained salary for Mitch Marner" })).toHaveValue(1.25);
    expect(writes(fixture)).toHaveLength(0);
  });
});
