// Cold-play gate: every level, several seeds — the autopilot plan must
// exist, walk only through open walls, collect every key and reach the exit.
import { LEVELS, buildLevel, autopilotPlan, neighbours } from './game/src/world.js';

let failures = 0;
for (let levelIndex = 0; levelIndex < LEVELS.length; levelIndex++) {
  for (const seed of [20261213, 42, 777, 123456]) {
    const level = buildLevel(levelIndex, seed);
    const route = autopilotPlan(level);
    const tag = `level${levelIndex + 1} seed${seed}`;
    if (!route) { console.log(tag, 'FAIL no route'); failures++; continue; }
    let legal = route[0] === level.start && route[route.length - 1] === level.exit;
    for (let i = 1; i < route.length; i++) {
      if (!neighbours(level.maze, route[i - 1]).includes(route[i])) legal = false;
    }
    const keysHit = level.keys.every(k => route.includes(k));
    const liesHit = level.falseDoors.filter(d => route.includes(d)).length;
    console.log(tag, legal && keysHit ? 'WIN' : 'FAIL',
      `steps=${route.length - 1} keys=${level.keys.length} falseDoors=${level.falseDoors.length} liesOnRoute=${liesHit}`);
    if (!legal || !keysHit) failures++;
  }
}
console.log(failures === 0 ? 'ALL COLD-PLAY PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
