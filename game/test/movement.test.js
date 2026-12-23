import test from "node:test";
import assert from "node:assert/strict";
import { Collider, TAG } from "../shared/collide.js";
import { createBody, step, DT } from "../shared/controller.js";

const box = (x0, y0, z0, x1, y1, z1) => {
  const v = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  return [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    .flatMap(([a, b, c, d]) => [...v(a), ...v(b), ...v(c), ...v(a), ...v(c), ...v(d)]);
};
const world = (...boxes) => {
  const all = [[-50, -1, -50, 50, 0, 50], ...boxes], t = [], tags = [];
  for (const b of all) {
    const g = box(...b);
    t.push(...g);
    for (let i = 0; i < g.length / 9; i++) tags.push(b[6] || 0);
  }
  return { col: new Collider(new Float32Array(t), Uint8Array.from(tags)) };
};
const none = { x: 0, z: 0, f: 0, r: 0 };
const fwd = { x: 0, z: 1, f: 1, r: 0 };
const spawn = (env, z = 0, x = 0) => {
  const s = createBody({ x, y: 0.3, z });
  run(s, env, none, 0.4);
  return s;
};
function run(s, env, u, sec, each) {
  for (let i = 0; i < Math.round(sec / DT); i++) {
    step(s, { ...u, ...(i === 0 ? u.first : null) }, DT, env);
    each?.(s, i);
  }
}
const press = { jumpPressed: true };

test("starts, stops and turns fast", () => {
  const env = world(), s = spawn(env);
  run(s, env, fwd, 0.2);
  assert.ok(s.vz > 5.3, `reaches run speed in 0.2 s (${s.vz})`);
  const z = s.z;
  run(s, env, none, 0.3);
  assert.ok(Math.abs(s.vz) < 0.01 && s.z - z < 0.45, `stops within 0.45 m (${s.z - z})`);
});
test("tap hops, hold jumps higher", () => {
  const env = world();
  const peak = (hold) => {
    const s = spawn(env);
    let top = 0;
    run(s, env, { ...none, jump: true, first: press }, hold, () => (top = Math.max(top, s.y)));
    run(s, env, none, 1, () => (top = Math.max(top, s.y)));
    assert.equal(s.mode, "ground");
    return top;
  };
  const tap = peak(0.05), full = peak(0.6);
  assert.ok(tap < 0.85 && full > 1.55 && full < 2, `tap ${tap} full ${full}`);
});
test("coyote time and buffered jumps forgive timing", () => {
  const env = world([-2, 0, -5, 2, 3, 2]), s = createBody({ x: 0, y: 3.2, z: 0 });
  run(s, env, none, 0.4);
  while (s.mode !== "air") step(s, fwd, DT, env);
  run(s, env, fwd, 0.05);
  step(s, { ...fwd, jump: true, jumpPressed: true }, DT, env);
  assert.ok(s.vy > 7, "late jump still works");
  while (s.vy > -4 || s.y > 0.35) step(s, none, DT, env);
  step(s, { ...none, jump: true, jumpPressed: true }, DT, env);
  let rose = false;
  run(s, env, { ...none, jump: true }, 0.3, () => (rose ||= s.vy > 5));
  assert.ok(rose, "early jump fires on landing");
});
test("walks up stairs and over kerbs without jumping", () => {
  const env = world(...Array.from({ length: 8 }, (_, i) => [-2, 0, 3 + i * 0.5, 2, 0.28 * (i + 1), 12])), s = spawn(env);
  run(s, env, fwd, 2);
  assert.ok(s.y > 2.1, `climbed to ${s.y}`);
});
test("vaults low walls at speed and mantles high ones", () => {
  for (const [top, kind] of [[0.9, "vault"], [1.8, "mantle"]]) {
    const env = world([-3, 0, 4, 3, top, 7]), s = spawn(env), seen = [];
    run(s, env, fwd, 2, () => {
      seen.push(...s.events);
      if (s.y > top - 0.05 && s.mode === "ground") s.done = true;
    });
    assert.ok(s.done && seen.includes(kind), `${kind} over ${top}: ${[...new Set(seen)]}`);
  }
});
test("climbs any wall, turns both kinds of corner, tops out", () => {
  const env = world([-3, 0, 4, 3, 9, 10]), s = spawn(env, 3);
  run(s, env, fwd, 1);
  assert.equal(s.mode, "climb", "pushing into a wall is enough");
  run(s, env, { ...none, r: 1, x: -1 }, 2.6);
  assert.equal(s.mode, "climb");
  assert.ok(Math.abs(s.nx) > 0.9, `wrapped the outside corner, normal ${s.nx},${s.nz}`);
  s.stamina = 1;
  for (let i = 0; i < 400 && s.mode !== "ground"; i++) step(s, fwd, DT, env);
  assert.ok(s.y > 8.9 && s.mode === "ground", `on top: ${s.y} ${s.mode}`);
});
test("slick stone cannot be climbed, stamina runs out", () => {
  const slick = world([-3, 0, 4, 3, 9, 10, TAG.SLICK]), a = spawn(slick, 3);
  run(a, slick, { ...fwd, jump: true, first: press }, 1.5);
  assert.ok(a.y < 1);
  const tall = world([-3, 0, 4, 3, 60, 10]), b = spawn(tall, 3);
  let top = 0;
  run(b, tall, { ...fwd, jump: true, first: press }, 14, () => (top = Math.max(top, b.y)));
  assert.ok(top > 18 && top < 32, `one bar of stamina climbs ${top}`);
});
test("slides under a gap that blocks standing", () => {
  const env = world([-3, 0.85, 8, 3, 4, 10]), s = spawn(env);
  run(s, env, { ...fwd, sprint: true }, 0.8);
  run(s, env, { ...fwd, crouch: true, first: { crouchPressed: true } }, 1.4);
  assert.ok(s.z > 10.3, `came out at ${s.z}`);
  const b = spawn(env);
  let stood = false;
  run(b, env, { ...fwd, x: 0, z: 0.45 }, 6, () => (stood ||= b.z > 8.2 && b.z < 9.8 && b.h > 1));
  assert.ok(b.z > 10.3 && !stood && b.h > 1, `crawls through and stands again: ${b.z} ${stood} ${b.h}`);
  const c = createBody({ x: 0, y: 0.02, z: 9 });
  c.h = 0.72;
  run(c, env, none, 0.3);
  assert.ok(c.h < 1, "stays low without headroom");
});
test("never tunnels through a thin wall at any speed", () => {
  const env = world([-9, 0, 5, 9, 20, 5.12, TAG.SLICK]);
  for (let i = 0; i < 60; i++) {
    const s = createBody({ x: i * 0.1 - 3, y: 1 + (i % 7), z: 2 });
    s.vz = 8 + i * 0.4;
    s.vy = (i % 11) - 5;
    run(s, env, fwd, 0.6);
    assert.ok(s.z < 5, `case ${i} leaked to ${s.z}`);
  }
});
test("a longer run becomes a sprint, and stopping ends it", () => {
  const env = world(), s = spawn(env, -40);
  run(s, env, fwd, 0.6);
  assert.ok(s.vz < 5.6);
  run(s, env, fwd, 1);
  assert.ok(s.vz > 8, `sprints at ${s.vz}`);
  run(s, env, none, 0.5);
  run(s, env, fwd, 0.4);
  assert.ok(s.vz < 5.6);
});
test("walking off a platform beside a zipline rides it; holding jump glides", () => {
  const env = world([-2, 0, -4, 2, 6, 0]);
  env.zips = [{ a: { x: 0, y: 7.7, z: -0.6 }, b: { x: 0, y: 3, z: 22 } }];
  const s = createBody({ x: 0, y: 6.05, z: -3 }), seen = new Set();
  run(s, env, fwd, 4, () => s.events.forEach((e) => seen.add(e)));
  assert.ok(seen.has("zip") && s.z > 18, `${[...seen]} ${s.z}`);
  const drop = (jump) => {
    const g = createBody({ x: 5, y: 12, z: 0 });
    g.leaf = true;
    run(g, world(), { ...none, jump }, 1.5);
    return g.y;
  };
  assert.ok(drop(true) > 7 && drop(false) < 0.1);
});
test("open slopes are walked, not vaulted", () => {
  const t = [-9, 0, 2, 9, 9.3, 14, 9, 0, 2, -9, 0, 2, -9, 9.3, 14, 9, 9.3, 14], env = world(), all = [...env.col.t, ...t];
  const hill = { col: new Collider(new Float32Array(all), new Uint8Array(all.length / 9)) }, s = spawn(hill), seen = new Set();
  run(s, hill, fwd, 2, () => s.events.forEach((e) => seen.add(e)));
  assert.ok(s.y > 3 && !seen.has("vault") && !seen.has("mantle") && !seen.has("grab"), `${s.y} ${[...seen]}`);
});
