# Marley's Lantern Night

A cozy one-tap puzzle game for Android. Marley the cat knocks over jars of fireflies, and they light up the village of Firefly Hollow.

<p align="center">
  <img src="docs/pictures/play.webp" width="230" alt="Marley knocks over jars and the village lights up">
  <img src="docs/pictures/level.webp" width="230" alt="A snowy village with 83 lanterns">
  <img src="docs/pictures/looks.webp" width="230" alt="Marley in the wardrobe, wearing an elf suit">
  <img src="docs/pictures/photo.webp" width="230" alt="A photo card of Marley">
</p>

## Get the game

**[Download for Android](https://github.com/DamageZedd/marleys-lantern-night/releases/latest/download/Marleys-Lantern-Night-1.0.apk)**, or scan this with the phone's camera:

<img src="docs/pictures/qr.png" width="180" alt="QR code that downloads the game">

Open the downloaded `.apk` file on the phone. Android asks once to allow installing apps from the browser. There are no ads and nothing to buy. A new version installs over the old one and keeps your progress.

## How to play

- Tap one of the three front jars. Its fireflies light lanterns of their own color that are linked by a wire to a light already on.
- Tap a lantern to see which lanterns it is linked to.
- The two small jars beside each big one come next, the larger one first. Tapping in a fixed pattern does not win, so plan ahead.
- Hold a jar to see where its fireflies would go. Letting go after a hold does not use a turn.
- Fireflies with nowhere to go wait on one of three branches. New light can free them and start a chain.
- When the branches are full, the next group sits on Marley's tail. One more group after that, and the town goes dark.
- Levels never end. Each one is a new village with one more house than the last, up to 80, on a bigger and bigger table, with up to 130 lanterns in six colors.
- Pinch to zoom in on the village. Drag the village to turn it all the way around, and tap the button at the top to go back. Drag anywhere else to swing the camera. The season changes every five levels.
- Paws: 1 for finishing, 2 for never using the tail, 3 for never having more than two groups waiting.
- Light starts at the golden lantern in the middle and spreads outward. Shining lanterns can be lit next.
- Winning earns coins. A gift box costs 30 and holds a random hat, collar, outfit or pair of shoes for Marley, out of 400. Doubles sell for 15.
- Clothes that belong together make a look. There are 19, and finishing one pays 30 coins.
- Tonight's Village is on the main menu from level 4 on. Everyone gets the same one, and a new one comes every morning at 4. The first win pays 20 coins, and the result can be shared.
- Leave Marley alone for a bit and he gets up to mischief. It never changes the puzzle, and a tap calls him back.
- Take Marley's photo in the wardrobe, then save it or share it.
- The backup code in the settings moves your progress to another phone. Delete everything, also in the settings, starts over from nothing after asking twice.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Play in a browser at http://localhost:5173 |
| `npm test` | Run all tests |
| `npm run build` | Type check and build |
| `node tools/find-levels.ts` | Find a fair town for each of the first 300 levels again, after changing villages, levels or rules (several minutes) |
| `python tools/pack.py <names>` | Pack finished models from `C:\ModelLab` into `public/models` |

## Build the Android app

Java is in `D:\Android\jdk`. The Android tools and a working copy of the project are in `C:\AndroidBuild`, because drive D is a USB hard drive and makes builds many times slower. In PowerShell, from this folder:

    npx tsc; npx vite build --outDir C:/AndroidBuild/dist --emptyOutDir
    robocopy C:\AndroidBuild\dist C:\AndroidBuild\project\android\app\src\main\assets\public /MIR
    $env:JAVA_HOME='D:\Android\jdk'; $env:ANDROID_HOME='C:\AndroidBuild\sdk'; $env:GRADLE_USER_HOME='C:\AndroidBuild\gradle'
    cd C:\AndroidBuild\project\android; .\gradlew.bat assembleRelease

The app is written to `app\build\outputs\apk\release\app-release.apk`. It is signed with the key in `.android\debug.keystore` in your user folder, or the one named by `MARLEY_KEYSTORE`. Updates only install when the key stays the same, so keep a copy of it. If you change anything in this folder's `android` directory, copy it to the working copy too.

## Where things are

- `src/game`: rules, endless levels, village layouts, and the computer players that check fairness. No graphics.
- `src/view`: the 3D scene, built from the models in `public/models`.
- `src/main.ts` connects the rules, the scene, the sound and the menus (`src/ui.ts`).
- `tools/models`: copies of the scripts that made the models. They run in `C:\ModelLab`, which holds the Python setup, the sculpting model and the pictures: `sculpt.py`, then `export.py`, then `tex.py` with a file from `jobs`, then `tools/pack.py`.
- `tools/models/houses.py` models and paints the bakery, flower shop, inn, clock tower and windmill in Blender.
- `tools/models/k1_face.py`, `k2_dress.py` and `k3_rig.py` build Kaitlyn in Blender, in that order, and write `kaitlyn.glb`. Her body starts from the free Human Base Meshes by Blender Studio (CC0). The finished scene is `C:\ModelLab\build\kaitlyn.blend`.
- Marley is built by `g1_graft.py`, `g1_fuse.py`, `g2_dress.py` and `g3_rig.py`, in that order: the sheet's face on a body sculpted from the sheet's side view, with bones and twelve poses. `view.py` runs the Blender steps in the background and renders pictures.
- `lite.py` makes the light building models that big villages use.
- `art`: scripts from version 1, which used flat pictures (git tag `v1-pictures`).
