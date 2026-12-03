import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { DailyCreateScreen, RoomCard } from "./HundoDailyRoomScreens.jsx";
import { formatDay, formatTime } from "./dailyApi.js";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => vi.restoreAllMocks());

const startsAt = "2026-11-25T03:15:00.000Z";
const firstGameAt = "2026-11-26T00:00:00.000Z";
const date = "2026-11-25";
const label = value => formatDay(value) + " · " + formatTime(value);

it("distinguishes tonight's auction from tomorrow's game day and requires tomorrow confirmation", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-25T03:00:00Z"));
  const onCreate = vi.fn();
  render(<DailyCreateScreen today="2026-11-24" initialDate={date} viewer={{ id: "host", displayName: "Host" }}
    options={[{ date, day: "tomorrow", status: "open", firstGameAt,
      auctionStartOptions: [startsAt, "2026-11-25T23:30:00.000Z"] }]} onCreate={onCreate} onCancel={() => {}}/>);
  expect(screen.getByRole("option", { name: label(startsAt) })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: label("2026-11-25T23:30:00.000Z") })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Draft tonight" } });
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: startsAt } });
  const preview = screen.getByRole("complementary", { name: "Room preview" });
  expect(preview).toHaveTextContent('Every $1 unspent adds 0.25% to positive team FP. A $60 roster gets a 10% boost.');
  expect(within(preview).getByText(label(startsAt))).toBeVisible();
  expect(within(preview).getByText(label(firstGameAt))).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  expect(onCreate).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog", { name: "Create a room for tomorrow?" });
  expect(within(dialog).getByText("tomorrow’s slate of games")).toBeVisible();
  expect(within(dialog).getByText(label(startsAt))).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Create tomorrow’s room" }));
  expect(onCreate).toHaveBeenCalledWith({ name: "Draft tonight", capacity: 8, slateDate: date,
    auctionStartsAt: startsAt, allowSpectatorChat: false, capBonusRatePercent: 0.25, auctionFormat: "standard" }, expect.any(String));
});

it("keeps spectator chat off by default and binds an enabled choice to the creation request", () => {
  const onCreate = vi.fn();
  render(<DailyCreateScreen today="2026-11-24" initialDate="2026-11-24" practice
    practiceSlate={{ date: "2026-11-24", status: "available", firstGameAt }}
    viewer={{ displayName: "Host" }} onCreate={onCreate} onCancel={() => {}}/>);
  const choice = screen.getByRole("checkbox", { name: "Allow spectators in chat" });
  expect(choice).not.toBeChecked();
  expect(screen.getByRole("complementary", { name: "Room preview" })).toHaveTextContent("Members only");
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Watch party" } });
  fireEvent.click(screen.getByRole("button", { name: "Start practice room" }));
  expect(onCreate.mock.calls[0][0]).toMatchObject({ allowSpectatorChat: false, mode: "practice" });
  fireEvent.click(choice);
  expect(choice).toBeChecked();
  expect(screen.getByRole("complementary", { name: "Room preview" })).toHaveTextContent("Members and spectators");
  fireEvent.click(screen.getByRole("button", { name: "Start practice room" }));
  expect(onCreate.mock.calls[1][0]).toMatchObject({ allowSpectatorChat: true, mode: "practice" });
  expect(onCreate.mock.calls[1][1]).not.toBe(onCreate.mock.calls[0][1]);
});

it("labels a lobby room with the auction's actual date when its games are tomorrow", () => {
  render(<MemoryRouter><RoomCard slate={{ date }} viewer={{ id: "host" }} onJoin={() => {}}
    room={{ id: "room", name: "Draft tonight", date, firstGameAt, auctionStartsAt: startsAt,
      phase: "waiting", capacity: 4, memberCount: 1, commissionerName: "Host", joined: true }}/></MemoryRouter>);
  const auction = screen.getByLabelText("Auction: " + label(startsAt));
  expect(auction.tagName).toBe("TIME");
  expect(auction).toHaveAttribute("dateTime", startsAt);
  expect(within(auction).getByText(formatDay(startsAt))).toBeVisible();
  expect(auction).toHaveTextContent("8:15 pm PT");
  expect(within(auction).queryByText(formatDay(firstGameAt))).toBeNull();
});

it('lets the creator disable the bonus and changes the creation retry key with the rule',()=>{
 const onCreate=vi.fn();
 render(<DailyCreateScreen today="2026-11-24" initialDate="2026-11-24" practice practiceSlate={{date:'2026-11-24',status:'available',firstGameAt}} onCreate={onCreate} onCancel={()=>{}}/>);
 const choice=screen.getByRole('combobox',{name:'Cap savings bonus'});
 expect(choice).toHaveValue('0.25');
 fireEvent.change(screen.getByLabelText('Room name'),{target:{value:'Choice room'}});
 fireEvent.click(screen.getByRole('button',{name:'Start practice room'}));
 expect(onCreate.mock.calls[0][0].capBonusRatePercent).toBe(0.25);
 fireEvent.change(choice,{target:{value:'0'}});
 expect(screen.getByRole('complementary',{name:'Room preview'})).toHaveTextContent('Team score uses hockey FP only.');
 fireEvent.click(screen.getByRole('button',{name:'Start practice room'}));
 expect(onCreate.mock.calls[1][0].capBonusRatePercent).toBe(0);
 expect(onCreate.mock.calls[1][1]).not.toBe(onCreate.mock.calls[0][1]);
});
it('labels bonus-on, bonus-off and legacy lobby rooms before joining',()=>{
 const base={date,firstGameAt,auctionStartsAt:startsAt,phase:'waiting',capacity:4,memberCount:1};
 render(<MemoryRouter>{[.25,0,undefined].map((rate,i)=><RoomCard key={i} viewer={{id:"viewer"}} room={{...base,id:String(i),name:'Room '+i,capBonusRatePercent:rate}} onJoin={()=>{}}/>)}</MemoryRouter>);
 expect(screen.getByText('0.25%')).toBeVisible();
 expect(screen.getAllByText('0%')).toHaveLength(2);
});

const today = "2026-11-30";
const gameTime = hour => Date.parse(`2026-11-30T${hour}:00:00Z`);
const startTime = "2026-11-30T22:30:00.000Z";
const laterStart = "2026-11-30T23:30:00.000Z";
const rapidStart = "2026-11-30T23:50:00.000Z";
const games = [
  { id: "late", awayTeam: "VAN", homeTeam: "SEA", startsAtMs: gameTime(24), gameState: "FUT" },
  { id: "started", awayTeam: "BOS", homeTeam: "BUF", startsAtMs: gameTime(18), gameState: "LIVE" },
  ...Array.from({ length: 4 }, (_, index) => ({ id: "middle" + index, awayTeam: "TOR", homeTeam: "MTL", startsAtMs: gameTime(23), gameState: "FUT" })),
];
const days = Array.from({ length: 8 }, (_, index) => ({
  date: new Date(Date.parse(today + "T12:00:00Z") + index * 86_400_000).toISOString().slice(0, 10),
  day: index === 0 ? "today" : index === 1 ? "tomorrow" : "future", status: "open", games,
  firstGameAt: games[1].startsAtMs, auctionStartOptions: [startTime, laterStart], rapidAuctionStartOptions: [rapidStart],
}));

function renderOptions(overrides = {}) {
  vi.spyOn(Date, "now").mockReturnValue(gameTime(19));
  const onCreate = vi.fn();
  render(<DailyCreateScreen today={today} initialDate={today} options={days} viewer={{ displayName: "Host" }} onCreate={onCreate} onCancel={() => {}} {...overrides}/>);
  return onCreate;
}

it("shows eight dates and a chronological chart, then updates eligible games and untouched manager defaults", () => {
  renderOptions();
  expect(within(screen.getByLabelText("Game day")).getAllByRole("option")).toHaveLength(8);
  const chart = screen.getByRole("table", { name: "NHL games for this day" });
  expect(within(chart).getAllByRole("row")[1]).toHaveTextContent("BOS @ BUF");
  expect(within(chart).getAllByRole("row").at(-1)).toHaveTextContent("VAN @ SEA");
  expect(screen.queryByText(/games included/)).not.toBeInTheDocument();
  expect(within(chart).getByText("Already started")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: startTime } });
  expect(screen.getByText("5 of 6 games included")).toBeVisible();
  expect(screen.getByLabelText("Maximum managers")).toHaveValue("10");
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: laterStart } });
  expect(screen.getByText("1 of 6 games included")).toBeVisible();
  expect(screen.getByLabelText("Maximum managers")).toHaveValue("6");
  expect(within(chart).getAllByText("Starts before auction ends")).toHaveLength(4);
});

it("preserves a manual manager count while recomputing the recommendation and supports custom capacity", () => {
  const onCreate = renderOptions();
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Late games" } });
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: startTime } });
  fireEvent.change(screen.getByLabelText("Maximum managers"), { target: { value: "12" } });
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: laterStart } });
  expect(screen.getByLabelText("Maximum managers")).toHaveValue("12");
  expect(screen.getByText("Recommended: 6 for 1 included game.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Maximum managers"), { target: { value: "custom" } });
  fireEvent.change(screen.getByLabelText("Custom maximum managers"), { target: { value: "24" } });
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  expect(onCreate.mock.calls[0][0].capacity).toBe(24);
});

it("submits the selected Rapid format and exact cap rate and changes the retry key with the rate", () => {
  const onCreate = renderOptions();
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Fast ice" } });
  fireEvent.click(screen.getByRole("radio", { name: "Rapid" }));
  expect(screen.getByText("5-minute intervals · 10-minute auction")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: rapidStart } });
  const rate = screen.getByLabelText("Cap savings bonus");
  expect(within(rate).getAllByRole("option")).toHaveLength(11);
  fireEvent.change(rate, { target: { value: "0.05" } });
  expect(screen.getByRole("complementary", { name: "Room preview" })).toHaveTextContent("A $60 roster gets a 2% boost.");
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  expect(onCreate.mock.calls[0][0]).toMatchObject({ auctionFormat: "rapid", capBonusRatePercent: 0.05, capacity: 6, auctionStartsAt: rapidStart });
  fireEvent.change(rate, { target: { value: "0.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  expect(onCreate.mock.calls[1][0].capBonusRatePercent).toBe(0.5);
  expect(onCreate.mock.calls[1][1]).not.toBe(onCreate.mock.calls[0][1]);
});

it("disables creation when no games remain and lets the creator choose another day", () => {
  renderOptions({ options: [{ ...days[0], status: "locked", games: games.map(game => ({ ...game, gameState: "FINAL" })) }, days[1]] });
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Tomorrow instead" } });
  expect(screen.getByRole("button", { name: "Create room" })).toBeDisabled();
  expect(screen.getAllByText("Finished")).toHaveLength(6);
  fireEvent.change(screen.getByLabelText("Game day"), { target: { value: days[1].date } });
  expect(screen.getByLabelText("Auction start time")).toBeEnabled();
});

it("confirms a future Rapid room with the correct duration", () => {
  const onCreate = renderOptions({ initialDate: days[1].date });
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Tomorrow rapid" } });
  fireEvent.click(screen.getByRole("radio", { name: "Rapid" }));
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: rapidStart } });
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent("lasts 10 minutes");
  expect(onCreate).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Create tomorrow’s room" }));
  expect(onCreate.mock.calls[0][0].auctionFormat).toBe("rapid");
});

it("allows Rapid when a day has no remaining Classic start times", () => {
  renderOptions({ options: [{ ...days[0], auctionStartOptions: [] }] });
  fireEvent.change(screen.getByLabelText("Room name"), { target: { value: "Last chance" } });
  expect(screen.getByLabelText("Auction start time")).toBeDisabled();
  expect(screen.getByRole("radio", { name: "Rapid" })).toBeEnabled();
  fireEvent.click(screen.getByRole("radio", { name: "Rapid" }));
  fireEvent.change(screen.getByLabelText("Auction start time"), { target: { value: rapidStart } });
  expect(screen.getByRole("button", { name: "Create room" })).toBeEnabled();
});

it("labels rapid and legacy Classic rooms distinctly while preserving their metallic outline and exact bonus", () => {
  const base = { date, firstGameAt, auctionStartsAt: startsAt, phase: "waiting", capacity: 8, memberCount: 1 };
  render(<MemoryRouter><RoomCard viewer={{ id: "viewer" }} room={{ ...base, id: "rapid", name: "Fast", auctionFormat: "rapid", auctionDurationMinutes: 10, playerAuctionSeconds: 60, capBonusRatePercent: 0.1 }} outlineColour="silver" onJoin={() => {}}/>
    <RoomCard viewer={{ id: "viewer" }} room={{ ...base, id: "old", name: "Old" }} onJoin={() => {}}/></MemoryRouter>);
  const rapid = screen.getByText("Fast").closest("li");
  expect(rapid).toHaveAttribute("data-room-outline", "silver");
  expect(rapid).toHaveAttribute("data-auction-format", "rapid");
  expect(within(rapid).getByRole('button', { name: 'Rapid auction timing' })).toBeVisible();
  expect(within(rapid).getByRole('button', { name: 'Cap savings bonus: 0.1%' })).toHaveTextContent("0.1%");
  expect(within(screen.getByText("Old").closest("li")).getByRole('button', { name: 'Classic auction timing' })).toBeVisible();
});
