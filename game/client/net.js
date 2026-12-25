// Rooms without a game server. One player's browser runs the referee (shared/room.js);
// everyone else connects straight to it over WebRTC. PeerJS's free public broker is used
// only to introduce the browsers to each other. No game data passes through it.
//
// Each friend has two lines to the host. What must arrive goes over the first, in order.
// Positions go over the second, where a late one never holds up the next.
//
// The room's address does not mention the version. Somebody with an older page open finds the
// room all the same, and whichever of the two pages is older then fetches the new one (fresh.js).
import { Peer } from "peerjs";
import { Room, RULES } from "../shared/room.js";
import { VERSION } from "../shared/world.js";

const EDITION = `${VERSION}.${RULES}`, PREFIX = "thistle-room-", ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
// Is that edition later than this one?
export const later = (e) => { const [a, b] = String(e).split(".").map(Number), [c, d] = EDITION.split(".").map(Number); return a > c || (a === c && b > d); };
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
  "peer-unavailable": "No room with that code. Check the letters, and ask the host to keep Thistle open on their screen.",
  "network": "Could not reach the introduction service. Check your connection.",
  "browser-incompatible": "This browser does not support direct connections.",
  "blocked": "The room is there, but your two networks will not connect to each other. Try the same Wi-Fi, or a phone's hotspot. Work, school and hotel networks are the usual cause.",
}[e.type] || "The connection failed. Check that you are both online and try again.");

// Can a stranger find this room and get in? Goes the whole way round, as a friend would: out to the
// introduction service, back to the host, and a message each way. It cannot speak for their network.
export function check(code, limit = 12000) {
  return new Promise((ok) => {
    const p = new Peer(), from = Date.now(); let stage = "service", again = 0; const end = (r) => { clearTimeout(t); clearTimeout(again); p.destroy(); ok({ ok: false, stage, ms: Date.now() - from, ...r }); }, t = setTimeout(end, limit);
    const go = () => { stage = "room"; const c = p.connect(PREFIX + code, { reliable: true, serialization: "json" }); c.on("open", () => ((stage = "link"), c.send({ type: "hello" }))); c.on("data", (m) => m?.type === "hi" && end({ ok: true, edition: m.edition, seed: m.edition === EDITION ? m.seed : null })); };
    p.on("open", go); p.on("error", (e) => (e.type === "peer-unavailable" ? (again = setTimeout(go, 1200)) : end()));
  });
}

export function solo(name, opts, on) {
  const room = new Room((id, m) => on(structuredClone(m)), opts);
  room.join("me", name, opts.look, opts.kind);
  const stop = ticker((dt) => room.tick(dt));
  return { send: (m) => room.receive("me", m), close: stop, room, code: null };
}

export function host(name, opts, on, tries = 0) {
  return new Promise((ok, no) => {
    // A page that has just loaded itself again may find its own old name still taken for a moment
    const code = opts.code || newCode(), after = newCode(), peer = new Peer(PREFIX + code), links = new Map(), keys = new Map();
    peer.once("error", (e) => (peer.destroy(), e.type === "unavailable-id" && opts.again && tries < 15 ? wait(1500).then(() => host(name, opts, on, tries + 1)).then(ok, no) : e.type === "unavailable-id" && !opts.code && tries < 3 ? host(name, opts, on, tries + 1).then(ok, no) : no(new Error(friendly(e)))));
    peer.once("open", () => {
      peer.removeAllListeners("error");
      peer.on("error", () => {});
      // Losing the introduction service does not end the game, but nobody new can find it. Ask again
      // until it answers. A phone that has shown another app comes back with a line that looks open
      // and is not, so after any absence begin afresh. People already playing are not disturbed.
      let shut = false, left = 0; const tell = (up) => on({ type: "door", up }), again = () => { if (!shut && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch {} };
      peer.on("disconnected", () => { if (shut) return; tell(false); setTimeout(again, 400); });
      peer.on("open", () => tell(true));
      const renew = () => { if (shut || peer.destroyed) return; peer.disconnected ? again() : peer.disconnect(); };
      const seen = () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 3000) (left = 0), renew(); }, retry = setInterval(again, 3000);
      document.addEventListener("visibilitychange", seen); addEventListener("online", renew); addEventListener("pageshow", seen);
      const room = new Room((id, m) => {
        if (id === "host") return on(structuredClone(m));
        const l = links.get(id); if (!l) return;
        // Skip a position update if the line is backed up; never skip anything else.
        if (m.type === "snap") { const c = l.fast?.open ? l.fast : l.main; if (c.open && !(c.dataChannel?.bufferedAmount > 60000)) c.send(m); }
        else if (l.main.open) l.main.send(m);
      }, opts);
      room.join("host", name, opts.look, opts.kind, opts.was);
      peer.on("connection", (c) => {
        let budget = 120, id = null, heard = Date.now();
        const mine = () => id && links.get(id)?.main === c;
        // Gone without a word: keep their place, in case they are back in a moment.
        const drop = (bye = false) => { clearInterval(refill); if (!mine()) return; links.get(id).fast?.close(); links.delete(id); if (bye) keys.delete(id), room.leave(id); else room.lose(id); };
        const refill = setInterval(() => { budget = 120; if (Date.now() - heard > 12000) (c.close(), drop()); }, 1000);
        c.on("data", (m) => {
          heard = Date.now();
          if (--budget < 0 || !m || typeof m !== "object") return;
          if (m.type === "hello" && !id) return void (c.send({ type: "hi", edition: EDITION, seed: room.world?.seed }), clearInterval(refill), setTimeout(() => c.close(), 1500));
          if (m.type === "join" && !id) {
            if (m.version !== EDITION) { if (later(m.version)) on({ type: "outdated" }); return c.send({ type: "stale", edition: EDITION }); }
            const known = typeof m.key === "string" && [...keys].find(([, k]) => k === m.key)?.[0];
            if (known && room.players.has(known)) { id = known; const old = links.get(id); links.set(id, { main: c }); old?.main.close(); c.send({ type: "key", key: m.key }); return void room.back(id); }
            id = "p" + newCode(10); const key = newCode(20); links.set(id, { main: c });
            if (room.players.size < 8) keys.set(id, key), c.send({ type: "key", key });
            room.join(id, m.name, m.look, m.kind, m.was);
            if (!room.players.has(id)) links.delete(id), (id = null); else c.send({ type: "next", code: after }); // where to meet if this host leaves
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
      // Say goodbye, so that the others can carry on at once with one of them as host.
      const bye = () => { for (const l of links.values()) if (l.main.open) l.main.send({ type: "bye" }); }, closing = (e) => e.persisted || bye(); addEventListener("pagehide", closing);
      ok({ send: (m) => room.receive("host", m), close: () => { shut = true; bye(); removeEventListener("pagehide", closing); clearInterval(retry); document.removeEventListener("visibilitychange", seen); removeEventListener("online", renew); removeEventListener("pageshow", seen); stop(); setTimeout(() => peer.destroy(), 200); }, room, code, renew, away: () => peer.disconnect() });
    });
  });
}

// on also hears { type: "link", up } when the line drops and when it is back, and { type: "heir", name, me }
// when the host has gone for good. The first of those left becomes the host of a new room, at a code the old
// host gave everybody beforehand, and the rest go there. Only the round is lost.
// me.now() says which world this page is in: { seed, world, at }.
export function join(code, name, me, on_, onLost, say = () => {}, was = null) {
  code = code.toUpperCase();
  let peer = null, main = null, fast = null, key = null, over = false, beat = 0, id = null, last = null, haven = null, inner = null, passing = false;
  const on = (m) => { if (m.type === "welcome") id = m.id; else if (m.type === "room") last = m; on_(m); };
  const open = () => new Promise((ok, no) => {
    const p = (peer = new Peer()), limit = key ? 9000 : 32000; let live = false, next = 0, met = false; const tries = [];
    // "Blocked" only when the host answered and still no line opened: an unanswered knock means nobody is there.
    const fail = (e) => { clearTimeout(timer); clearTimeout(next); if (live) return; p.destroy(); no(new Error(friendly(e))); };
    const timer = setTimeout(() => fail({ type: !met ? "network" : tries.some((c) => c.peerConnection?.remoteDescription) ? "blocked" : "peer-unavailable" }), limit);
    // The host may be on their way back from another app, sending you this very code. Keep looking a while.
    p.on("error", (e) => { if (e.type !== "peer-unavailable") return fail(e); if (live) return; say("Looking for the room…"); clearTimeout(next); next = setTimeout(knock, 1200); });
    p.once("open", () => { met = true; knock(); });
    const knock = () => {
      if (live || p.destroyed) return; clearTimeout(next); next = setTimeout(() => { if (!live) knock(); }, 9000);
      const c = p.connect(PREFIX + code, { reliable: true, serialization: "json" }); tries.push(c); let heard = Date.now();
      c.on("open", () => {
        if (live) return c.close();
        live = true; clearTimeout(timer); clearTimeout(next); main = c;
        c.send({ type: "join", name, look: me.look, kind: me.kind, version: EDITION, key, was });
        beat = setInterval(() => { if (c.open) c.send({ type: "beat" }); if (Date.now() - heard > 9000) gone(); }, 2000);
        ok();
      });
      const gone = () => { if (!live || main !== c) return; clearInterval(beat); main = fast = null; p.destroy(); if (!over) again(); };
      c.on("data", (m) => {
        heard = Date.now();
        if (m?.type === "key") { key = m.key; const f = p.connect(PREFIX + code, { reliable: false, serialization: "json" }); f.on("open", () => (f.send({ type: "fast", key }), (fast = f))); f.on("data", (m) => ((heard = Date.now()), on(m))); f.on("close", () => fast === f && (fast = null)); f.on("error", () => {}); return; }
        if (m?.type === "next") return void (haven = m.code); if (m?.type === "bye") return void (clearInterval(beat), (main = fast = null), p.destroy(), pass(true));
        on(m);
      });
      c.on("close", gone); c.on("error", gone);
    };
  });
  // The host holds a place for a minute.
  async function again() {
    if (passing) return; on({ type: "link", up: false });
    for (const end = Date.now() + 55000; Date.now() < end && !over && !passing; await wait(900)) try { await open(); if (over) return peer.destroy(); return on({ type: "link", up: true }); } catch {}
    pass();
  }
  async function pass(told = false) {
    if (over || passing) return; passing = true;
    const heir = haven && last?.players.find((p) => p.id !== last.host && !p.bot && !p.lost), mine = heir?.id === id; if (!heir) return (over = true), onLost();
    // Nobody said goodbye. If the host can still be reached, it is only this line that broke: leave the others in peace.
    if (!told && (await check(code)).ok) { if (!over) (over = true), onLost(); return; } if (over) return;
    on({ type: "heir", name: heir.name, me: mine });
    const { at, ...now } = me.now(), old = { id, seed: now.seed, at };
    try { const l = mine ? await host(name, { ...me, ...now, code: haven, was: old, before: last }, on_) : await join(haven, name, me, on_, onLost, say, old); if (over) return l.close(); inner = l; } catch { if (!over) (over = true), onLost(); }
  }
  return open().then(() => ({
    send: (m) => { if (m.type === "look") Object.assign(me, m); if (inner) return inner.send(m); const c = m.type === "state" && fast?.open ? fast : main; if (c?.open) c.send(m); },
    close: () => { over = true; if (inner) return inner.close(); clearInterval(beat); if (main?.open) main.send({ type: "bye" }); const p = peer; setTimeout(() => p?.destroy(), 150); },
    drop: () => peer?.destroy(), // for tests: as if the network had gone
    get fast() { return inner ? inner.fast : !!fast?.open; }, get code() { return inner ? inner.code : code; }, get room() { return inner?.room; },
    renew: () => inner?.renew?.(), away: () => inner?.away?.(),
  }));
}
