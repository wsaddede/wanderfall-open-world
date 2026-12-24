# wanderfall-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/wsaddede/wanderfall-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/wsaddede/wanderfall-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Wanderfall** — an open-world courier adventure across the island of
Aurel. Cross a 5200×3800 world on foot, by motor car, on horseback or
by boat; deliver six story parcels from Pinewood Village to the
Emberfall shrine; take paid commissions from notice boards; gather 24
star shards; and mind the day–night cycle, the weather and your fuel
gauge. Seven named landmarks — Pinewood Village, Port Azure,
Lighthouse Point, Sunspire Farm, Frostpeak, the Dune Ruins and
Emberfall — are joined by roads, with a golden route, minimap and
full island map to guide every delivery.

## Run it

Serve `game/` with any static HTTP server and open `index.html`
(the game uses ES modules, so it needs HTTP rather than `file://`):

```sh
python3 -m http.server -d game
# then visit http://localhost:8000
```

- Walk: **W A S D** or arrow keys · **Shift** to sprint
- **E** talk / accept / deliver · **F** ride or step off a vehicle
- **B** notice-board commissions · **Q** quest journal · **M** map
- **P** pause · **K** save · **L** load · **T** shift the weather

No network requests and no asset files: terrain, landmarks,
villagers, wildlife, vehicles, weather and all sound are generated
in code (Canvas 2D + WebAudio).

## Layout

- `game/index.html` — page shell and touch controls
- `game/src/world.js` — geography, biomes, roads, route finding
- `game/src/quests.js` — six-quest story chain and commissions
- `game/src/entities.js` — villagers, wildlife, vehicles, pickups
- `game/src/render.js` — procedural canvas rendering, HUD, panels
- `game/src/audio.js` — synthesized sound effects and engine loop
- `game/src/main.js` — game state, input, save/load, quest flow
- `main.ts` — hand-in program (copies `game/` + `screenshots/`,
  writes `dossier.json` via `vendor/makefun-game.ts`)

MIT licensed, see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
