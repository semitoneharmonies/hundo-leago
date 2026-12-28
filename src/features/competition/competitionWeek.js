const rounds = new Map([
  ["playoff-quarterfinal", "Quarterfinals"],
  ["playoff-semifinal", "Semifinals"],
  ["playoff-final-1", "Final · Week 1"],
  ["playoff-final-2", "Final · Week 2"],
]);
export function competitionWeek(week) {
  return rounds.get(week?.weekKey) ?? "Week " + (week?.sequence ?? "—");
}
