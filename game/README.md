# Thistle

Third-person hide-and-seek, tag, star hunts and sardines on a whole generated island, for one to eight people.

## Run it

`npm ci`, then `npm run game`, then open http://localhost:5190/. For two players on one machine, host a room and open the invite link in a second window. Keep both windows visible: browsers pause drawing in hidden tabs.

| Command | What it does |
| --- | --- |
| `npm run game` | Local development server |
| `npm run game:test` | Movement, room rules, and every hiding place and rope. `SEEDS=Amber,Moss` picks the worlds |
| `npm run game:build` | Static site in `dist-game/` |

Every visit and every refresh grows a new island. Add `?seed=Moss` to start on a given one; the page then drops the name from its address, so a refresh moves on. `/dev/look.html?seed=Moss` shows any point of one, and `/dev/rabbit.html` shows the characters.

## Controls

The game notices whether you are using a keyboard, a gamepad or a touch screen, and names the right buttons. "How to play" in the menu draws the controls for each.

| What | Keyboard and mouse | Gamepad (Xbox names) | Touch |
| --- | --- | --- | --- |
| Move. Walk into a wall to climb it, and into a rope to take hold | W A S D | Left stick | Left thumb |
| Look | Mouse | Right stick | Drag on the right |
| Jump. Hold in the air to glide, or while hidden to peek | Space | A | Jump |
| Hide, pick up, shut a door, take the oars, sit by a fire | E | X | The button says which |
| Throw, set down, lunge, wave, dance | Click or F | RT, B or Y | The button says which |
| Slip away, once a round | Q | LB | Slip away |
| Charms | 1 2 3 | D-pad down, left, right | Tap one |
| Map | M | View | Map |
| Menu | Esc | Menu | Menu |
| Start a round, for the host | Enter | D-pad up | Start |

A Bluetooth gamepad works once it is paired with the computer or tablet: press any button on it. It also moves around every menu and the map. Doors open as you walk into them.

## Characters

Each is clearly better at something and a little worse at something else. All numbers are in `shared/cast.js`. The host can switch the differences off.

| | Best at | Weaker at |
| --- | --- | --- |
| Rabbit | Jumping | Tires quickly on a wall |
| Fox | Running | Climbing |
| Cat | Climbing, and landing without a stumble | Swimming |
| Bear | Carrying at full speed, and falls | Jumping |
| Mouse | Leaving no prints, stirring few bushes, crawling | Running |
| Frog | Swimming, and hiding under water without bubbles | Gliding |
| Badger | Stamina | Running |
| Raccoon | Ropes and ladders, five acorns | Swimming |

## The island

About a kilometre across, grown from its name. Each is one of six types (Lake country, Highlands, Old forest, Canyon country, Orchard isle, Fenland), which decides the size and place of its lake and which of ten kinds of country it has (meadow, deep forest, birch wood, blossom, mushroom glen, marsh, coast, heath, mesas and mountains). You may start in a village, a camp, a ruin, by a tower or elsewhere. Every island has a lake with islands in it, a village and a hamlet, and caves, hollow elder trees, burrows, towers, ruins, treehouses, tents, a wreck and floating isles. Ropes run between high places and can be climbed or ridden either way. Rising air lifts a glider. Climbing and gliding use stamina.

Things to use: doors that shut behind you, block the view and creak; ladders to carry and lean against a wall; crates and barrels, stacked in and beside buildings; rowing boats on the lake and the sea, which can also be hidden under. Everyone in the room shares them.

Giant nests, hollow pumpkins, washing lines, leaf heaps and lily pads to duck under are added last, in `shared/extras.js`, from random numbers of their own. Adding more there leaves everything else on every island where it was.

The Worlds tab keeps the last 24 islands and every one you give a heart, and shares any of them as a link. Raising `VERSION` in `shared/world.js` changes what every name means, so shared links stop matching. A change to the rules only needs `RULES` in `shared/room.js`.

## Rounds

Rounds follow on from wherever you are. Alone, critters hide around you. Together, everybody meets at the campfire nearest to them all, and only somebody more than 150 metres from it is brought along when the next round starts. Nobody is moved when the seekers set out. The host can start on a new island instead.

There are up to nine campfires. Sit at one for a moment and you tire half as fast for two minutes. Between rounds, the map takes you to any you have found.

## Hide and Seek

- **Hiders** get two minutes to travel. Where they are when the seekers set out becomes their den. Leaving it by more than 12 metres puts up birds that everyone can see. Once a round they can slip away: a minute to find a new den with no trace. Outlasting the clock wins.
- **Seekers** have ten minutes. Their wisp warms and cools with distance, in six steps from 420 metres. The map shows a rumour for each hider, a circle that closes in over time. Whoever is found joins the search. Whoever joins late seeks.
- **Charms** glow in hard-to-reach places. For a hider, Frost stops every wisp feeling them for 75 seconds, Echo lays a false trail and Feather gives one more slip away. For a seeker the same charms are Ember (closes the rumour in), Owl (points the way) and Gust (throws you into the sky).

In leaves or long grass a curled-up hider is all but invisible until somebody nearly treads on them. A thrown acorn sounds like somebody moving. Afterwards a map replays the round, and playing earns hats, kept in your browser.

**World of the day** gives everyone the same island and the same three critters, against the clock. It changes at midnight UTC.

## Star Hunt

Twelve stars come down around the campfire: on rooftops, along ropes, in rising air and in hiding places. Alone it is a race against your best time at that fire. Together, the most stars wins.

## Sardines

One player hides and everyone else looks. Whoever finds them hides there too, until one is left looking. Needs three players.

## Tag

A ring around the campfire, everybody in plain sight. Whoever is "it" reaches out towards anyone near and tags on contact, or lunges. The least time spent being it wins. Needs two players.

## How it fits together

| File | Job |
| --- | --- |
| `shared/land.js` | Seed to terrain, water, regions, paths and sites |
| `shared/sculpt.js`, `kinds.js` | Organic shapes modelled in code, and every landmark built from them. Rock is split into blocks along shared joints |
| `shared/world.js` | Puts landmarks, forests, ropes, hiding places and grass on the land |
| `shared/collide.js` | Collision against the shapes that are drawn |
| `shared/controller.js` | Movement at a fixed 60 steps a second. All tuning is in `TUNE` |
| `shared/extras.js` | Campfires, the newer hiding places, and where stars come down |
| `shared/cast.js` | What each character is good at |
| `shared/things.js` | Rules for doors, ladders, crates and boats, shared by the referee and every page |
| `shared/room.js` | The referee: phases, dens, rumours, charms, who can be seen. No network code |
| `client/net.js` | Runs the referee in the host's browser and connects guests over WebRTC, on two lines: one in order, one for positions. Brings back a guest whose link drops |
| `client/rabbit.js` | The eight characters, posed by code, with hands and feet placed on real surfaces |
| `client/view.js` | Land, foliage, grass, water, sky, light and the film grade |
| `client/surface.js`, `paint.js` | Bark, thatch, turf and the rest, painted in code, and a solid block of rock that boulders are cut from. `/dev/skins.html` shows them |
| `client/device.js` | The three levels of picture, and a first guess at which suits the device |
| `client/main.js`, `input.js`, `controls.js`, `sound.js` | Camera, interface, controls, audio |
| `client/map.js`, `lessons.js`, `looks.js` | The map and replay, the tutorial, hats and characters |

## Known limits

- The host's browser is the server. If the host leaves, the room closes. A guest who drops has 25 seconds to come back to the same place, and the game tries by itself.
- Others are drawn about 160 milliseconds behind on one machine, plus the time messages take between you. A host who tampers with their own page could cheat.
- A guest's browser is not told where a hider is unless the seeker could see them or is within 3 metres. Wisp and rumour messages are deliberately vague.
- Browsers find each other through PeerJS's free public service. Some work and school networks block direct connections, and there is no relay to fall back on.
- Tested by script: three browsers in one room, eight players against the referee, a simulated gamepad and simulated touch.
- Not tested yet: people playing for real, a physical gamepad, a real tablet, Safari or Firefox, slower computers, two different networks. Two different browsers may grow slightly different islands; the game says so if that happens.
- The look is still in progress.
