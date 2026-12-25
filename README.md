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

Java is in `D:\Android\jdk`. The Android tools and a working copy of the project are in `C:\AndroidBuild`, because drive D is a USB hard drive and makes builds many times slower. In PowerShell, from this folder:

    npx tsc; npx vite build --outDir C:/AndroidBuild/dist --emptyOutDir
    robocopy C:\AndroidBuild\dist C:\AndroidBuild\project\android\app\src\main\assets\public /MIR
    $env:JAVA_HOME='D:\Android\jdk'; $env:ANDROID_HOME='C:\AndroidBuild\sdk'; $env:GRADLE_USER_HOME='C:\AndroidBuild\gradle'
    cd C:\AndroidBuild\project\android; .\gradlew.bat assembleDebug

The app is written to `app\build\outputs\apk\debug\app-debug.apk`. If you change anything in this folder's `android` directory, copy it to the working copy too.

## Where things are

- `src/game`: rules, village layout, jar orders, and the computer players that check fairness. No graphics.
- `src/view`: the 3D scene. Each picture is shaped into a 3D surface by a depth map.
- `art/cut.mjs` and `art/finish.mjs`: turn the reference pictures into `public/art`.
