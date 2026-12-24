// Learn by doing: one thing at a time, on a real island, ending with a small search.
const $ = (id) => document.getElementById(id), { hypot } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
export class Lessons {
  constructor(api) {
    this.api = api; this.i = -1; this.seen = new Set(); this.target = null;
    const w = api.world(), near = (list, from, lo = 6, hi = 400) => list.filter((q) => { const d = flat(q, from); return d >= lo && d <= hi; }).sort((a, b) => flat(a, from) - flat(b, from))[0];
    let turned = 0, yaw = api.look();
    this.steps = [
      { h: "Look around", p: "Use {look} to look around. This whole island is yours to explore.", ok: () => { turned += Math.abs(Math.sin(api.look() - yaw)); yaw = api.look(); return turned > 2; } },
      { h: "Take a walk", p: "Use {move}. Keep going and you will start to sprint.", go: (b) => (this.from = { x: b.x, z: b.z }), ok: (b) => flat(b, this.from) > 14 },
      { h: "Jump", p: "Press {jump}. Hold it longer to jump higher.", ok: (b) => b.mode === "air" && b.vy > 3 },
      { h: "Climb", p: "Walk to the light, then keep walking into the wall. You can climb nearly anything: houses, trees, towers and cliffs.", at: (b) => near(w.things.filter((q) => q.k.kind === "cottage"), b, 0), go: (b) => (this.y = null), ok: (b) => { if (b.mode === "climb") this.y ??= b.y; return this.y !== null && b.mode !== "air" && b.y > this.y + 2.2; } },
      { h: "Glide", p: "Jump off, then press {jump} again in the air. Your leaf opens and carries you a long way. {drop} closes it, and you drop.", go: () => (this.t = 0), ok: (b, dt) => (this.t += b.mode === "glide" ? dt : 0) > 1.4 },
      { h: "Ride the wind", p: "Rising air lifts you by itself. Step into the light, then let go of everything.", at: (b) => near(w.updrafts, b, 0), go: () => (this.y = null), ok: (b) => { const u = this.target; if (u && flat(b, u) < u.r + 2) this.y = Math.max(this.y ?? -99, b.y - u.y); return this.y > 14; } },
      { h: "Take hold of a rope", p: "Jump up at the rope end, or walk into it. Then push forward to travel along it. Turn around to go back the other way. {drop} lets go.", at: (b) => { const ends = w.ropes.filter((q) => !q.steep).flatMap((q) => [[q.a, q.b], [q.b, q.a]]).filter(([a]) => a.y - w.height(a.x, a.z) < 4.5).map(([a]) => ({ ...a, y: w.height(a.x, a.z) })); return near(ends, b, 0); }, go: () => (this.t = 0), ok: (b, dt) => (this.t += b.mode === "zip" && hypot(b.vx, b.vy, b.vz) > 1 ? dt : 0) > 3 },
      { h: "Hide", p: "Go to the light and press {hide}, then keep still. In bushes and long grass you are all but invisible. Walk to crawl, hold {jump} to peek out, and press {hide} again to stand.", at: (b) => near(w.spots.filter((q) => ["bush", "grass"].includes(q.owner)), b, 0) || near(w.bushes, b, 0), go: () => (this.t = 0), ok: (b, dt) => (this.t += api.tucked() ? dt : 0) > 2.5 },
      { h: "Open the map", p: "Open the map with {map}. Zoom in, set a marker, and find the campfires. Then close it again.", ok: () => this.seen.has("map") && $("bigmap").hidden },
      { h: "Now find them", p: "Three critters are hiding. Follow the arrow to a ring of orange light. One of them is somewhere inside it, and your wisp warms as you get closer. Press {use} to ask your wisp the way. Find one to finish.", go: () => api.send({ type: "start" }), ok: () => api.room().players.some((q) => q.role === "found") },
    ];
    this.next();
  }
  note(what) { this.seen.add(what); }
  next() {
    const s = this.steps[++this.i];
    if (!s) { this.api.toast("That is everything. Keep searching, or open the menu and invite a friend.", 7); this.api.hats(); return this.api.done(); }
    const b = this.api.body(); this.target = s.at ? s.at(b) : null; s.go?.(b); this.wait = 0.6; this.done = false; this.age = 0;
    $("lesson").hidden = false; $("lesson").children[0].textContent = s.h; this.words();
  }
  words() { const s = this.steps[this.i]; if (s) $("lesson").children[1].textContent = this.api.say(s.p); }
  skip() { this.next(); }
  tick(dt) {
    const s = this.steps[this.i], b = this.api.body(); if (!s) return;
    this.age += dt;
    const d = this.target && flat(b, this.target);
    $("lesson").children[2].textContent = `${this.i + 1} of ${this.steps.length}${d > 4 ? `. ${Math.round(d)} metres to the light` : ""}. ${this.api.say("Press {start} to skip this one.")}`;
    if (!this.done && this.age > 0.4 && s.ok(b, dt)) (this.done = true), this.api.chime(), ($("lesson").children[0].textContent = "Nicely done");
    if (this.done && (this.wait -= dt) < 0) this.next();
  }
}
