import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { createIdempotencyKey } from "../../shared/api/idempotency.js";
import { fantasyPoints } from "../../shared/hundoFormat.js";
import { dateTimeFormatter } from "../../shared/vancouverTime.js";
import "./Playoffs.css";

const day = dateTimeFormatter("en-US", { month:"short",day:"numeric" });
const longDay = dateTimeFormatter("en-US", { month:"long",day:"numeric" });
const labels = {
  proposed: "Awaiting commissioner confirmation",
  awaiting_results: "Waiting for official results",
  starting: "Preparing matchups",
  playing: "In progress",
  review: "Advancement paused · commissioner review needed",
  complete: "Final",
};

export function PlayoffLink({ playoffs, leagueId }) {
  if (!playoffs) return null;
  return <Link className="hl-playoff-link" to={routePaths.leagueStandings(leagueId)}>
    {playoffs.configured ? "Playoffs" : "Proposed playoffs"} · {day.format(playoffs.startsAtMs)} – {day.format(playoffs.endsAtMs - 1)} →
  </Link>;
}

function ConfigurePlayoffs({ leagueId, seasonId, httpClient, playoffs }) {
  const queryClient = useQueryClient();
  const goon = playoffs.qualifiers === 4;
  const retired = goon ? 0 : 6;
  const path = "/api/v1/leagues/" + encodeURIComponent(leagueId) + "/seasons/" + encodeURIComponent(seasonId) + "/playoffs";
  const preview = useMutation({ mutationFn: async () => {
    const {data} = await httpClient.request(path, {authenticated:true,method:"POST",dataKind:"object",body:{confirmed:false}});
    if (data?.code !== "MATCHUP_PLAYOFF_PREVIEW" || !/^[a-f0-9]{64}$/.test(data.previewHash) ||
        data.retiredPairings !== retired || data.retiredJobs !== retired || data.qualifiers !== playoffs.qualifiers ||
        data.startsAtMs !== playoffs.startsAtMs || data.endsAtMs !== playoffs.endsAtMs) throw new Error("Schedule changed");
    return {...data,key:createIdempotencyKey(goon ? "goon-playoffs" : "amigo-playoffs")};
  }});
  const apply = useMutation({ mutationFn: async () => {
    const {data} = await httpClient.request(path, {authenticated:true,method:"POST",dataKind:"object",
      body:{confirmed:true,previewHash:preview.data.previewHash},idempotencyKey:preview.data.key});
    if (data?.code !== "MATCHUP_PLAYOFF_CONFIGURED") throw new Error("Confirmation failed");
    return data;
  }, onSuccess:()=>queryClient.invalidateQueries({queryKey:["league",leagueId]}) });
  if (apply.isSuccess) return <p role="status">Playoffs scheduled. The calendar is updating.</p>;
  return <div className="hl-playoff-confirm">
    {!preview.data ? <button type="button" className="hl-button hl-button--secondary" disabled={preview.isPending}
      onClick={()=>preview.mutate()}>Review playoff schedule</button> : <>
      {goon ? <p>Keep all 19 regular weeks through March 14. Seed the top four from official standings at midnight on March 15, Vancouver time.
        Weekly auctions close at playoff start. The final combines both weeks from March 22 through April 4. League members will be notified.</p>
        : <p>End regular scoring after March 7. Cancel the six unplayed Week 22 matchups and skip their six pending jobs.
        Preserve earlier results, close weekly auctions at playoff start and notify members.
        Seed the top eight automatically from official standings at midnight on March 8, Vancouver time.</p>}
      <button type="button" className="hl-button" disabled={apply.isPending} onClick={()=>apply.mutate()}>Confirm playoff schedule</button>
      <button type="button" className="hl-button hl-button--secondary" disabled={apply.isPending}
        onClick={()=>{preview.reset();apply.reset();}}>Cancel</button>
    </>}
    {(preview.isError || apply.isError) && <p role="alert">Could not verify the current schedule. Refresh standings and review again before confirming.</p>}
  </div>;
}

export function Playoffs({ playoffs:p, leagueId, seasonId, commissioner, httpClient }) {
  if (!p) return null;
  const goon = p.qualifiers === 4;
  const status = p.status === "scheduled" ? "Starts automatically after Week " + p.regularWeekCount : labels[p.status];
  const hints = {
    quarterfinal: "1 vs 8 · 2 vs 7 · 3 vs 6 · 4 vs 5",
    semifinal: goon ? "1 vs 4 · 2 vs 3" : "Reseed four winners",
    "final-1": "Two finalists",
    "final-2": "Combined score wins",
  };
  const name = seed => p.seeds[seed-1]?.name || "Seed " + seed;
  return <section className="hl-surface hl-playoffs" aria-label={goon ? "Goon Spoons playoffs" : "Amigo Leago playoffs"}>
    <header>
      <h2>{p.configured ? "Playoffs" : "Proposed playoffs"} · 2027</h2>
      <strong>{p.champion ? name(p.champion)+" wins the Hundo Cup" : status}</strong>
    </header>
    <p>Top {p.qualifiers} after {longDay.format(p.startsAtMs-1)} · {goon ? "Semifinal winners advance to the two-week final." : "Highest remaining seed plays the lowest each round."}</p>
    <div className="hl-playoff-rounds">
      {p.windows.map(w=><section key={w.key}>
        <h3>{w.label}</h3>
        <time>{day.format(w.startsAtMs)} – {day.format(w.endsAtMs-1)}</time>
        {!w.games.length && <span>{hints[w.key]}</span>}
        {w.games.map(g=><Link key={g.id} to={routePaths.leagueMatchups(leagueId)+"?"+new URLSearchParams({season:seasonId,week:w.id,matchup:g.id})}>
          {["home","away"].map(side=><span key={side}>
            <small>#{g[side]}</small><span>{name(g[side])}</span>
            <b>{g[side+"Score"]===null ? "—" : fantasyPoints(g[side+"Score"])}</b>
          </span>)}
          {g.homeGoals!=null && <small>Goals · {g.homeGoals} – {g.awayGoals}</small>}
        </Link>)}
      </section>)}
    </div>
    {p.finalTotal && <strong>Final total · {fantasyPoints(p.finalTotal.home)} – {fantasyPoints(p.finalTotal.away)}</strong>}
    <p>Monday locks at 4 PM Vancouver time. The two final weeks count together. Ties go to more goals, then the higher original seed. April 5–10 is excluded.</p>
    {!p.configured && !goon && <p>Week 22 stays on the regular schedule until a commissioner confirms the change.</p>}
    {commissioner && p.canConfigure && <ConfigurePlayoffs {...{leagueId,seasonId,httpClient,playoffs:p}} />}
  </section>;
}
