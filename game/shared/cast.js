// Who can do what. The same game for everyone, with a different way through it: each one is
// clearly better at something and a little worse at something else. No rendering here.
import { TUNE } from "./controller.js";
// Numbers multiply what is in TUNE. stars: speed, climb, jump, swim, stamina, out of five.
export const CAST = [
  { name: "Rabbit", size: 1, knack: "Springs", good: "Jumps far higher than anyone", weak: "Tires quickly on a wall", bars: [3, 2, 5, 3, 3], tune: { jump: 1.17, climbDrain: 1.3 } },
  { name: "Fox", size: 1.14, knack: "Swift", good: "The fastest runner", weak: "A slow climber", bars: [5, 2, 3, 3, 3], tune: { run: 1.06, sprint: 1.15, climb: 0.84 } },
  { name: "Cat", size: 1.02, knack: "Nimble", good: "Climbs quickly, and always lands on its feet", weak: "Hates swimming", bars: [3, 5, 3, 1, 3], tune: { climb: 1.35, leap: 1.12, swim: 0.7 }, soft: true },
  { name: "Bear", size: 1.5, knack: "Strong", good: "Carries things at full speed and never minds a fall", weak: "Too big for most doors without ducking, and easy to spot", bars: [3, 3, 2, 3, 4], tune: { jump: 0.92, sprint: 0.97, climbDrain: 0.85 }, soft: true, strong: true },
  { name: "Mouse", size: 0.56, knack: "Quiet", good: "Tiny. Walks where others crawl, leaves no prints, and hardly stirs a bush", weak: "Little legs", bars: [2, 3, 3, 3, 3], tune: { crouch: 1.7, run: 0.97, sprint: 0.93 }, quiet: true },
  { name: "Frog", size: 0.7, knack: "At home in water", good: "Swims fast and hides under water without a bubble", weak: "A clumsy glider", bars: [3, 3, 4, 5, 3], tune: { swim: 1.8, jump: 1.06, glideSpeed: 0.88, glideDrain: 1.4 }, gills: true },
  { name: "Badger", size: 1.06, knack: "Tireless", good: "Climbs and glides far longer before tiring", weak: "Never in a hurry", bars: [2, 3, 3, 3, 5], tune: { climbDrain: 0.55, glideDrain: 0.55, leapCost: 0.6, regen: 1.5, sprint: 0.94 } },
  { name: "Raccoon", size: 0.98, knack: "Handy", good: "Quick on ropes and ladders, with two more acorns", weak: "Not much of a swimmer", bars: [3, 3, 3, 2, 3], tune: { swim: 0.85, zip: 1.35 }, rope: 1.4, acorns: 5 },
];
export function who(kind) { return CAST[kind] || CAST[0]; }
// How big each one is drawn, and the room it really takes up. A mouse walks where others crawl, and a
// bear has to duck through doors, but everybody can squeeze as low as a rabbit, so nowhere a rabbit
// can hide is out of anybody else's reach. r: half its width. tall, low: height standing and crouched.
export function frame(kind) { const z = who(kind).size, r = Math.min(0.33, 0.4 * z); return { r, tall: z > 1.3 ? 1.6 : 1.25 * Math.min(1, z), low: Math.max(r * 2, 0.72 * Math.min(1, z)) }; }
const FRAMES = CAST.map((c, i) => frame(i)), EVEN = frame(0);
// How high somebody really reaches, standing or low
export const height = (kind, h) => frame(kind)[h < 1 ? "low" : "tall"];
export const STATS = ["Speed", "Climbing", "Jumping", "Swimming", "Stamina"];
// How this one moves right now. even: the host asked for no differences.
export function tune(kind, { even = false, carry = false, under = false, it = false, rested = false } = {}) {
  const c = even ? {} : who(kind), T = { ...TUNE, rope: c.rope || 1, soft: !!c.soft, gills: !even && !!c.gills, frame: even ? EVEN : FRAMES[kind] || EVEN };
  for (const [k, v] of Object.entries(c.tune || {})) T[k] *= v;
  if (rested) (T.climbDrain *= 0.5), (T.glideDrain *= 0.5), (T.leapCost *= 0.5);
  if (under) T.crouch = Math.max(1.9, T.crouch * 0.73);
  else if (carry && !c.strong) (T.run *= 0.84), (T.sprint *= 0.735), (T.jump *= 0.91);
  if (carry) T.laden = true; // nobody rolls with a pot over their head
  if (it) (T.run *= 1.08), (T.sprint *= 1.1);
  return T;
}
