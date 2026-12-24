// What a computer, tablet or phone can take. Three levels of picture, and a first guess.
//   scale   sharpness: least and most points per screen point. The game moves between them.
//   samples smooths edges.  shadow  size of the shadow map, redrawn every so many frames.
//   skins   size of the painted surfaces.  blades  per tuft, near and far.  bits  flowers and pebbles.
export const TIERS = [
  { name: "Fast", scale: [0.55, 0.9], samples: 2, shadow: 1024, every: 3, skins: 512, blades: [6, 0], bits: false, detail: 0.6, lens: false, rich: false },
  { name: "Balanced", scale: [0.7, 1.15], samples: 2, shadow: 2048, every: 2, skins: 512, blades: [9, 8], bits: true, detail: 0.85, lens: true, rich: false },
  { name: "Best", scale: [0.8, 1.5], samples: 4, shadow: 3072, every: 2, skins: 1024, blades: [11, 12], bits: true, detail: 1, lens: true, rich: true },
];
export const touch = () => matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 1;
export function rank({ name = "", memory = 8, cores = 8, touch = false, small = false, old = false }) {
  if (/swiftshader|llvmpipe|basic render|software|mali-(4|t|g[35])|adreno \(tm\) [345]|powervr/i.test(name)) return 0;
  if (touch) return small || old || memory < 4 ? 0 : 1;
  if (/apple m\d|rtx|gtx 1[06-9]|radeon (rx|pro)|arc\W? a/i.test(name)) return 2;
  if (/intel|uhd|iris|radeon\W*(tm)?\W*(vega|graphics)/i.test(name)) return cores >= 8 && memory >= 8 ? 1 : 0;
  return memory >= 8 && cores >= 8 ? 2 : 1;
}
// Tablets that stopped at iPadOS 17 are from about 2017. They can play, with a plainer picture.
export const aged = (ua) => /Version\/1[0-7]\./.test(ua) && /Safari/.test(ua);
export function guess(gl) {
  const e = gl.getExtension("WEBGL_debug_renderer_info");
  return rank({ name: String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), memory: navigator.deviceMemory ?? 8, cores: navigator.hardwareConcurrency ?? 8, touch: touch(), small: Math.min(screen.width, screen.height) < 600, old: aged(navigator.userAgent) });
}
