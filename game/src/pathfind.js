// pathfind.js — movement ranges (Dijkstra over terrain costs), concrete
// paths for animation, and weapon-range tile sets. Pure functions of the
// grid + unit list; nothing here mutates game state.

import { TERRAIN } from './data-classes.js';
import { COLS, ROWS } from './data-maps.js';
import { tileKey } from './rng.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (grid, x, y) => TERRAIN[grid[y][x]];
export const terrainCharAt = (grid, x, y) => grid[y][x];

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Tiles a unit can end its move on, with the cheapest cost to each.
// Allies may be passed through but not stopped on; enemies block entirely.
export function movementRange(grid, units, unit) {
  const cost = new Map([[tileKey(unit.x, unit.y), 0]]);
  const frontier = [{ x: unit.x, y: unit.y, c: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.c - b.c);
    const cur = frontier.shift();
    if (cur.c > cost.get(tileKey(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(grid, nx, ny).moveCost;
      if (!Number.isFinite(step)) continue;
      const blocker = unitAt(units, nx, ny);
      if (blocker && blocker.team !== unit.team) continue;
      const next = cur.c + step;
      if (next > unit.mov) continue;
      if (next < (cost.get(tileKey(nx, ny)) ?? Infinity)) {
        cost.set(tileKey(nx, ny), next);
        frontier.push({ x: nx, y: ny, c: next });
      }
    }
  }
  // Remove tiles occupied by allies (the unit's own tile stays: "stay put").
  for (const key of [...cost.keys()]) {
    const [x, y] = key.split(',').map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) cost.delete(key);
  }
  return cost;
}

// Cheapest concrete path (list of tiles, start first) or null.
export function findPath(grid, units, unit, tx, ty) {
  const range = movementRange(grid, units, unit);
  if (!range.has(tileKey(tx, ty))) return null;
  const path = [{ x: tx, y: ty }];
  let cx = tx, cy = ty;
  while (!(cx === unit.x && cy === unit.y)) {
    const here = range.get(tileKey(cx, cy));
    let stepped = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const prev = range.get(tileKey(nx, ny));
      if (prev === undefined) continue;
      // The step into (cx,cy) cost terrainAt(cx,cy); allies passed through
      // were removed from the range, so also accept equal-cost neighbours
      // that an ally stands on by recomputing their entry cost.
      if (prev + terrainAt(grid, cx, cy).moveCost === here) {
        path.unshift({ x: nx, y: ny });
        cx = nx; cy = ny; stepped = true; break;
      }
    }
    if (!stepped) {
      // Fallback: walk through an ally tile whose cost was pruned.
      let best = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const occupant = unitAt(units, nx, ny);
        if (!occupant || occupant.team !== unit.team) continue;
        const entry = terrainAt(grid, nx, ny).moveCost;
        if (!Number.isFinite(entry)) continue;
        if (here - terrainAt(grid, cx, cy).moveCost >= entry) best = { x: nx, y: ny };
      }
      if (!best) return null;
      path.unshift(best);
      cx = best.x; cy = best.y;
    }
  }
  return path;
}

// All tiles within [min,max] Manhattan range of (x,y) — weapon coverage.
export function rangeTiles(x, y, min, max) {
  const tiles = [];
  for (let ty = y - max; ty <= y + max; ty++) {
    for (let tx = x - max; tx <= x + max; tx++) {
      if (!inBounds(tx, ty)) continue;
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Tiles a piercing line shot would cross from (x,y) toward (tx,ty):
// a straight orthogonal line, length capped at `length`.
export function lineTiles(x, y, tx, ty, length) {
  if (tx !== x && ty !== y) return [];
  const dx = Math.sign(tx - x), dy = Math.sign(ty - y);
  if (dx === 0 && dy === 0) return [];
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const nx = x + dx * i, ny = y + dy * i;
    if (!inBounds(nx, ny)) break;
    tiles.push({ x: nx, y: ny });
  }
  return tiles;
}
