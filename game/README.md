# The playable game

Third-person hide-and-seek on a whole generated island, for two to eight people, or alone against three hidden critters.

## Run it

`npm ci`, then `npm run game`, then open http://localhost:5190/. For two players on one machine, host a room and open the invite link in a second window. Keep both windows visible: browsers pause drawing in hidden tabs.

| Command | What it does |
| --- | --- |
| `npm run game` | Local development server |
| `npm run game:test` | Movement, room rules, and every hiding place and rope. `SEEDS=Amber,Moss` picks the worlds |
| `npm run game:build` | Static site in `dist-game/` |

Every visit and every refresh grows a new island. Add `?seed=Moss` to start on a given one; the page then drops the name from its address, so a refresh moves on. `/dev/look.html?seed=Moss` shows any point of one, and `/dev/rabbit.html` shows the characters.

## Controls

| Input | What it does |
| --- | --- |
| W A S D, or left stick | Move. Walk into a wall, tree or cliff to climb it, and into a rope to take hold |
| Mouse, or right stick | Look |
| Space, or A | Jump. Hold it in the air to glide, or while hidden to peek |
| E, or X | Curl up and hide, pick up a crate, barrel or ladder, shut a door, take or leave the oars |
| Click, or Y | Throw an acorn, set down what you carry, or lunge in Tag |
| Q, or LB | Slip away to a new hiding place, once a round |
| 1 2 3 | Use a charm |
| M, or View | The map |
| Enter, or D-pad up | Start a round, for the host |

Doors open as you walk into them. The screen only shows what you can do at that moment. "Learn to play" on the title screen teaches it all on a real island.

## The island

About a kilometre across, grown from its name. Each is one of six types (Lake country, Highlands, Old forest, Canyon country, Orchard isle, Fenland), which decides the size and place of its lake and which of ten kinds of country it has (meadow, deep forest, birch wood, blossom, mushroom glen, marsh, coast, heath, mesas and mountains). You may start in a village, a camp, a ruin, by a tower or elsewhere. Every island has a lake with islands in it, a village and a hamlet, and caves, hollow elder trees, burrows, towers, ruins, treehouses, tents, a wreck and floating isles. Ropes run between high places and can be climbed or ridden either way. Rising air lifts a glider. Climbing and gliding use stamina.

Things to use: doors that shut behind you, block the view and creak; ladders to carry and lean against a wall; crates and barrels, stacked in and beside buildings; rowing boats on the lake and the sea, which can also be hidden under. Everyone in the room shares them.

After a round a new island grows, unless the host ticks "Stay on this island". The Worlds tab keeps the ones you have visited, and the host can take everyone back. Raising `VERSION` in `shared/world.js` changes what every name means.

## Hide and Seek

- **Hiders** get two minutes to travel. Where they are when the seekers set out becomes their den. Leaving it by more than 12 metres puts up birds that everyone can see. Once a round they can slip away: a minute to find a new den with no trace. Outlasting the clock wins.
- **Seekers** have ten minutes. Their wisp warms and cools with distance, in six steps from 420 metres. The map shows a rumour for each hider, a circle that closes in over time. Whoever is found joins the search. Whoever joins late seeks.
- **Charms** glow in hard-to-reach places. For a hider, Frost stops every wisp feeling them for 75 seconds, Echo lays a false trail and Feather gives one more slip away. For a seeker the same charms are Ember (closes the rumour in), Owl (points the way) and Gust (throws you into the sky).

In leaves or long grass a curled-up hider is all but invisible until somebody nearly treads on them. A thrown acorn sounds like somebody moving. Afterwards a map replays the round, and playing earns hats, kept in your browser.

**World of the day** gives everyone the same island and the same three critters, against the clock. It changes at midnight UTC.

## Tag

A ring around one landmark, everybody in plain sight. Whoever is "it" reaches out towards anyone near and tags on contact, or lunges. The least time spent being it wins. Needs two players.

## How it fits together

| File | Job |
| --- | --- |
| `shared/land.js` | Seed to terrain, water, regions, paths and sites |
| `shared/sculpt.js`, `kinds.js` | Organic shapes modelled in code, and every landmark built from them. Rock is split into blocks along shared joints |
| `shared/world.js` | Puts landmarks, forests, ropes, hiding places and grass on the land |
| `shared/collide.js` | Collision against the shapes that are drawn |
| `shared/controller.js` | Movement at a fixed 60 steps a second. All tuning is in `TUNE` |
| `shared/things.js` | Rules for doors, ladders, crates and boats, shared by the referee and every page |
| `shared/room.js` | The referee: phases, dens, rumours, charms, who can be seen. No network code |
| `client/net.js` | Runs the referee in the host's browser, connects guests over WebRTC |
| `client/rabbit.js` | The eight characters, posed by code, with hands and feet placed on real surfaces |
| `client/view.js` | Land, foliage, grass, water, sky, light and the film grade |
| `client/surface.js`, `paint.js` | Bark, thatch, turf and the rest, painted in code, and a solid block of rock that boulders are cut from. `/dev/skins.html` shows them |
| `client/main.js`, `input.js`, `sound.js` | Camera, interface, controls, audio |
| `client/map.js`, `lessons.js`, `looks.js` | The map and replay, the tutorial, hats and characters |

## Known limits

- The host's browser is the server. If the host leaves, the room closes. A host who tampers with their own page could cheat.
- A guest's browser is not told where a hider is unless the seeker could see them or is within 3 metres. Wisp and rumour messages are deliberately vague.
- Browsers find each other through PeerJS's free public service. Some work and school networks block direct connections, and there is no relay to fall back on.
- Not tested yet: people playing for real, a physical gamepad, more than two browsers at once, Safari or Firefox, older or slower computers, two different networks.
- The look is still in progress.
