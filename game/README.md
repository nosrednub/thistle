# The playable game

Third-person hide-and-seek for two to eight people, or alone against rabbits tucked into the world's own hiding places.

## Run it

`npm ci`, then `npm run game`, then open http://localhost:5190/. For two players on one machine, host a room and open the invite link in a second window. Keep both windows visible: browsers pause drawing in hidden tabs.

| Command | What it does |
| --- | --- |
| `npm run game` | Local development server |
| `npm run game:test` | Movement, room rules, and reachability of every hiding place. `SEEDS=Amber,Moss` picks the worlds |
| `npm run game:build` | Static site in `dist-game/` |

Add `?seed=Moss` to start in a given world. `/dev/rabbit.html` shows every pose at once. In practice, the backquote key opens sliders for all movement values.

## Controls

| Input | What it does |
| --- | --- |
| W A S D, or left stick | Move |
| Mouse, or right stick | Look. Leave it alone and the camera follows by itself |
| Space, or A | Jump. Hold it in the air to glide, once you have found a leaf |
| E, or X | The one action that makes sense now: start, hide, or dash. The screen says which |

The rabbit does the rest: it sprints after a short run, vaults and climbs what you push against, crawls or slides under low gaps, catches ziplines, and tags on arrival. Clicking whistles while you are hidden. That is optional and earns a dash.

## A world for every level

A seed picks one of five themes, one of four land shapes, a starting place, and a mix of landmarks: hollow trees, ruins, houses, towers, caves, acorn huts, mushroom groves, stone owls, logs, a pond or a river. After a round, a new world grows unless the host ticks "Stay in this world". The Esc menu keeps your last 24 worlds with a picture of each, and the host can take everyone back to one. Worlds are stored by name in the browser, so raising `VERSION` starts the list again.

## A round

Everyone but the seeker gets a set time to hide, then is locked in place. Early if all are ready. Hide under cover and you curl up; hide in the open and you become a barrel, crate, pot or bush. The seeker must get within 1.75 m with a clear path. A rabbit in the open is tagged on contact. A hidden one takes 0.8 seconds of searching. A found hider joins the search. Whoever has waited longest seeks next.

A hidden player can spend a **dash**: seven seconds to run somewhere new. Dashes come back over time, from whistling, and from golden motes tucked into hard-to-reach places. The seeker's wisp warms as they get close, and a mote makes it point at the nearest rabbit for five seconds.

## How it fits together

| File | Job |
| --- | --- |
| `shared/collide.js` | Collision against the exact triangles that are drawn |
| `shared/controller.js` | Movement at a fixed 60 steps a second. All tuning is in `TUNE` |
| `shared/world.js` | Seed to world: theme, land, landmarks, links, hiding places |
| `shared/room.js` | The referee: phases, clock, visibility, tags. No network code |
| `client/net.js` | Runs the referee in the host's browser, connects guests over WebRTC |
| `client/rabbit.js` | One skinned mesh, posed by code, with paws and feet placed on real surfaces |
| `client/view.js`, `paint.js` | Light, foliage, water and painted textures, plus the window that opens in walls so you can always see your rabbit |
| `client/main.js`, `input.js`, `sound.js` | Camera, interface, controls, audio |

## Known limits

- The host's browser is the server. If the host leaves, the room closes. A host who tampers with their own page could cheat.
- Guests' browsers are not told where a hider is unless the seeker could see them or is within 3 m. A disguised hider in view is sent as a disguise.
- Browsers find each other through PeerJS's free public service. Some work and school networks block direct connections, and there is no relay to fall back on.
- Growing a new world freezes the picture for about half a second, up to one second.
- Not tested yet: people playing for real, a physical gamepad, more than two browsers at once, Safari or Firefox, two different networks.
- The look is still in progress.
