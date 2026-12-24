// The first word of a name can choose the kind of world. "Sky Amber" is a different place from
// "Amber", and every name used before there were kinds still grows the island it always did.
export const REALMS = { isle: "Island", sky: "Sky islands", deep: "Deep caves" };
export const realmOf = (seed) => (/^sky /i.test(seed) ? "sky" : /^deep /i.test(seed) ? "deep" : "isle");
