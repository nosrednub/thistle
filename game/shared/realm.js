// The first word of a name can choose the kind of world. "Sky Amber" is a different place from
// "Amber", and every name used before there were kinds still grows the island it always did.
export const REALMS = { isle: "Island", sky: "Sky islands", deep: "Deep caves" };
export const PREFIX = { isle: "", sky: "Sky ", deep: "Deep " };
// Left to chance, three in five are islands
export const anyRealm = (rng = Math.random) => { const u = rng(); return u < 0.6 ? "isle" : u < 0.8 ? "sky" : "deep"; };
export const realmOf = (seed) => (/^sky /i.test(seed) ? "sky" : /^deep /i.test(seed) ? "deep" : "isle");
