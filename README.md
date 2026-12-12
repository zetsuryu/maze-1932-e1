# Lanternwick Hollow 🏮

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zetsuryu/maze-1932-e1/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zetsuryu/maze-1932-e1/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty **Make the best maze game**:
<https://make.fun/competitions/best-maze-game-20261212-1200>

You are the keeper of a moonlit hedge garden. Five hedges, each larger
and loopier than the last, hide brass keys down their dead ends. Hunt
every key to unlock the glowing **EXIT** gate — while your map fills
in as you explore, your lantern oil slowly burns, and the clock and
step counter judge every wrong turn.

## How to play

- **Move:** WASD / arrow keys, or click a corridor to walk there
  (the keeper pathfinds). Hold **Shift** to sprint — it burns oil.
- **Goal:** collect every brass key, then reach the EXIT gate.
- **Fireflies** (+50) reward detours into dead ends; chain them for a
  rising chime. **Oil flasks** refill your lantern; a dry lantern
  shrinks your light and slows you down.
- **Chalk marks** (Space) note dead ends on both maze and map.
- **Compass hint** (H) draws the route to the nearest key or the gate
  for a few seconds, for 75 points.
- **P / Esc** pause · **R** restart level · **M** mute · **?** help.
- Score chases par time, fireflies and a fully explored map across
  all five hedges, with a star rating per level and a final tally.

Every maze is procedurally generated from a seed (recursive
backtracker plus a braid pass that knocks loops into the hedge), so
`?seed=anything` deals a fresh garden. Art and sound are original:
vector-drawn canvas art and procedural WebAudio chimes, no assets,
no network requests.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` modules:
  `config`, `random`, `maze`, `audio`, `input`, `render`, `main`)
- `screenshots/` — four real renders of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Run the hand-in locally with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Serve `game/` with any static file server to play.

## License

MIT — see [LICENSE](LICENSE).
