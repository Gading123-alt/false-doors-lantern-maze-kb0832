// THE WALLS REMEMBER YOUR LIES — pure maze logic, shared by the game,
// the cold-play autopilot and the node test. No DOM in here.
//
// The lie: every dead end wears a gilded false door. Walk into one and the
// wall remembers — a red rune is carved there forever, your lantern dims,
// and the flood clock steals five seconds. Three true keys open the exit.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LEVELS = [
  { name: 'The Gilded Cellar', cols: 21, rows: 15, keys: 3, wardens: 2, flood: 150, braid: 0.10 },
  { name: 'The Drowned Archive', cols: 27, rows: 19, keys: 3, wardens: 3, flood: 210, braid: 0.14 },
  { name: 'The Bell Under Water', cols: 33, rows: 23, keys: 4, wardens: 4, flood: 280, braid: 0.18 },
];

// Cell walls bitmask: 1=N 2=E 4=S 8=W. Recursive backtracker on odd grid,
// then braid: knock extra walls so loops reward route choice over luck.
export function generateMaze(cols, rows, seed, braid) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  const dirs = [
    { dx: 0, dy: -1, bit: 1, opp: 4 },
    { dx: 1, dy: 0, bit: 2, opp: 8 },
    { dx: 0, dy: 1, bit: 4, opp: 1 },
    { dx: -1, dy: 0, bit: 8, opp: 2 },
  ];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % cols, cy = (cur / cols) | 0;
    const options = dirs.filter(d => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[(rng() * options.length) | 0];
    const nxt = (cy + d.dy) * cols + (cx + d.dx);
    walls[cur] &= ~d.bit;
    walls[nxt] &= ~d.opp;
    seen[nxt] = 1;
    stack.push(nxt);
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (rng() >= braid) continue;
    const d = dirs[(rng() * 4) | 0];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    walls[y * cols + x] &= ~d.bit;
    walls[ny * cols + nx] &= ~d.opp;
  }
  return { cols, rows, walls, rng };
}

export function neighbours(maze, idx) {
  const { cols, rows, walls } = maze;
  const x = idx % cols, y = (idx / cols) | 0, w = walls[idx], out = [];
  if (!(w & 1) && y > 0) out.push(idx - cols);
  if (!(w & 2) && x < cols - 1) out.push(idx + 1);
  if (!(w & 4) && y < rows - 1) out.push(idx + cols);
  if (!(w & 8) && x > 0) out.push(idx - 1);
  return out;
}

export function bfsPath(maze, from, to) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  prev[from] = -1;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === to) break;
    for (const nxt of neighbours(maze, cur)) {
      if (prev[nxt] === -2) { prev[nxt] = cur; queue.push(nxt); }
    }
  }
  if (prev[to] === -2) return null;
  const path = [];
  for (let cur = to; cur !== -1; cur = prev[cur]) path.push(cur);
  return path.reverse();
}

export function distances(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const nxt of neighbours(maze, cur)) {
      if (dist[nxt] < 0) { dist[nxt] = dist[cur] + 1; queue.push(nxt); }
    }
  }
  return dist;
}

export function deadEnds(maze) {
  const out = [];
  for (let i = 0; i < maze.walls.length; i++) {
    if (neighbours(maze, i).length === 1) out.push(i);
  }
  return out;
}

// Build one level: start bottom-left, exit farthest cell, keys on distant
// dead ends (never the exit), false doors on the remaining dead ends,
// wardens patrolling BFS routes between far-apart cells.
export function buildLevel(levelIndex, seed) {
  const spec = LEVELS[levelIndex % LEVELS.length];
  const maze = generateMaze(spec.cols, spec.rows, seed + levelIndex * 7919, spec.braid);
  const start = (spec.rows - 1) * spec.cols;
  const dist = distances(maze, start);
  let exit = start;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[exit]) exit = i;
  const ends = deadEnds(maze)
    .filter(i => i !== start && i !== exit)
    .sort((a, b) => dist[b] - dist[a]);
  const keys = [];
  for (const end of ends) {
    if (keys.length >= spec.keys) break;
    if (keys.every(k => Math.abs((k % spec.cols) - (end % spec.cols)) +
        Math.abs(((k / spec.cols) | 0) - ((end / spec.cols) | 0)) > 6)) keys.push(end);
  }
  while (keys.length < spec.keys && ends.length) keys.push(ends[keys.length % ends.length]);
  const falseDoors = ends.filter(i => !keys.includes(i));
  const rng = makeRng(seed * 31 + levelIndex);
  const wardens = [];
  for (let w = 0; w < spec.wardens; w++) {
    const a = ends[(rng() * Math.max(1, ends.length)) | 0] ?? exit;
    const b = ends[(rng() * Math.max(1, ends.length)) | 0] ?? start;
    const route = bfsPath(maze, a, b) || [a];
    wardens.push({ route, at: (rng() * route.length) | 0, dir: 1, cell: route[0] });
  }
  return { spec, maze, start, exit, keys, falseDoors, wardens, dist };
}

// The autopilot's winning plan: nearest key first (greedy over BFS), then
// the exit. Returns the full cell-by-cell route; cold-play walks it.
export function autopilotPlan(level) {
  const route = [level.start];
  let at = level.start;
  const remaining = [...level.keys];
  while (remaining.length) {
    let best = null, bestPath = null;
    for (const key of remaining) {
      const path = bfsPath(level.maze, at, key);
      if (path && (!bestPath || path.length < bestPath.length)) { best = key; bestPath = path; }
    }
    if (!bestPath) return null;
    route.push(...bestPath.slice(1));
    at = best;
    remaining.splice(remaining.indexOf(best), 1);
  }
  const tail = bfsPath(level.maze, at, level.exit);
  if (!tail) return null;
  route.push(...tail.slice(1));
  return route;
}

export function scoreRun({ steps, lies, secondsLeft, keysGot, levelIndex }) {
  return Math.max(0, 1000 + levelIndex * 500 + keysGot * 250 +
    Math.round(secondsLeft) * 4 - steps * 2 - lies * 120);
}
