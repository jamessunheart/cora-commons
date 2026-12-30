import { sql } from "@/lib/db";
import { cleanAvatarName, isContributionId, isRegionId } from "@/lib/game";
import { assertGuestRate, clientIp, guestCookie, hashIp, resolvePlayer, setJoinsPaused, setLegendHidden } from "@/lib/guest";
import { cleanGoal, cleanVisionTitle, isPillarId } from "@/lib/simulation";
import {
  advancePlayer,
  agreeCharter,
  checkMentee,
  confirmFinalStep,
  confirmWithMentor,
  createAvatar,
  levelUp,
  loadWorld,
  markIntroSeen,
  offerMentor,
  pairMentor,
  createCharacter,
  nameLegend,
  leaveFeedback,
  proposeVision,
  revertDroneAction,
  setOperator,
  setOperatorMode,
  spawnDrone,
  submitGoal,
  supportVision,
  acceptMission,
  adoptGhost,
  addDecisionRecord,
  askLegend,
  createSpreadInvite,
  deleteMember,
  leaveWorld,
  letLegendDecide,
  overrideLegendDecision,
  redeemSpread,
  respondPrincipleInvite,
  revertHeartbeat,
  revertLegendDecision,
  revokeCovenant,
  runHeartbeatBy,
  saveCovenant,
  setConsent,
  setDecisionScope,
  setHeartbeatPaused,
  takeOverNode,
  updateAvatar,
} from "@/lib/world";
import { acceptAdoption, endAdoption } from "@/lib/adoption";
import { issueAiToken, revokeAiToken } from "@/lib/aiPlayers";
import {
  joinGuild,
  linkMechanicTest,
  mergeMechanic,
  proposeMechanic,
  reviewMechanic,
  setMechanicFlag,
  startMechanicPlaytest,
  submitMechanicReview,
  supportMechanic,
} from "@/lib/builders";
import { cleanMechanicLink, cleanMechanicSummary, cleanMechanicTitle } from "@/lib/builderRules";
import { applyFounderAction } from "@/lib/founderPlay";
import { cleanLegendName, cleanShortText } from "@/lib/simulation";
import { assertStateRate, revertWorldControl } from "@/lib/worldControls";
import { acceptSustainableBuild, holdParcelShares, placeUnsustainableBuild } from "@/lib/parcels";
import { adoptFounder, generateBuilderInvite, lightFirstPoint, skipFirstPath } from "@/lib/firstPath";
import { acceptHost, joinHost, placeSharedBuild, proposeHost } from "@/lib/hosts";
import { deleteJoyMoment, joinJoyMoment, shareJoyMoment } from "@/lib/joy";
import { revokeWorldOwner, transferWorldOwner } from "@/lib/ownerClaim";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers(NO_STORE);
  if (cookie) headers.append("set-cookie", cookie);
  return Response.json(data, { status, headers });
}

async function viewer(request: Request, createGuest: boolean): Promise<{ owner: string; kind: string; cookie?: string } | Response> {
  try {
    const session = await resolvePlayer(request, createGuest);
    if (!session.owner) return json({ error: "unauthorized" }, 401);
    return { owner: session.owner, kind: session.kind, cookie: session.clearCookie ? guestCookie("", true) : session.cookie };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "joins_paused") return json({ error: "New joins are paused." }, 403);
    if (message === "guest_ip") return json({ error: "Too many new guests from this place just now. Try again later." }, 429);
    return json({ error: "Could not start guest play." }, 500);
  }
}

export async function GET(request: Request) {
  const caller = await viewer(request, false);
  if (caller instanceof Response) return caller;
  try {
    return json(await loadWorld(caller.owner, true), 200, caller.cookie);
  } catch {
    return json({ error: "Could not load your saved world." }, 500);
  }
}

export async function POST(request: Request) {
  const caller = await viewer(request, true);
  if (caller instanceof Response) return caller;
  const owner = caller.owner;
  try {
    if (caller.kind === "guest") await assertGuestRate(owner, await hashIp(clientIp(request)));
    else await assertStateRate(owner);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "state_rate") return json({ error: "Too many changes just now. Wait a minute and try again." }, 429);
    return json({ error: "Could not save your world." }, 500);
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 40000) {
    return json({ error: "That request is too large." }, 413);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Send a small JSON action." }, 400);
  }

  const action = typeof body.action === "string" ? body.action : "";

  try {
    if (action === "intro") {
      await markIntroSeen(owner);
    } else if (action === "agree") {
      await agreeCharter(owner);
    } else if (action === "adopt") {
      const ghostId = typeof body.ghostId === "string" ? body.ghostId : "";
      if (!ghostId) return json({ error: "Choose a Ghost, Legend, or AI character to adopt." }, 400);
      await adoptGhost(owner, ghostId);
    } else if (action === "adoption-accept") {
      const adoptionId = typeof body.adoptionId === "string" ? body.adoptionId : "";
      const scope = typeof body.scope === "string" ? body.scope : "";
      if (!adoptionId || !scope) return json({ error: "Accept the offer and set the scope." }, 400);
      await acceptAdoption(owner, adoptionId, scope);
    } else if (action === "adoption-end" || action === "adoption-override") {
      const adoptionId = typeof body.adoptionId === "string" ? body.adoptionId : "";
      if (!adoptionId) return json({ error: "Choose an adoption to end." }, 400);
      await endAdoption(owner, adoptionId, action === "adoption-override");
    } else if (action === "ai-token-issue") {
      const agentName = typeof body.agentName === "string" ? body.agentName : "";
      const issued = await issueAiToken(owner, agentName);
      const snapshot = await loadWorld(owner, false);
      return json({ ...snapshot, issuedToken: issued.token });
    } else if (action === "ai-token-revoke") {
      const tokenId = typeof body.tokenId === "string" ? body.tokenId : "";
      if (!tokenId) return json({ error: "Choose a token to revoke." }, 400);
      await revokeAiToken(owner, tokenId);
    } else if (action === "name-legend") {
      const legendName = typeof body.legendName === "string" ? cleanLegendName(body.legendName) : null;
      if (!legendName) return json({ error: "Name your Legend, as in The Legend of River." }, 400);
      await nameLegend(owner, legendName);
    } else if (action === "character") {
      const name = typeof body.characterName === "string" ? cleanAvatarName(body.characterName) : null;
      const role = typeof body.characterRole === "string" ? cleanShortText(body.characterRole, 2, 40) : null;
      if (!name || !role) return json({ error: "Give your ONE AI Character a name and a role." }, 400);
      await createCharacter(owner, name, role);
    } else if (action === "create") {
      const name = typeof body.avatarName === "string" ? cleanAvatarName(body.avatarName) : null;
      const regionId = typeof body.regionId === "string" ? body.regionId : "";
      const contribution = typeof body.contribution === "string" ? body.contribution : "";
      if (!name || !isRegionId(regionId) || !isContributionId(contribution)) {
        return json({ error: "Choose an avatar name, a home region, and a contribution." }, 400);
      }
      await createAvatar(owner, name, regionId, contribution);
    } else if (action === "update") {
      const patch: { regionId?: string; contribution?: string; playForMe?: boolean } = {};
      if (typeof body.regionId === "string") {
        if (!isRegionId(body.regionId)) return json({ error: "Choose a home region from the list." }, 400);
        patch.regionId = body.regionId;
      }
      if (typeof body.contribution === "string") {
        if (!isContributionId(body.contribution)) {
          return json({ error: "Choose a contribution from the list." }, 400);
        }
        patch.contribution = body.contribution;
      }
      if (typeof body.playForMe === "boolean") patch.playForMe = body.playForMe;
      await updateAvatar(owner, patch);
    } else if (action === "tick") {
      await advancePlayer(owner, false);
    } else if (action === "goal") {
      const goal = typeof body.goal === "string" ? cleanGoal(body.goal) : null;
      if (!goal) return json({ error: "Say the goal in a short sentence." }, 400);
      await submitGoal(owner, goal);
    } else if (action === "mentor") {
      const mentorId = typeof body.mentorId === "string" ? body.mentorId : "";
      if (!mentorId || mentorId.length > 80) return json({ error: "Choose a mentor from the list." }, 400);
      await pairMentor(owner, mentorId);
    } else if (action === "mentor-check") {
      await confirmWithMentor(owner);
    } else if (action === "steward-confirm") {
      const memberId = typeof body.memberId === "string" ? body.memberId : "";
      if (!memberId) return json({ error: "Choose a member whose final step to confirm." }, 400);
      await confirmFinalStep(owner, memberId);
    } else if (action === "mentee-check") {
      const menteeId = typeof body.menteeId === "string" ? body.menteeId : "";
      const milestoneId = typeof body.milestoneId === "string" ? body.milestoneId : "";
      if (!menteeId || !milestoneId) return json({ error: "Choose a mentee and a milestone." }, 400);
      await checkMentee(owner, menteeId, milestoneId);
    } else if (action === "offer-mentor") {
      if (typeof body.offers !== "boolean") return json({ error: "Say whether you will mentor." }, 400);
      await offerMentor(owner, body.offers);
    } else if (action === "level-up") {
      await levelUp(owner);
    } else if (action === "operator") {
      if (typeof body.operatorOn !== "boolean") return json({ error: "Choose whether an operator runs the avatar." }, 400);
      await setOperator(owner, body.operatorOn);
    } else if (action === "operator-mode") {
      const mode = typeof body.mode === "string" ? body.mode : "";
      await setOperatorMode(owner, mode);
    } else if (action === "feedback") {
      const score = typeof body.score === "number" ? body.score : Number(body.score);
      if (!Number.isFinite(score)) return json({ error: "Leave feedback as a number from 0 to 100." }, 400);
      await leaveFeedback(owner, score);
    } else if (action === "spawn-drone") {
      const parentId = typeof body.parentId === "string" ? body.parentId : "";
      const task = typeof body.task === "string" ? cleanShortText(body.task, 3, 80) : null;
      if (!parentId || !task) return json({ error: "Choose a node and a short task." }, 400);
      await spawnDrone(owner, parentId, task);
    } else if (action === "revert-drone") {
      const actionId = typeof body.actionId === "number" ? body.actionId : Number(body.actionId);
      if (!Number.isInteger(actionId)) return json({ error: "Choose an action to revert." }, 400);
      await revertDroneAction(owner, actionId);
    } else if (action === "takeover") {
      const nodeId = typeof body.nodeId === "string" ? body.nodeId : "";
      if (!nodeId) return json({ error: "Choose a node for a human to take over." }, 400);
      await takeOverNode(owner, nodeId);
    } else if (action === "vision") {
      const title = typeof body.title === "string" ? cleanVisionTitle(body.title) : null;
      const regionId = typeof body.regionId === "string" ? body.regionId : "";
      const pillar = typeof body.pillar === "string" ? body.pillar : "";
      if (!title || !isRegionId(regionId) || !isPillarId(pillar)) {
        return json({ error: "Give the vision a short title, a region, and a pillar." }, 400);
      }
      await proposeVision(owner, title, regionId, pillar);
    } else if (action === "consent") {
      await setConsent(owner, {
        mentorGuide: body.mentorGuide === true,
        operatorAct: body.operatorAct === true,
        droneObserve: body.droneObserve === true,
        autonomous: body.autonomous === true,
        missions: body.missions === true,
      });
    } else if (action === "mission") {
      const missionId = typeof body.missionId === "string" ? body.missionId : "";
      if (!missionId) return json({ error: "Choose a mission invitation." }, 400);
      await acceptMission(owner, missionId);
    } else if (action === "principle-invite") {
      const inviteId = typeof body.inviteId === "string" ? body.inviteId : "";
      const response = body.response === "decline" || body.response === "complete" || body.response === "accept" ? body.response : "";
      if (!inviteId || !response) return json({ error: "Accept, decline, or complete the invitation." }, 400);
      const world = await loadWorld(owner, false);
      await respondPrincipleInvite(owner, inviteId, response, world.avatar?.name ?? null);
    } else if (action === "spread-create") {
      const legendId = typeof body.legendId === "string" ? body.legendId : "";
      const world = await loadWorld(owner, false);
      if (!legendId || !world.avatar) return json({ error: "Place your avatar before creating a Legend's Invitation." }, 400);
      await createSpreadInvite(owner, legendId, world.avatar.name, world.avatar.regionId);
    } else if (action === "spark-engage") {
      const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
      const world = await loadWorld(owner, false);
      if (!code || !world.avatar) return json({ error: "Join with an avatar before an invitation can land." }, 400);
      const { noteSparkEngage } = await import("@/lib/founderPlay");
      await noteSparkEngage(owner, code, world.avatar.name);
    } else if (action === "spread-redeem") {
      const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
      const world = await loadWorld(owner, false);
      if (!code || !world.avatar) return json({ error: "Join with an avatar before an invitation can land." }, 400);
      await redeemSpread(owner, code, world.avatar.name, world.avatar.regionId);
    } else if (action === "covenant-save") {
      const authorName = typeof body.authorName === "string" ? cleanShortText(body.authorName, 2, 40) : null;
      const mission = typeof body.mission === "string" ? cleanShortText(body.mission, 8, 180) : null;
      const voice = typeof body.voice === "string" ? cleanShortText(body.voice, 3, 180) : null;
      const boundaries = typeof body.boundaries === "string" ? cleanShortText(body.boundaries, 3, 180) : null;
      const stewards = typeof body.stewards === "string" ? cleanShortText(body.stewards, 3, 180) : null;
      const principles = Array.isArray(body.principles)
        ? body.principles.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
        : [];
      if (!authorName || !mission || !voice || !boundaries || !stewards || body.consent !== true) {
        return json({ error: "Write the covenant and give your own explicit consent." }, 400);
      }
      await saveCovenant(owner, { authorName, principles, mission, voice, boundaries, stewards, consent: true });
    } else if (action === "covenant-revoke") {
      await revokeCovenant(owner);
    } else if (action === "decision-record") {
      const situation = typeof body.situation === "string" ? cleanShortText(body.situation, 4, 180) : null;
      const decision = typeof body.decision === "string" ? cleanShortText(body.decision, 4, 180) : null;
      const reasoning = typeof body.reasoning === "string" ? cleanShortText(body.reasoning, 4, 180) : null;
      if (!situation || !decision || !reasoning) return json({ error: "Record the situation, the decision, and the reasoning." }, 400);
      await addDecisionRecord(owner, { situation, decision, reasoning });
    } else if (action === "legend-ask") {
      const covenantId = typeof body.covenantId === "string" ? body.covenantId : "";
      const situation = typeof body.situation === "string" ? cleanShortText(body.situation, 4, 180) : null;
      if (!covenantId || !situation) return json({ error: "Pose a short situation for the Legend." }, 400);
      await askLegend(owner, covenantId, situation);
    } else if (action === "legend-scope") {
      const covenantId = typeof body.covenantId === "string" ? body.covenantId : "";
      const scope = typeof body.scope === "string" ? cleanShortText(body.scope, 3, 120) : null;
      const projectName = typeof body.projectName === "string" ? cleanShortText(body.projectName, 2, 80) : null;
      if (!covenantId || !scope || typeof body.optedIn !== "boolean") {
        return json({ error: "Set the scope and whether the Legend may decide." }, 400);
      }
      await setDecisionScope(owner, covenantId, scope, projectName, body.optedIn);
    } else if (action === "legend-decide") {
      const covenantId = typeof body.covenantId === "string" ? body.covenantId : "";
      const question = typeof body.question === "string" ? cleanShortText(body.question, 4, 180) : null;
      if (!covenantId || !question) return json({ error: "Ask for a decision inside the scope you set." }, 400);
      await letLegendDecide(owner, covenantId, question);
    } else if (action === "legend-revert") {
      const decisionId = typeof body.decisionId === "number" ? body.decisionId : Number(body.decisionId);
      if (!Number.isInteger(decisionId)) return json({ error: "Choose a decision to revert." }, 400);
      await revertLegendDecision(owner, decisionId);
    } else if (action === "legend-override") {
      const decisionId = typeof body.decisionId === "number" ? body.decisionId : Number(body.decisionId);
      if (!Number.isInteger(decisionId)) return json({ error: "Choose a decision to override." }, 400);
      await overrideLegendDecision(owner, decisionId);
    } else if (action === "heartbeat-pause") {
      if (typeof body.paused !== "boolean") return json({ error: "Say whether the heartbeat is paused." }, 400);
      await setHeartbeatPaused(owner, caller.kind, body.paused);
    } else if (action === "heartbeat-run") {
      await runHeartbeatBy(owner, caller.kind);
    } else if (action === "heartbeat-revert") {
      const logId = typeof body.logId === "number" ? body.logId : Number(body.logId);
      if (!Number.isInteger(logId)) return json({ error: "Choose a heartbeat event to revert." }, 400);
      await revertHeartbeat(owner, caller.kind, logId);
    } else if (action === "pause-joins") {
      if (typeof body.paused !== "boolean") return json({ error: "Say whether new joins are paused." }, 400);
      await setJoinsPaused(owner, caller.kind, body.paused);
    } else if (action === "hide-legend" || action === "show-legend") {
      const memberId = typeof body.memberId === "string" ? body.memberId : "";
      if (!memberId) return json({ error: "Choose a Legend to moderate." }, 400);
      await setLegendHidden(owner, caller.kind, memberId, action === "hide-legend");
    } else if (action === "owner-transfer") {
      const memberId = typeof body.memberId === "string" ? body.memberId : "";
      if (!memberId) return json({ error: "Choose a Legend to receive the owner role." }, 400);
      await transferWorldOwner(owner, memberId);
    } else if (action === "owner-revoke") {
      await revokeWorldOwner(owner);
    } else if (action === "control-revert") {
      const logId = typeof body.logId === "number" ? body.logId : Number(body.logId);
      if (!Number.isInteger(logId)) return json({ error: "Choose a control change to revert." }, 400);
      await revertWorldControl(owner, caller.kind, logId);
    } else if (action === "leave" || action === "delete") {
      if (action === "leave") return json(await leaveWorld(owner), 200, guestCookie("", true));
      await deleteMember(owner);
      return json(await loadWorld(owner, false), 200, guestCookie("", true));
    } else if (action === "support") {
      const visionId = typeof body.visionId === "string" ? body.visionId : "";
      if (!visionId || visionId.length > 40) return json({ error: "Choose a vision." }, 400);
      await supportVision(owner, visionId);
    } else if (action === "guild-join") {
      const role = typeof body.role === "string" ? body.role : "";
      await joinGuild(owner, role);
    } else if (action === "mechanic-propose") {
      const title = typeof body.title === "string" ? cleanMechanicTitle(body.title) : null;
      const summary = typeof body.summary === "string" ? cleanMechanicSummary(body.summary) : null;
      const flag = typeof body.flag === "string" && body.flag ? body.flag : null;
      if (!title || !summary) return json({ error: "Give the mechanic a short title and a short summary." }, 400);
      await proposeMechanic(owner, title, summary, flag);
    } else if (action === "mechanic-support") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      if (!proposalId) return json({ error: "Choose a mechanic to support." }, 400);
      await supportMechanic(owner, proposalId);
    } else if (action === "mechanic-test") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      const link = typeof body.link === "string" ? cleanMechanicLink(body.link) : null;
      if (!proposalId || !link) return json({ error: "Link a cora-commons branch or pull request." }, 400);
      await linkMechanicTest(owner, proposalId, link);
    } else if (action === "mechanic-playtest") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      if (!proposalId) return json({ error: "Choose a mechanic to playtest." }, 400);
      await startMechanicPlaytest(owner, proposalId);
    } else if (action === "mechanic-flag") {
      const flag = typeof body.flag === "string" ? body.flag : "";
      if (!flag || typeof body.enabled !== "boolean") return json({ error: "Choose a feature flag to toggle." }, 400);
      await setMechanicFlag(owner, caller.kind, flag, body.enabled);
    } else if (action === "mechanic-submit") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      if (!proposalId) return json({ error: "Choose a mechanic to send for review." }, 400);
      await submitMechanicReview(owner, proposalId);
    } else if (action === "mechanic-review") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      const note = typeof body.note === "string" ? cleanShortText(body.note, 3, 180) : null;
      if (!proposalId || typeof body.approve !== "boolean") return json({ error: "Approve or decline the mechanic." }, 400);
      await reviewMechanic(owner, proposalId, body.approve, note);
    } else if (action === "mechanic-merge") {
      const proposalId = typeof body.proposalId === "string" ? body.proposalId : "";
      if (!proposalId) return json({ error: "Choose an approved mechanic to merge." }, 400);
      await mergeMechanic(owner, proposalId);
    } else if (action === "parcel-hold") {
      const parcelId = typeof body.parcelId === "string" ? body.parcelId : "";
      const shares = typeof body.shares === "number" ? body.shares : Number(body.shares);
      if (!parcelId || !Number.isInteger(shares)) return json({ error: "Choose a parcel and a whole number of shares." }, 400);
      await holdParcelShares(owner, parcelId, shares);
    } else if (action === "parcel-accept-build") {
      const parcelId = typeof body.parcelId === "string" ? body.parcelId : "";
      if (!parcelId) return json({ error: "Choose a parcel." }, 400);
      await acceptSustainableBuild(owner, parcelId);
    } else if (action === "parcel-unsustainable-build") {
      const parcelId = typeof body.parcelId === "string" ? body.parcelId : "";
      if (!parcelId) return json({ error: "Choose a parcel." }, 400);
      await placeUnsustainableBuild(owner, parcelId);
    } else if (action === "first-path-skip") {
      await skipFirstPath(owner);
    } else if (action === "founder-adopt") {
      const founderId = typeof body.founderId === "string" ? body.founderId : "";
      const mode = typeof body.mode === "string" ? body.mode : "";
      if (!founderId || !mode) return json({ error: "Choose an AI founder to adopt, or to be adopted by." }, 400);
      await adoptFounder(owner, founderId, mode);
    } else if (action === "first-path-light") {
      const hostCode = typeof body.hostCode === "string" ? body.hostCode : "";
      await lightFirstPoint(owner, hostCode, body.guide !== false);
    } else if (action === "host-join") {
      const hostCode = typeof body.hostCode === "string" ? body.hostCode : "";
      if (!hostCode) return json({ error: "Open a host join code." }, 400);
      await joinHost(owner, hostCode);
    } else if (action === "public-display") {
      if (typeof body.optedIn !== "boolean") return json({ error: "Say whether your name may show to visitors." }, 400);
      await sql(`update player_state set public_display = $2, updated_at = now() where owner_key = $1`, [owner, body.optedIn]);
    } else if (action === "host-name") {
      if (typeof body.optedIn !== "boolean") return json({ error: "Say whether your name may show at a host." }, 400);
      const { setHostNamePublic } = await import("@/lib/hosts");
      await setHostNamePublic(owner, body.optedIn);
    } else if (action === "host-propose") {
      const name = typeof body.name === "string" ? body.name : "";
      const kind = typeof body.kind === "string" ? body.kind : "";
      const regionId = typeof body.regionId === "string" ? body.regionId : "";
      if (!name || !kind || !regionId) return json({ error: "Propose a host with a name, a kind, and a region." }, 400);
      await proposeHost(owner, name, kind, regionId);
    } else if (action === "host-accept") {
      const hostId = typeof body.hostId === "string" ? body.hostId : "";
      if (!hostId) return json({ error: "Choose a proposed host." }, 400);
      await acceptHost(owner, hostId);
    } else if (action === "host-build") {
      const hostId = typeof body.hostId === "string" ? body.hostId : "";
      if (!hostId) return json({ error: "Choose a host." }, 400);
      await placeSharedBuild(owner, hostId);
    } else if (action === "joy-share") {
      const kind = typeof body.kind === "string" ? body.kind : "";
      const note = typeof body.note === "string" ? body.note : "";
      const photo = typeof body.photo === "string" ? body.photo : "";
      const hostId = typeof body.hostId === "string" ? body.hostId : "";
      await shareJoyMoment(owner, { kind, note, photo, hostId });
    } else if (action === "joy-join") {
      const momentId = typeof body.momentId === "string" ? body.momentId : "";
      if (!momentId) return json({ error: "Choose a joy moment to join." }, 400);
      await joinJoyMoment(owner, momentId);
    } else if (action === "joy-delete") {
      const momentId = typeof body.momentId === "string" ? body.momentId : "";
      if (!momentId) return json({ error: "Choose a joy moment to delete." }, 400);
      await deleteJoyMoment(owner, momentId);
    } else if (action === "builder-invite") {
      if (caller.kind === "guest") return json({ error: "Sign in with Grok Bot to invite a builder." }, 403, caller.cookie);
      await generateBuilderInvite(owner, true);
    } else if (action.startsWith("lanes-") || action.startsWith("handoff-") || action.startsWith("map-") || action.startsWith("song-") || action.startsWith("dormancy-") || action.startsWith("breath-") || action.startsWith("recovery-") || action.startsWith("open-") || action.startsWith("crossing-") || action.startsWith("spark-")) {
      await applyFounderAction(owner, action, body);
    } else {
      return json({ error: "Unknown action." }, 400);
    }

    return json(await loadWorld(owner, false), 200, caller.cookie);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "avatar_exists") return json({ error: "Your avatar is already here." }, 409);
    if (message === "no_avatar") return json({ error: "Create your avatar first." }, 400);
    if (message === "need_agreement") return json({ error: "Agree to the charter first." }, 400);
    if (message === "need_character") return json({ error: "Create your ONE AI Character first." }, 400);
    if (message === "need_legend") return json({ error: "Name your Legend first." }, 400);
    if (message === "need_member") return json({ error: "Join as a member before inviting a builder." }, 400);
    if (message === "character_exists") return json({ error: "Your ONE AI Character is already here." }, 409);
    if (message === "trust_low") return json({ error: "That mode needs a higher trust score." }, 400);
    if (message === "drone_blocked") return json({ error: "This node cannot spawn that drone." }, 400);
    if (message === "no_consent") return json({ error: "This stays an invitation until you allow it." }, 400);
    if (message === "need_consent") return json({ error: "A Legacy Covenant needs your own explicit consent and at least three principles." }, 400);
    if (message === "invalid_choice") return json({ error: "That choice is not available." }, 400);
    if (message === "need_steward") return json({ error: "Steward review and merge open at Steward." }, 400);
    if (message === "need_final_confirm") return json({ error: "Only the app owner or an existing Steward can confirm the final step." }, 403);
    if (message === "own_mechanic") return json({ error: "A proposer cannot review or merge their own mechanic." }, 403);
    if (message === "token_cap") return json({ error: "This member already holds the maximum number of AI tokens." }, 400);
    if (message === "need_gathering") return json({ error: "Meet 2 players at this host to unlock the shared build." }, 400);
    if (message === "need_world_control") return json({ error: "Only the app owner and Stewards can change the heartbeat and game flags." }, 403);
    if (message === "need_world_owner") return json({ error: "Only the app owner can transfer or revoke the owner role." }, 403);
    if (message === "control_minute") return json({ error: "Wait a minute before changing that again." }, 429);
    if (message === "control_day") return json({ error: "That daily limit for heartbeat and flag changes is reached." }, 429);
    if (message === "state_rate") return json({ error: "Too many changes just now. Wait a minute and try again." }, 429);
    if (message === "need_guild") return json({ error: "Join the Builders' Guild before proposing a mechanic." }, 400);
    if (message === "flag_off") return json({ error: "Turn that mechanic's feature flag on to playtest it." }, 400);
    if (message === "need_builder") return json({ error: "That tool opens at Builder." }, 400);
    if (message === "need_mentor") return json({ error: "Offer to mentor before checking a mentee." }, 400);
    if (message === "path_open") return json({ error: "Finish this level's milestones with your mentor first." }, 400);
    if (message === "path_complete") return json({ error: "You are already at the highest level." }, 400);
    if (message === "too_many") return json({ error: "You already have several visions on the board." }, 400);
    if (message === "not_enough_points") return json({ error: "That share needs more illustrative points." }, 400);
    if (message === "joins_paused") return json({ error: "New joins are paused." }, 403);
    if (message === "guest_ip") return json({ error: "Too many new guests from this place just now. Try again later." }, 429);
    return json({ error: "Could not save your world." }, 500);
  }
}
