// Maze generation and route-finding for Lanternwick Hollow.
// A recursive-backtracker carves the hedge, then a "braid" pass knocks
// through a few extra walls so loops exist and route choice matters.
// Breadth-first search answers every distance question the game asks:
// where the exit goes, where keys hide, and which way a click walks.

import { pickWeightedFar, shuffle } from "./random.js";

export const DIRS = [
  { name: "north", dc: 0, dr: -1, wall: "n", opposite: "s" },
  { name: "east", dc: 1, dr: 0, wall: "e", opposite: "w" },
  { name: "south", dc: 0, dr: 1, wall: "s", opposite: "n" },
  { name: "west", dc: -1, dr: 0, wall: "w", opposite: "e" },
];

export function cellIndex(maze, col, row) {
  return row * maze.cols + col;
}

export function inBounds(maze, col, row) {
  return col >= 0 && row >= 0 && col < maze.cols && row < maze.rows;
}

export function generateMaze(cols, rows, rng, braidChance) {
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({ col, row, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const maze = { cols, rows, cells };
  const at = (c, r) => cells[cellIndex(maze, c, r)];

  // Recursive backtracker (iterative, so big hedges cannot blow the stack).
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nc = current.col + d.dc;
      const nr = current.row + d.dr;
      return inBounds(maze, nc, nr) && !at(nc, nr).visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = at(current.col + dir.dc, current.row + dir.dr);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid: open extra walls at dead ends (and a few anywhere) so the
  // hedge has loops. A pure tree maze makes every wrong turn a dead
  // stop; loops make the chalk, the map and the hint worth using.
  for (const cell of shuffle(rng, cells)) {
    const openCount = DIRS.filter((d) => !cell.walls[d.wall]).length;
    const isDeadEnd = openCount === 1;
    const chance = isDeadEnd ? braidChance * 2.2 : braidChance * 0.35;
    if (rng() > chance) continue;
    const closed = DIRS.filter((d) => {
      const nc = cell.col + d.dc;
      const nr = cell.row + d.dr;
      return cell.walls[d.wall] && inBounds(maze, nc, nr);
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    cell.walls[dir.wall] = false;
    at(cell.col + dir.dc, cell.row + dir.dr).walls[dir.opposite] = false;
  }
  for (const cell of cells) delete cell.visited;
  return maze;
}

export function openNeighbours(maze, col, row) {
  const cell = maze.cells[cellIndex(maze, col, row)];
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nc = col + dir.dc;
    const nr = row + dir.dr;
    if (inBounds(maze, nc, nr)) out.push({ col: nc, row: nr, dir: dir.name });
  }
  return out;
}

export function bfsDistances(maze, startCol, startRow) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ col: startCol, row: startRow }];
  dist[cellIndex(maze, startCol, startRow)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[cellIndex(maze, cur.col, cur.row)];
    for (const next of openNeighbours(maze, cur.col, cur.row)) {
      const idx = cellIndex(maze, next.col, next.row);
      if (dist[idx] === -1) {
        dist[idx] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, fromCol, fromRow, toCol, toRow) {
  if (fromCol === toCol && fromRow === toRow) return [{ col: fromCol, row: fromRow }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ col: fromCol, row: fromRow }];
  prev[cellIndex(maze, fromCol, fromRow)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.col === toCol && cur.row === toRow) break;
    for (const next of openNeighbours(maze, cur.col, cur.row)) {
      const idx = cellIndex(maze, next.col, next.row);
      if (prev[idx] === -2) {
        prev[idx] = cellIndex(maze, cur.col, cur.row);
        queue.push(next);
      }
    }
  }
  const targetIdx = cellIndex(maze, toCol, toRow);
  if (prev[targetIdx] === -2) return null;
  const path = [];
  let idx = targetIdx;
  while (idx !== -1) {
    path.push({ col: idx % maze.cols, row: Math.floor(idx / maze.cols) });
    idx = prev[idx];
  }
  return path.reverse();
}

export function deadEndCells(maze) {
  return maze.cells.filter(
    (cell) => DIRS.filter((d) => !cell.walls[d.wall]).length === 1,
  );
}

// Lay out one level: start bottom-left, exit at the farthest reachable
// cell, keys in far dead ends, fireflies rewarding detours, oil where
// a tired lantern is likely to need it.
export function layoutLevel(maze, level, rng) {
  const start = { col: 0, row: maze.rows - 1 };
  const distFromStart = bfsDistances(maze, start.col, start.row);

  let exit = start;
  let best = -1;
  for (const cell of maze.cells) {
    const d = distFromStart[cellIndex(maze, cell.col, cell.row)];
    // Prefer far cells, with a strong bonus for physical distance from
    // the start corner so the gate reads as "across the garden" at a
    // glance and never loiters beside the start stone.
    const across = Math.hypot(cell.col - start.col, cell.row - start.row);
    const score = d + across * 2.6 + (cell.col / maze.cols) * 5 - (cell.row / maze.rows) * 3;
    if (score > best) {
      best = score;
      exit = { col: cell.col, row: cell.row };
    }
  }

  const taken = new Set([
    cellIndex(maze, start.col, start.row),
    cellIndex(maze, exit.col, exit.row),
  ]);
  const claim = (cells) => {
    for (const c of cells) taken.add(cellIndex(maze, c.col, c.row));
    return cells;
  };
  const withDist = (cells) =>
    cells
      .filter((c) => !taken.has(cellIndex(maze, c.col, c.row)))
      .map((c) => ({ col: c.col, row: c.row, dist: distFromStart[cellIndex(maze, c.col, c.row)] }));

  const deadEnds = deadEndCells(maze);
  const keySpots = claim(
    pickWeightedFar(rng, withDist(deadEnds.length >= level.keys ? deadEnds : maze.cells), level.keys, 5),
  );
  const fireflySpots = claim(
    pickWeightedFar(rng, withDist([...deadEnds, ...shuffle(rng, maze.cells).slice(0, 40)]), level.fireflies, 3),
  );
  const flaskSpots = claim(
    pickWeightedFar(rng, withDist(maze.cells), level.flasks, 6),
  );

  const solution = bfsPath(maze, start.col, start.row, exit.col, exit.row);
  return {
    start,
    exit,
    keys: keySpots.map((s, i) => ({ id: "key" + i, col: s.col, row: s.row, taken: false })),
    fireflies: fireflySpots.map((s, i) => ({
      id: "fly" + i, col: s.col, row: s.row, taken: false, phase: rng() * Math.PI * 2,
    })),
    flasks: flaskSpots.map((s, i) => ({ id: "oil" + i, col: s.col, row: s.row, taken: false })),
    solutionLength: solution ? solution.length - 1 : 0,
    distFromStart,
  };
}

// Wall rectangles in cell coordinates, for circle collision. Each hedge
// edge becomes one axis-aligned box centred on the grid line.
export function wallRects(maze, thickness) {
  const rects = [];
  const half = thickness / 2;
  for (const cell of maze.cells) {
    const { col, row, walls } = cell;
    if (walls.n) rects.push({ x: col - half, y: row - half, w: 1 + thickness, h: thickness });
    if (walls.w) rects.push({ x: col - half, y: row - half, w: thickness, h: 1 + thickness });
    if (row === maze.rows - 1 && walls.s) {
      rects.push({ x: col - half, y: row + 1 - half, w: 1 + thickness, h: thickness });
    }
    if (col === maze.cols - 1 && walls.e) {
      rects.push({ x: col + 1 - half, y: row - half, w: thickness, h: 1 + thickness });
    }
  }
  return rects;
}

export function circleHitsRects(x, y, radius, rects) {
  for (const r of rects) {
    const nearestX = Math.max(r.x, Math.min(x, r.x + r.w));
    const nearestY = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - nearestX;
    const dy = y - nearestY;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}
