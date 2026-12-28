import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Playoffs } from "./Playoffs.jsx";
import { competitionWeek } from "./competitionWeek.js";

const start=Date.parse("2027-03-08T07:00:00Z");
const weeks=["Quarterfinals","Semifinals","Final · Week 1","Final · Week 2"];
const playoffs={qualifiers:8,startsAtMs:start,endsAtMs:start+28*86400000,status:"proposed",canConfigure:true,configured:false,
  seeds:[],windows:weeks.map((label,i)=>({key:String(i),label,startsAtMs:start+i*7*86400000,endsAtMs:start+(i+1)*7*86400000,games:[]}))};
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
