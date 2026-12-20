import { proposalEditorSides } from "./counterProposal.js";

export function canSenderEditTrade(proposal, { userId, managedTeamIds, nowMs = Date.now() }) {
  return Boolean(proposal && proposal.detailsVisible !== false && proposal.storageStatus === "proposed" && proposal.status === "Pending" &&
    proposal.proposingUserId === userId && managedTeamIds.includes(proposal.proposingTeam?.id) &&
    Number.isSafeInteger(proposal.effectiveDeadlineAtMs) && proposal.effectiveDeadlineAtMs > nowMs &&
    (!proposal.participants || proposal.participants.slice(1).every(participant => participant.decision === "pending")));
}

export function senderTradeDraft(proposal) {
  const ids = proposal.participants?.map(participant => participant.teamId) || [proposal.proposingTeam.id, proposal.receivingTeam.id];
  const participants = proposalEditorSides(proposal, ids);
  const common = { proposingTeamId: ids[0], note: proposal.note ?? "" };
  return proposal.participants ? { ...common, participants }
    : { ...common, receivingTeamId: ids[1], proposingAssets: participants[0].assets, receivingAssets: participants[1].assets };
}

export function isTradeVersionConflict(error) {
  return error?.status === 412 || ["TRADE_PRECONDITION_FAILED", "VERSION_CONFLICT", "RESOURCE_VERSION_CONFLICT", "TRADE_VERSION_CONFLICT", "TRADE_PROPOSAL_CHANGED"].includes(error?.code);
}
