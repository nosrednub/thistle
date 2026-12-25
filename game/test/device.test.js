import { test } from "node:test";
import assert from "node:assert/strict";
import { rank, aged, TIERS, Pace, begin } from "../client/device.js";
import { brand, sticks, merge, ACTIONS, KEYS, PAD, BUTTONS } from "../client/input.js";
import { scriptIn } from "../client/fresh.js";
test("a first guess that suits the device", () => {
  const on = (name, more) => rank({ name, memory: 16, cores: 10, touch: false, small: false, ...more });
  assert.equal(on("ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro)"), 2); assert.equal(on("ANGLE (NVIDIA, NVIDIA GeForce RTX 3070)"), 2); assert.equal(on("ANGLE (Intel, Intel(R) UHD Graphics 620)", { memory: 8, cores: 8 }), 1); assert.equal(on("ANGLE (Intel, Intel(R) HD Graphics)", { memory: 4, cores: 4 }), 0);
  assert.equal(on("Google SwiftShader"), 0); assert.equal(on("Apple GPU", { touch: true }), 1, "a tablet"); assert.equal(on("Apple GPU", { touch: true, small: true }), 0, "a phone"); assert.equal(on("Apple GPU", { touch: true, old: true }), 0, "a tablet from 2017");
  assert.ok(aged("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Safari/605.1.15")); assert.ok(!aged("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15"));
  for (let i = 1; i < 3; i++) for (const k of ["shadow", "skins", "samples"]) assert.ok(TIERS[i][k] >= TIERS[i - 1][k]);
});
test("a gamepad is called by its own names, and its sticks are found even when the browser does not know it", () => {
  assert.equal(brand("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"), "playstation"); assert.equal(brand("Pro Controller (Vendor: 057e Product: 2009)"), "nintendo"); assert.equal(brand("Xbox Wireless Controller"), "xbox");
  assert.deepEqual(sticks({ mapping: "standard", axes: [0, 0, 0, 0] }, []), [0, 1, 2, 3]); assert.deepEqual(sticks({ mapping: "", axes: [0, 0, -1, 0, 0, -1] }, [0, 0, -1, 0, 0, -1]), [0, 1, 3, 4], "triggers rest at one end");
for (const n of Object.values(BUTTONS)) assert.equal(n.length, 16);
  for (const [set, but] of [[KEYS, ["menu"]], [PAD, ["up", "down", "left", "right", "full"]]]) { const all = Object.values(set).flat(); assert.equal(new Set(all).size, all.length, "one job for each"); for (const a of ACTIONS) assert.ok(set[a]?.length || but.includes(a), a); }
});

// A pretend device: the picture takes cost(scale, level) seconds, shown when the screen next comes round.
function play(cost, { hz = 60, level = 2, dpr = 2, time = 60, uneven = 0, hitch = 0, hzAt = null } = {}) {
  const make = (l, at, want) => new Pace({ scale: TIERS[l].scale, dpr, at, drop: l > 0, want }), log = { drops: [], holds: 0, scales: 0 }; let p = make(level), say, t = 0, i = 0;
  while (t < time) {
    const every = 1 / (hzAt?.(t) || hz), need = say === "hold" || say === "skip" ? 0.001 : cost(p.scale, level) * (1 + uneven * Math.sin(i * 1.7)); let dt = Math.ceil(need / every - 0.02) * every; i++; if (hitch && i % hitch === 0) dt = 0.15;
    t += dt; say = p.frame(dt); if (say === "hold") log.holds++; if (say === "scale") log.scales++; if (say === "drop") { level--; log.drops.push(t); p = make(level, p.scale, p.want); }
  }
  return { level, scale: p.scale, want: p.want, ...log };
}
test("a screen that shows fewer frames is not a weak device", () => {
  for (const [hz, cost] of [[60, 0.004], [120, 0.004], [90, 0.004], [144, 0.004], [75, 0.004]]) { const r = play(() => cost, { hz }); assert.deepEqual([r.level, r.scale, r.scales, r.holds], [2, 1.5, 0, 0], hz + " a second"); }
  for (const hz of [50, 30, 48]) { const r = play(() => 0.006, { hz }); assert.deepEqual([r.level, r.scale, r.scales], [2, 1.5, 0], hz + " a second"); assert.ok(r.holds <= 20, "looked once or twice"); assert.ok(Math.abs(r.want - 1 / hz) < 1e-6); }
  const back = play((s) => 0.006 + 0.008 * s * s, { hzAt: (t) => (t < 30 ? 30 : 60), time: 300 }); assert.ok(back.want < 0.0168, "aims for sixty again when the battery saver goes off"); assert.ok(back.level >= 1);
});
test("a weak device gets a plainer picture soon, and a strong one is left alone", () => {
  const weak = play((s, l) => [0.009, 0.03, 0.05][l] * (0.5 + s * s * 0.5), { time: 90 }); assert.equal(weak.level, 0); assert.ok(weak.drops.at(-1) < 20, "settled after " + weak.drops.at(-1));
  const always = play((s, l) => [0.03, 0.05, 0.09][l]); assert.equal(always.level, 0, "slow from the very first frame"); assert.ok(always.drops.at(-1) < 20);
  const crawl = play((s, l) => [0.1, 0.3, 0.6][l]); assert.equal(crawl.level, 0, "slower than five a second is still slow"); 
  const odd = play(() => 0.008, { hitch: 200 }); assert.deepEqual([odd.level, odd.scale], [2, 1.5], "a hitch now and then changes nothing");
  const burst = new Pace({ scale: [0.8, 1.5], dpr: 2, drop: true }); let drop = false; for (let i = 0; i < 4000; i++) drop ||= burst.frame(i > 500 && i < 640 ? 0.034 : 1 / 60) === "drop"; assert.ok(!drop, "nor do two bad seconds"); assert.ok(burst.scale > 1.45, "sharp again afterwards");
});
test("an even beat: late pictures now and then are noticed, though the average is fine", () => {
  const p = new Pace({ scale: [0.8, 1.5], dpr: 2 }); let n = 0; for (let i = 0; i < 1200; i++) if (p.frame(p.scale > 1.2 && i % 8 === 0 ? 2 / 60 : 1 / 60) === "scale") n++; assert.ok(p.scale <= 1.2 && p.scale > 1, "sharpness " + p.scale); assert.ok(n < 4);
  for (let i = 0; i < 60 * 100; i++) if (p.frame(p.scale > 1.24 && i % 8 === 0 ? 2 / 60 : 1 / 60) === "scale") n++; assert.ok(n < 7, n + " changes: what was too much is not tried again and again");
});
test("a screen of 120 a second that cannot keep it up gets a steady 60", () => {
  const run = (f) => { const p = new Pace({ scale: [0.8, 1.5], dpr: 2 }), l = []; let t = 0, was = 0; for (let i = 0; i < 1200; i++) { const dt = p.half ? 1 / 120 : f(i); t += dt; const say = p.frame(dt); if (say !== "skip" && say !== "hold") l.push(t - was), (was = t); } return { p, l: l.slice(-300) }; };
  const bad = run((i) => (i % 3 ? 1 / 120 : 1 / 60)); assert.ok(bad.p.half); assert.ok(bad.l.every((d) => Math.abs(d - 1 / 60) < 1e-6)); assert.equal(bad.p.scale, 1.5); assert.ok(!run(() => 1 / 120).p.half, "left alone when it can");
});
test("a very large screen starts with fewer points", () => { assert.equal(begin(2, 1440, 900), 1.5); assert.ok(begin(2, 3008, 1560) < 1.2); assert.equal(begin(1, 1112, 834), 1.15); });
test("a device on the edge settles and does not flicker between two pictures", () => {
  const r = play((s, l) => 0.0075 * (l + 1) * 0.55 + 0.008 * s * s, { time: 600, uneven: 0.08 }); assert.ok(r.level >= 1 && r.drops.length <= 1); assert.ok(r.scales < 30, r.scales + " changes of sharpness in ten minutes");
});

test("F fills the screen, also for somebody who had changed a key before there was such a thing", () => {
  assert.deepEqual(KEYS.full, ["KeyF"]); const old = { use: ["Mouse0", "KeyF"], hide: ["KeyX"] }, b = merge(old, KEYS);
  assert.deepEqual([b.use, b.hide, b.full], [["Mouse0"], ["KeyX"], ["KeyF"]]);
  const own = merge({ act: ["KeyF"] }, KEYS); assert.deepEqual([own.act, own.full], [["KeyF"], []], "their own choice stays theirs");
});
test("an old page can tell which game the newest page runs", () => {
  assert.equal(scriptIn('<head><script type="module" crossorigin src="./assets/index-Ab1.js"></script></head>'), "./assets/index-Ab1.js"); assert.equal(scriptIn("<p>Not found</p>"), null);
});
