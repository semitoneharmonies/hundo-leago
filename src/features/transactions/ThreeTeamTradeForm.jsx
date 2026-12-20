import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { routePaths } from "../../app/routePaths.js";
import { createIdempotencyKey } from "../../shared/api/idempotency.js";
import { teamWorkspaceQuery } from "../rosters/teamWorkspaceQueries.js";
import { buildThreeTeamProposal } from "./threeTeamProposal.js";
import { counterTrade, createTrade, editTrade, draftTradePreviewQuery, transactionKeys } from "./transactionQueries.js";
import { isTradeVersionConflict } from "./senderTradeEdit.js";

import { TradeRosters } from "./TradeFloor.jsx";
import { TradeToolbar } from "./TradeToolbar.jsx";
import { TradeNoteField } from "./TradeNote.jsx";
import { tradeNoteFields } from "./tradeNote.js";
import composerStyles from "./TradeToolbar.module.css";
import { useTradeStandings } from "./useTradeStandings.js";
import { captureDraftAssetNames, useTradeDraftLibrary } from "./useTradeDraftLibrary.js";
import { assertDeadCapBudget } from "./tradeDeadCap.js";
import styles from "./TradeInsights.module.css";

const emptyAsset = () => ({ type: "player", reference: "", destinationTeamId: "" });

export function ThreeTeamTradeForm({ context, leagueId, initialProposal, initialDraftId, counterTradeId, editing, AssetEditor, assetChoices, ImpactPreview, ReviewScreen, onReviewChange, onLoadDraft, toolbarTarget, formatControl }) {
  const formId = useId();
  const Editor = AssetEditor, Preview = ImpactPreview, Review = ReviewScreen;
  const navigate = useNavigate(), queryClient = useQueryClient(), submission = useRef(null), sending = useRef(false);
  const [reviewBody, setReviewBody] = useState(null);
  const standings = useTradeStandings(context, leagueId);
  const draftStorage = useTradeDraftLibrary({ context, leagueId, format: "three", counterTradeId, editTradeId: editing?.tradeId, initialDraftId });
  const [draftLoadError, setDraftLoadError] = useState(null);
  const [note, setNote] = useState(initialProposal?.note ?? "");
  const [sides, setSides] = useState(() => initialProposal?.participants || [
    { teamId: context.managerControlledTeams[0]?.id || "", assets: [emptyAsset()] },
    { teamId: "", assets: [emptyAsset()] }, { teamId: "", assets: [emptyAsset()] },
  ]);
  const [error, setError] = useState(null);
  const workspaces = useQueries({ queries: sides.map(side => ({
    ...teamWorkspaceQuery(context.session.httpClient, leagueId, side.teamId || "invalid"),
    enabled: Boolean(side.teamId && context.league && context.session.status === "authenticated"),
  })) });
  let draft = null;
  try { draft = buildThreeTeamProposal(sides[0].teamId, sides); } catch { /* Incomplete draft: wait for valid selections. */ }
  const fingerprint = draft ? JSON.stringify(draft) : null;
  const [settledDraft, setSettledDraft] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettledDraft(fingerprint), 250);
    return () => clearTimeout(timer);
  }, [fingerprint]);
  const preview = useQuery({
    ...draftTradePreviewQuery(context.session.httpClient, leagueId, context.session.user?.id, draft),
    enabled: Boolean(!reviewBody && fingerprint && fingerprint === settledDraft && context.league && context.session.status === "authenticated"),
  });
  const mutation = useMutation({ mutationFn: ({ body, idempotencyKey }) => editing
    ? editTrade(context.session.httpClient, leagueId, editing.tradeId, body, { version: editing.version, idempotencyKey })
    : counterTradeId
    ? counterTrade(context.session.httpClient, leagueId, counterTradeId, body, idempotencyKey)
    : createTrade(context.session.httpClient, leagueId, body, idempotencyKey),
  onSuccess: result => {
    const cleared = draftStorage.clear();
    void queryClient.invalidateQueries({ queryKey: transactionKeys.trades(leagueId) });
    if (counterTradeId) void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, counterTradeId) });
    if (editing) void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, editing.tradeId) });
    void queryClient.invalidateQueries({ queryKey: ["league", leagueId, "activity"] });
    navigate(routePaths.trade(leagueId, result.proposal.id), { state: cleared ? null : { tradeDraftNotice: `${editing ? "Changes saved" : "Trade sent"}. This browser could not remove the saved draft.` } });
  }, onError: () => {
    sending.current = false;
    if (editing) void queryClient.invalidateQueries({ queryKey: transactionKeys.trade(leagueId, editing.tradeId), exact: true });
  } });
  function updateSide(index, change) { setSides(current => current.map((side, i) => i === index ? { ...side, ...change } : side)); }
  function changeTeam(index, teamId) {
    setSides(current => current.map((side, i) => i === index ? { teamId, assets: [emptyAsset()] }
      : { ...side, assets: side.assets.map(asset => asset.destinationTeamId === current[index].teamId ? { ...asset, destinationTeamId: "" } : asset) }));
  }
  function submit(event) {
    event.preventDefault();
    if (mutation.isPending) return;
    try {
      sides.forEach((side, index) => {
        assertDeadCapBudget(side.assets, workspaces[index].data);
        if (side.assets.some(asset => asset.type !== "dead_cap" && !assetChoices(asset, workspaces[index].data).some(choice => choice.id === asset.reference))) throw new Error("An offered item is no longer available. Choose a replacement or remove it before sending.");
      });
      setError(null);
      setReviewBody({ ...buildThreeTeamProposal(sides[0].teamId, sides), ...tradeNoteFields(note, editing) });
      onReviewChange(true);
    } catch (caught) { setError(caught); }
  }
  function send() {
    if (sending.current || mutation.isPending || !reviewBody || (editing && (!editing.canSave || isTradeVersionConflict(mutation.error)))) return;
    const fingerprint = JSON.stringify(reviewBody);
    if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, idempotencyKey: createIdempotencyKey(editing ? "trade-edit" : "three-team", globalThis.crypto, "-") };
    sending.current = true;
    mutation.mutate({ body: reviewBody, idempotencyKey: submission.current.idempotencyKey });
  }
  if (!context.managerControlledTeams.length) return <p>You do not currently control a team that can propose a trade.</p>;
  const selectedTeams = sides.map((side, i) => workspaces[i].data?.team || context.teams.data?.find(team => team.id === side.teamId)).filter(Boolean);
  const floorSides = sides.map((side, i) => ({ ...side, team: selectedTeams.find(team => team.id === side.teamId), workspace: workspaces[i].data, pending: Boolean(side.teamId) && workspaces[i].isPending, error: workspaces[i].error, setAssets: assets => updateSide(i, { assets }), destinations: selectedTeams.filter(team => team.id !== side.teamId) }));
  function saveDraft() { setDraftLoadError(null); draftStorage.save({ participants: sides, ...(note ? { note } : {}) }, captureDraftAssetNames(floorSides)); }
  async function restoreDraft(entry) {
    setDraftLoadError(null);
    const checked = await draftStorage.verify(entry);
    if (checked.status !== "available") {
      setDraftLoadError(new Error(checked.status === "unavailable" ? checked.reasons.join(" ")
        : "Current asset availability could not be checked. Your saved draft is unchanged; try loading it again when rosters are available."));
      return;
    }
    if (entry.format !== "three") { onLoadDraft?.(entry); return; }
    const saved = entry.draft.participants;
    if (!context.managerControlledTeams.some(team => team.id === saved[0].teamId) || saved.some(side => side.teamId && !context.teams.data.some(team => team.id === side.teamId)) || ((counterTradeId || editing) && saved.some((side, i) => side.teamId !== sides[i].teamId))) {
      setDraftLoadError(new Error("The saved teams no longer match the available teams for this trade.")); return;
    }
    setSides(saved); setError(null);
    setNote(entry.draft.note ?? "");
    draftStorage.select(entry.id);
    setReviewBody(null); mutation.reset(); onReviewChange(false);
  }
  const draftControls = { drafts: draftStorage.drafts, onRestore: restoreDraft, checkingDraft: draftStorage.checkingId,
    onRemove: id => { setDraftLoadError(null); return draftStorage.clear(id); },
    draftMessage: draftStorage.message, draftError: draftStorage.error || draftLoadError };
  const busy = mutation.isPending || workspaces.some(workspace => workspace.isFetching);
  const failure = error || mutation.error || workspaces.find(workspace => workspace.isError)?.error;
  if (reviewBody) return <Review context={context} leagueId={leagueId} body={reviewBody} teams={selectedTeams}
    workspaces={workspaces.map(w => w.data)} workspacesFetching={workspaces.some(w => w.isFetching)} counterTradeId={counterTradeId} editing={editing}
    pending={mutation.isPending} error={failure} onSubmit={send} onSaveDraft={saveDraft} draftControls={draftControls} sides={floorSides} standingsRows={standings.data?.rows} toolbarTarget={toolbarTarget}
    onEdit={() => { setReviewBody(null); mutation.reset(); onReviewChange(false); }} />;
  const previewAction = (atTop = false) => <button type="submit" form={formId} aria-label={atTop ? "Preview trade at top" : undefined} className={`hl-button hl-button--primary ${composerStyles.actionButton}`}
    disabled={busy || !fingerprint || workspaces.some(workspace => workspace.isError)}>Preview trade</button>;
  return <form id={formId} className={composerStyles.form} onSubmit={submit}>
    {counterTradeId && <p>Edit the offer below. Sending closes the original offer and asks both other teams to agree again.</p>}
    <fieldset disabled={mutation.isPending} style={{ border: 0, padding: 0, minWidth: 0 }}>
      <TradeToolbar target={toolbarTarget} formatControl={formatControl} actions={previewAction(true)} onSave={saveDraft} {...draftControls} disabled={mutation.isPending} />
      <div className={`${styles.floorGrid} ${styles.threeFloors}`}>
        {floorSides.map((side, index) => <Editor key={index} {...side} label={side.team ? `${side.team.name} sends` : `Invited team ${index} sends`}
          selectionLabel={index === 0 ? "Proposing team" : `Invited team ${index}`}
          teamOptions={(index === 0 ? context.managerControlledTeams : context.teams.data || []).filter(team => team.id === side.teamId || !sides.some(other => other.teamId === team.id))}
          onTeamChange={id => changeTeam(index, id)} teamSelectionDisabled={Boolean(counterTradeId || editing) || mutation.isPending}
          standingsRows={standings.data?.rows} />)}
      </div>
      {!fingerprint && <p>Choose three teams, an asset from each team, and where each asset goes to see the impact preview.</p>}
      {fingerprint && !preview.data && !preview.isError && <p role="status">Calculating cap and roster impact for all three teams…</p>}
      {fingerprint && preview.data && !preview.isError && <Preview preview={preview.data} teams={selectedTeams} sides={floorSides} />}
      {preview.isFetching && preview.data && <p role="status">Updating impact preview…</p>}
      {preview.isError && <div><p role="alert">Impact preview could not be loaded. {preview.error.message}</p><button type="button" className="hl-button hl-button--quiet" onClick={() => preview.refetch()}>Retry preview</button></div>}
      <TradeRosters sides={floorSides.filter(side => side.team)} standingsRows={standings.data?.rows} teams={context.teams.data} httpClient={context.session.httpClient} />
      <TradeNoteField value={note} onChange={setNote} />
      <div className={composerStyles.actionRow}>{previewAction()}</div>
      {standings.isError && <p role="status">Standings are unavailable. Projected pick numbers will appear when standings load.</p>}
    </fieldset>
    {counterTradeId && <Link className="hl-button hl-button--quiet" to={routePaths.trade(leagueId, counterTradeId)}>Back to original offer</Link>}
    {failure && <p role="alert">{failure.message || "The proposal could not be sent. Try again."}</p>}
  </form>;
}
