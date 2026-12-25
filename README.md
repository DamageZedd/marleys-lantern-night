# Marley's Lantern Night

A cozy one-tap puzzle game for Android. Marley the cat knocks over jars of fireflies, and they light up the village of Firefly Hollow.

## How to play

- Tap one of the three front jars. Its fireflies light every spot of their color that touches a light already on.
- Fireflies with nowhere to go wait on one of five branches. New light can free them and start a chain.
- When the branches are full, the next group sits on Marley's tail. One more group after that, and the town goes dark.
- Paws: 1 for finishing, 2 for never using the tail, 3 for never having more than three groups waiting.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Play in a browser at http://localhost:5173 |
| `npm test` | Run all tests |
| `npm run build` | Type check and build |
| `node tools/find-jars.ts` | Find fair jar orders after changing the village |

## Build the Android app

The tools are in `D:\Android`. In PowerShell:

    $env:JAVA_HOME='D:\Android\jdk'; $env:ANDROID_HOME='D:\Android\sdk'; $env:GRADLE_USER_HOME='D:\Android\gradle'
    npm run build; npx cap sync android; cd android; .\gradlew.bat assembleDebug

The app is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Where things are

- `src/game`: rules, village layout, jar orders, and the computer players that check fairness. No graphics.
- `src/view`: the 3D scene. Each picture is shaped into a 3D surface by a depth map.
- `art/cut.mjs` and `art/finish.mjs`: turn the reference pictures into `public/art`.
