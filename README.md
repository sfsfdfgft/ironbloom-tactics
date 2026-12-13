# ⚜ IRONBLOOM — a turn-based tactics campaign

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sfsfdfgft/ironbloom-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sfsfdfgft/ironbloom-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Six heroes, one banner. **IRONBLOOM** is a complete three-chapter turn-based
tactics game that runs entirely offline in the browser — no build step, no
network requests, no assets. Every unit, tile and sound is drawn or
synthesized in code.

The Ashen Company is tolling the valley road. Lead Bram the knight, Sella
the archer, Odo the mage, Mira the cleric, Rook the cavalier and Vex the
rogue across a river ford, into Warlord Karg's toll camp, and finally hold
the Bloomkeep against the revenge assault.

## How to play

- **Initiative:** every unit acts once per round in speed order — the queue
  across the top always shows who is next, friend and foe alike.
- **Move:** click a blue tile (path + cost preview on hover), or use
  arrow keys/WASD + Enter. Forest and hills cost 2 movement; rivers block;
  bridges cross.
- **Attack:** press `1` (or the Attack button), hover a foe in the red
  tiles to see the full forecast — hit %, damage, crit %, and the
  counterattack coming back — then click to strike. Archers fight at
  2–3 tiles and are helpless up close.
- **Skills:** press `2`. Shield Wall (adjacent allies +4 DEF), Piercing
  Shot (line through a formation), Fireball (3×3 blast + burn), Mend
  (+15 HP), Charge (+2 damage per tile ridden), Backstab (+8 when an ally
  stands on the foe's far side). All on cooldowns, all combinable.
- **Terrain decides fights:** forest +2 DEF and −20% to be hit, hills
  +2 ATK/+10% hit, villages and forts heal and shelter. Misses tell you
  why ("Miss — forest cover!").
- **Campaign:** XP and levels carry between chapters; fallen heroes
  retreat and return next chapter at half HP. Objectives change: rout,
  fell the warlord, then survive 8 rounds (or rout them anyway).
- **Enemy AI** scores every reachable tile for expected damage, kills,
  counterattack risk, cover and exposure. Bowmen keep their distance, the
  hexer poisons, Karg slams clustered heroes and shoves them back.
- Keys: `1` attack · `2` skill · `3`/`E` wait · `Esc` cancel ·
  `Tab` inspect heroes · `H` help · `M` mute. `?seed=N` replays the exact
  same battle; progress saves to localStorage.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

or simply open `game/index.html` in a desktop browser. Screenshot staging
of real mid-game states: `?shot=cover`, `?shot=skill`, `?shot=briefing`,
`?shot=victory`.

## Source layout

| File | Job |
| --- | --- |
| `game/src/data-classes.js` | Terrain rules, classes, skills (pure data) |
| `game/src/data-maps.js` | The three chapter grids, deployments, briefings |
| `game/src/rng.js` | Seeded deterministic randomness |
| `game/src/pathfind.js` | Dijkstra movement ranges, paths, weapon tiles |
| `game/src/combat.js` | Forecast maths, strikes, counters, skill effects |
| `game/src/ai.js` | Enemy tile/target scoring and turn plans |
| `game/src/state.js` | Game state, initiative, turn flow, XP, win/lose |
| `game/src/render-board.js` | Terrain painting + tactical overlays |
| `game/src/render-units.js` | Hand-drawn class figures, HP bars, effects |
| `game/src/render-hud.js` | Queue, forecast panel, screens, help |
| `game/src/input.js` | Mouse + keyboard, hover previews |
| `game/src/audio.js` | Synthesized WebAudio sound effects |
| `game/src/main.js` | Boot, render loop, `?shot=` staging, test handle |
| `main.ts` | Copies `game/` + `screenshots/` out, writes `dossier.json` |

<sub>Entered on [make.fun](https://make.fun/?ref=ef6rsqkb&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
