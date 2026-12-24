import { test } from "node:test";
import assert from "node:assert/strict";
import { rank, aged, TIERS } from "../client/device.js";
import { brand, sticks, ACTIONS, KEYS, PAD, BUTTONS } from "../client/input.js";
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
  for (const [set, but] of [[KEYS, ["menu"]], [PAD, ["up", "down", "left", "right"]]]) { const all = Object.values(set).flat(); assert.equal(new Set(all).size, all.length, "one job for each"); for (const a of ACTIONS) assert.ok(set[a]?.length || but.includes(a), a); }
});
