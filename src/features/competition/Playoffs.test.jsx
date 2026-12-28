import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Playoffs } from "./Playoffs.jsx";
import { matchupWeeksQuery, standingsQuery } from "./competitionQueries.js";
import { validateStandings } from "./competitionContracts.js";
import { competitionWeek } from "./competitionWeek.js";

const start=Date.parse("2027-03-08T07:00:00Z");
const weeks=["Quarterfinals","Semifinals","Final · Week 1","Final · Week 2"];
const keys=["quarterfinal","semifinal","final-1","final-2"];
const playoffs={qualifiers:8,regularWeekCount:21,startsAtMs:start,endsAtMs:start+28*86400000,status:"proposed",canConfigure:true,configured:false,
  seeds:[],windows:weeks.map((label,i)=>({key:keys[i],label,startsAtMs:start+i*7*86400000,endsAtMs:start+(i+1)*7*86400000,games:[]}))};
function view(props) {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>
    <Playoffs leagueId="league" seasonId="season" playoffs={playoffs} {...props}/>
  </MemoryRouter></QueryClientProvider>);
}
it("shows the calendar and no activation for a manager", ()=>{
  view({});
  expect(screen.getByText("Mar 8 – Mar 14")).toBeInTheDocument();
  expect(screen.getByText("Mar 29 – Apr 4")).toBeInTheDocument();
  expect(screen.getByText(/more goals, then the higher original seed/)).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
  expect(competitionWeek({sequence:21})).toBe("Week 21");
  expect(competitionWeek({weekKey:"playoff-final-2",sequence:26})).toBe("Final · Week 2");
});
it("requires a reviewed schedule and explicit confirmation before changing the calendar",async ()=>{
  const request=vi.fn().mockResolvedValueOnce({data:{code:"MATCHUP_PLAYOFF_PREVIEW",previewHash:"a".repeat(64),retiredPairings:6,retiredJobs:6,
    startsAtMs:start,endsAtMs:playoffs.endsAtMs,qualifiers:8}}).mockResolvedValueOnce({data:{code:"MATCHUP_PLAYOFF_CONFIGURED"}});
  view({commissioner:true,httpClient:{request}});
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Review playoff schedule"}));
  const confirm=await screen.findByRole("button",{name:"Confirm playoff schedule"});
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1].body).toEqual({confirmed:false});
  fireEvent.click(confirm);
  await waitFor(()=>expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[1][1].body).toEqual({confirmed:true,previewHash:"a".repeat(64)});
  expect(await screen.findByRole("status")).toHaveTextContent("Playoffs scheduled");
});
it("links to the seeded matchup and displays the champion and two-leg result",()=>{
  view({playoffs:{...playoffs,configured:true,canConfigure:false,status:"complete",champion:1,finalTotal:{home:710,away:700},
    seeds:[{name:"North"},{name:"South"}],windows:[{...playoffs.windows[3],id:"week",games:[{id:"match",home:1,away:2,homeScore:301,awayScore:500}]}]}});
  expect(screen.getByText("North wins the Hundo Cup")).toBeInTheDocument();
  expect(screen.getByRole("link").getAttribute("href")).toContain("week=week&matchup=match");
  expect(screen.getByText(/Final total/)).toBeInTheDocument();
});

const goon = {...playoffs, qualifiers:4, regularWeekCount:19, startsAtMs:playoffs.windows[1].startsAtMs,
  windows:playoffs.windows.slice(1)};
const preview = {code:"MATCHUP_PLAYOFF_PREVIEW",previewHash:"a".repeat(64),qualifiers:4,
  startsAtMs:goon.startsAtMs,endsAtMs:goon.endsAtMs,retiredPairings:0,retiredJobs:0};
const table = {code:"MATCHUP_STANDINGS_FOUND",health:{},rows:[],results:[],finalizedResultCount:0,sourceResultVersion:0};

it("shows Goon Spoons seeds, dates and both legs to managers without an activation button",()=>{
  view({playoffs:{...goon,configured:true,canConfigure:false,status:"scheduled"}});
  expect(screen.getByRole("region",{name:"Goon Spoons playoffs"})).toHaveTextContent("Top 4 after March 14");
  expect(screen.getByText("Starts automatically after Week 19")).toBeInTheDocument();
  expect(screen.getByText("1 vs 4 · 2 vs 3")).toBeInTheDocument();
  expect(screen.getAllByRole("time").map(t=>t.textContent)).toEqual(["Mar 15 – Mar 21","Mar 22 – Mar 28","Mar 29 – Apr 4"]);
  expect(screen.getByText(/more goals, then the higher original seed/)).toBeInTheDocument();
  expect(screen.queryByText(/Quarterfinal|Week 22|Reseed four/)).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("confirms only the reviewed Goon schedule with all regular matchups preserved",async()=>{
  const request=vi.fn().mockResolvedValueOnce({data:preview}).mockResolvedValueOnce({data:{code:"MATCHUP_PLAYOFF_CONFIGURED"}});
  view({leagueId:"goon",seasonId:"year",commissioner:true,httpClient:{request},playoffs:goon});
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Review playoff schedule"}));
  const confirm=await screen.findByRole("button",{name:"Confirm playoff schedule"});
  expect(screen.getByText(/Keep all 19 regular weeks/)).toHaveTextContent("March 15");
  expect(screen.queryByText(/Week 22|Cancel the six/)).toBeNull();
  fireEvent.click(confirm);
  expect(await screen.findByRole("status")).toHaveTextContent("Playoffs scheduled");
  expect(request.mock.calls[1][0]).toBe("/api/v1/leagues/goon/seasons/year/playoffs");
  expect(request.mock.calls[1][1].body).toEqual({confirmed:true,previewHash:preview.previewHash});
});

it("blocks any Goon preview that would cancel a matchup or skip jobs",async()=>{
  const request=vi.fn().mockResolvedValue({data:{...preview,retiredJobs:6,retiredPairings:6}});
  view({commissioner:true,httpClient:{request},playoffs:goon});
  fireEvent.click(screen.getByRole("button",{name:"Review playoff schedule"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not verify");
  expect(screen.queryByRole("button",{name:"Confirm playoff schedule"})).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("uses Goon on standings and week views without changing the separate Amigo response",async()=>{
  const response={...table,goonPlayoffs:goon};
  const summary={configured:true,startsAtMs:goon.startsAtMs,endsAtMs:goon.endsAtMs};
  const request=vi.fn(async(path,options)=>{
    const data=path.endsWith("/standings")?response:{code:"MATCHUP_WEEKS_FOUND",weeks:[],health:{},goonPlayoffs:summary};
    expect(options.validateData(data)).toBe(true);
    return {data};
  });
  expect((await standingsQuery({request},"goon","year").queryFn({})).playoffs).toBe(goon);
  expect((await matchupWeeksQuery({request},"goon","year").queryFn({})).playoffs).toBe(summary);
  expect(response.playoffs).toBeUndefined();
  expect(validateStandings({...table,playoffs})).toBe(true);
  expect(()=>validateStandings({...response,playoffs})).toThrow();
  expect(()=>validateStandings({...response,goonPlayoffs:{...goon,windows:playoffs.windows}})).toThrow();
  expect(()=>validateStandings({...response,goonPlayoffs:{...goon,regularWeekCount:21}})).toThrow();
});
