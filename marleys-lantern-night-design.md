# Marley's Lantern Night: game design

Date: 2026-12-25
Status: approved 2026-12-25, with one change: she can lose, and the game rewards skill. Nothing has been built.

Items marked **(proposal)** are design choices made for you. Change any of them.

## The idea

A town is asleep in the dark. Marley, a cute black cat, sits on a windowsill beside jars of colored fireflies. Tap a jar and Marley knocks it over. The fireflies pour out and light every matching window, lantern, and star they can reach. Light spreads from neighbor to neighbor until the whole town glows.

## Who it is for and why

It is a gift for a friend who loves an ant game in which you pick ants by color and they carry away matching pixels. She also loves black cats. She should be able to play it half asleep on the couch and want one more town.

**Goals**

- One-tap play that needs no instructions.
- Hundreds of tiny things moving after each tap.
- A game that feels made for her.
- A reason to come back tomorrow.

- Easy to play, but she can lose, and she gets better with practice.

**Must never have:** ads, purchases, timers, limited lives, a wait before retrying, guilt messages, or punishment for missing a day.

**Not in the first version:** accounts, leaderboards, multiplayer, app store release, or a level editor.

## What makes it different

Tapping a color and using waiting slots are common in this genre. A quick search also found games with nearby themes:

- [Lighting Puzzle](https://play.google.com/store/apps/details?id=com.Meetagame.LightingPuzzle&hl=en) is the closest. You tap crates to sort items and restore power to a dark building.
- [Lampwisp](https://lampwisp.com/) is a calm color-sorting game about paper lanterns.
- [Lantern Lines](https://idlewickgames.com/games/lantern-lines) relights a village by rotating light paths.

The search found no game with the combination below, but it was not exhaustive. These four things carry the originality:

1. **Marley does it.** Every move is a cat knocking something off a ledge.
2. **Chain reactions.** New light opens new spots, so waiting fireflies launch themselves and can set off more.
3. **The town plays music.** Each landing plays a note, and a finished town plays its full lullaby.
4. **The stars hold a secret.** The last lights form a constellation picture chosen for her.

## What she sees

A small 3D town, like a glowing tabletop model, with Marley and the jars on a windowsill close to the camera. The camera sways gently. Dragging tilts the view up to 15 degrees and springs back, so she can peek around but never gets lost. Every light spot is visible from the normal view.

```
+--------------------------------+
|   *    .   *     .    *    .   |  stars (hidden constellation)
|      .    *    .    *          |
|     /\        ____      /\     |
|    /##\  o-o-|# # |-o-o/##\    |  windows and string lights
|    |# |      | #  |    | #|    |
|  ~~~~~~~~ reflections ~~~~~~~~ |
|                                |
|  \_1_  \_2_  \_3_  \_4_  \_5_  |  five waiting branches
|                                |
|   /\_/\     [R]  [B]  [G]      |  front jars: tap one
|  ( o.o )    [Y]  [R]  [B]      |  next jars, visible behind
|   Marley    [G]  [Y]  [R]      |
+--------------------------------+
```

## Exact rules

**The town**

- A town has 200 to 600 light spots. Each has one color and a list of neighbors.
- Neighbors are set in the level data. They follow what the eye expects: windows on one house, bulbs on one string, or a chimney and the star above it.
- One warm lamp is lit at the start. Every spot connects back to it through neighbors.
- A spot is **open** when it is unlit and at least one neighbor is lit.

**The jars**

- Jars stand in three columns. Only the front jar in each column can be tapped.
- The jar behind each front jar is visible, so she can plan if she wants to.
- Each jar holds one color and shows how many fireflies are inside.
- For each color, the total number of fireflies equals the number of spots.

**One tap**

1. Marley knocks the jar over.
2. Its fireflies fill open spots of their color, nearest to the starting lamp first. Each landing may open more spots, which they can also fill.
3. Leftover fireflies from that jar take one free branch. Groups never merge, even if their colors match.
4. Whenever a spot opens, waiting groups of that color launch automatically. They take turns, oldest first, and each lands all it can before the next one goes.
5. This repeats until nothing else can land. A branch becomes free when its group is empty.

**How she loses**

- When all five branches are full, the next leftover group sits on **Marley's tail**. This is the last spot. Marley's eyes go wide, the tail twitches, and the music thins out.
- If another group then needs a place, she loses. The waiting fireflies drift away, the lights go out house by house, and Marley yawns.
- One tap restarts the same town with the same jars, in under two seconds. There is no limit on tries.
- The tail becomes free again if its group finds a home, so she can recover from a close call.

**How she wins:** every spot is lit. If she empties every jar without losing, the town is always complete, because color totals match and every spot connects to the lamp.

**Where the skill is:** there are never more than three choices, so a tap needs little thought. Better players learn to:

- pick the color with the most open spots,
- avoid a color that is already waiting, because it has nowhere to land,
- look at the jar behind before tapping the one in front, and
- save up waiting groups that one good tap will release in a chain.

**Paw prints**

| Rating | Requirement |
|---|---|
| 1 paw | Light the town |
| 2 paws | Never use Marley's tail |
| 3 golden paws | Never have more than three groups waiting after a tap |

**Fairness:** a solver must prove that three paws are possible in every town. Computer players also measure difficulty: one taps at random and one plays carefully. Careful play must win much more often than random tapping.

**Fast tapping:** the rules resolve each tap instantly, and the animation catches up. Taps are never ignored. If she taps quickly, Marley moves faster.

## Marley

- **Look:** a cute 3D cartoon of the friend's real cat, based on a photo. Sleek, short, solid black fur. Tall, wide-set ears with dusty pink-brown insides. Large, round, yellow-green eyes with an amber rim and narrow pupils. A slim face, a long neck, a very upright sitting pose, and a tiny pink spot at the lower lip. A soft moonlit outline and a warm windowsill keep Marley visible in the dark.
- **Signature expression:** a wide-eyed, slightly startled stare straight at the player. Marley makes it before every knock.
- **The knock:** a look at the player, one slow paw, then *tink*. The jar tips, the cork pops, and the fireflies escape. It takes under half a second, with several variations such as a tail swish, a head bump, or a very deliberate stare. Jars land on a cushion and never shatter.
- **Between taps:** Marley watches fireflies, swats at them, grooms, or falls asleep.
- **Petting:** tapping Marley gives a purr, a slow blink, or a playful paw.
- **Big chains:** Marley gets the zoomies and runs across the lit rooftops. This is only a celebration and does not affect the puzzle.
- **End of a town:** Marley curls up in a lit window.

## Why she will want one more

- **Each tap:** fireflies stream out, lights bloom, and soft notes play.
- **Every few taps:** a chain reaction. Notes climb and the glow swells as it grows.
- **During a town:** finishing a house wakes it. Smoke rises, a baker opens up, or another cat appears at the window.
- **End of a town:** the constellation appears, the lullaby plays, and fireworks go off.
- **After a town:** it joins her glowing map, and the next town shows as a dark outline with one tiny light on.
- **Collecting:** finished towns unlock things for Marley's windowsill, such as cushions, collars, and toys **(proposal)**.
- **Every night:** one new generated town appears. Missing a night costs nothing **(proposal)**.

A town should take about two to three minutes and 20 to 30 taps.

## First version

- Ten handmade towns, plus the nightly town **(proposal)**.
- Town 1 uses two colors and cannot fill the branches. It teaches by letting her tap.
- Colors increase gradually to a maximum of six.
- Later towns use longer light paths and more buried jars. They never use time pressure.

| Towns | Colors | Lights | Feel |
|---|---|---|---|
| 1-2 | 2-3 | about 200 | Learn by tapping |
| 3-6 | 4-5 | 250-400 | Chains become common |
| 7-10 | 5-6 | 400-600 | Big finishes |

## Look and sound

- Deep blue night, with warm and jewel-colored lights that bloom softly.
- Unlit spots show a dim tint of their color, so the scene is readable from the start.
- Each color also has its own small symbol on jars and spots, with a setting to make symbols stronger. This helps in the dark and with color blindness.
- Landing notes come from one gentle scale, so any order sounds pleasant.
- Mute and reduced-motion settings are included.

## Personal details to fill in

The game works without these. Generic pictures fill any gaps.

- Marley's collar, if there is one (the photo is unclear), and any funny habits.
- Ten constellation pictures: pets, hobbies, favorite things, inside jokes.
- Places worth turning into towns.
- An optional message for the last town.

## Ways to build it

**Update, 2026-12-25:** this is an Android game. The 3D web game below is packaged as an installable Android app with Capacitor, so it works offline and can vibrate. The iPhone and link-sharing notes below no longer apply.

| Approach | Good | Bad |
|---|---|---|
| **3D web page with Three.js (my pick)** | Opens from a link on any modern phone. Easy to update. | No reliable vibration on iPhone. Glow effects must stay light on older phones. |
| App store app | Full access to phone features. | Store accounts, review, and separate phone setup slow down a gift. |
| Game engine exported to web | Strong 3D animation tools. | Larger download and more machinery than a one-tap game needs. |

The game is in 3D, as requested. The web page is my pick because sending her a link is the easiest way to give it to her. It will use TypeScript and Three.js. Houses, trees, and lights are simple 3D shapes made in code, so new towns need no model files. Marley is a custom 3D model made in Blender, with separate parts that the game animates.

**Phone limits**

- iPhone browsers do not support the standard web vibration feature. Sound and motion must carry the feel, with vibration only as an Android extra.
- Sound starts after her first tap, because phone browsers generally require one.
- Progress is saved on her phone, with no account. Browser and home-screen versions may not share a save. This must be tested before she gets the link.
- Target: smooth play at 60 frames per second with 600 lights, with fewer glow effects on slower phones.

## Build order

1. **One playable town.** Marley, jars, chains, sound, winning, and losing, with easy, medium, and hard jar orders. Includes the tested rules and the solver. You play it on a phone, and we adjust the feel before going further.
2. **Level tools.** The town generator and difficulty tuning for many towns.
3. **All ten towns,** the map, and saved progress.
4. **Nightly town,** windowsill collection, and personal pictures.
5. **Testing on iPhone and Android,** then the link.

## How we will know it works

- She understands it within one town, with no explanation.
- Someone testing it starts a second town without being asked.
- Knocking over a jar is still funny on the thirtieth tap.
- Every town passes the solver, and careful play wins far more often than random tapping.
- After losing, a tester taps retry right away and can say what they would do differently.

## Still open

- **Where the link lives.** It must open without her needing an account. This can be decided after the first playable town.
- **Her phone.** Assumed unknown, so both iPhone and Android are supported.

## Left to the builder

Exact colors, melodies, animation timing, town layouts, and file structure.
