// Rooms without a game server. One player's browser runs the referee (shared/room.js);
// everyone else connects straight to it over WebRTC. PeerJS's free public broker is used
// only to introduce the browsers to each other. No game data passes through it.
//
// Each friend has two lines to the host. What must arrive goes over the first, in order.
// Positions go over the second, where a late one never holds up the next.
import { Peer } from "peerjs";
import { Room, RULES } from "../shared/room.js";
import { VERSION } from "../shared/world.js";

const EDITION = `${VERSION}.${RULES}`, PREFIX = `thistle-${EDITION.replace(".", "-")}-`, ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = (n = 5) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => ABC[v % ABC.length]).join("");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
    const code = newCode(), peer = new Peer(PREFIX + code), links = new Map(), keys = new Map();
    peer.once("error", (e) => (peer.destroy(), e.type === "unavailable-id" && tries < 3 ? host(name, opts, on, tries + 1).then(ok, no) : no(new Error(friendly(e)))));
    peer.once("open", () => {
      peer.removeAllListeners("error");
      peer.on("error", () => {});
      // Losing the broker does not end the game; reconnect so late joiners can still find it.
      peer.on("disconnected", () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
      const room = new Room((id, m) => {
        if (id === "host") return on(structuredClone(m));
        const l = links.get(id); if (!l) return;
        // Skip a position update if the line is backed up; never skip anything else.
        if (m.type === "snap") { const c = l.fast?.open ? l.fast : l.main; if (c.open && !(c.dataChannel?.bufferedAmount > 60000)) c.send(m); }
        else if (l.main.open) l.main.send(m);
      }, opts);
      room.join("host", name, opts.look, opts.kind);
      peer.on("connection", (c) => {
        let budget = 120, id = null, heard = Date.now();
        const mine = () => id && links.get(id)?.main === c;
        // Gone without a word: keep their place, in case they are back in a moment.
        const drop = (bye = false) => { clearInterval(refill); if (!mine()) return; links.get(id).fast?.close(); links.delete(id); if (bye) keys.delete(id), room.leave(id); else room.lose(id); };
        const refill = setInterval(() => { budget = 120; if (Date.now() - heard > 12000) (c.close(), drop()); }, 1000);
        c.on("data", (m) => {
          heard = Date.now();
          if (--budget < 0 || !m || typeof m !== "object") return;
          if (m.type === "join" && !id) {
            if (m.version !== EDITION) return c.send({ type: "stale" });
            const known = typeof m.key === "string" && [...keys].find(([, k]) => k === m.key)?.[0];
            if (known && room.players.has(known)) { id = known; const old = links.get(id); links.set(id, { main: c }); old?.main.close(); c.send({ type: "key", key: m.key }); return void room.back(id); }
            id = "p" + newCode(10); const key = newCode(20); links.set(id, { main: c });
            if (room.players.size < 8) keys.set(id, key), c.send({ type: "key", key });
            room.join(id, m.name, m.look, m.kind);
            if (!room.players.has(id)) links.delete(id), (id = null);
          } else if (m.type === "fast" && !id) {
            // The second line, once they have shown whose it is
            const owner = typeof m.key === "string" && [...keys].find(([, k]) => k === m.key)?.[0], l = links.get(owner); if (!l) return c.close();
            clearInterval(refill); l.fast = c; c.removeAllListeners("data"); let left = 60, since = Date.now();
            c.on("data", (m) => { if (Date.now() - since > 1000) (left = 60), (since = Date.now()); if (--left >= 0 && m?.type === "state" && links.get(owner)?.fast === c) room.receive(owner, m); });
          } else if (m.type === "bye") (drop(true), c.close());
          else if (mine()) room.receive(id, m);
        });
        c.on("close", () => drop());
        c.on("error", () => drop());
      });
      const stop = ticker((dt) => room.tick(dt));
      ok({ send: (m) => room.receive("host", m), close: () => (stop(), peer.destroy()), room, code });
    });
  });
}

// on also hears { type: "link", up } when the line drops and when it is back.
export function join(code, name, me, on, onLost) {
  code = code.toUpperCase();
  let peer = null, main = null, fast = null, key = null, over = false, beat = 0;
  const open = () => new Promise((ok, no) => {
    const p = (peer = new Peer()), timer = setTimeout(() => fail({}), key ? 7000 : 20000); let live = false;
    const fail = (e) => { clearTimeout(timer); if (live) return; p.destroy(); no(new Error(friendly(e))); };
    p.on("error", fail);
    p.once("open", () => {
      const c = p.connect(PREFIX + code, { reliable: true, serialization: "json" }); let heard = Date.now();
      c.on("open", () => {
        live = true; clearTimeout(timer); main = c;
        c.send({ type: "join", name, look: me.look, kind: me.kind, version: EDITION, key });
        beat = setInterval(() => { if (c.open) c.send({ type: "beat" }); if (Date.now() - heard > 9000) gone(); }, 2000);
        ok();
      });
      const gone = () => { if (!live || main !== c) return; clearInterval(beat); main = fast = null; p.destroy(); if (!over) again(); };
      c.on("data", (m) => {
        heard = Date.now();
        if (m?.type === "key") { key = m.key; const f = p.connect(PREFIX + code, { reliable: false, serialization: "json" }); f.on("open", () => (f.send({ type: "fast", key }), (fast = f))); f.on("data", (m) => ((heard = Date.now()), on(m))); f.on("close", () => fast === f && (fast = null)); f.on("error", () => {}); return; }
        on(m);
      });
      c.on("close", gone); c.on("error", gone);
    });
  });
  // The host holds a place for 25 seconds.
  async function again() {
    on({ type: "link", up: false });
    for (const end = Date.now() + 22000; Date.now() < end && !over; await wait(900)) try { await open(); if (over) return peer.destroy(); return on({ type: "link", up: true }); } catch {}
    if (!over) (over = true), onLost();
  }
  return open().then(() => ({
    send: (m) => { if (m.type === "look") Object.assign(me, m); const c = m.type === "state" && fast?.open ? fast : main; if (c?.open) c.send(m); },
    close: () => { over = true; clearInterval(beat); if (main?.open) main.send({ type: "bye" }); const p = peer; setTimeout(() => p?.destroy(), 150); },
    drop: () => peer?.destroy(), // for tests: as if the network had gone
    get fast() { return !!fast?.open; }, code,
  }));
}
