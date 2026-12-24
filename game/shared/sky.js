// Not built yet: grows an ordinary island.
import { growWorld } from "./world.js";
export function* growSky(seed) { return yield* growWorld("~" + seed); }
