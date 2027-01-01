# Browser Minecraft

A small Minecraft-style voxel game that runs in a browser. Open the link, press Play, walk around, break blocks and place blocks. It works with a keyboard and mouse on a computer, and with your fingers on a phone.

**Play:** https://browser-minecraft-tan.vercel.app/

## Controls

### Computer

| Keys | Action |
| --- | --- |
| W A S D | Move |
| Space | Jump |
| Shift (hold) | Sprint |
| F | Fly on and off |
| Left click | Break a block |
| Right click | Place a block |
| 1 to 9 | Pick a block from the hotbar |
| Esc | Pause |
| K or F5 | Save now |
| F9 | Load the last save |
| R | Make a new world |
| Shift + R | Clear the save |

The pause screen shows this same list.

### Phone and tablet

- Left stick: move. Push the stick all the way to sprint.
- Drag on the right side of the screen: look around.
- Buttons: break, place, jump, fly down, fly on and off.
- Tap a block on the hotbar to select it.
- Hold break or place to repeat it.

## What is in the game today

- **World:** 96 x 48 x 96 blocks, made from noise. Hills, a river bed, caves, trees, a small village at the spawn point and a flat area to build on. Press R for a new world from a new seed.
- **Blocks:** 13 solid blocks plus air. Ids are listed below. Water is not in the game yet, so the river is a dry sand bed.
- **Building:** break and place blocks by aiming at them. The block you aim at gets a black outline. The reach is 6 blocks.
- **Mobs:** pigs wander about, zombies walk at you and hit you. A killed mob comes back after 15 seconds. Each mob has a body, head, eyes, arms and legs.
- **Health:** 5 hearts and 20 health points. A zombie hit takes 3 points. The screen flashes red when you are hit. Health comes back 1 point every 9 seconds. At 0 health a "You died" screen shows, a zombie stops the game, and Enter, Space, R or the respawn button starts you again at the spawn point with full hearts.
- **Day and night:** the light changes over time.
- **Saving:** the game saves to the browser in `localStorage`, with the seed, the time of day, the player and every block you changed. Press K or F5 to save now, F9 to load, Shift + R to clear the save. The previous good save is kept as a backup: if the main save is ever damaged, loading recovers the backup (the HUD says `recovered backup save`) instead of starting over, and a save the browser refuses never destroys the previous one.
- **Pause:** Esc opens the pause screen and stops the world. Nothing moves while the menu is up.
- **Touch:** the page detects a touch screen and turns on the on-screen stick and buttons.

Crafting and an inventory screen are not in the game yet.

## Block ids

| Id | Block | Id | Block |
| --- | --- | --- | --- |
| 0 | air | 7 | planks |
| 1 | grass | 8 | glass |
| 2 | dirt | 9 | brick |
| 3 | stone | 10 | snow |
| 4 | sand | 11 | cobble |
| 5 | log | 12 | gold |
| 6 | leaves | 13 | glow |

The hotbar holds ids 1, 3, 4, 5, 7, 8, 9, 12 and 13.

## Files

The game is plain JavaScript in the browser. There is no build step. Three.js is loaded from `index.html`.

| File | What it does |
| --- | --- |
| `index.html` | Page, canvas, HUD, hotbar, health, death screen, touch buttons and the menu |
| `src/main.js` | Start up, game loop, input, pause, health and respawn, wiring |
| `src/world.js` | World size, terrain, river bed, caves, trees, village, spawn |
| `src/blocks.js` | Block table, texture atlas and block colors |
| `src/mesh.js` | Mesh builder, hidden face removal, lighting |
| `src/player.js` | Movement, gravity, collision, flight |
| `src/mobs.js` | Pigs, zombies, their walk, their hits and their respawn |
| `src/save.js` | Save and load in `localStorage`, day and night |
| `src/ui.js` | Hotbar, HUD, health hearts, key list, menu and death screen |
| `src/touch.js` | Stick, look drag and touch buttons for a phone |
| `tests/` | Tests for the game |

## Run it on your computer

```sh
python -m http.server 8000
```

Then open http://localhost:8000. A plain file open will not work, because the page uses modules.

## Tests

```sh
npm test
```

The suite uses `node --test` from Node.js. It needs no install and no network. It covers the core game logic, the health and respawn rules, the pause screen and the touch input. All 19 tests pass on the current `main`.

## Notes for people who work on this repo

- Push small changes straight to `main`. Test before you push, and say what you tested.
- One owner per file, so two people do not write the same file.
- After a push to `main`, ask for a deploy. The live site does not update by itself.
