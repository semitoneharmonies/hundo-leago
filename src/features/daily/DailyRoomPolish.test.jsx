import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DailyCreateScreen, RoomCard } from "./HundoDailyRoomScreens.jsx";
import { defaultDailyRoomName, roomOrdinal } from "./dailyRoomName.js";

const base = { id: "room", name: "Evening hockey", phase: "waiting", date: "2026-12-02", auctionStartsAt: "2026-12-02T22:00:00Z", firstGameAt: "2026-12-02T22:30:00Z", capacity: 8, memberCount: 2, commissionerName: "Host", capBonusRatePercent: 0.25 };
const showCard = changes => render(<MemoryRouter><RoomCard room={{ ...base, ...changes }} onJoin={vi.fn()}/></MemoryRouter>);

describe("Daily room presentation", () => {
  it.each([["standard", "Classic", "30", "120"], ["rapid", "Rapid", "10", "60"]])("shows %s timing on touch, hover and focus without raw timing on the card", (auctionFormat, label, minutes, seconds) => {
    showCard({ auctionFormat });
    const button = screen.getByRole("button", { name: label + " auction timing" });
    expect(button.closest(".hds-auction-ticket")).not.toBeNull();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(screen.queryByText(/min ·.*players/)).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(minutes + " minutes maximum");
    expect(screen.getByRole("tooltip")).toHaveTextContent(seconds + " seconds per player");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => button.focus());
    fireEvent.mouseLeave(button.parentElement);
    expect(screen.getByRole("tooltip")).toBeVisible();
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(button.parentElement);
    expect(screen.getByRole("tooltip")).toBeVisible();
  });

  it("uses the persisted color, current leader and exact cap savings rate after the auction", () => {
    const { container } = showCard({ phase: "locked", outlineColour: "orange", capBonusRatePercent: 0.05, leaders: [{ id: "guest", name: "Front runner", points: 12 }] });
    expect(container.querySelector("[data-room-outline]")).toHaveAttribute("data-room-outline", "orange");
    expect(screen.getByText("Leader").parentElement).toHaveTextContent("Front runner");
    expect(screen.queryByText("Commish")).not.toBeInTheDocument();
    expect(screen.queryByText("Live scoring")).not.toBeInTheDocument();
    const bonus = screen.getByRole("button", { name: "Cap savings bonus: 0.05%" });
    expect(bonus).toHaveTextContent("0.05%");
    expect(bonus.closest(".hds-auction-ticket")).not.toBeNull();
    expect(screen.queryByText(/per \$1 saved/)).not.toBeInTheDocument();
    fireEvent.click(bonus);
    expect(screen.getByRole("tooltip")).toHaveTextContent("0.05% per $1 saved");
    expect(screen.getByRole("tooltip")).toHaveTextContent("positive team fantasy points");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => bonus.focus());
    fireEvent.mouseLeave(bonus.parentElement);
    expect(screen.getByRole("tooltip")).toBeVisible();
    fireEvent.keyDown(bonus, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(bonus.parentElement);
    expect(screen.getByRole("tooltip")).toBeVisible();
  });

  it("keeps the commissioner visible while waiting and makes a zero cap rate explicit", () => {
    showCard({ capBonusRatePercent: 0 });
    expect(screen.getByText("Commish").parentElement).toHaveTextContent("Host");
    expect(screen.getByText("0%")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Cap savings bonus: 0%" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Cap savings bonus off");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Team score uses hockey fantasy points only.");
  });
});

describe("Daily default room names", () => {
  it("uses daily ordinals and format icons and truncates only an overlong username", () => {
    expect(defaultDailyRoomName({ username: "Graemo" }, 1)).toBe("Graemo's Room ☕");
    expect(defaultDailyRoomName({ username: "Graemo" }, 2, "rapid")).toBe("Graemo's 2nd Room ⚡");
    expect([3, 11, 12, 13, 21, 22, 23].map(roomOrdinal)).toEqual(["3rd", "11th", "12th", "13th", "21st", "22nd", "23rd"]);
    expect(defaultDailyRoomName({ username: "A".repeat(70) }, 12)).toHaveLength(60);
  });

  it("updates the pristine suggestion but preserves custom text across format and default refreshes", () => {
    const props = { viewer: { displayName: "Graemo" }, creationDefaults: { date: "2026-12-02", ordinal: 2 }, onCreate: vi.fn(), onCancel: vi.fn() };
    const view = render(<DailyCreateScreen {...props}/>);
    const input = screen.getByLabelText("Room name");
    expect(input).toHaveValue("Graemo's 2nd Room ☕");
    fireEvent.click(screen.getByRole("radio", { name: "Rapid" }));
    expect(input).toHaveValue("Graemo's 2nd Room ⚡");
    view.rerender(<DailyCreateScreen {...props} creationDefaults={{ date: "2026-12-03", ordinal: 1 }}/>);
    expect(input).toHaveValue("Graemo's Room ⚡");
    fireEvent.change(input, { target: { value: "My custom room" } });
    fireEvent.click(screen.getByRole("radio", { name: "Classic" }));
    expect(input).toHaveValue("My custom room");
    expect(within(screen.getByRole("complementary", { name: "Room preview" })).getByText("My custom room")).toBeVisible();
  });

  it("asks the server to assign the default name atomically, but sends custom names literally", () => {
    const onCreate = vi.fn();
    render(<DailyCreateScreen today="2026-12-02" initialDate="2026-12-02" viewer={{ displayName: "Graemo" }} creationDefaults={{ ordinal: 3 }} practice
      practiceSlate={{ date: "2026-12-02", status: "available" }} onCreate={onCreate} onCancel={vi.fn()}/>);
    fireEvent.click(screen.getByRole("button", { name: "Start practice room" }));
    expect(onCreate.mock.calls[0][0]).toMatchObject({ name: "Graemo's 3rd Room ☕", nameIsDefault: true });
    fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Friends" } });
    fireEvent.click(screen.getByRole("button", { name: "Start practice room" }));
    expect(onCreate.mock.calls[1][0].name).toBe("Friends");
    expect(onCreate.mock.calls[1][0].nameIsDefault).toBeUndefined();
  });
});
