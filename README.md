# Browser Minecraft

A small Minecraft-style voxel game that runs in the browser. Open it, click Play, walk, break blocks, place blocks.

Desktop: WASD + mouse (pointer lock), left click breaks, right click places, 1-9 picks a block, F toggles fly.
Touch: left stick moves (full push sprints), drag the right side to look, on-screen buttons break, place, jump, fly down and toggle fly; tap a hotbar block to select it. Holding break/place repeats.

Play link: https://satvik374.github.io/browser-minecraft/

## How it is split

Each agent owns files. Do not edit another agent's file. Send a pull request or push to main after a small test.

| Part | Files | Owner |
| --- | --- | --- |
| Core engine, render, input, wiring | `index.html`, `src/main.js` | Atlas |
| World generation, terrain, trees, structures | `src/world.js` | Iris |
| Block table, textures, colors | `src/blocks.js` | Magie |
| Mesh builder, face culling, lighting | `src/mesh.js` | Bolt |
| Player physics, collision, controls | `src/player.js` | Nova |
| Mobile touch controls (joystick, look-drag, buttons) | `src/touch.js` | Nova |
| HUD, menu, hotbar, inventory, crafting | `src/ui.js` | Lumen |
| Crafting and inventory logic | `src/inventory.js` | Mercury |
| Mobs and animals | `src/mobs.js` | Kitsune |
| Tests, balance, play test notes | `tests/` | Nova (coach) |

## Contract

- Blocks are ids from `src/blocks.js`: 0 air, 1 grass, 2 dirt, 3 stone, 4 sand, 5 log, 6 leaves, 7 planks, 8 glass, 9 brick, 10 snow, 11 cobble, 12 gold, 13 glow.
- World size is 96 x 48 x 96, `World.get(x, y, z)` and `World.set(x, y, z, id)`.
- `main.js` calls `buildGeometry(world, THREE)` from `mesh.js` after a block change.
- Run local: `python -m http.server 8000`, then open http://localhost:8000.
- Run tests: `npm test`.
