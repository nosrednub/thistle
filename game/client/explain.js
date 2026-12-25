// What the marks on the map and the signs on screen mean: the key beside the map, the page in the
// menu, and a word of explanation the first time each thing turns up.
const svg = (s) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${s}</svg>`;
const FLAME = (c) => svg(`<path d="M12 2C18 10 17 21 12 21S6 10 12 2Z" fill="${c}" stroke="#fff8e6" stroke-width="2"/>`);
export const AREA = "#ff8a3c";
const PAW = (c) => svg(`<circle cx="12" cy="12" r="10" fill="${c}" stroke="#fff" stroke-width="1.6"/><g fill="#fff8e6"><ellipse cx="12" cy="14.6" rx="4" ry="3.1"/><circle cx="7.4" cy="10.6" r="1.8"/><circle cx="10.300" cy="7.8" r="1.8"/><circle cx="13.700" cy="7.8" r="1.8"/><circle cx="16.600" cy="10.6" r="1.8"/></g>`);
const MARKS = {
  you: [svg('<path d="M12 2 19 20 12 16 5 20Z" fill="#cf3f3a" stroke="#fff" stroke-width="2"/>'), "You", "The arrow points the way you face."],
  others: [svg('<circle cx="12" cy="12" r="6.5" fill="#4b86c8" stroke="#fff" stroke-width="2.4"/>'), "Another player", "In the colour of their scarf. Hiders are never shown to seekers."],
  area: [svg(`<circle cx="12" cy="12" r="9.5" fill="${AREA}44" stroke="${AREA}" stroke-width="3"/>`), "Search area", "Somebody is hiding inside each circle. The circles shrink as time passes."],
  mine: [svg(`<circle cx="12" cy="12" r="9.5" fill="${AREA}44" stroke="${AREA}" stroke-width="3"/>`), "Where they are looking", "Seekers can see this circle, and know you are inside it. It shrinks as time passes."],
  den: [svg('<circle cx="12" cy="12" r="8" fill="#8fd8c899" stroke="#2f8c80" stroke-width="3"/>'), "Your den", "Leave it and birds give you away, except when you slip away."],
  ring: [svg('<circle cx="12" cy="12" r="9.5" fill="#ffcf5a44" stroke="#e0a93a" stroke-width="3"/>'), "The edge of the game", "Nobody can leave it while you play Tag."],
  lair: [svg('<circle cx="12" cy="12" r="9.5" fill="#ffb52e44" stroke="#d98a10" stroke-width="3"/>'), "The sleeping bear", "Its honey is in the middle. Carry pots out past the edge."],
  stars: [svg('<path d="m12 2 3 7 7 .6-5.4 4.8 1.7 7.2L12 17.7 5.7 21.6l1.7-7.200L2 9.600 9 9Z" fill="#ffcf4a" stroke="#7a4a10" stroke-width="1.6"/>'), "A star", "Touch it to take it."],
  course: [svg('<path d="M3 20C8 8 14 20 21 5" fill="none" stroke="#fff8e6" stroke-width="5"/><path d="M3 20C8 8 14 20 21 5" fill="none" stroke="#c8553d" stroke-width="2.4" stroke-dasharray="4 3"/>'), "The race", "The dots are the gates still to come, and the biggest is next. The dashes are one way on foot. Any other way counts too."],
  bird: [PAW("#f2b632"), "A robin", "It sings where a short cut begins."],
  friend: [PAW("#3f8a4c"), "An animal in trouble", "Seekers can help it, and it will help them look."],
  guide: [PAW("#f2b632"), "An animal showing the way", "It is heading for somewhere near a hider. Follow it."],
  birds: [svg('<circle cx="12" cy="12" r="8.5" fill="#fff" stroke="#1d2a2c" stroke-width="2"/>'), "Birds", "Somebody left their den here, moments ago."],
  fire: [FLAME("#e8792b"), "Campfire", "Between rounds, choose one to travel there."],
  cold: [FLAME("#8a8074"), "Campfire you have not found", "Walk to it once, then you can travel there."],
  pin: [svg('<path d="M12 22C5 13 6 3 12 3s7 10 0 19Z" fill="#cf4a2c" stroke="#fff" stroke-width="2"/>'), "Your marker", "Choose the same place again to remove it."],
  rope: [svg('<path d="M2 18 22 6" stroke="#fbf1dc" stroke-width="2"/>'), "Rope", "Ride it in either direction."],
  wind: [svg('<circle cx="12" cy="12" r="4.5" fill="#e9f8ff"/>'), "Rising air", "Step in and it lifts you."],
};
const row = (k) => { const [i, name, what] = MARKS[k]; return `<dt>${i}</dt><dd><b>${name}</b>${what}</dd>`; };
// Only what is on the map this moment.
export function key(o, hiding) {
  const has = [[1, "you"], [o.people.length > 1, "others"], [o.rumours.length, hiding ? "mine" : "area"], [o.den, "den"], [o.ring && !o.ring.lair, "ring"], [o.ring?.lair, "lair"], [o.stars.length, "stars"], [o.friends.some((q) => !q.free), "friend"], [o.course, "course"], [o.friends.some((q) => q.bird), "bird"], [o.friends.some((q) => q.free && !q.bird), "guide"], [o.birds.length, "birds"], [o.pin, "pin"], [o.fires.some((f) => f.found || f.meet), "fire"], [o.fires.some((f) => !f.found && !f.meet), "cold"], [1, "rope"], [1, "wind"]];
  return has.filter(([a]) => a).map(([, k]) => row(k)).join("");
}
const bars = '<span class="bars"><i style="background:#ffd66b"></i><i style="background:#ffb04e"></i><i style="background:#ff8a3c"></i><i></i><i></i></span>';
export const page = () => `<h2>What you see</h2><dl class="signs">
  <dt>${bars}</dt><dd><b>How warm your wisp is</b>Under the clock while you seek. More bars mean somebody hiding is closer.</dd>
  <dt><span style="color:#ffc58f">▲</span></dt><dd><b>The way to the search area</b>The nearest circle, and how far it is to its edge.</dd>
  <dt><span class="bars one"><i style="background:#b6e35c"></i></span></dt><dd><b>Your strength</b>Climbing and gliding use it up. It comes back on firm ground. When it turns red you are worn out, and need a rest first.</dd>
  <dt><span class="bars one"><i style="background:#7fd4f0"></i></span></dt><dd><b>Your breath</b>The same bar, blue while you are under water. When it runs out you float up for air.</dd>
  <dt><b>Fern · 4</b></dt><dd><b>Points</b>A seeker earns 2 for each find. A hider earns 3 for never being found, or 1 for being the last one found.</dd></dl>
  <h2>On the map</h2><dl class="signs">${Object.keys(MARKS).filter((k) => k !== "mine").map(row).join("")}</dl>`;

const CHARM = {
  frost: ["Your Frost charm hides you from the wisp for a while.", "Your Ember charm shrinks the search area at once."],
  echo: ["Your Echo charm lays a false trail far from you.", "Your Owl charm looks towards the nearest hider."],
  feather: ["Your Feather charm gives you one more chance to slip away.", "Your Gust charm throws you high into the sky."],
};
// Said once each, on this device, the first time they matter. s is what is on screen now.
const FIRST = [
  ["glass", (s) => s.touch === "pads", "Drag anywhere away from the arrows to look. Tap the small map to open it, and Menu beside it for the menu."],
  ["glass", (s) => s.touch === "stick", "Touch the left side anywhere to walk, and drag the right side to look. Tap the small map to open it, and Menu beside it for the menu."],
  ["sky", (s) => s.sky, "These islands float. Cross by rope, stepping stones, rising wind or your leaf. If you fall, the wind over the clouds carries you back up."],
  ["deep", (s) => s.deep, "You are inside a mountain. The pale paths on your map join its halls, and the dark arches lead outside."],
  ["area", (s) => s.seeking && s.area, "The orange circles on your map are search areas. Somebody is hiding inside each one, and they shrink as time passes. The arrow leads to the nearest."],
  ["warm", (s) => s.seeking && s.warm, "The bars under the clock show how warm your wisp is. More bars mean somebody hiding is closer."],
  ["den", (s) => s.hiding && s.den, "This is your den, the green circle on your map. If you leave it, birds fly up and give you away. You may slip away once a round."],
  ["mine", (s) => s.hiding && s.area, "The orange circle on your map is where the seekers are looking. They know you are inside it, and it shrinks as time passes."],
  ["friend", (s) => s.seeking && s.friend, "Something small needs help close by: the green paw on your map. Stop to help it, and it will show you the way towards somebody hiding."],
  ["statue", (s) => s.statue, "You are one of the stone animals now. Keep still. Your eyes blink now and then, so somebody who looks closely can tell, and whoever comes near enough to touch you finds you."],
  ["garden", (s) => s.garden, "These animals are stone, but hiders can stand among them. Look for eyes that blink, or for one that was not there before. Go close to be sure."],
  ["rolls", (s) => s.rolls, "Round stones roll. Lean on one to push it along. Behind it is a hollow: step in, roll the stone across and you are hidden. Anybody can always push it aside again."],
  ["shut", (s) => s.shut, "You can see out between the slats, and nobody can see you. If somebody pulls at the door you hold it shut for three seconds, and they will know. Walk to step out."],
  ["birds", (s) => s.seeking && s.birds, "Birds fly up when somebody leaves their den. The place is marked on your map for a short while."],
  ["race1", (s) => s.race === "row", "Follow the arrow and pass every gate in order. Each gate fills your strength and breath, and if you get stuck you come back to the last one you passed."],
  ["race2", (s) => s.race === "land", "Only the gates count, not the way between them. Climb, take a rope or ride the wind if it is quicker."],
  ["race3", (s) => s.guide, "A robin is singing close by. It sits where a short cut begins: a gust of wind or a rope."],
  ["race4", (s) => s.hoop, "Hoops in the air are a bonus. Each one gives you a burst of speed and some strength back."],
  ["tired", (s) => s.tired, "The bar is red because you are worn out. Stand on firm ground until it fills up."],
  ["strength", (s) => s.strength < 0.7, "The green bar is your strength. Climbing and gliding use it up, and it comes back on firm ground."],
  ["it", (s) => s.tag && s.it, "The arrow under the clock leads you to the nearest runner. Get close and you reach out by yourself. {use} throws you forward for a longer reach."],
  ["runner", (s) => s.tag && s.runner, "Whoever is it knows roughly which way you are. Once they are near, the trail goes cold: crouch in leaves or behind something with {hide} and they have to look for you."],
  ["dream", (s) => s.dream, "You nodded off! Everybody can see what you are dreaming of. Move to wake up."],
  ["bubbles", (s) => s.bubbles, "Bubbles are coming up nearby. There may be a cave with air in it down there. {hide} dives."],
  ["swims", (s) => s.swims, "{hide} dives here. Things are hidden on the bed of the lake and the sea."],
  ["dives", (s) => s.dives, "Look down or up and swim that way. {jump} takes you up and {hide} takes you down. The blue bar is your breath. When it runs out you float up by yourself."],
  ["airy", (s) => s.airy, "There is air in this cave, so you can stay as long as you like. The way out is back under the water: {hide} dives."],
  ["edge", (s) => s.tag, "The yellow circle on your map is the edge of the game. Stay inside it."],
  ...Object.keys(CHARM).flatMap((k) => [0, 1].map((side) => [`${k}${side}`, (s) => (side ? s.seeking : s.hiding) && s.charms[k], `${CHARM[k][side]} Use it with {c${1 + Object.keys(CHARM).indexOf(k)}}.`])),
];
const read = () => { try { return new Set(JSON.parse(localStorage["hs.told"] || "[]")); } catch { return new Set(); } };
let told = read();
export function first(s) {
  const f = FIRST.find(([id, when]) => !told.has(id) && when(s)); if (!f) return "";
  told.add(f[0]); try { localStorage["hs.told"] = JSON.stringify([...told]); } catch {}
  return f[2];
}
export function forget() { told = new Set(); try { delete localStorage["hs.told"]; } catch {} }
