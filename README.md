# MINUTE HAND — The Clockmaker's Escape

[![make.fun](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/rren7975-cell/best-escape-room-game-20261221/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/rren7975-cell/best-escape-room-game-20261221/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600)

The clockmaker has locked you in his workshop. One fixed room — a red
EXIT door, a **giant wall clock frozen at 3:30**, a gear cabinet, a
workbench — and **six chained puzzles** where every lock hands you the
tool for the next. Escape before the minute hand runs out: **8:00** on
the clock, 10,000 points on the table.

![Title](screenshots/01-title.jpg)

## How to play

Open `game/index.html` in any modern browser (or serve the `game/`
folder). No downloads, no network, no account — it runs from `file://`.
**Mouse / touch only.**

1. **The missing numerals** — the clock has lost IV, VII and IX. Drag
   the three brass tiles from the shelf into their glowing slots. The
   clock chimes back to life and drops a **brass key**; its hands glow
   red, blue and green.
2. **The toolbox** — click the three colour dials to match the glowing
   hands (red, blue, green), then turn the brass key. Inside: a
   **horseshoe magnet**.
3. **The floor grate** — a silver key glints under the bars. Hold the
   magnet and drag slowly: the key follows it through the grate to the
   green extraction slot.
4. **The gear cabinet** — unlock it with the silver key and drag the
   three loose gears onto their pegs, small → medium → large, until
   they mesh and turn.
5. **The breakers** — follow the brass wire printed on the panel:
   A up, B down, C up. Power surges to the door.
6. **The five-icon door** — press clock, key, magnet, gear, switch:
   everything you touched, in the order you used it. The door swings
   open to daylight.

![The clock](screenshots/02-clock.jpg)
![Magnet and grate](screenshots/03-magnet.jpg)
![The powered door](screenshots/04-door.jpg)

## Scoring & polish

- Score starts at **10,000**, −10 per second, −250 per hint (three
  escalating hints per puzzle, 💡 top-right), −100 per wrong move;
  escaping banks +5 per second left. Best escape persists in
  `localStorage`.
- The room is alive: swinging pendulum, live second hand once restored,
  flickering lamp glow, pulsing hotspots on the current puzzle,
  particle bursts on every solve, screen shake on mistakes, and an
  objective banner that always tells you the next thread to pull.
- Fully synthesized WebAudio — clock chimes, dial clicks, magnet
  scrape, gear clunks, breaker snaps, power hum and an escape fanfare.
  `M` or 🔊 mutes.
- Pure puzzle logic lives in `game/src/logic.js` (no DOM) with 38
  assertions in `tests/logic.test.mjs` covering the full solve path,
  wrong-move handling, scoring and the timer:
  `node tests/logic.test.mjs`.

MIT licensed. Built for the make.fun escape-room bounty.
