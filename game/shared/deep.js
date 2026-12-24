// Not built yet: grows an ordinary island.
import { growWorld } from "./world.js";
export function* growDeep(seed) { return yield* growWorld("~" + seed); }
