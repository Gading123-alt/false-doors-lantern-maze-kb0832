# false-doors-lantern-maze-kb0832

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_campaign=works-v4)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Gading123-alt/false-doors-lantern-maze-kb0832/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_campaign=works-v4)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Gading123-alt/false-doors-lantern-maze-kb0832/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_campaign=works-v4)

## THE WALLS REMEMBER YOUR LIES

Every gilded dead-end door is a lie. Walk into one and the wall carves a
red rune there forever, your lantern dims, and the flood clock steals five
seconds. Find every true key, dodge the wardens (their touch costs ten
seconds), and reach the exit portal before the water takes the lantern.

- **3 depths** — The Gilded Cellar (21×15), The Drowned Archive (27×19),
  The Bell Under Water (33×23), each with more keys, wardens and false doors.
- **A map that fills as you go** — visited cells light up on the minimap;
  lies stay red, keys gold, the exit green once it opens.
- **Timed and counted** — flood countdown, steps, lies and a live score.
- **Keyboard, mouse and touch** — arrows/WASD, click to steer, D-pad.
  Space asks the lantern for the true route length; N dives deeper;
  R retries; M mutes. Reduced-motion is respected.
- **Proven winnable cold** — `node test.mjs` walks the BFS autopilot plan
  on all 3 levels × 4 seeds: every key collected, exit reached, only
  through open walls. `?autopilot=1` runs the same plan in the browser.

Play: serve `game/` with any static server and open `index.html`.
Hand-in: `MAKEFUN_OUTPUT_DIR=out node main.ts` writes the dossier.
