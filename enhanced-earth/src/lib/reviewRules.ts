export const AI_TOKEN_CAP = 3;

export function mayConfirmFinalStep(input: {
  actorIsOwner: boolean;
  actorLevel: string | null;
  actorKey: string;
  memberKey: string;
}): boolean {
  if (input.actorKey === input.memberKey) return false;
  return input.actorIsOwner || input.actorLevel === "steward";
}

export function selfConfirmAllowed(levelId: string, milestoneId: string): boolean {
  return levelId === "explorer" && milestoneId === "mentor-meet";
}

export function mayReviewOwnMechanic(proposer: string, reviewer: string): boolean {
  return proposer !== reviewer;
}

export function hostJoinCodeVisible(input: { signedIn: boolean; hostSteward: boolean }): boolean {
  return input.signedIn && input.hostSteward;
}

export function hostMemberNameVisible(input: {
  signedOut: boolean;
  optedIn: boolean;
  mine: boolean;
}): boolean {
  if (input.signedOut) return false;
  return input.mine || input.optedIn;
}

export function tokenIssueAllowed(activeCount: number): boolean {
  return activeCount < AI_TOKEN_CAP;
}
