# Marley's Lantern Night, version 2: real 3D and clear play

Date: 2026-12-25. Requested by the user after playing version 1: "a little hard to see what's going on or to know how to play", "we shouldn't really be using 2D images", "Pixar animation type of build quality".

## Goals

1. Every object is a real 3D model that can be seen from any side. No picture layers.
2. A new player knows what to tap within five seconds, without reading.
3. The look follows the user's reference pictures and model sheets.

## What was unclear in version 1

- 193 tiny dots, all colored at once. Nothing showed which ones mattered now.
- Nothing said whether a jar had anywhere to go before it was tapped.
- No first lesson. Easy already used five colors.

## What similar games do

Pixel Flow, the closest hit, uses a few large shooters with ammo numbers, five waiting slots, and a picture that visibly clears. General guidance for first levels: one idea at a time, taught by doing, with little or no text.

## Rules that stay

One tap, three jars, five branches, Marley's tail as the last spot, chains, paws, no timers, instant retry.

## Changes

- **Fewer, bigger lights:** 24 to 80 lanterns per level instead of 193 dots.
- **Three clear states:** lit (glowing), ready (full color, pulsing), and asleep (gray with a small color mark). Only ready lanterns can be lit now.
- **Jars tell the truth:** each shows its firefly count. A jar with somewhere to go bounces and glows. A jar with nowhere to go is dim. Holding a jar previews where its fireflies would land.
- **Lessons by doing:** level 1 is one color and one glowing hand. Level 2 adds a second color. Level 3 shows waiting on a branch and the chain that frees it. Level 4 shows the tail.
- **A path of levels:** 20 levels that grow from 1 color to 5. Every level is proven winnable with three paws, and measured with the random and careful computer players.

## Models

Made from the user's model sheets with an image-to-3D tool, then cleaned, textured, and split into moving parts in Blender: Kaitlyn, Marley, cottages, bakery, trees, bridge, lamp posts, jars, firefly, branches, paws, table and room. The user approves each one before it goes in.

## Performance

60 frames per second on a mid-range Android phone. Up to 150,000 triangles on screen, one shadow-casting light, textures up to 1024 pixels.
