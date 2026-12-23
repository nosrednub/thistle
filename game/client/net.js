// Rooms without a game server. One player's browser runs the referee (shared/room.js);
// everyone else connects straight to it over WebRTC. PeerJS's free public broker is used
// only to introduce the browsers to each other. No game data passes through it.
import { Peer } from "peerjs";
import { Room } from "../shared/room.js";
import { VERSION } from "../shared/world.js";

const PREFIX = `hideseekers-v${VERSION}-`, ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => ABC[v % ABC.length]).join("");
// Timers in a background tab are slowed to one a second; a worker's are not.
const ticker = (fn) => {
  const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 25)"], { type: "text/javascript" })), w = new Worker(url);
  let last = performance.now();
  w.onmessage = () => {
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    fn(dt);
  };
  return () => (w.terminate(), URL.revokeObjectURL(url));
};
const friendly = (e) => ({
  "peer-unavailable": "No room with that code. Check it, or ask the host to keep their tab open.",
  "network": "Could not reach the introduction service. Check your connection.",
  "browser-incompatible": "This browser does not support direct connections.",
}[e.type] || "The connection failed. Some work and school networks block direct connections.");

export function solo(name, opts, on) {
  const room = new Room((id, m) => on(structuredClone(m)), opts);
  room.join("me", name, opts.look, opts.kind);
  const stop = ticker((dt) => room.tick(dt));
  return { send: (m) => room.receive("me", m), close: stop, room, code: null };
}

export function host(name, opts, on, tries = 0) {
  return new Promise((ok, no) => {
    const code = newCode(), peer = new Peer(PREFIX + code), links = new Map();
    peer.once("error", (e) => (peer.destroy(), e.type === "unavailable-id" && tries < 3 ? host(name, opts, on, tries + 1).then(ok, no) : no(new Error(friendly(e)))));
    peer.once("open", () => {
      peer.removeAllListeners("error");
      peer.on("error", () => {});
      // Losing the broker does not end the game; reconnect so late joiners can still find it.
      peer.on("disconnected", () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
      const room = new Room((id, m) => {
        if (id === "host") return on(structuredClone(m));
        const c = links.get(id);
        // Skip position updates for a link that is backed up; never skip events.
        if (c?.open && !(m.type === "snap" && c.dataChannel?.bufferedAmount > 60000)) c.send(m);
      }, opts);
      room.join("host", name, opts.look, opts.kind);
      peer.on("connection", (c) => {
        const id = "p" + newCode() + newCode();
        let budget = 80, joined = false, heard = Date.now();
        const drop = () => {
          clearInterval(refill);
          links.delete(id);
          if (joined) room.leave(id);
          joined = false;
        };
        const refill = setInterval(() => {
          budget = 80;
          if (Date.now() - heard > 25000) (c.close(), drop());
        }, 1000);
        c.on("data", (m) => {
          heard = Date.now();
          if (--budget < 0 || !m || typeof m !== "object") return;
          if (m.type === "join" && !joined) {
            if (m.version !== VERSION) return c.send({ type: "stale" });
            links.set(id, c);
            joined = room.players.size < 8;
            room.join(id, m.name, m.look, m.kind);
          } else if (joined) room.receive(id, m);
        });
        c.on("close", drop);
        c.on("error", drop);
      });
      const stop = ticker((dt) => room.tick(dt));
      ok({ send: (m) => room.receive("host", m), close: () => (stop(), peer.destroy()), room, code });
    });
  });
}

export function join(code, name, { look, kind }, on, onLost) {
  return new Promise((ok, no) => {
    const peer = new Peer();
    let live = false, done = false;
    const fail = (e) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      peer.destroy();
      live ? onLost() : no(new Error(friendly(e)));
    };
    const timer = setTimeout(() => fail({}), 20000);
    peer.on("error", (e) => !live && fail(e));
    peer.once("open", () => {
      const c = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: "json" });
      let beat;
      c.on("open", () => {
        live = true;
        clearTimeout(timer);
        c.send({ type: "join", name, look, kind, version: VERSION });
        beat = setInterval(() => c.open && c.send({ type: "beat" }), 3000);
        ok({ send: (m) => c.open && c.send(m), close: () => ((done = true), clearInterval(beat), peer.destroy()), code: code.toUpperCase() });
      });
      c.on("data", on);
      c.on("close", () => (clearInterval(beat), fail({})));
    });
  });
}
