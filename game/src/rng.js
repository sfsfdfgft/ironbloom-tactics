// rng.js — deterministic seeded randomness (mulberry32) and small helpers.
// Every random decision in IRONBLOOM flows through here so a ?seed= replay
// of the same inputs produces the same battle.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, low, high) {
  return low + Math.floor(rng() * (high - low + 1));
}

export function chance(rng, percent) {
  return rng() * 100 < percent;
}

// Stable per-tile hash for terrain texture variation (not gameplay).
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const tileKey = (x, y) => x + ',' + y;
