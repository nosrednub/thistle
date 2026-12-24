// Who can do what. The same game for everyone, with a different way through it: each one is
// clearly better at something and a little worse at something else. No rendering here.
import { TUNE } from "./controller.js";
// Numbers multiply what is in TUNE. stars: speed, climb, jump, swim, stamina, out of five.
export const CAST = [
  { name: "Rabbit", knack: "Springs", good: "Jumps far higher than anyone", weak: "Tires quickly on a wall", bars: [3, 2, 5, 3, 3], tune: { jump: 1.17, climbDrain: 1.3 } },
  { name: "Fox", knack: "Swift", good: "The fastest runner", weak: "A slow climber", bars: [5, 2, 3, 3, 3], tune: { run: 1.06, sprint: 1.15, climb: 0.84 } },
  { name: "Cat", knack: "Nimble", good: "Climbs quickly, and always lands on its feet", weak: "Hates swimming", bars: [3, 5, 3, 1, 3], tune: { climb: 1.35, leap: 1.12, swim: 0.7 }, soft: true },
  { name: "Bear", knack: "Strong", good: "Carries things at full speed and never minds a fall", weak: "Heavy off the ground", bars: [3, 3, 2, 3, 4], tune: { jump: 0.92, sprint: 0.97, climbDrain: 0.85 }, soft: true, strong: true },
  { name: "Mouse", knack: "Quiet", good: "Leaves no prints, hardly stirs a bush, and crawls fast", weak: "Little legs", bars: [2, 3, 3, 3, 3], tune: { crouch: 1.7, run: 0.97, sprint: 0.93 }, quiet: true },
  { name: "Frog", knack: "At home in water", good: "Swims fast and hides under water without a bubble", weak: "A clumsy glider", bars: [3, 3, 4, 5, 3], tune: { swim: 1.8, jump: 1.06, glideSpeed: 0.88, glideDrain: 1.4 }, gills: true },
  { name: "Badger", knack: "Tireless", good: "Climbs and glides far longer before tiring", weak: "Never in a hurry", bars: [2, 3, 3, 3, 5], tune: { climbDrain: 0.55, glideDrain: 0.55, leapCost: 0.6, regen: 1.5, sprint: 0.94 } },
  { name: "Raccoon", knack: "Handy", good: "Quick on ropes and ladders, with two more acorns", weak: "Not much of a swimmer", bars: [3, 3, 3, 2, 3], tune: { swim: 0.85, zip: 1.35 }, rope: 1.4, acorns: 5 },
];
export const STATS = ["Speed", "Climbing", "Jumping", "Swimming", "Stamina"];
export const who = (kind) => CAST[kind] || CAST[0];
// How this one moves right now. even: the host asked for no differences.
export function tune(kind, { even = false, carry = false, under = false, it = false, rested = false } = {}) {
  const c = even ? {} : who(kind), T = { ...TUNE, rope: c.rope || 1, soft: !!c.soft };
  for (const [k, v] of Object.entries(c.tune || {})) T[k] *= v;
  if (rested) (T.climbDrain *= 0.5), (T.glideDrain *= 0.5), (T.leapCost *= 0.5);
  if (under) T.crouch = Math.max(1.9, T.crouch * 0.73);
  else if (carry && !c.strong) (T.run *= 0.84), (T.sprint *= 0.735), (T.jump *= 0.91);
  if (it) (T.run *= 1.05), (T.sprint *= 1.06);
  return T;
}
