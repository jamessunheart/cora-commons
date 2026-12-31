// One World: how a person stands, walks, works, waves and looks round. By Claude, 31 Dec 2026. MIT.
// Plain numbers in, joint angles out, in radians. There is no drawing in this file, so Unreal or any other window can use the same rules.
// A person faces +z. A positive hip angle moves the leg back, a positive knee angle folds the shin back, a negative elbow angle lifts the forearm.

export const LEG = { hip: 0.82, thigh: 0.4, shin: 0.42, heel: -0.05, toe: 0.16 }; // metres
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How far one full step cycle (left and right) carries you at this speed, in metres. @param {number} speed metres a second */
export const stride = (speed) => 0.9 + 0.3 * Math.max(0, speed);
/** How much the step cycle moves on, 0 to 2 pi for a full cycle. @param {number} speed @param {number} dt seconds */
export const stepOn = (speed, dt) => (TAU * speed * dt) / stride(speed);

/** How far below the hip the lowest part of the foot is. @param {number} hip @param {number} knee */
export function footDepth(hip, knee) {
  const a = hip + knee, down = LEG.thigh * Math.cos(hip) + LEG.shin * Math.cos(a);
  return down + Math.max(LEG.heel * Math.sin(a), LEG.toe * Math.sin(a), 0);
}

/** Legs, arms and body while walking. amount 0 is standing, 1 is walking fully. drop lowers the hips so the lower foot always rests on the ground.
 * @param {number} phase @param {number} speed @param {number} amount */
export function walkPose(phase, speed, amount) {
  const reach = Math.asin(clamp(stride(speed) / 4 / LEG.hip, 0, 0.72)) * amount, quick = clamp((speed - 1) / 2.4, 0, 1);
  const leg = (at) => ({ hip: -reach * Math.sin(at), knee: 0.03 + (0.1 + (0.75 + 0.45 * quick) * Math.max(0, Math.cos(at))) * amount });
  const left = leg(phase), right = leg(phase + Math.PI), swing = reach * (0.75 + 0.1 * quick), back = 0.24 * quick * amount, elbow = -0.16 - (0.2 + 1.2 * quick) * amount;
  return {
    left, right,
    leftArm: { shoulder: swing * Math.sin(phase) + back, elbow },
    rightArm: { shoulder: -swing * Math.sin(phase) + back, elbow },
    lean: (0.03 + 0.1 * quick) * amount, twist: 0.16 * Math.sin(phase) * amount,
    drop: LEG.hip - Math.max(footDepth(left.hip, left.knee), footDepth(right.hip, right.knee)),
  };
}

/** Small movements of someone standing still. seed keeps two people from moving together. @param {number} t @param {number} [seed] */
export function restPose(t, seed = 0) {
  const s = t + seed * 7.3;
  return { breath: Math.sin(s * 1.7), sway: 0.018 * Math.sin(s * 0.45), head: 0.16 * Math.sin(s * 0.31) * Math.sin(s * 0.13 + 1), nod: 0.03 * Math.sin(s * 0.7), blink: (s % 4.1) < 0.13 };
}

/** The right arm with a hammer: a slow lift, then a quick knock. @param {number} t */
export function workPose(t) {
  const k = (t * 1.5) % 1, up = k < 0.62 ? Math.sin((k / 0.62) * Math.PI * 0.5) : 1 - ((k - 0.62) / 0.38) ** 2;
  return { shoulder: -0.35 - 0.75 * up, elbow: -0.95 - 0.75 * up, lean: 0.16 - 0.08 * up };
}
/** The left arm waving hello. The hammer hand stays busy. @param {number} t */
export const wavePose = (t) => ({ shoulder: -0.25, out: -2.35, elbow: -0.35, side: 0.38 * Math.sin(t * 8.5) });
/** Both hands while someone talks. @param {number} t */
export const talkPose = (t) => ({ right: { shoulder: -0.5 - 0.16 * Math.sin(t * 2.3), elbow: -1.05 - 0.3 * Math.sin(t * 3.1) }, left: { shoulder: -0.32 - 0.12 * Math.sin(t * 1.9 + 1), elbow: -0.85 - 0.25 * Math.sin(t * 2.7 + 2) } });

export const NOTICE = 7, HELLO = 4.6, AGAIN = 9, WAVE_SECONDS = 2.4, TURN = 1.25;

/** Which way to turn the head to see someone, or null when they are too far away or behind.
 * @param {{ x: number, z: number, yaw: number }} me @param {{ x: number, z: number } | null | undefined} you */
export function gaze(me, you) {
  if (!you) return null;
  const dx = you.x - me.x, dz = you.z - me.z, far = Math.hypot(dx, dz);
  if (far > NOTICE || far < 0.05) return null;
  const turn = Math.atan2(dx, dz) - me.yaw, a = Math.atan2(Math.sin(turn), Math.cos(turn));
  return Math.abs(a) <= TURN ? a : null;
}

/** One hello for each visit. here says if this person really left a current note: somebody who is away never waves.
 * @param {{ met: boolean, until: number } | null} was @param {{ far: number, here: boolean, seen: boolean, t: number }} now */
export function greet(was, { far, here, seen, t }) {
  const s = was || { met: false, until: -1 };
  if (far > AGAIN) return s.met ? { met: false, until: -1 } : s;
  if (!s.met && here && seen && far < HELLO) return { met: true, until: t + WAVE_SECONDS };
  return s;
}
/** @param {{ until: number } | null} s @param {number} t */
export const waving = (s, t) => Boolean(s && t < s.until);
