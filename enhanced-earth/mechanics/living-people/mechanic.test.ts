import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { AGAIN, footDepth, gaze, greet, HELLO, LEG, stepOn, stride, walkPose, WAVE_SECONDS, waving } from "../../src/one/gait.js";
import { livingPerson, MOST_TRIANGLES } from "../../src/one/people.js";
import { BUILDERS, drawBuilders } from "../../src/one/builders.js";
import { patch, sortCasters } from "../../src/one/shadows.js";
import { person } from "../../src/one/window.js";
import { livingPeopleOn, mechanic } from "./index.ts";

const looks = [{}, ...BUILDERS.map((builder) => builder.look)];

test("living people start off", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(livingPeopleOn({}), false);
  assert.equal(livingPeopleOn({ "living-people": true }), true);
});

test("each person is one mesh within the art guide's 800 triangles", () => {
  for (const look of looks) {
    const { people } = sortCasters(livingPerson(THREE, look));
    assert.equal(people.length, 1);
    assert.equal(people[0].meshes.length, 1);
    const geometry = people[0].meshes[0].geometry;
    assert.equal(geometry.index.count / 3 <= MOST_TRIANGLES, true, `${geometry.index.count / 3}`);
    const weights = geometry.attributes.skinWeight;
    for (let i = 0; i < weights.count; i++) assert.equal(Math.abs(weights.getX(i) + weights.getY(i) - 1) < 1e-6, true);
  }
});

test("every surface faces outward", () => {
  // The volume of a closed body is positive when its triangles face outward. Each limb and the head are checked by where their points sit.
  const mesh = sortCasters(livingPerson(THREE)).people[0].meshes[0], p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal;
  let out = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), side = Math.sign(x) || 1;
    const middle = y > 1.42 ? 0 : y < 0.79 && Math.abs(x) < 0.18 ? side * 0.088 : Math.abs(x) > 0.16 && y < 1.3 ? side * 0.206 : 0;
    if (n.getX(i) * (x - middle) + n.getZ(i) * p.getZ(i) >= -0.02) out++;
  }
  assert.equal(out / p.count > 0.93, true, `${out} of ${p.count}`);
});

test("the lower foot rests on the ground at every moment of a step", () => {
  for (const speed of [0.8, 1.6, 2.6, 3.4]) for (let i = 0; i < 48; i++) {
    const pose = walkPose((i / 48) * Math.PI * 2, speed, 1);
    const lowest = Math.max(footDepth(pose.left.hip, pose.left.knee), footDepth(pose.right.hip, pose.right.knee));
    assert.equal(Math.abs(LEG.hip - pose.drop - lowest) < 1e-9, true);
    assert.equal(pose.drop > -0.03 && pose.drop < 0.16, true, `${pose.drop}`);
  }
});

test("the planted foot moves back about as fast as the person moves on, so feet do not slide", () => {
  for (const speed of [1.2, 2.2, 3.4]) {
    const dt = 0.001, foot = (phase: number) => { const leg = walkPose(phase, speed, 1).left; return -LEG.thigh * Math.sin(leg.hip) - LEG.shin * Math.sin(leg.hip + leg.knee); };
    let far = 0;
    const whole = Math.PI / 2, steps = Math.round(Math.PI / stepOn(speed, dt)); // the half cycle in which this foot is down
    far = foot(whole) - foot(whole + steps * stepOn(speed, dt));
    assert.equal(Math.abs(far / (stride(speed) / 2) - 1) < 0.12, true, `${far} of ${stride(speed) / 2}`);
  }
});

test("standing still, both knees are almost straight and nothing sinks", () => {
  const pose = walkPose(1, 3.4, 0);
  assert.equal(pose.left.knee < 0.05 && Math.abs(pose.drop) < 0.01 && Math.abs(pose.left.hip) < 1e-9, true);
});

test("someone looks at you when you are near and in front, and not when you are far or behind", () => {
  const me = { x: 0, z: 0, yaw: 0 };
  assert.equal(gaze(me, { x: 0, z: 3 }), 0);
  assert.equal(gaze(me, { x: 2, z: 2 })! > 0.7, true);
  assert.equal(gaze(me, { x: 0, z: -3 }), null);
  assert.equal(gaze(me, { x: 0, z: 30 }), null);
  assert.equal(gaze(me, null), null);
  assert.equal(Math.abs(gaze({ x: 0, z: 0, yaw: Math.PI * 1.99 }, { x: 0, z: 3 })!) < 0.1, true, "the short way round");
});

test("one hello for each visit, and never from somebody who is away", () => {
  const near = HELLO - 1;
  let hello = greet(null, { far: near, here: false, seen: true, t: 0 });
  assert.equal(waving(hello, 0), false, "away");
  hello = greet(hello, { far: near, here: true, seen: false, t: 1 });
  assert.equal(waving(hello, 1), false, "has not seen you");
  hello = greet(hello, { far: near, here: true, seen: true, t: 2 });
  assert.equal(waving(hello, 2.1), true);
  const after = 2 + WAVE_SECONDS + 0.1;
  hello = greet(hello, { far: near, here: true, seen: true, t: after });
  assert.equal(waving(hello, after), false, "not again while you stay");
  hello = greet(hello, { far: AGAIN + 1, here: true, seen: false, t: 20 });
  hello = greet(hello, { far: near, here: true, seen: true, t: 30 });
  assert.equal(waving(hello, 30.1), true, "again after you went away and came back");
});

test("the moving person stays inside the piece of shadow drawn again for them", () => {
  const camera = new THREE.OrthographicCamera(-36, 36, 34, -30, 5, 150);
  camera.position.set(3, 70, 0); camera.lookAt(3, 0, 0); camera.updateMatrixWorld();
  const man = livingPerson(THREE), mesh = sortCasters(man).people[0].meshes[0], corner = new THREE.Vector3();
  man.position.set(-10, 1, 6);
  for (let i = 0; i < 40; i++) {
    man.userData.step(0.05, i < 20 ? 3.4 : 0, i * 0.05, { wave: i > 25, act: i > 30 ? "work" : null, gaze: 1 });
    man.updateMatrixWorld(true); mesh.skeleton.update();
    const box = patch(THREE, man, camera, 1024)!;
    for (let k = 0; k < mesh.geometry.attributes.position.count; k += 3) {
      mesh.getVertexPosition(k, corner).applyMatrix4(mesh.matrixWorld);
      assert.equal(corner.y > 0.93, true, `feet above ground: ${corner.y}`);
      corner.project(camera);
      assert.equal(corner.x > box[0] && corner.x < box[2] && corner.y > box[1] && corner.y < box[3], true);
    }
  }
});

test("the figures can change while the village is open, and the hammer stays in the right hand", () => {
  const village = { group: new THREE.Group(), height: () => 1, update: (_seconds: number) => {}, walk: (from: object) => from, data: { places: BUILDERS.map((builder, i) => ({ id: builder.place, x: i * 0.5, z: 0, yaw: 0 })) } };
  const maker = (living: boolean) => (three: unknown, look: object) => person(three, { ...look, living });
  const team = drawBuilders({ THREE, village, person: maker(false), at: () => ({ x: 0, z: 3 }) });
  const all = team.all as Record<string, any>, claude = all.claude;
  assert.equal(claude.living, false);
  team.set("claude", "building");
  village.update(0.1);
  for (const living of [true, false, true]) {
    team.dress(maker(living));
    village.update(0.2);
    assert.equal(claude.living, living);
    assert.equal(claude.body.children.includes(claude.man), true);
    assert.equal(claude.hammer.visible, true);
    let holder = claude.hammer; while (holder && holder !== claude.man) holder = holder.parent;
    assert.equal(holder, claude.man);
    assert.equal(sortCasters(claude.body).people.length, 1);
  }
  // Building and near you: one hello. Grok and Astra left no note here, so they don't wave.
  for (let i = 0; i < 40; i++) village.update((0.2 + i * 0.05));
  assert.equal(claude.hello.met, true);
  assert.equal(all.grok.hello.met, false);
  assert.equal(all.astra.hello.met, false);
});
