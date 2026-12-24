// Is this page the newest one? A tab that was left open, or a page the browser kept a copy of, goes on
// running the game as it was. Two people can only play together with the same one, so an old page
// fetches the new one by itself, and then carries on with what it was about to do.
const HERE = () => document.querySelector('script[type="module"][src]')?.getAttribute("src"), KEEP = "hs.carry", TRIED = "hs.tried";
export const scriptIn = (html) => /<script\b[^>]*type="module"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1] || null;
const page = (limit, more) => fetch(`${location.pathname}?t=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(limit), ...more }).then((r) => (r.ok ? r.text() : ""));
// The name of the newer script, or nothing when this is the newest, or when there is no telling.
export async function newer(limit = 2500) { try { const s = scriptIn(await page(limit)); return s && HERE() && s !== HERE() ? s : null; } catch { return null; } }
// Load it, and leave a note for the page that comes next. Never twice for the same one, or a page that
// cannot be replaced would load for ever.
export function renew(script, then = null, query = {}) {
  try { if (sessionStorage[TRIED] === script) return false; sessionStorage[TRIED] = script; then ? (sessionStorage[KEEP] = JSON.stringify({ ...then, at: Date.now() })) : delete sessionStorage[KEEP]; } catch { return false; }
  const q = new URLSearchParams(location.search); q.delete("t"); for (const [k, v] of Object.entries(query)) q.set(k, v); q.set("t", Date.now()); location.replace(`${location.pathname}?${q}`); return true;
}
// The game cannot go on in this page. Load it again and pick up from there, but not over and over.
export function restart(then, query = {}) {
  try { const l = JSON.parse(sessionStorage["hs.restarts"] || "[]").filter((t) => Date.now() - t < 300000); if (l.length >= 3) return false; sessionStorage["hs.restarts"] = JSON.stringify([...l, Date.now()]); sessionStorage[KEEP] = JSON.stringify({ ...then, at: Date.now() }); } catch { return false; }
  location.replace(`${location.pathname}?${new URLSearchParams({ ...query, t: Date.now() })}`); return true;
}
export function carried() { try { const q = JSON.parse(sessionStorage[KEEP] || "null"); delete sessionStorage[KEEP]; return q && Date.now() - q.at < 60000 ? q : null; } catch { return null; } }
