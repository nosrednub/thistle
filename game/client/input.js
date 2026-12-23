// Keyboard, mouse and gamepad, reduced to one shape for the controller.
const KEYS = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", Space: "jump", KeyE: "act", KeyQ: "slip", KeyM: "map", Tab: "map", Enter: "start", Digit1: "c1", Digit2: "c2", Digit3: "c3" };
const PAD = { 0: "jump", 2: "act", 3: "use", 4: "slip", 8: "map", 9: "menu", 12: "start", 13: "c1", 14: "c2", 15: "c3" };

export class Input {
  constructor(canvas) {
    this.down = new Set();
    this.hits = new Set();
    this.padDown = new Set();
    this.mx = this.my = 0;
    this.sens = +(localStorage.sens || 1);
    this.pad = false;
    this.canvas = canvas;
    this.active = false;
    addEventListener("keydown", (e) => {
      if (!this.active || e.target.closest?.("input,select") || e.metaKey || e.ctrlKey) return;
      const k = KEYS[e.code];
      if (!k) return;
      e.preventDefault();
      this.pad = false;
      if (!e.repeat) this.hits.add(k);
      this.down.add(k);
    });
    addEventListener("keyup", (e) => this.down.delete(KEYS[e.code]));
    addEventListener("blur", () => this.down.clear());
    canvas.addEventListener("mousedown", (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === canvas) return e.button === 0 && this.hits.add("use");
      this.lock();
      this.drag = true;
    });
    addEventListener("mouseup", () => (this.drag = false));
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas && !this.drag) return;
      // Browsers occasionally report one huge jump; ignore it.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.mx += e.movementX * 0.0023 * this.sens;
      this.my += e.movementY * 0.0023 * this.sens;
    });
  }
  lock() {
    try {
      this.canvas.requestPointerLock()?.catch?.(() => {});
    } catch {}
  }
  // Once per rendered frame
  poll(dt) {
    let x = 0, y = 0;
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected && g.mapping === "standard");
    if (p && this.active && document.hasFocus()) {
      const dz = (a, b) => {
        const l = Math.hypot(a, b), k = l < 0.16 ? 0 : (Math.min(1, l) - 0.16) / 0.84 / l;
        return [a * k, b * k];
      };
      const [lx, ly] = dz(p.axes[0], p.axes[1]), [rx, ry] = dz(p.axes[2], p.axes[3]);
      x = lx; y = -ly;
      this.mx += rx * Math.abs(rx) * 3.6 * dt * this.sens;
      this.my += ry * Math.abs(ry) * 2.4 * dt * this.sens;
      if (lx || ly || rx || ry) this.pad = true;
      for (const [i, k] of Object.entries(PAD)) {
        const on = p.buttons[i]?.pressed, id = i + k;
        if (on && !this.padDown.has(id)) (this.padDown.add(id), this.hits.add(k), (this.pad = true));
        else if (!on) this.padDown.delete(id);
      }
    } else this.padDown.clear();
    const d = (k) => this.is(k);
    x += (d("right") ? 1 : 0) - (d("left") ? 1 : 0);
    y += (d("up") ? 1 : 0) - (d("down") ? 1 : 0);
    const l = Math.max(1, Math.hypot(x, y));
    this.r = x / l;
    this.f = y / l;
    const look = [this.mx, this.my];
    this.mx = this.my = 0;
    return look;
  }
  is(k) {
    return this.down.has(k) || [...this.padDown].some((q) => q.replace(/^\d+/, "") === k);
  }
  // True once per press
  hit(k) {
    return this.hits.delete(k);
  }
}
