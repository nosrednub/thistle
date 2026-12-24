// How each character moves. This is the file to tune.
//
// TUNING ONE CHARACTER WITHOUT BREAKING OTHERS
// - Change only its entry in MOVES. Everything shared (SIT, BOW, two(), the numbers in move.js) moves all eight.
// - Lengths are body units: a rabbit is about 1.2 tall, and the bear is the same shape drawn 1.5 times as large. Speeds
//   called `at` and `from` are metres a second in the world: walk 1.5, run 5.6, sprint 9.
// - A gait is one line. Two neighbours are blended by speed, so give them similar footfalls or a gap in `at`.
//     at       the speed it is meant for
//     fall     when each foot lands, as a share of one cycle: [hind left, hind right, fore left, fore right]
//     stride   ground covered in one cycle. Longer is slower legs. Cycles a second = speed / size / stride
//     hold     ground a hind foot covers while planted (0.3 to 0.5; more than that and the leg cannot reach), holdF: a fore foot
//     lift     how high feet are carried (little on all fours, where the folding heel already lifts them), liftF: fore feet          trail   how far hind feet stream out behind after pushing off
//     hy hz    hips above the ground, and behind the middle          pitch   1.5 is a level back, 0 stands upright
//     arch     round back all the time      flex   how much it folds and stretches     gather  when in the cycle it is most folded
//     bob      two small bounces a cycle    leap   one big one       top     when the leap is highest      rock   nose up and down with it
//     sway     hips side to side            ahead  how far in front of the hips the hind feet land
// - Poses (sit, stretch, groom, sleep, pant) are only the numbers that differ from standing: see POSE in rig.js. f = feet, h = hands,
//   0 = left, 1 = right. `move` adds a slow wave: [key, size, beats a second, offset]. Capitals set a pair at once and mirror it: Fx, Hy.
// - Leave these out and nothing changes. creep: a gait of its own for going low, from CREEP (its hy and pitch shift the usual crouch)
//   stalk: a pose laid over the crouch, for the tail say       ears: [stiff, soft] of their spring, usually [130, 13]
//   flop: how far the ears lag when the head goes up and down      sniff: small quick nods while standing about
// - Also its own, each from an ordinary one in REST_: fidget: a pose for the first seconds of standing about   stir, bleary: half awake, and just woken   wide: how far apart the feet are set (1), toe: how far they turn out, below 0 in   ko: how far out a folded knee goes (0.55)
//   climb  stride of one cycle, far more of it when quick   hands feet  0.5 one after the other, 0 both at once   arms legs  how far to the side
//          reach higher hands   tuck higher feet   hips up   hug closer to the wall   pitch   heave when in the cycle the whole body pulls
//          roll of the shoulders   elbow out   knee out   splay 1: like a frog
//   leap and jump  [on the way up, over the top, coming down], laid over the usual leap from a run and jump from standing
//   hang   swing and sway of the body   kick of the legs   apart   tuck: knees up   knee out       skid: a pose laid over the slide
// - See it: /dev/rabbit.html?kind=3&state=run&view=side. Check it: node game/dev/gait-check.mjs Bear   (slide, stretch, jumps, ground)
//   Look at the sheet as well as the numbers. No foot may slide, and nothing may go under the ground.

const GAIT = { at: 0, fall: [0, 0.5, 0.5, 0], stride: 1, hold: 0.3, holdF: 0.3, lift: 0.1, liftF: 0.09, trail: 0, hy: 0.36, hz: -0.17, pitch: 1.4, arch: 0, flex: 0, gather: 0.9, bob: 0, leap: 0, top: 0.5, rock: 0, sway: 0, ahead: 0 };
export const FIELDS = [...Object.keys(GAIT).filter((k) => k !== "fall"), "f0", "f1", "f2", "f3"];
const gait = (o) => { const g = { ...GAIT, ...o }; [g.f0, g.f1, g.f2, g.f3] = g.fall; delete g.fall; return g; };

// Upright: tiptoe, stroll, jog, run. k: length of step, b: bounce, s: sway
const two = (k = 1, b = 1, s = 1) => [
  gait({ at: 0.7, stride: 0.62 * k, hold: 0.24, lift: 0.1, hy: 0.475, hz: 0, pitch: 0, bob: 0.008 * b, sway: 0.02 * s }),
  gait({ at: 1.8, stride: 0.98 * k, hold: 0.36, lift: 0.1, hy: 0.47, hz: 0, pitch: 0, bob: 0.014 * b, sway: 0.018 * s }),
  gait({ at: 5.6, stride: 1.95 * k, hold: 0.44, lift: 0.2, hy: 0.45, hz: 0, pitch: 0, bob: 0.032 * b, sway: 0.01 * s }),
  gait({ at: 9, stride: 2.85 * k, hold: 0.46, lift: 0.26, hy: 0.44, hz: 0, pitch: 0, bob: 0.045 * b, sway: 0.008 * s }),
];
// Small neat steps for light feet: the knees stay under the body
const light = (list) => list.map((g, i) => (i < 2 ? { ...g, lift: 0.05 } : g));
// Down low, whoever you are: one limb at a time, belly near the floor. move.js sets the height from the roof.
const LOW = { fall: [0, 0.5, 0.25, 0.75], stride: 0.78, hold: 0.42, holdF: 0.34, lift: 0.055, liftF: 0.05, hy: 0.24, hz: -0.13, pitch: 1.05, sway: 0.02, bob: 0.004 };
export const CREEP = gait(LOW);
// Creeping past somebody who is asleep: right up on the toes, knees high, each foot set down as if the floor were hot.
export const SNEAK = gait({ at: 1.6, stride: 0.94, hold: 0.33, lift: 0.17, hy: 0.5, hz: -0.03, pitch: 0, bob: 0.022, sway: 0.026 });

// In poses F is both feet and H both hands, mirrored: Fx Fy Fz Fr, Hx Hy Hz Hr Hf. Use f0x and so on for one side only.
const both = (o) => { const p = {}; for (const [k, v] of Object.entries(o)) { const m = /^([FH])([xyzrf])$/.exec(k); if (m) { const l = m[1].toLowerCase(); p[l + 0 + m[2]] = v; p[l + 1 + m[2]] = m[2] === "x" ? -v : v; } else p[k] = v; } return p; };
export const pose = (o, ...move) => ({ set: Object.entries(both(o)), move });
const SIT = pose({ hy: 0.17, hz: -0.1, pitch: -0.04, tip: 0, bend: 0.16, nod: -0.02, Fx: 0.13, Fy: 0.07, Fz: 0.27, Fr: -0.35, Hx: 0.13, Hy: 0.27, Hz: 0.18, Hf: 0, kx: 0.5, tail: 0.35 });
// Sitting as a dog or cat does, on the haunches with the forepaws planted
const HAUNCHED = { hy: 0.17, hz: -0.17, spin: 0, twist: 0, look: 0, roll: 0, pitch: 0.95, tip: 0, bend: 0.02, nod: -0.93, Fx: 0.12, Fy: 0.06, Fz: 0.02, Fr: 0, Hx: 0.065, Hy: 0.055, Hz: 0.17, Hf: 1, Hr: 0.15, ex: 0.3, ea: 1, kx: 0.5, tail: 0.3 };
const HAUNCH = pose(HAUNCHED);
// A deep bow: chest down, rump up, arms far out in front
const BOW = pose({ hy: 0.37, hz: -0.22, pitch: 1.72, tip: 0.6, bend: 0.12, nod: -1.75, Fx: 0.09, Fy: 0.075, Fz: -0.2, Fr: 0, Hx: 0.09, Hy: 0.05, Hz: 0.46, Hf: 1, Hr: 0, ex: 0.4, ea: 1, ear: 0.7, lid: 0.8, tail: 1.1 });
const REACH_UP = pose({ hy: 0.485, pitch: -0.16, bend: -0.12, nod: -0.22, Hx: 0.13, Hy: 1.2, Hz: 0.02, ex: 0.9, ey: 0, ez: -0.3, ear: 0.7, lid: 0.85, cock: 0.12 }, ["hx", 0.02, 0.5, 0], ["roll", 0.07, 0.5, 0]);
const WASH = pose({ nod: 0.3, lid: 0.75, h0x: 0.05, h1x: -0.05, h0y: 0.9, h1y: 0.9, h0z: 0.16, h1z: 0.16, ex: 0.8, ey: -0.8, ez: -0.1, ear: 0.6 }, ["h0y", 0.055, 2.2, 0], ["h1y", 0.055, 2.2, 0.5], ["nod", 0.08, 2.2, 0.25], ["cock", 0.12, 0.55, 0]);
const PANT = pose({ hy: 0.42, hz: -0.12, pitch: 0.66, bend: 0.22, nod: -0.55, Fx: 0.11, Fy: 0.075, Fz: 0.02, Fr: 0, Hx: 0.12, Hy: 0.36, Hz: 0.13, Hf: 0.3, Hr: 1.3, ex: 1, ey: 0.2, ez: 0.1, kx: 0.35, ear: 1, tail: -0.1 });
const LOAF = { hy: 0.135, hz: -0.17, pitch: 1.3, tip: 0.45, bend: 0.1, nod: -1.3, Fx: 0.1, Fy: 0.05, Fz: -0.02, Fr: 0.05, Hx: 0.055, Hy: 0.05, Hz: 0.2, Hf: 1, Hr: 0.2, ex: 0.7, ea: 1, kx: 0.7, lid: 1, tail: 0 };
const CURL = { hy: 0.12, hz: -0.12, pitch: 1.5, tip: 0.68, bend: 0.05, spin: 0.35, twist: 1.15, nod: -1.25, look: 2.1, cock: 0.25, Fy: 0.06, f0x: 0.2, f1x: 0.08, f0z: 0.08, f1z: 0.14, Fr: 0.1, h0x: 0.26, h1x: 0.18, Hy: 0.075, h0z: 0.1, h1z: 0.16, Hf: 0.6, kx: 0.6, lid: 1, tail: 0.32, wag: -1.45, ear: 0.7 };
const climb = (o) => ({ stride: 0.7, far: 0, hands: 0.5, feet: 0.5, arms: 0.16, legs: 0.135, reach: 0, tuck: 0, hips: 0, hug: 0, pitch: 0, heave: 0, roll: 1, elbow: 0.8, knee: 1.3, splay: 0, ...o });
const hang = (o) => ({ swing: 1, sway: 1, kick: 1, apart: 0.075, tuck: 0, knee: 0.7, ...o });
const REST_ = { wide: 1, climb: climb(), hang: hang(), sit: SIT, stretch: REACH_UP, groom: WASH, sleep: pose(LOAF), pant: PANT };

// Sitting up in the middle of a sleep, leaning on one paw: anybody who has just been woken
const woken = (o) => pose({ hy: 0.17, hz: -0.04, pitch: 0.02, tip: 0, bend: 0.12, spin: 0, twist: 0, roll: 0.44, nod: 0.02, cock: -0.12, Fx: 0.16, Fy: 0.07, f0z: 0.34, f1z: 0.29, Fr: -0.45, h0x: 0.1, h0y: 0.33, h0z: 0.15, h0f: 0, h1x: -0.28, h1y: 0.075, h1z: -0.08, h1f: 1, h1r: 0.2, ex: 0.5, ey: 0, ez: -0.6, kx: 0.6, ear: 0.3, tail: 0.3, ...o });
export const BLEARY = woken();

export const MOVES = {
  // Bounds: forepaws touch one after the other, then both hind feet swing through and land in front of them. Going low it hops the same way, only smaller.
  Rabbit: {
    ...REST_, from: 4.3, two: light(two(1, 1.7, 0.8)), mass: 0.9, bobtail: 1, swim: "paddle", breath: 1.25, ears: [95, 7.5], flop: 0.22, sniff: 0.016,
    // Hind feet push off the wall together. A leap ends in a kick of both heels.
    climb: climb({ far: 0.35, feet: 0.12, tuck: 0.05, heave: 2.6, legs: 0.11, knee: 0.9 }), hang: hang({ kick: 1.7, tuck: 0.25 }),
    leap: [pose({ Fy: 0.3, Fz: -0.52, Fr: 1.5 }), pose({ Fy: 0.58, Fz: -0.5, Fr: 1.7, tip: 0.95, bend: -0.12, nod: -1.3, roll: 0.16, ear: -0.1 }), pose({ Hx: 0.06, Fy: 0.3, Fz: -0.14, bend: 0.25 })],
    jump: [pose({ Fx: 0.07, Fy: 0.07, Fz: -0.12, Fr: 1.1, Hx: 0.13, Hy: 0.72, Hz: 0.16 }), pose({ Fx: 0.08, Fy: 0.3, Fz: 0.06, Fr: 0.5, Hx: 0.12, Hy: 0.7, Hz: 0.2 }), pose({ Fx: 0.08, Fy: 0.1, Fz: 0.1, Fr: -0.1 })],
    // A thump of one hind foot, ears up
    fidget: pose({ hy: 0.48, nod: -0.12, ear: -0.1, f1y: 0.11, f1r: -0.2 }, ["f1y", 0.035, 2.8, 0], ["f1r", 0.15, 2.8, 0], ["ear", 0.16, 1.4, 0]),
    bleary: woken({ ear: 0.9, h0x: -0.02, h0y: 0.46, h0z: 0.17, f0z: 0.2, f0r: -0.1 }),
    skid: pose({ pitch: -0.4, hy: 0.17, Fy: 0.12, Fz: 0.3, Fr: -0.6, kx: 0.4, ear: 1.2 }),
    four: [
      gait({ at: 3.5, fall: [0.46, 0.5, 0, 0.12], stride: 1.55, hold: 0.4, holdF: 0.24, lift: 0.063, liftF: 0.075, hy: 0.35, hz: -0.16, pitch: 1.44, arch: 0.18, flex: 0.26, gather: 0.42, leap: 0.055, top: 0.8, rock: 0.1, ahead: 0.12 }),
      gait({ at: 9, fall: [0.4, 0.45, 0, 0.11], stride: 2.75, hold: 0.42, holdF: 0.3, lift: 0.09, liftF: 0.105, trail: 0.8, hy: 0.36, hz: -0.17, pitch: 1.48, arch: 0.12, flex: 0.5, gather: 0.36, leap: 0.12, top: 0.74, rock: 0.06, ahead: 0.12 }),
    ],
    creep: gait({ ...LOW, fall: [0.44, 0.48, 0, 0.07], stride: 0.92, hold: 0.36, holdF: 0.3, lift: 0.06, liftF: 0.055, hy: 0.24, pitch: 1.1, arch: 0.24, flex: 0.22, gather: 0.42, leap: 0.05, top: 0.83, sway: 0 }),
    // On its haunches, knees up, forepaws tucked against its chest
    sit: pose({ hy: 0.17, hz: -0.12, pitch: 0.14, tip: 0, bend: 0.14, nod: -0.2, Fx: 0.13, Fy: 0.07, Fz: 0.1, Fr: -0.05, Hx: 0.05, Hy: 0.41, Hz: 0.15, Hf: 0.7, Hr: 1.1, ex: 0.9, ey: -0.6, ez: -0.2, kx: 0.7, ear: -0.05, tail: 0.35 }, ["cock", 0.08, 0.13, 0]),
    // Both paws down over the face, one after the other
    groom: pose({ nod: 0.3, lid: 0.75, Hx: 0.06, Hy: 0.85, Hz: 0.18, Hf: 0.9, Hr: -1.2, ex: 0.5, ey: -0.8, ez: -0.1, ear: 0.7 }, ["h0y", 0.055, 2.2, 0], ["h1y", 0.055, 2.2, 0.5], ["nod", 0.08, 2.2, 0.25], ["cock", 0.12, 0.55, 0]),
    sleep: pose({ ...LOAF, hy: 0.15, pitch: 1.22, bend: 0.2, nod: -1.18, ear: 1.5 }),
  },
  // Light and level: a trot that floats from one diagonal pair to the other, then a long flat gallop that folds and opens like a spring.
  Fox: {
    ...REST_, from: 3.6, two: two(1.04, 1.1, 0.6), mass: 0.9, swim: "paddle",
    // Nearly in one track. It climbs like something that would rather not, and pounces: hind legs tucked, back arched, nose first.
    wide: 0.45, toe: 0.02, climb: climb({ stride: 0.62, far: 0.2, tuck: 0.09, arms: 0.12, legs: 0.1, roll: 1.5, knee: 0.7, hips: 0.02 }), hang: hang({ swing: 1.15, sway: 1.3, apart: 0.05, kick: 1.3 }),
    leap: [pose({ pitch: 0.92, nod: -0.85, Hx: 0.045, Hy: 0.55, Hz: 0.3, Hr: 1.5, Fz: -0.4 }), pose({ hy: 0.5, pitch: 1.5, tip: 0.05, bend: 0.5, nod: -1.75, Hx: 0.04, Hy: 0.36, Hz: 0.36, Hr: 1.5, Fx: 0.07, Fy: 0.33, Fz: -0.12, Fr: 1.1 }), pose({ hy: 0.52, pitch: 1.95, tip: 0.5, bend: 0.2, nod: -1.75, Hx: 0.045, Hy: 0.1, Hz: 0.36, Fx: 0.07, Fy: 0.42, Fz: -0.3, Fr: 1.4 })],
    jump: [pose({ Hx: 0.06, Hy: 0.72, Hz: 0.2, Hf: 0.5, Hr: 1.2 }), pose({ pitch: 0.45, bend: 0.3, nod: -0.4, Hx: 0.055, Hy: 0.62, Hz: 0.26, Hf: 0.5, Hr: 1.3, Fx: 0.07, Fy: 0.34, Fz: -0.08, Fr: 0.9 }), pose({ pitch: 0.4, nod: -0.1, Hx: 0.07, Hy: 0.5, Hz: 0.28, Fx: 0.07 })],
    fidget: pose({ cock: 0.42, look: 0.3, nod: 0.08, ear: -0.1, bend: 0.08 }, ["cock", 0.1, 0.4, 0], ["wag", 0.2, 0.7, 0]),
    // Propped on both forepaws, brush round it
    bleary: pose({ ...HAUNCHED, pitch: 0.85, nod: -0.8, cock: 0.1, ear: 0.7, tail: 0.2, wag: -1 }),
    skid: pose({ pitch: -0.5, roll: 0.2, h0x: 0.2, h0y: 0.07, h0z: -0.22, look: -0.2, f0y: 0.2, f0z: 0.16, h1y: 0.62, h1x: -0.25, tail: 0.5 }),
    creep: gait({ ...LOW, stride: 0.92, hold: 0.44, lift: 0.07, liftF: 0.075, hy: 0.235, pitch: 1.2, sway: 0.01, bob: 0 }),
    four: [
      gait({ at: 5.6, fall: [0, 0.5, 0.5, 0], stride: 1.8, hold: 0.46, holdF: 0.36, lift: 0.05, liftF: 0.085, hy: 0.395, pitch: 1.44, bob: 0.016, flex: 0.02 }),
      gait({ at: 10, fall: [0, 0.09, 0.36, 0.47], stride: 3.05, hold: 0.44, holdF: 0.36, lift: 0.075, liftF: 0.11, trail: 1.1, hy: 0.375, pitch: 1.44, flex: 0.42, gather: 0.9, leap: 0.07, top: 0.84, rock: 0.05, ahead: 0.05 }),
    ],
    // On its haunches with the brush brought round its feet
    sit: pose({ hy: 0.13, hz: -0.17, pitch: 1, tip: -0.1, bend: 0.02, nod: -1, look: 0.18, cock: 0.05, Fx: 0.12, Fy: 0.06, Fz: 0, Fr: 0, Hx: 0.055, Hy: 0.055, h0z: 0.18, h1z: 0.15, Hf: 1, Hr: 0.15, ex: 0.3, ea: 1, kx: 0.5, tail: 0.2, wag: -1.1 }),
    // Still sitting, it licks a paw
    groom: pose({ hy: 0.13, hz: -0.17, pitch: 1, tip: -0.1, bend: 0.02, nod: -0.68, look: -0.15, lid: 0.8, Fx: 0.12, Fy: 0.06, Fz: 0, Fr: 0, h0x: 0.055, h0y: 0.055, h0z: 0.18, h0f: 1, h0r: 0.15, h1x: -0.03, h1y: 0.44, h1z: 0.29, ex: 0.3, ea: 1, kx: 0.5, tail: 0.2, wag: -1.1, ear: 0.4 }, ["h1y", 0.05, 1.6, 0], ["nod", 0.12, 1.6, 0.3]),
    stretch: pose({ hy: 0.38, hz: -0.22, pitch: 2.08, tip: 0.5, bend: 0.12, nod: -2.15, Fx: 0.09, Fy: 0.075, Fz: -0.2, Fr: 0, Hx: 0.08, Hy: 0.05, h0z: 0.36, h1z: 0.33, Hf: 1, Hr: 0, ex: 0.4, ea: 1, ear: 0.7, lid: 0.8, tail: 1.1 }, ["hz", 0.012, 0.7, 0], ["wag", 0.12, 0.9, 0]),
    // Paws on its knees and head hanging
    pant: pose({ hy: 0.36, hz: -0.13, pitch: 0.78, bend: 0.2, nod: -0.5, Fx: 0.115, Fy: 0.075, Fz: 0.02, Fr: 0, Hx: 0.12, Hy: 0.33, Hz: 0.12, Hf: 0.3, Hr: 1.1, ex: 1, ey: 0.2, ez: 0.1, kx: 0.35, ear: 1, tail: -0.1 }),
    sleep: pose({ ...CURL, f0x: 0.15, f0z: 0.2, wag: -1.7 }),
  },
  // Low and quiet: hips that sway over narrow steps, a back that folds and stretches, and a stalk with the tail held down.
  Cat: {
    ...REST_, from: 3.6, two: light(two(1.05, 0.45, 1.5)), mass: 1.05, swim: "paddle", breath: 0.85, sit: HAUNCH, stretch: BOW,
    // One long reach at a time, close to the wall. In the air it is as long as it can be.
    wide: 0.7, climb: climb({ stride: 0.8, far: 0.35, arms: 0.1, legs: 0.11, reach: 0.05, hug: 0.02, knee: 1, roll: 1.4, elbow: 0.5 }), hang: hang({ swing: 0.8, sway: 0.6, kick: 0.5, tuck: 0.5, apart: 0.06 }),
    leap: [pose({ pitch: 1.05, nod: -0.95, bend: 0, Hx: 0.07, Hy: 0.62, Hz: 0.42, Hr: 0.6, Fz: -0.55 }), pose({ pitch: 1.5, tip: 0.72, bend: 0, nod: -1.42, Hx: 0.07, Hy: 0.46, Hz: 0.5, Hr: 0.4, Fx: 0.07, Fy: 0.36, Fz: -0.55, Fr: 1.5, tail: 0.5 }), pose({ bend: 0.3, Hx: 0.07, Hy: 0.14, Hz: 0.36, Fy: 0.24, Fz: -0.05, Fr: 0.8, tail: 0.9 })],
    jump: [pose({ Hx: 0.1, Hy: 1.12, Hz: 0.16, Fx: 0.07, Fy: 0.03, Fz: -0.12, Fr: 1.2 }), pose({ Hx: 0.12, Hy: 0.86, Hz: 0.26, Fx: 0.08, Fy: 0.2, Fr: 0.7 }), pose({ pitch: 0.3, Hx: 0.13, Hy: 0.6, Hz: 0.26, Fy: 0.12, Fz: 0.04, tail: 0.8 })],
    // On all fours, claws out in front
    fidget: pose({ look: 0.35, tail: 0.5, ear: 0.25 }, ["wag", 0.6, 1, 0], ["tail", 0.2, 2, 0.2]),
    bleary: pose({ ...HAUNCHED, pitch: 0.7, hz: -0.12, bend: 0.12, nod: -0.75, ear: 0.7 }),
    skid: pose({ hy: 0.2, hz: -0.16, pitch: 1.02, tip: 0.2, bend: 0.1, nod: -0.95, roll: 0, twist: 0, f0x: 0.12, f0y: 0.08, f0z: 0.02, f0r: 0.1, f1x: -0.12, f1y: 0.08, f1z: 0.1, f1r: 0, h0x: 0.12, h0y: 0.06, h0z: 0.34, h0f: 1, h0r: 0.1, h1x: -0.12, h1y: 0.06, h1z: 0.3, h1f: 1, h1r: 0.1, ea: 1, kx: 0.8, tail: 0.9 }),
    four: [
      gait({ at: 5.4, fall: [0, 0.5, 0.42, 0.92], stride: 1.62, hold: 0.42, holdF: 0.33, lift: 0.045, liftF: 0.085, hy: 0.335, pitch: 1.47, bob: 0.006, flex: 0.02, sway: 0.012 }),
      gait({ at: 9, fall: [0, 0.05, 0.44, 0.54], stride: 2.7, hold: 0.42, holdF: 0.34, lift: 0.077, liftF: 0.112, trail: 0.85, hy: 0.335, pitch: 1.53, flex: 0.56, gather: 0.9, leap: 0.06, top: 0.24, rock: 0.03, ahead: 0.1 }),
    ],
    creep: gait({ ...LOW, fall: [0, 0.5, 0.22, 0.72], stride: 0.86, hold: 0.44, holdF: 0.34, lift: 0.06, liftF: 0.06, hy: 0.215, pitch: 1.16, sway: 0.026, bob: 0.002 }),
    stalk: pose({ tail: -0.3 }, ["wag", 0.3, 0.4, 0]),
    // It sits down to wash: lick the paw, then wipe
    groom: { set: [...HAUNCH.set, ...pose({ nod: -0.62, look: 0.2, lid: 0.8, h0x: 0.03, h0y: 0.47, h0z: 0.29, h0f: 0, ear: 0.4 }).set], move: [["h0y", 0.05, 1.5, 0], ["nod", 0.12, 1.5, 0.3]] },
    sleep: pose({ ...LOAF, wag: -1.3, tail: -0.45, ear: 0.4 }),
  },
  // Heavy and rolling: slow long strides with the feet hardly lifted, the head low and the weight over the shoulders. The gallop rocks like a chair.
  Bear: {
    ...REST_, from: 3.2, two: two(1.08, 1.1, 2.6).map((g, i) => ({ ...g, lift: g.lift * [0.35, 0.4, 0.45, 0.5][i], hy: g.hy - 0.008 })), mass: 2.2, bobtail: 1, swim: "paddle", breath: 0.75,
    // Pigeon-toed and broad. It hugs what it climbs and heaves itself up, and hardly leaves the ground when it jumps.
    wide: 1.25, toe: -0.28, climb: climb({ stride: 0.86, far: 0.2, hands: 0.14, feet: 0.14, arms: 0.23, legs: 0.17, reach: -0.05, tuck: 0.05, hug: 0.03, heave: 2.4, roll: 0.5, elbow: 1.4, knee: 1.6 }), hang: hang({ swing: 1.25, sway: 1, kick: 0.35, apart: 0.1 }),
    leap: [pose({ pitch: 1.1, nod: -1, Hy: 0.2, Hz: 0.26, Fy: 0.12, Fz: -0.3, Fr: 1.1 }), pose({ pitch: 1.3, bend: 0.1, nod: -1.25, Hy: 0.17, Hz: 0.3, Hr: 0.9, Fy: 0.15, Fz: -0.22, Fr: 0.8 }), pose({ Hx: 0.12, Hy: 0.1, Hz: 0.34, Fx: 0.12, Fy: 0.12, Fz: -0.06, Fr: 0.3 })],
    jump: [pose({ pitch: 0.2, Hx: 0.24, Hy: 0.66, Hz: 0.12, Fx: 0.12, Fy: 0.05, Fz: -0.06, Fr: 0.6 }), pose({ pitch: 0.16, bend: 0.12, Hx: 0.26, Hy: 0.74, Hz: 0.12, Fx: 0.13, Fy: 0.12, Fz: -0.02, Fr: 0.35 }), pose({ Hx: 0.28, Hy: 0.7, Hz: 0.12, Fx: 0.14, Fy: 0.09, Fz: 0.04, Fr: 0 })],
    // On its bottom, paws in the air
    // A good scratch of the belly
    fidget: pose({ pitch: -0.08, bend: 0.14, nod: 0.1, cock: 0.16, lid: 0.5, h0x: 0.03, h0y: 0.62, h0z: 0.2, ex: 1, ey: -0.2, ez: -0.2 }, ["h0y", 0.06, 2.3, 0], ["roll", 0.03, 0.5, 0]),
    // Half up on one elbow, a paw at its face and a leg in the air
    stir: pose({ hy: 0.13, hz: 0.24, pitch: -0.82, tip: -0.55, bend: 0.25, nod: 0.5, cock: 0.1, look: 0.1, f0x: 0.16, f0y: 0.075, f0z: 0.52, f0r: 0, f1x: -0.24, f1y: 0.34, f1z: 0.6, f1r: -0.6, h0x: 0.02, h0y: 0.5, h0z: 0.02, h0f: 0, h1x: -0.3, h1y: 0.06, h1z: -0.02, h1f: 0.8, h1r: 0.1 }, ["h0y", 0.05, 2.2, 0], ["f1y", 0.06, 1.6, 0]),
    // A heap: legs wide, one arm holding the rest of it up, the other paw on its belly. Its face stays clear, because this is it looking for you.
    bleary: woken({ hy: 0.165, hz: -0.06, bend: 0.2, roll: 0.5, f0x: 0.22, f1x: -0.24, h1x: -0.31, h1z: -0.06, h1y: 0.09, h0x: 0.02, h0y: 0.37, h0z: 0.15, ex: 0.9 }),
    skid: pose({ pitch: -0.3, bend: 0.25, nod: 0, f0x: 0.17, f0y: 0.13, f0z: 0.32, f0r: -0.7, f1x: -0.17, f1y: 0.12, f1z: 0.28, f1r: -0.7, h0x: 0.3, h0y: 0.72, h0z: 0.12, h0f: 0, h1x: -0.3, h1y: 0.68, h1z: 0.12, kx: 0.9 }, ["roll", 0.05, 1.7, 0]),
    creep: gait({ ...LOW, stride: 0.82, hold: 0.46, holdF: 0.38, lift: 0.03, liftF: 0.055, hy: 0.24, pitch: 1.12, sway: 0.05, bob: 0.008 }),
    four: [
      gait({ at: 4.6, fall: [0, 0.5, 0.2, 0.7], stride: 1.5, hold: 0.46, holdF: 0.4, lift: 0.018, liftF: 0.085, hy: 0.37, pitch: 1.4, bob: 0.014, sway: 0.05, rock: 0.045, top: 0.3 }),
      gait({ at: 8.6, fall: [0, 0.13, 0.42, 0.56], stride: 2.45, hold: 0.45, holdF: 0.4, lift: 0.045, liftF: 0.1, trail: 0.4, hy: 0.375, pitch: 1.4, arch: 0.06, flex: 0.2, gather: 0.9, leap: 0.065, top: 0.8, rock: 0.14, ahead: 0.05, sway: 0.014 }),
    ],
    // Slumped like a sack of apples, legs wide, one paw on its belly and one on its knee
    sit: pose({ hy: 0.165, hz: -0.1, pitch: -0.02, tip: -0.15, bend: 0.44, nod: -0.28, f0x: 0.2, f1x: -0.22, Fy: 0.07, f0z: 0.25, f1z: 0.2, Fr: -0.4, h0x: 0.05, h1x: -0.21, h0y: 0.31, h1y: 0.28, h0z: 0.1, h1z: 0, h0f: 0, h1f: 0.8, Hr: 0.5, ex: 1, ey: -0.1, ez: -0.3, kx: 1.1, tail: 0.35 }, ["roll", 0.02, 0.11, 0]),
    // Paws braced on its knees, shoulders heaving, head hanging
    pant: pose({ hy: 0.4, hz: -0.14, pitch: 0.78, bend: 0.3, nod: -0.55, Fx: 0.15, Fy: 0.075, Fz: 0.02, Fr: 0, h0x: 0.15, h1x: -0.15, Hy: 0.37, Hz: 0, Hf: 0.8, Hr: 0.7, ex: 1, ey: 0.3, ez: 0.1, kx: 0.5, ear: 1, tail: -0.1 }, ["hx", 0.012, 0.3, 0]),
    groom: pose({ hy: 0.44, nod: -0.25, lid: 0.8, cock: 0.2, h0x: 0.16, h0y: 0.95, h0z: -0.06, ex: 1, ey: 0.5, ez: 0.2 }, ["hy", 0.025, 1.4, 0], ["roll", 0.09, 1.4, 0.25], ["h0y", 0.05, 2.8, 0]),
    // Flat on its back: one knee up, the other leg sprawled, a paw on its chest where the stir can lift it to its face
    sleep: pose({ hy: 0.085, hz: 0.28, pitch: -1.5, tip: -0.66, bend: 0, nod: 0.38, look: 0.12, cock: 0.2, f0x: 0.12, f1x: -0.3, f0y: 0.075, f1y: 0.09, f0z: 0.5, f1z: 0.66, f0r: 0, f1r: -1.2, h0x: 0.12, h1x: -0.31, h0y: 0.24, h1y: 0.05, h0z: 0.05, h1z: -0.14, h0f: 0.35, h1f: 0.2, h0r: 2, ex: 1, ey: 0.1, ez: 0.3, kx: 0.3, lid: 1, ear: 0.3 }),
  },
  Mouse: {
    ...REST_, from: 2.4, two: two(1, 0.9).map((g, i) => ({ ...g, stride: [0.48, 0.8, 1.95, 3.3][i], lift: [0.08, 0.09, 0.19, 0.26][i] })), mass: 0.6, swim: "paddle", breath: 1.9,
    // It scurries up, and curls into a ball in the air.
    wide: 0.85, climb: climb({ stride: 0.78, far: 0.45, tuck: 0.07, hug: 0.02, arms: 0.12, legs: 0.12, roll: 0.6 }), hang: hang({ swing: 0.9, sway: 0.7, kick: 2.1, tuck: 0.6, apart: 0.06 }),
    leap: [pose({ Hx: 0.07, Hy: 0.5, Hz: 0.34 }), pose({ pitch: 1.2, tip: -0.15, bend: 0.62, nod: -1.35, Hx: 0.055, Hy: 0.36, Hz: 0.24, Hr: 1.4, Fx: 0.07, Fy: 0.28, Fz: 0, Fr: 0.6, tail: 0.6 }), pose({ Hx: 0.07, bend: 0.2 })],
    jump: [pose({ Hx: 0.08, Hy: 0.98, Hz: 0.2 }), pose({ pitch: 0.4, bend: 0.45, nod: -0.3, Hx: 0.06, Hy: 0.56, Hz: 0.22, Fx: 0.07, Fy: 0.36, Fz: 0.06, Fr: 0.4, tail: 0.5 }), pose({ Hx: 0.22, Hy: 0.8, Hz: 0.1 })],
    // Up on tiptoe to smell the air
    fidget: pose({ hy: 0.5, pitch: -0.05, nod: -0.3, Fr: 0.35, Fy: 0.11, Hx: 0.06, Hy: 0.68, Hz: 0.18, Hf: 0.5, Hr: 1.1, ex: 0.7, ey: -0.7, ez: -0.3 }, ["nod", 0.05, 4.6, 0], ["look", 0.4, 0.4, 0]),
    bleary: woken({ hy: 0.2, pitch: 0.2, roll: 0, cock: 0.12, Fx: 0.1, f0z: 0.05, f1z: 0.05, Fr: 0, h0x: 0.05, h1x: -0.05, h0y: 0.5, h1y: 0.5, h0z: 0.2, h1z: 0.2, Hf: 0.5, nod: 0.05, ex: 0.7, ey: -0.7, ez: -0.3, ear: 0.6 }),
    skid: pose({ pitch: -0.2, bend: 0.4, nod: -0.1, Fx: 0.08, Fy: 0.13, Fz: 0.2, Fr: -0.4, h0x: 0.1, h0y: 0.36, h0z: 0.2, h0f: 0, h1x: -0.1, h1y: 0.36, h1z: 0.2, h1f: 0, tail: 0.4 }),
    creep: gait({ ...LOW, fall: [0, 0.5, 0.42, 0.92], stride: 0.6, hold: 0.3, holdF: 0.26, lift: 0.04, liftF: 0.045, hy: 0.225, pitch: 1.02, arch: 0.26, sway: 0.008, bob: 0.006 }),
    // Little legs: a pattering trot, then bounds long enough for the eye to follow each one.
    four: [
      gait({ at: 3, fall: [0, 0.5, 0.45, 0.95], stride: 1.15, hold: 0.36, holdF: 0.28, lift: 0.041, liftF: 0.06, hy: 0.28, hz: -0.16, pitch: 1.24, arch: 0.18, bob: 0.007 }),
      gait({ at: 5.4, fall: [0, 0.5, 0.48, 0.98], stride: 2, hold: 0.42, holdF: 0.32, lift: 0.045, liftF: 0.068, hy: 0.285, hz: -0.16, pitch: 1.32, arch: 0.14, bob: 0.01 }),
      gait({ at: 8.4, fall: [0, 0.07, 0.48, 0.57], stride: 3.4, hold: 0.46, holdF: 0.34, lift: 0.068, liftF: 0.08, trail: 0.95, hy: 0.3, hz: -0.16, pitch: 1.36, arch: 0.12, flex: 0.42, gather: 0.92, leap: 0.09, top: 0.8, rock: 0.1, ahead: 0.1 }),
    ],
    // Up on its haunches with its paws at its chest; the same to wash its face; and on tiptoe to sniff the air.
    sit: pose({ hy: 0.2, hz: -0.1, pitch: 0.24, tip: 0, bend: 0.12, Fx: 0.1, Fy: 0.075, Fz: 0, Fr: 0, Hf: 0.5, Hr: 1.1, ex: 0.7, ey: -0.7, ez: -0.3, kx: 0.7, tail: 0.25, nod: -0.24, Hx: 0.055, Hy: 0.47, Hz: 0.2, ear: 0 }, ["nod", 0.02, 3.3, 0], ["look", 0.25, 0.19, 0]),
    groom: pose({ hy: 0.2, hz: -0.1, pitch: 0.24, tip: 0, bend: 0.12, Fx: 0.1, Fy: 0.075, Fz: 0, Fr: 0, Hf: 0.5, Hr: 1.1, ex: 0.7, ey: -0.7, ez: -0.3, kx: 0.7, tail: 0.25, nod: 0.25, lid: 0.8, Hx: 0.06, Hy: 0.76, Hz: 0.2, ear: 0.6 }, ["h0y", 0.08, 2.3, 0], ["h1y", 0.08, 2.3, 0.12], ["nod", 0.1, 2.3, 0.4], ["cock", 0.14, 0.45, 0]),
    stretch: pose({ hy: 0.53, hz: 0, pitch: -0.06, bend: -0.04, nod: -0.16, Fy: 0.14, Fz: 0.02, Fr: 0.5, Hx: 0.07, Hy: 0.72, Hz: 0.17, Hf: 0.5, Hr: 1.1, ex: 0.7, ey: -0.7, ez: -0.3, ear: -0.1, tail: -0.1 }, ["nod", 0.03, 3.3, 0], ["look", 0.55, 0.31, 0], ["cock", 0.08, 0.31, 0.2]),
    sleep: pose({ ...LOAF, hy: 0.125, hz: -0.1, pitch: 1.05, tip: 0.4, bend: 0.6, nod: -1.1, cock: 0.12, Fz: 0.06, Fx: 0.08, Hx: 0.06, Hy: 0.05, Hz: 0.24, tail: 0.38, wag: -1.7, ear: 0.9 }),
  },
  // One leap after another: a crouch, a kick, a long glide with the legs trailing, and down on the hands first.
  // Upright it lifts its knees as if the grass were wet.
  Frog: {
    ...REST_, from: 1.9, two: two(0.92, 1.6, 2.2).map((g, i) => ({ ...g, lift: [0.17, 0.21, 0.27, 0.3][i] })), mass: 0.8, swim: "frog", breath: 1.5, hop: 1,
    // Flat to the wall with its knees out, and spread in the air.
    wide: 1.35, toe: 0.35, ko: 1.3, climb: climb({ stride: 0.8, far: 0.2, arms: 0.21, legs: 0.22, tuck: 0.08, hips: -0.05, hug: 0.05, pitch: -0.12, roll: 0.8, elbow: 1.4, knee: 2.4, splay: 1 }), hang: hang({ swing: 1.1, kick: 0.5, apart: 0.16, tuck: 0.7, knee: 2.2 }),
    leap: [pose({ Hx: 0.13, Hy: 0.3, Hz: 0.06, Hr: 1.8, Fx: 0.1, Fz: -0.62 }), pose({ Hx: 0.17, Hy: 0.32, Hz: 0.2, Fx: 0.17, Fy: 0.36, Fz: -0.36, Fr: 1.4 }), pose({ Hx: 0.13, Fx: 0.18, Fz: 0.02, kl: 0.8 })],
    jump: [pose({ hy: 0.53, Fx: 0.08, Fy: 0.05, Fz: -0.14, Fr: 1.3, Hx: 0.2, Hy: 0.6, Hz: 0 }), pose({ Fx: 0.2, Fy: 0.36, Fz: 0.04, Fr: 0.5, kl: 0.9, Hx: 0.27, Hy: 0.8, Hz: 0.12 }), pose({ Fx: 0.17, Fy: 0.16, Fz: 0.05, Fr: 0, kl: 0.6, Hx: 0.22, Hy: 0.56, Hz: 0.2 })],
    // On its belly, legs out behind
    // Its throat goes
    fidget: pose({ hy: 0.43, nod: -0.12, lid: 0.15 }, ["puff", 0.07, 1.5, 0], ["nod", 0.03, 1.5, 0.1], ["lid", 0.25, 0.75, 0]),
    bleary: pose({ hy: 0.17, hz: -0.14, pitch: 0.75, tip: 0, spin: 0, twist: 0, look: 0, bend: 0.02, Fx: 0.17, Fy: 0.06, Fz: 0.02, Fr: 0, Hx: 0.15, Hy: 0.06, Hz: 0.2, Hf: 1, Hr: 0.2, ex: 1, ey: 0.1, ez: -0.2, kx: 1, nod: -0.6, cock: 0.15 }),
    skid: pose({ hy: 0.15, hz: -0.05, pitch: 1.5, tip: 0.6, bend: 0, nod: -1.5, roll: 0, twist: 0, f0x: 0.18, f0y: 0.14, f0z: -0.36, f0r: 1.3, f1x: -0.18, f1y: 0.14, f1z: -0.4, f1r: 1.3, h0x: 0.14, h0y: 0.08, h0z: 0.52, h0f: 1, h0r: 0, h1x: -0.14, h1y: 0.08, h1z: 0.48, h1f: 1, h1r: 0, ex: 1, kx: 1 }),
    creep: gait({ ...LOW, fall: [0, 0.5, 0.45, 0.95], stride: 0.84, hold: 0.42, lift: 0.045, liftF: 0.07, hy: 0.21, pitch: 0.96, sway: 0.03, bob: 0.004 }),
    four: [
      gait({ at: 2.4, fall: [0.04, 0.05, 0.82, 0.84], stride: 2, hold: 0.46, holdF: 0.24, lift: 0.03, liftF: 0.05, trail: 1, hy: 0.25, hz: -0.12, pitch: 1.0, flex: 0.12, gather: 0.12, leap: 0.17, top: 0.56, rock: 0.2, ahead: 0.05 }),
      gait({ at: 5.6, fall: [0.04, 0.05, 0.82, 0.84], stride: 3.3, hold: 0.42, holdF: 0.24, lift: 0.036, liftF: 0.05, trail: 1.3, hy: 0.25, hz: -0.12, pitch: 1.1, flex: 0.14, gather: 0.12, leap: 0.27, top: 0.57, rock: 0.23, ahead: 0.06 }),
      gait({ at: 9, fall: [0.04, 0.05, 0.82, 0.84], stride: 4.4, hold: 0.42, holdF: 0.24, lift: 0.036, liftF: 0.05, trail: 1.3, hy: 0.25, hz: -0.12, pitch: 1.18, flex: 0.16, gather: 0.12, leap: 0.34, top: 0.57, rock: 0.23, ahead: 0.06 }),
    ],
    // Squatting, knees out, throat going. One hand wipes an eye, and a stretch is one long hind leg pushed right out behind.
    sit: pose({ hy: 0.17, hz: -0.14, pitch: 0.75, tip: 0, bend: 0.02, Fx: 0.17, Fy: 0.06, Fz: 0.02, Fr: 0, Hx: 0.13, Hy: 0.06, Hz: 0.22, Hf: 1, Hr: 0.2, ex: 1, ey: 0.1, ez: -0.2, kx: 1, nod: -0.72 }, ["puff", 0.025, 1.1, 0]),
    groom: pose({ hy: 0.17, hz: -0.14, pitch: 0.75, tip: 0, bend: 0.02, Fx: 0.17, Fy: 0.06, Fz: 0.02, Fr: 0, Hx: 0.13, Hy: 0.06, Hz: 0.22, Hf: 1, Hr: 0.2, ex: 1, ey: 0.1, ez: -0.2, kx: 1, nod: -0.5, cock: 0.12, lid: 0.7, h0x: 0.07, h0y: 0.63, h0z: 0.3, h0f: 0, h0r: 0 }, ["h0y", 0.06, 1.3, 0], ["h0x", 0.035, 1.3, 0.25], ["nod", 0.07, 1.3, 0.5], ["cock", 0.07, 1.3, 0]),
    stretch: pose({ hy: 0.23, hz: -0.1, pitch: 1.05, tip: 0, bend: 0.02, Fx: 0.17, Fy: 0.06, Fz: 0.02, Fr: 0, Hx: 0.13, Hy: 0.06, Hz: 0.3, Hf: 1, Hr: 0.2, ex: 1, ey: 0.1, ez: -0.2, kx: 1, nod: -1.05, f1x: -0.12, f1y: 0.13, f1z: -0.5, f1r: 1.25, lid: 0.8 }, ["f1z", 0.025, 0.6, 0], ["hz", 0.02, 0.6, 0.1], ["f1y", 0.012, 5, 0]),
    sleep: pose({ hy: 0.105, hz: -0.16, pitch: 1.42, tip: 0.5, bend: 0.06, nod: -1.36, cock: 0.1, Fx: 0.2, Fy: 0.055, Fz: 0.02, Fr: 0, Hx: 0.1, Hy: 0.045, Hz: 0.27, Hf: 1, Hr: 0.1, ex: 1, ey: 0.3, ez: -0.3, kx: 1, lid: 1 }),
    pant: { ...PANT, move: [["puff", 0.05, 2.2, 0]] },
  },
  // Low, wide and busy: quick short steps with a waddle in them, the shoulders digging and the nose near the ground.
  Badger: {
    ...REST_, from: 3.2, two: two(0.84, 0.9, 2.2).map((g, i) => ({ ...g, lift: g.lift * [0.35, 0.4, 0.45, 0.5][i], hy: g.hy - 0.012 })), mass: 1.4, bobtail: 1, swim: "paddle",
    // Broad and flat-footed. It digs its way up with its elbows out.
    wide: 1.25, toe: -0.06, climb: climb({ stride: 0.6, far: 0.3, arms: 0.19, legs: 0.17, reach: -0.06, tuck: 0.05, roll: 1.9, elbow: 1.5, knee: 1.7 }), hang: hang({ swing: 0.7, sway: 1.5, kick: 0.6, apart: 0.1, tuck: 0.3 }),
    leap: [pose({ pitch: 1.2, nod: -1.1, Hx: 0.13, Hy: 0.3, Hz: 0.3, Fx: 0.13, Fz: -0.36 }), pose({ pitch: 1.5, tip: 0.6, bend: 0, nod: -1.4, Hx: 0.17, Hy: 0.26, Hz: 0.36, Hr: 0.8, Fx: 0.16, Fy: 0.26, Fz: -0.42, Fr: 1.4 }), pose({ Hx: 0.14, Fx: 0.13, Fy: 0.18, Fz: -0.12 })],
    jump: [pose({ Hx: 0.23, Hy: 0.7, Hz: 0.12, Fx: 0.11, Fy: 0.05, Fr: 0.8 }), pose({ bend: 0.25, Hx: 0.25, Hy: 0.62, Hz: 0.16, Fx: 0.13, Fy: 0.2, Fz: 0, Fr: 0.5 }), pose({ Hx: 0.25, Hy: 0.62, Hz: 0.16, Fx: 0.13, Fy: 0.1 })],
    // Nose first, like down its own burrow
    // Nose to the ground
    fidget: pose({ hy: 0.38, hz: -0.14, pitch: 1.12, bend: 0.3, nod: -0.55, Hx: 0.15, Hy: 0.3, Hz: 0.16, ex: 0.9, ey: 0.2, kx: 0.4 }, ["nod", 0.08, 1.7, 0], ["look", 0.3, 0.55, 0]),
    bleary: woken({ hy: 0.165, pitch: 0.1, bend: 0.22, roll: 0.46, Fx: 0.18, f0z: 0.2, f1z: 0.14, Fr: -0.15, kx: 0.9, h0x: 0.16, h0y: 0.29, h0z: 0.06, h0f: 0.8, h0r: 0.6, h1x: -0.3 }),
    skid: pose({ hy: 0.18, hz: -0.1, pitch: 1.48, tip: 0.5, bend: 0.05, nod: -1.4, roll: 0, twist: 0, f0x: 0.15, f0y: 0.13, f0z: -0.34, f0r: 1.2, f1x: -0.15, f1y: 0.13, f1z: -0.4, f1r: 1.2, h0x: 0.14, h0y: 0.08, h0z: 0.42, h0f: 1, h0r: 0.2, h1x: -0.14, h1y: 0.08, h1z: 0.36, h1f: 1, h1r: 0.2, ex: 1.2, kx: 0.6 }),
    creep: gait({ ...LOW, stride: 0.68, hold: 0.36, holdF: 0.32, lift: 0.04, liftF: 0.06, hy: 0.23, pitch: 1.2, sway: 0.045, bob: 0.006 }),
    four: [
      gait({ at: 5, fall: [0, 0.5, 0.38, 0.88], stride: 1.4, hold: 0.42, holdF: 0.34, lift: 0.012, liftF: 0.06, hy: 0.31, hz: -0.17, pitch: 1.54, sway: 0.046, bob: 0.01, rock: 0.03, top: 0.25 }),
      gait({ at: 8.4, fall: [0, 0.14, 0.45, 0.58], stride: 2.1, hold: 0.44, holdF: 0.36, lift: 0.035, liftF: 0.083, trail: 0.4, hy: 0.31, hz: -0.17, pitch: 1.5, arch: 0.04, flex: 0.24, gather: 0.9, leap: 0.045, top: 0.8, rock: 0.12, ahead: 0.08, sway: 0.016 }),
    ],
    // Bent forward over its knees, elbows out
    sit: pose({ hy: 0.165, hz: -0.12, pitch: 0.22, tip: 0, bend: 0.3, nod: -0.4, Fx: 0.17, Fy: 0.07, f0z: 0.17, f1z: 0.12, Fr: -0.15, Hy: 0.3, h0x: 0.2, h1x: -0.2, h0z: 0.02, h1z: -0.02, Hf: 0.8, Hr: 0.6, ex: 1, ey: 0.2, ez: -0.1, kx: 0.9, tail: 0.35 }),
    // Down on its knuckles until it has its breath back
    pant: pose({ hy: 0.26, hz: -0.18, pitch: 1.12, bend: 0.32, nod: -0.95, Fx: 0.14, Fy: 0.075, Fz: 0, Fr: 0, h0x: 0.12, h1x: -0.13, Hy: 0.07, h0z: 0.23, h1z: 0.17, Hf: 0.8, Hr: 0.6, ex: 1, ey: 0.2, ez: -0.3, kx: 0.7, ear: 1, tail: -0.1 }, ["nod", 0.03, 1.1, 0]),
    // A good long scratch of the belly
    groom: pose({ hy: 0.455, pitch: -0.08, bend: 0.16, nod: 0.25, lid: 0.7, cock: 0.12, h0x: 0.05, h0y: 0.6, h0z: 0.17, h1x: -0.2, h1y: 0.62, h1z: 0.06, ex: 1, ey: -0.2, ez: -0.2, ear: 0.5 }, ["h0y", 0.045, 3.4, 0], ["h0x", 0.015, 3.4, 0.25], ["roll", 0.03, 0.6, 0]),
    // On its belly, chin on the ground and hind feet kicked out behind
    sleep: pose({ hy: 0.115, hz: -0.1, pitch: 1.52, tip: 0.66, bend: 0, nod: -1.45, look: 0.25, cock: 0.14, f0x: 0.2, f1x: -0.17, f0y: 0.187, f1y: 0.185, f0z: -0.42, f1z: -0.46, f0r: 1.2, f1r: 1.15, Hx: 0.17, Hy: 0.045, h0z: 0.34, h1z: 0.29, Hf: 1, Hr: 0, ex: 1, ey: 0.2, ez: -0.2, kx: 5, lid: 1, ear: 0.8 }),
    stretch: pose({ hy: 0.36, hz: -0.2, pitch: 1.86, tip: 0.55, bend: 0.12, nod: -1.85, Fx: 0.11, Fy: 0.075, Fz: -0.18, Fr: 0, h0x: 0.1, h1x: -0.12, Hy: 0.05, h0z: 0.4, h1z: 0.36, Hf: 1, Hr: 0, ex: 0.5, ea: 1, ear: 0.7, lid: 0.8, tail: 1.1 }, ["hx", 0.02, 0.45, 0]),
  },
  // Humped: the back stays round and the rump rides higher than the shoulders.
  // It paces: both legs of one side go nearly together, so the body rolls from side to side over them.
  Raccoon: {
    ...REST_, from: 4.4, two: two(0.94, 0.9, 1.9), mass: 1.05, swim: "paddle", breath: 1.1,
    // Up a wall as if it were a ladder, hand and opposite foot. It feels ahead with its fingers when it creeps.
    toe: -0.08, climb: climb({ stride: 0.74, far: 0.25, arms: 0.11, legs: 0.09, tuck: 0.12, hug: -0.05, pitch: 0.12, roll: 0.5, elbow: 0.5, knee: 0.5 }), hang: hang({ swing: 0.9, sway: 0.8, kick: 1.2, tuck: 0.8, apart: 0.09 }),
    leap: [pose({ Hx: 0.12, Hy: 0.55, Hz: 0.36, Hr: 0.4 }), pose({ pitch: 1.35, tip: -0.05, bend: 0.5, nod: -1.45, Hx: 0.15, Hy: 0.4, Hz: 0.42, Hr: 0.3, Fx: 0.12, Fy: 0.26, Fz: -0.12, Fr: 0.9 }), pose({ Hx: 0.12, bend: 0.3, Fy: 0.22 })],
    jump: [pose({ Hx: 0.17, Hy: 1.1, Hz: 0.14 }), pose({ bend: 0.35, Hx: 0.18, Hy: 0.92, Hz: 0.24, Fx: 0.11, Fy: 0.3, Fz: 0.04, Fr: 0.4 }), pose({ Hx: 0.2, Hy: 0.72, Hz: 0.24 })],
    // Rubbing its paws together
    fidget: pose({ pitch: 0.1, bend: 0.16, nod: 0.1, h0x: 0.025, h1x: -0.025, h0y: 0.62, h1y: 0.6, h0z: 0.21, h1z: 0.21, ex: 1, ey: -0.6, ez: -0.3 }, ["h0y", 0.025, 2.2, 0], ["h1y", 0.025, 2.2, 0.5], ["h0z", 0.025, 2.2, 0.25], ["h1z", 0.025, 2.2, 0.75], ["look", 0.25, 0.4, 0]),
    bleary: woken({ hy: 0.16, pitch: 0.12, bend: 0.28, h0x: -0.02, h0y: 0.42, h0z: 0.19, nod: 0.05, wag: 0.5 }),
    skid: pose({ pitch: -0.5, nod: 0.25, h0x: 0.24, h0y: 0.8, h0z: 0.02, h0f: 0, h1x: -0.24, h1y: 0.8, h1z: 0.02, Fy: 0.1, Fz: 0.28 }, ["h0y", 0.05, 2.6, 0], ["h1y", 0.05, 2.6, 0.5]),
    creep: gait({ ...LOW, fall: [0, 0.5, 0.18, 0.68], stride: 0.74, hold: 0.4, holdF: 0.3, lift: 0.045, liftF: 0.1, hy: 0.265, pitch: 1.12, arch: 0.3, sway: 0.02 }),
    four: [
      gait({ at: 5.4, fall: [0, 0.5, 0.12, 0.62], stride: 1.5, hold: 0.46, holdF: 0.32, lift: 0.05, liftF: 0.075, hy: 0.41, hz: -0.15, pitch: 1.62, arch: 0.42, bob: 0.012, sway: 0.032 }),
      gait({ at: 9, fall: [0, 0.14, 0.4, 0.56], stride: 2.35, hold: 0.46, holdF: 0.34, lift: 0.072, liftF: 0.098, trail: 0.5, hy: 0.42, hz: -0.15, pitch: 1.56, arch: 0.42, flex: 0.22, gather: 0.92, leap: 0.06, top: 0.84, rock: 0.07, ahead: 0.1, sway: 0.012 }),
    ],
    // Its paws are never still: rolled over each other in front of the chest, one coming up as the other goes down
    groom: pose({ pitch: 0.12, bend: 0.2, nod: 0.18, h0x: 0.03, h1x: -0.03, h0y: 0.7, h1y: 0.67, h0z: 0.21, h1z: 0.21, ex: 1, ey: -0.6, ez: -0.3, lid: 0.3 }, ["h0y", 0.028, 2.4, 0], ["h1y", 0.028, 2.4, 0.5], ["h0z", 0.026, 2.4, 0.25], ["h1z", 0.026, 2.4, 0.75], ["cock", 0.1, 0.4, 0], ["nod", 0.05, 0.6, 0.2]),
    sit: pose({ hy: 0.16, hz: -0.08, pitch: 0.08, tip: -0.2, bend: 0.32, nod: -0.24, Fx: 0.14, Fy: 0.07, f0z: 0.25, f1z: 0.21, Fr: -0.3, h0x: 0.035, h1x: -0.035, h0y: 0.36, h1y: 0.34, Hz: 0.2, Hf: 0, ex: 1, ey: -0.6, ez: -0.3, kx: 0.7, tail: 0.35, wag: 0.5 }, ["h0y", 0.016, 1.1, 0], ["h1y", 0.016, 1.1, 0.5], ["cock", 0.07, 0.23, 0]),
    // One paw on a knee, the other on its chest
    pant: pose({ hy: 0.38, hz: -0.12, pitch: 0.72, bend: 0.26, nod: -0.5, Fx: 0.115, Fy: 0.075, Fz: 0.02, Fr: 0, h0x: 0.12, h0y: 0.35, h0z: 0.12, h0f: 0.3, h0r: 1.1, h1x: -0.02, h1y: 0.5, h1z: 0.2, h1f: 0, ex: 1, ey: 0.1, ez: 0.1, kx: 0.35, ear: 1, tail: -0.1 }),
    sleep: pose({ ...CURL, Hy: 0.1, hy: 0.135, spin: 0.7, twist: 0.85, look: 1.6, bend: 0.25, tail: 0.3, wag: -1.7 }),
  },
};

// The gait for this speed, blended into out.
export function pick(list, speed, out) {
  let i = 0; while (i < list.length - 2 && speed > list[i + 1].at) i++;
  const a = list[i], b = list[Math.min(i + 1, list.length - 1)], k = b === a ? 0 : Math.min(1, Math.max(0, (speed - a.at) / (b.at - a.at) * 1.7 - 0.35)); // each gait holds for a while on either side of its speed
  for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * k;
  return out;
}
