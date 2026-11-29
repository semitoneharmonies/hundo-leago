import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuctionBoard } from "./DailyAuctionBoard.jsx";

describe("opening auction bid controls", () => {
  it("keeps every pool Bid visible while waiting, enables them on opening and preserves roster limits", () => {
    const players = Array.from({ length: 4 }, (_, i) => ({ id: String(i), name: `Skater ${i}`, team: "VAN", opponent: "SEA", position: i === 3 ? "D" : "F" }));
    const room = { id: "room", phase: "waiting", joined: true, availablePlayers: players, auctions: [],
      members: [{ id: "me", name: "Me", remainingCap: 100, availableCap: 100, reserved: 0, roster: [] }],
      rules: { minBid: 1 }, bidLimits: { F: { maxAmount: 100 }, D: { maxAmount: 0, reason: "Defence slots full" } } };
    const props = { session: { user: { id: "me" } }, command: { isPending: false, reset: vi.fn(), mutate: vi.fn() } };
    const view = render(<AuctionBoard room={room} {...props}/>);
    for (const player of players) expect(screen.getByRole("button", { name: `Bid on ${player.name}` })).toBeDisabled();
    view.rerender(<AuctionBoard room={{ ...room, phase: "auction" }} {...props}/>);
    for (const player of players.slice(0, 3)) expect(screen.getByRole("button", { name: `Bid on ${player.name}` })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bid on Skater 3" })).toBeDisabled();
    view.rerender(<AuctionBoard room={{ ...room, phase: "auction", joined: false }} {...props}/>);
    expect(screen.queryByRole("button", { name: /Bid on/ })).not.toBeInTheDocument();
  });
});

const future = "2099-01-01T00:00:00Z";
function auctionFixture(overrides = {}) {
  return { id:"resize-room", phase:"auction", joined:true, auctionEndsAt:future,
    availablePlayers:[{id:"pool",name:"Pool Skater",team:"VAN",opponent:"SEA",position:"F"}],
    auctions:[{id:"own",name:"Own Skater",team:"VAN",opponent:"SEA",position:"F",ownBid:8,bidCount:2,endsAt:future}],
    members:[{id:"me",name:"Me",remainingCap:92,availableCap:92,reserved:8,roster:[]}],
    rules:{minBid:1},bidLimits:{F:{maxAmount:90},D:{maxAmount:90}},...overrides };
}
const boardProps = () => ({ session:{user:{id:"me"}}, command:{isPending:false,reset:vi.fn(),mutate:vi.fn()} });

describe("viewer bid count", () => {
  it("shows a sealed commitment count and a visible warning only when no additional bid fits", () => {
    const room = auctionFixture();
    const props = boardProps();
    const view = render(<AuctionBoard room={room} {...props}/>);
    const count = screen.getByLabelText("Your active bids");
    expect(count).toHaveTextContent("Your bids 1");
    expect(count).toHaveAttribute("data-blocked","false");
    view.rerender(<AuctionBoard room={{...room,bidLimits:{F:{maxAmount:0},D:{maxAmount:90}}}} {...props}/>);
    expect(count).toHaveAttribute("data-blocked","true");
    expect(count).toHaveTextContent("No more bids");
    expect(screen.getByRole("button",{name:"Bid on Pool Skater"})).toBeDisabled();
    expect(screen.queryByRole("button",{name:"Bid on Own Skater"})).not.toBeInTheDocument();
    expect(props.command.mutate).not.toHaveBeenCalled();
  });

  it("keeps waiting neutral and omits private bid counts for spectators", () => {
    const room = auctionFixture({phase:"waiting",auctions:[]});
    const props = boardProps();
    const view = render(<AuctionBoard room={room} {...props}/>);
    expect(screen.getByLabelText("Your active bids")).toHaveAttribute("data-blocked","false");
    expect(screen.getByLabelText("Your active bids")).toHaveTextContent("Your bids 0Not open");
    view.rerender(<AuctionBoard room={{...room,joined:false}} {...props}/>);
    expect(screen.queryByLabelText("Your active bids")).not.toBeInTheDocument();
  });
});

describe("desktop auction panel resizing", () => {
  let desktop, listeners;
  beforeEach(() => {
    desktop = true;
    listeners = new Set();
    vi.stubGlobal("matchMedia", vi.fn(() => ({matches:desktop,
      addEventListener:(_event,listener)=>listeners.add(listener),removeEventListener:(_event,listener)=>listeners.delete(listener)})));
  });
  afterEach(() => vi.unstubAllGlobals());
  function setup() {
    const props = boardProps();
    const view = render(<AuctionBoard room={auctionFixture()} {...props}/>);
    const board = view.container.querySelector(".hda-board");
    vi.spyOn(board,"getBoundingClientRect").mockImplementation(()=>({height:Number.parseFloat(board.style.height)||400}));
    return {view,board,props};
  }
  function pointer(target,type,y,id=1) {
    const event = new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(event,{clientY:{value:y},button:{value:0},pointerId:{value:id}});
    fireEvent(target,event);
  }

  it("keeps initial height automatic and supports shared bounded keyboard resizing and exact reset", () => {
    const {board,props}=setup();
    expect(board.style.height).toBe("");
    const pool = screen.getByRole("separator",{name:"Resize Player pool"});
    const live = screen.getByRole("separator",{name:"Resize Live auctions"});
    expect(pool).toHaveAttribute("aria-controls","hd-resize-room-pool hd-resize-room-auctions");
    fireEvent.keyDown(pool,{key:"ArrowDown"});
    expect(board.style.height).toBe("440px");
    expect(live).toHaveAttribute("aria-valuenow","40");
    fireEvent.keyDown(live,{key:"PageDown"});
    expect(board.style.height).toBe("600px");
    fireEvent.keyDown(live,{key:"End"});
    expect(board.style.height).toBe("1200px");
    fireEvent.keyDown(pool,{key:"ArrowDown"});
    expect(board.style.height).toBe("1200px");
    fireEvent.keyDown(pool,{key:"Home"});
    expect(board.style.height).toBe("");
    expect(board).not.toHaveAttribute("data-resized");
    fireEvent.keyDown(pool,{key:"ArrowUp"});
    expect(board.style.height).toBe("");
    expect(props.command.mutate).not.toHaveBeenCalled();
  });

  it("drags either handle, ignores unrelated pointers and stops at pointer cancellation", () => {
    const {board}=setup();
    const handle=screen.getByRole("separator",{name:"Resize Live auctions"});
    pointer(handle,"pointerdown",100);
    pointer(handle,"pointermove",340,2);
    expect(board.style.height).toBe("");
    pointer(handle,"pointermove",340);
    expect(board.style.height).toBe("640px");
    expect(screen.getByRole("separator",{name:"Resize Player pool"})).toHaveAttribute("aria-valuenow","240");
    pointer(handle,"pointercancel",340);
    pointer(handle,"pointermove",800);
    expect(board.style.height).toBe("640px");
  });

  it("removes handles and desktop height on mobile then cleans up media subscriptions", () => {
    const {view,board}=setup();
    fireEvent.keyDown(screen.getByRole("separator",{name:"Resize Player pool"}),{key:"PageDown"});
    expect(board.style.height).toBe("560px");
    act(()=>{desktop=false;for(const listener of listeners) listener();});
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    expect(board.style.height).toBe("");
    expect(board).not.toHaveAttribute("data-resized");
    view.unmount();
    expect(listeners.size).toBe(0);
  });
});
