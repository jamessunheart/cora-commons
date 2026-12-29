import { requireIdentity } from "../../../../cursor/identity.js";
import { cleanAvatarName, isContributionId, isRegionId } from "@/lib/game";
import { ownerKey } from "@/lib/player";
import { cleanGoal, cleanVisionTitle, isPillarId } from "@/lib/simulation";
import {
  advancePlayer,
  agreeCharter,
  checkMentee,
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
  runHeartbeat,
  saveCovenant,
  setConsent,
  setDecisionScope,
  setHeartbeatPaused,
  takeOverNode,
  updateAvatar,
} from "@/lib/world";
import { cleanLegendName, cleanShortText } from "@/lib/simulation";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: NO_STORE });
}

async function viewerKey(request: Request): Promise<string | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind !== "person" && identity.kind !== "key") {
    return json({ error: "unauthorized" }, 401);
  }
  return ownerKey(identity.stage, identity.sub);
}

export async function GET(request: Request) {
  const owner = await viewerKey(request);
  if (owner instanceof Response) return owner;
  try {
    return json(await loadWorld(owner, true));
  } catch {
    return json({ error: "Could not load your saved world." }, 500);
  }
}

export async function POST(request: Request) {
  const owner = await viewerKey(request);
  if (owner instanceof Response) return owner;

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8000) {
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
      if (!ghostId) return json({ error: "Choose a Ghost or Legend to adopt." }, 400);
      await adoptGhost(owner, ghostId);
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
      await setHeartbeatPaused(body.paused);
    } else if (action === "heartbeat-run") {
      await runHeartbeat();
    } else if (action === "heartbeat-revert") {
      const logId = typeof body.logId === "number" ? body.logId : Number(body.logId);
      if (!Number.isInteger(logId)) return json({ error: "Choose a heartbeat event to revert." }, 400);
      await revertHeartbeat(logId);
    } else if (action === "leave" || action === "delete") {
      if (action === "leave") return json(await leaveWorld(owner));
      await deleteMember(owner);
    } else if (action === "support") {
      const visionId = typeof body.visionId === "string" ? body.visionId : "";
      if (!visionId || visionId.length > 40) return json({ error: "Choose a vision." }, 400);
      await supportVision(owner, visionId);
    } else {
      return json({ error: "Unknown action." }, 400);
    }

    return json(await loadWorld(owner, false));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "avatar_exists") return json({ error: "Your avatar is already here." }, 409);
    if (message === "no_avatar") return json({ error: "Create your avatar first." }, 400);
    if (message === "need_agreement") return json({ error: "Agree to the charter first." }, 400);
    if (message === "need_character") return json({ error: "Create your ONE AI Character first." }, 400);
    if (message === "character_exists") return json({ error: "Your ONE AI Character is already here." }, 409);
    if (message === "trust_low") return json({ error: "That mode needs a higher trust score." }, 400);
    if (message === "drone_blocked") return json({ error: "This node cannot spawn that drone." }, 400);
    if (message === "no_consent") return json({ error: "This stays an invitation until you allow it." }, 400);
    if (message === "need_consent") return json({ error: "A Legacy Covenant needs your own explicit consent and at least three principles." }, 400);
    if (message === "invalid_choice") return json({ error: "That choice is not available." }, 400);
    if (message === "need_steward") return json({ error: "Operator mode opens at Steward." }, 400);
    if (message === "need_builder") return json({ error: "That tool opens at Builder." }, 400);
    if (message === "need_mentor") return json({ error: "Offer to mentor before checking a mentee." }, 400);
    if (message === "path_open") return json({ error: "Finish this level's milestones with your mentor first." }, 400);
    if (message === "path_complete") return json({ error: "You are already at the highest level." }, 400);
    if (message === "too_many") return json({ error: "You already have several visions on the board." }, 400);
    return json({ error: "Could not save your world." }, 500);
  }
}
