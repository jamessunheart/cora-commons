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

export function publicLegendName(input: {
  signedOut: boolean;
  name: string;
  ai: boolean;
  example: boolean;
  guest: boolean;
  mine: boolean;
  optedIn?: boolean;
}): string {
  if (!input.signedOut || input.mine || input.example || input.ai || input.optedIn) return input.name;
  return input.guest ? "A guest" : "A Legend";
}

export function publicMentorName(input: {
  signedOut: boolean;
  name: string;
  kind: "human" | "ai";
  example: boolean;
  mine: boolean;
  optedIn: boolean;
}): string {
  if (!input.signedOut || input.mine || input.example || input.kind === "ai" || input.optedIn) return input.name;
  return "Human mentor";
}

export function viewerIsSignedOut(owner: string | null): boolean {
  return !owner || owner.startsWith("guest:");
}

export function publicTalkAuthor(signedOut: boolean, author: string, optedIn = false, mine = false): string {
  if (!signedOut || optedIn || mine) return author;
  return "A member";
}

export function publicMemberLabel(input: {
  signedOut: boolean;
  name: string;
  example: boolean;
  mine: boolean;
  optedIn: boolean;
  fallback?: string;
}): string {
  if (!input.signedOut || input.mine || input.example || input.optedIn) return input.name;
  return input.fallback ?? "A member";
}
