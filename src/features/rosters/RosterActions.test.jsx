import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/render.jsx";
import { RosterActions } from "./RosterActions.jsx";

function renderMoves(overrides = {}, pending = false) {
  const player = {
    name: "Roster Player",
    rosterCategory: "Injured Reserve",
    injuredReserveEligible: true,
    contract: { id: "contract-1", aavCents: 400 },
    ...overrides,
  };
  const onAction = vi.fn();
  renderWithProviders(<RosterActions player={player} pending={pending} onAction={onAction} movesOnly />);
  return { player, onAction };
}

describe("direct injured reserve roster moves", () => {
  it.each([100, 399, 400])("returns a $%i-cent IR player directly to Bench", (aavCents) => {
    const { player, onAction } = renderMoves({ contract: { aavCents } });
    fireEvent.click(screen.getByRole("button", { name: "Move to bench Roster Player" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith("bench", player);
    expect(screen.queryByRole("button", { name: "Move to active Roster Player" })).not.toBeInTheDocument();
  });

  it.each([
    { aavCents: 401 },
    { aavCents: 600, retainedAavCents: 300 },
    { aavCents: null },
    null,
  ])("returns IR players with ineligible or unknown Bench salary to Active: %j", (contract) => {
    const { player, onAction } = renderMoves({ contract });
    fireEvent.click(screen.getByRole("button", { name: "Move to active Roster Player" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith("active", player);
    expect(screen.queryByRole("button", { name: "Move to bench Roster Player" })).not.toBeInTheDocument();
  });

  it("moves an eligible Bench player directly to IR", () => {
    const { player, onAction } = renderMoves({ rosterCategory: "Bench" });
    fireEvent.click(screen.getByRole("button", { name: "Move Roster Player to injured reserve" }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith("ir", player);
  });

  it("keeps IR placement disabled for an ineligible Bench player", () => {
    const { onAction } = renderMoves({ rosterCategory: "Bench", injuredReserveEligible: false });
    const button = screen.getByRole("button", { name: "Move Roster Player to injured reserve" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("keeps duplicate IR placement disabled and blocks moves while pending", () => {
    renderMoves({}, true);
    expect(screen.getByRole("button", { name: "Move Roster Player to injured reserve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move to bench Roster Player" })).toBeDisabled();
  });
});
