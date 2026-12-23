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
| Space, or A | Jump. While hidden, hold it to peek, and lean with A and D. In the air, hold it to glide once you have found a leaf |
| E, or X | Pick up what is in front of you, hide under it, come out. With empty paws, curl up where you are |
| Click, or Y | Set down what you carry. With empty paws, throw an acorn |
| Enter, or View | Start a round, for the host |

The rabbit does the rest: it sprints after a short run, vaults and climbs what you push against, crawls or slides under low gaps, catches ziplines, and tags on arrival. The screen only shows what you can do at that moment.

## A world for every level

A seed picks one of five themes, one of four land shapes, a starting place, and a mix of landmarks: hollow trees, ruins, houses, towers, caves, acorn huts, mushroom groves, stone owls, logs, a pond or a river. After a round, a new world grows unless the host ticks "Stay in this world". The Esc menu keeps your last 24 worlds with a picture of each, and the host can take everyone back to one. Worlds are stored by name in the browser, so raising `VERSION` starts the list again.

About half of all worlds bend one rule: thick fog, extra acorns, or leaves piled everywhere.

## A round

Everyone but the seeker gets 30 seconds' head start. Then:

- **Hiders win by lighting lanterns.** Stand beside one for three seconds. One hider needs three of five; each extra hider adds one. Only hiders are shown where they are, and everyone hears one light up. Sitting still until the clock runs out loses.
- **Seekers win** by finding everyone, or if time runs out. Get within 1.75 m with a clear path. A rabbit in the open is caught on contact; one that is hidden takes 0.8 seconds of searching. Whoever is found joins the search. Whoever has waited longest seeks next.

**Hiding.** Crates, barrels, pots, leaf piles and cut branches can all be carried, hidden under, stacked to climb, or used to block a gap. Under one you can shuffle, but it only looks like a box while it is still. Sprinting through leaves scatters them, and anyone inside.

**Clues.** Rabbits leave prints on paths and by water, shake the bushes they brush past, and burst puffcaps into smoke that hides them for six seconds. A thrown acorn makes the same mark and a similar noise to somebody moving. The seeker's wisp warms as they get close. Golden motes give a hider two acorns, and make a seeker's wisp point the way for five seconds.

**Afterwards** a map replays the round, with near misses marked. Playing earns hats, kept in your browser.

**World of the day** gives everyone the same world and the same three rabbits to find, against the clock. The day changes at midnight UTC. Best times are kept in your browser; there is no shared leaderboard.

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
| `client/replay.js`, `looks.js` | The map after a round, and the hats |

## Known limits

- The host's browser is the server. If the host leaves, the room closes. A host who tampers with their own page could cheat.
- Guests' browsers are not told where a hider is unless the seeker could see them or is within 3 m. A hider under a box is sent as a box. Where a box was picked up or set down is sent to everyone, so a tampered page could learn that.
- Browsers find each other through PeerJS's free public service. Some work and school networks block direct connections, and there is no relay to fall back on.
- Growing a new world freezes the picture for about half a second, up to one second.
- Not tested yet: people playing for real, a physical gamepad, more than two browsers at once, Safari or Firefox, two different networks.
- The look is still in progress.
