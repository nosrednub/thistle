# Thistle

Third-person hide-and-seek, tag, star hunts, sardines and honey raids on a whole generated island, for one to eight people.

## Run it

`npm ci`, then `npm run game`, then open http://localhost:5190/. For two players on one machine, host a room and open the invite link in a second window. Keep both windows visible: browsers pause drawing in hidden tabs.

| Command | What it does |
| --- | --- |
| `npm run game` | Local development server |
| `npm run game:test` | Movement, room rules, and every hiding place and rope. `SEEDS=Amber,Moss` picks the worlds |
| `npm run game:build` | Static site in `dist-game/` |

Every visit and every refresh grows a new world: an island, islands in the sky, or caves inside a mountain. A name that starts with Sky or Deep always gives that kind, and the Worlds page in the menu lets the host choose. A first visit, or an old tablet, gets an ordinary island. Add `?seed=Moss` to start on a given one; the page then drops the name from its address, so a refresh moves on. `/dev/look.html?seed=Moss` shows any point of one, and `/dev/rabbit.html` shows the characters.

## Controls

The game notices whether you are using a keyboard, a gamepad or a touch screen, and names the right buttons. Every key and button can be changed: choose Controls on the title page, then the key.

| What | Keyboard and mouse | Gamepad (Xbox names) | Touch |
| --- | --- | --- | --- |
| Move. Walk into a wall to climb it, and into a rope to take hold | W A S D | Left stick | Left thumb, anywhere on the left |
| Look | Mouse | Right stick | Drag on the right |
| Jump, and again in the air to open the leaf. Hold while hidden to peek | Space | A | Jump, Leaf |
| Close the leaf, let go of a rope or wall. Run at once on the ground | Shift | LT, RB or left stick press | Let go |
| Crouch and hide. Walk to crawl | C | B | Hide |
| Dive from the surface. Hold to swim down, and hold jump to swim up. Look down or up and swim to go that way | C, Space | B, A | Dive, Swim down, Swim up |
| Pick up, take the oars, sit by a fire, shut a door | E | X | Tap the thing, or the label over it |
| Hide under what you carry | C or E | B or X | Tap the label |
| Set it down, throw, ask the wisp, lunge, wave | Click or R | RT or Y | Tap the label or button |
| Slip away, once a round | Q | LB | Slip away |
| Charms | 1 2 3 | D-pad down, left, right | Tap one |
| Map | M or Tab | View | Tap the small map |
| Menu, and back again | Esc | Menu | Menu, beside the small map |
| Full screen | F | | In the menu |
| Start a round, for the host | Enter | D-pad up | Start |

Press something twice with no effect and the game says why, and points at the nearest thing that would work. New marks on the screen and the map are explained the first time they appear, the map has a key beside it, and How to play lists them all.

A Bluetooth gamepad works once it is paired with the computer or tablet: press any button on it. It also moves around every menu and the map. Doors open as you walk into them.

If you are wedged somewhere and keep trying to move, the game puts you on open ground close by within a few seconds. "I am stuck" in the menu does it at once; pressed again within a minute, it takes you to the nearest campfire.

## Playing with somebody far away

1. Choose **Play with friends**. A test visitor tries your room and the menu says **Ready** when they got in.
2. Open the link on a phone using mobile data, not your Wi-Fi. If that joins, a friend elsewhere very likely can too.
3. Send the link. Keep the game open on the host's screen, since the room lives there. If the host leaves, somebody else takes over.

If somebody is told the versions differ, both of you reload the page. An older iPad starts on the Fast picture.

Everybody needs the same version of the game. A page looks for a newer one when it opens, when somebody comes back to the front page, and before a room is opened or joined. It then loads the new one and carries on by itself (`client/fresh.js`). If the host's page is the old one and nobody else is in the room, it updates and opens the same room again. If friends are there, the menu offers to bring everybody along.

## Characters

Each is clearly better at something and a little worse at something else. All numbers are in `shared/cast.js`. The host can switch the differences off.

They are different sizes too, from a mouse about half as tall as a rabbit to a bear half as tall again. Small ones are harder to see. Everybody can squeeze down as low as a rabbit, so no hiding place is out of reach for anyone.

| | Best at | Weaker at |
| --- | --- | --- |
| Rabbit | Jumping | Tires quickly on a wall |
| Fox | Running | Climbing |
| Cat | Climbing, and landing without a stumble | Swimming |
| Bear | Carrying at full speed, and falls | Jumping, low doors, and staying out of sight |
| Mouse | Walking where others crawl, leaving no prints, stirring few bushes | Running |
| Frog | Swimming, and hiding under water without bubbles | Gliding |
| Badger | Stamina | Running |
| Raccoon | Ropes and ladders, five acorns | Swimming |

## The island

About a kilometre across, grown from its name. Each is one of six types (Lake country, Highlands, Old forest, Canyon country, Orchard isle, Fenland), which decides the size and place of its lake and which of ten kinds of country it has (meadow, deep forest, birch wood, blossom, mushroom glen, marsh, coast, heath, mesas and mountains). You may start in a village, a camp, a ruin, by a tower or elsewhere. Every island has a lake with islands in it, a village and a hamlet, and caves, hollow elder trees, burrows, towers, ruins, treehouses, tents, a wreck and floating isles. Ropes run between high places and can be climbed or ridden either way. Rising air lifts a glider. Climbing and gliding use stamina.

Things to use: doors that shut behind you, block the view and creak; ladders to carry and lean against a wall; crates and barrels, stacked in and beside buildings; rowing boats on the lake and the sea, which can also be hidden under. Everyone in the room shares them.

Giant nests, hollow pumpkins, washing lines, leaf heaps and lily pads to duck under are added last, in `shared/extras.js`, from random numbers of their own. Adding more there leaves everything else on every island where it was.

Lakes and the sea can be dived in. A breath lasts about half a minute, and when it runs out you float up unharmed; the frog needs none. Up to five caves lie on the beds, with a mouth under water, a pool inside, a dry ledge and air to breathe. Bubbles rise above them. They are placed by `shared/drowned.js`, and `client/depths.js` draws the weed, the fish and the bubbles.

The Worlds tab keeps the last 24 islands and every one you give a heart, and shares any of them as a link. Raising `VERSION` in `shared/world.js` changes what every name means, so shared links stop matching. A change to the rules only needs `RULES` in `shared/room.js`.

## Rounds

Rounds follow on from wherever you are. Alone, critters hide around you. Together, everybody meets at the campfire nearest to them all, and only somebody more than 150 metres from it is brought along when the next round starts. Nobody is moved when the seekers set out. The host can start on a new island instead.

There are up to nine campfires. Sit at one for a moment and you tire half as fast for two minutes. Between rounds, the map takes you to any you have found.

## Hide and Seek

- **Hiders** get two minutes to travel. Where they are when the seekers set out becomes their den. Leaving it by more than 12 metres puts up birds that everyone can see. Once a round they can slip away: a minute to find a new den with no trace. There is no time limit unless the host sets one. Whoever is still hidden when the round ends wins.
- **Seekers** look for as long as it takes. Their wisp warms and cools with distance, in six steps from 420 metres. Each hider has a search area, an orange circle on the map with a ring of light on the ground, which shrinks over time. An arrow leads to the nearest, and seekers can ask the wisp which way to go. The host chooses how much of this help seekers get. Whoever is found joins the search. Whoever joins late seeks.
- **Animals in trouble** wait around the island: a robin caught in brambles, fireflies shut in a jar, a squirrel that has lost its acorn. A seeker who stays beside one for a moment frees it and is shown the way towards a hider. The robin flies ahead and waits, the fireflies drift off and fade, and the squirrel chatters near by. None goes to the exact place, and hiders are told when one has been helped. An animal in need within 60 metres is a green paw on the map.
- **Charms** glow in hard-to-reach places. For a hider, Frost stops every wisp feeling them for 75 seconds, Echo lays a false trail and Feather gives one more slip away. For a seeker the same charms are Ember (shrinks the search area), Owl (points the way) and Gust (throws you into the sky).

Places to hide that you work yourself, each with its label over it:

- **Wardrobes** shut behind you, and you look out between the slats. Somebody pulling at the door has to keep at it for three seconds.
- **Beds, laid tables, benches and sideboards** have room underneath. A cloth hides you from anybody who does not crouch to look, and stirs when you go under.
- **Round stones** in caves and by hollow rocks roll when you lean on them. Roll one across from inside. Anybody can always push it aside.
- **Gardens of stone animals** have empty plinths. Hide on one and you are a statue, but your eyes blink.

In leaves or long grass a curled-up hider is all but invisible until somebody nearly treads on them. A thrown acorn sounds like somebody moving. Afterwards a map replays the round, and playing earns hats, kept in your browser.

**World of the day** gives everyone the same island and the same three critters, against the clock. It changes at midnight UTC.

## Star Hunt

Twelve stars fall from the sky around the campfire while the round begins. They come to rest under water, on rooftops, along ropes, in rising air and in hiding places. Alone it is a race against your best time at that fire. Together, the most stars wins.

## Honey Hush

An old bear snores beside its honey, somewhere near the campfire. Creep into the ring, touch the heap to take a pot, and carry it out. Running close by makes the bear sleep lightly; crouching makes no sound. When the snoring stops you have two seconds to freeze or get out of its sight. Anyone it sees moving puts the pot back and has to leave the ring before trying again. Alone it is a race against your best time. Together, the most pots wins.

## Sardines

One player hides and everyone else looks. Whoever finds them hides there too, until one is left looking. With fewer than three people, computer players make up the numbers.

## Tag

A ring around the campfire. Whoever is "it" runs a little faster, and an arrow and the wisp lead them to the nearest runner until they are within twelve metres; then they have to look, because runners may hide. Get close and the arm reaches out by itself, and touching tags. Whoever is tagged is stone for fifteen seconds while the others get away, and then gives chase. The least time spent being it wins, and time as stone does not count.

## The Race

Row across a lake, dive through hoops, run and climb from arch to arch, then ride a tall wind up and glide to a campfire. Every island grows its own course from its own lakes, hills and winds (`shared/course.js`), so a course is as repeatable as the island. An orange line under the wisp says where the next gate is and how far. Hoops in the water and the air give a push. Most courses have a shortcut, and a robin knows it. After a long time without a gate, the use button offers the way back to the last one. When somebody is home, everybody else has 90 seconds left. Alone, three computer players race along, and your best time on that island is kept. The race needs a lake, so it is not on offer in the sky islands and deep caves.

## Computer players

In Tag, Sardines and the Race the menu has a number of computer players and a difficulty: easy, normal or tricky. Alone, the game brings enough of them by itself. Difficulty changes how fast they are, how early they notice you, how often they hide and lunge, and how long they take to find you. They live in `shared/bots.js`, walk with the same rules as everybody else, and run in the host's browser.

## Setting things down

Everything is placed by rules, and rules leave the odd thing in the air. `shared/seat.js` is the last look round a finished world: it turns each bridge across its river and makes it reach both banks, lays the logs round a fire on the ground, tips hollow logs with the hillside, and lowers or takes away rocks that hang from a mountain. It uses no random numbers and never moves land, buildings or loose things, so an island keeps its shape. `test/seat.test.js` checks it.

## Starting quickly

The menu opens before any world exists. An island grows quietly behind it, and the top right corner says which one. Choosing to play before it is ready shows the rest of the wait. Opening somebody's link asks their room which island it is on and grows that one instead, and joining a room stops any island that is no longer wanted.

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
| `shared/honey.js`, `client/honey.js` | The sleeping bear: when it wakes, who it sees, and the pots |
| `shared/things.js` | Rules for doors, ladders, crates and boats, shared by the referee and every page |
| `shared/room.js` | The referee: phases, dens, search areas, charms, who can be seen. No network code |
| `client/net.js` | Runs the referee in the host's browser and connects guests over WebRTC, on two lines: one in order, one for positions. Brings back a guest whose link drops |
| `client/rabbit.js` | The eight characters: bodies, fur and clothes |
| `client/gait/` | How they move. `table.js` holds each animal's own gaits, poses, climb, leap and fidgets, and explains how to tune them. `/dev/rabbit.html` shows every state, `dev/gait-check.mjs` measures sliding feet and jumps |
| `client/view.js` | Land, foliage, grass, water, sky, light and the film grade |
| `client/surface.js`, `paint.js` | Bark, thatch, turf and the rest, painted in code, and a solid block of rock that boulders are cut from. `/dev/skins.html` shows them |
| `client/device.js` | The three levels of picture, and a first guess at which suits the device |
| `client/main.js`, `input.js`, `controls.js`, `sound.js` | Interface, controls, audio |
| `client/chase.js` | The camera that follows you. Everything in it is on a soft spring; `test/camera.test.js` counts the jolts |
| `client/map.js`, `lessons.js`, `looks.js` | The map and replay, the tutorial, hats and characters |
| `client/explain.js` | What every mark on the map and screen means |

## When something goes wrong

An error in one picture is written down and the game goes on. If the graphics card is lost and does not come back within ten seconds, if every picture fails, or if a world is still growing after a minute, the page loads itself again and carries on in the same place or the same room (`restart` in `client/fresh.js`), at most three times in five minutes. On glass, a new thumb always takes over the stick, because a tablet does not always report that a finger has gone. Settings has "Copy trouble report"; nothing is sent by itself.

## Known limits

- The host's browser is the server. If the host leaves, the next player becomes the host within a second or two: everybody keeps their place, points and settings, only the round is lost, and the room gets a new code. If the host vanishes without a word (a crash, a dead battery), the others wait about a minute for them first, and check that the old room is really gone. A guest who drops has a minute to come back to the same place, and the game tries by itself.
- Others are drawn about 160 milliseconds behind on one machine, plus the time messages take between you. A host who tampers with their own page could cheat.
- A guest's browser is not told where a hider is unless the seeker could see them or is within 3 metres. Wisp and search area messages are deliberately vague.
- Browsers find each other through PeerJS's free public service. Some work and school networks block direct connections, and there is no relay to fall back on.
- Tested by script: three browsers in one room, eight players against the referee, a simulated gamepad and simulated touch. Safari on a simulated iPad has hosted for Chrome and joined it.
- Not tested yet: people playing for real, a physical gamepad, a real tablet, Firefox, slower computers, two different networks. Chrome and Safari grew identical islands on the five tried; the game says so if two browsers ever differ.
- The look is still in progress.
