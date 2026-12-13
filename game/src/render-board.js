// render-board.js — terrain painting (pre-rendered once per chapter to an
// offscreen canvas) and the tactical overlays: movement range, attack
// range, skill areas, hover path and cursor. Overlays are translucent so
// the board always stays readable underneath.

import { G, BOARD, activeUnit } from './state.js';
import { COLS, ROWS } from './data-maps.js';
import { tileHash } from './rng.js';
import { lineTiles, unitAt } from './pathfind.js';
import { SKILLS } from './data-classes.js';

let terrainCanvas = null;
let terrainChapter = -1;

export function invalidateBoardCache() { terrainChapter = -1; }

const tilePx = (x, y) => ({ px: BOARD.x + x * BOARD.tile, py: BOARD.y + y * BOARD.tile });

function paintTile(ctx, ch, x, y) {
  const { px, py } = tilePx(x, y);
  const T = BOARD.tile;
  const h = tileHash(x, y);
  const base = {
    '.': ['#5c7a44', '#64824a', '#55703f'],
    '=': ['#9a8a68', '#a3906e', '#91825f'],
    'B': ['#2e5f7a', '#2e5f7a', '#2e5f7a'],
    'F': ['#41603a', '#3a5734', '#46663e'],
    'H': ['#7d7a4e', '#857f53', '#756f47'],
    'V': ['#6b7f4a', '#71854e', '#657746'],
    'T': ['#6f6a5e', '#767165', '#686357'],
    '~': ['#2e5f7a', '#326684', '#2a5872'],
    'M': ['#5c6658', '#626d5e', '#565f52'],
  }[ch][Math.floor(h * 3)];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, T, T);

  // Ground texture: grass tufts / pebbles, seeded per tile.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + tileHash(x, y, i + 1) * (T - 12);
    const gy = py + 8 + tileHash(x, y, i + 11) * (T - 14);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 2, gy - 5);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 4);
    ctx.stroke();
  }

  if (ch === '=') { // road: wheel ruts
    ctx.strokeStyle = 'rgba(90,72,44,0.55)';
    ctx.lineWidth = 3;
    for (const off of [18, 44]) {
      ctx.beginPath();
      ctx.moveTo(px, py + off);
      ctx.lineTo(px + T, py + off + (h - 0.5) * 4);
      ctx.stroke();
    }
  }
  if (ch === '~' || ch === 'B') { // river waves
    ctx.strokeStyle = 'rgba(190,225,245,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + tileHash(x, y, i + 21) * 6;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + T / 2, wy - 5, px + T - 6, wy);
      ctx.stroke();
    }
  }
  if (ch === 'B') { // bridge planks + rails
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(px, py + 10, T, T - 20);
    ctx.fillStyle = '#77592f';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 13, py + 10, 3, T - 20);
    ctx.fillStyle = '#5f4626';
    ctx.fillRect(px, py + 7, T, 5);
    ctx.fillRect(px, py + T - 12, T, 5);
  }
  if (ch === 'F') { // pine cluster
    const trees = [[20, 38, 15], [42, 30, 18], [32, 48, 13]];
    for (const [ox, oy, s] of trees) {
      ctx.fillStyle = '#4a3826';
      ctx.fillRect(px + ox - 2, py + oy, 4, 8);
      ctx.fillStyle = '#24401f';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s - 12);
      ctx.lineTo(px + ox - s * 0.62, py + oy + 2);
      ctx.lineTo(px + ox + s * 0.62, py + oy + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2f5527';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s - 12);
      ctx.lineTo(px + ox - s * 0.4, py + oy - 4);
      ctx.lineTo(px + ox + s * 0.4, py + oy - 4);
      ctx.closePath(); ctx.fill();
    }
  }
  if (ch === 'H') { // hill mound + contour
    ctx.fillStyle = '#93865a';
    ctx.beginPath();
    ctx.ellipse(px + T / 2, py + T - 12, 26, 15, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,66,38,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px + T / 2, py + T - 12, 17, 9, 0, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#a89a6c';
    ctx.beginPath();
    ctx.ellipse(px + T / 2, py + T - 26, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ch === 'V') { // village house
    ctx.fillStyle = '#c9b18c';
    ctx.fillRect(px + 16, py + 30, 32, 22);
    ctx.fillStyle = '#8c4a3f';
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 32);
    ctx.lineTo(px + 32, py + 16);
    ctx.lineTo(px + 52, py + 32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5f4626';
    ctx.fillRect(px + 28, py + 40, 8, 12);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(px + 19, py + 37, 6, 6);
    ctx.fillRect(px + 40, py + 37, 6, 6);
  }
  if (ch === 'T') { // fort stonework + banner pole
    ctx.fillStyle = '#7e7869';
    ctx.fillRect(px + 8, py + 14, T - 16, T - 22);
    ctx.strokeStyle = 'rgba(40,36,28,0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 26 + i * 12);
      ctx.lineTo(px + T - 8, py + 26 + i * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#8f8878';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 13, py + 8, 8, 9);
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(px + T / 2 - 1, py + 2, 3, 22);
    ctx.fillStyle = '#4da3ff';
    ctx.beginPath();
    ctx.moveTo(px + T / 2 + 2, py + 3);
    ctx.lineTo(px + T / 2 + 16, py + 7);
    ctx.lineTo(px + T / 2 + 2, py + 12);
    ctx.closePath(); ctx.fill();
  }
  if (ch === 'M') { // crags
    for (const [ox, s] of [[18, 26], [40, 34], [52, 20]]) {
      ctx.fillStyle = '#6b7268';
      ctx.beginPath();
      ctx.moveTo(px + ox - s / 2, py + T - 8);
      ctx.lineTo(px + ox, py + T - 8 - s);
      ctx.lineTo(px + ox + s / 2, py + T - 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ece4';
      ctx.beginPath();
      ctx.moveTo(px + ox - s / 6, py + T - 8 - s * 0.72);
      ctx.lineTo(px + ox, py + T - 8 - s);
      ctx.lineTo(px + ox + s / 6, py + T - 8 - s * 0.72);
      ctx.closePath(); ctx.fill();
    }
  }
}

function buildTerrain() {
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = 1280;
  terrainCanvas.height = 800;
  const ctx = terrainCanvas.getContext('2d');
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) paintTile(ctx, G.grid[y][x], x, y);
  }
  // Grid lines + board frame.
  ctx.strokeStyle = 'rgba(20,26,18,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(BOARD.x + x * BOARD.tile, BOARD.y);
    ctx.lineTo(BOARD.x + x * BOARD.tile, BOARD.y + ROWS * BOARD.tile);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(BOARD.x, BOARD.y + y * BOARD.tile);
    ctx.lineTo(BOARD.x + COLS * BOARD.tile, BOARD.y + y * BOARD.tile);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d8b25c';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x - 2, BOARD.y - 2, COLS * BOARD.tile + 4, ROWS * BOARD.tile + 4);
  terrainChapter = G.chapterIdx;
}

function fillTile(ctx, x, y, color) {
  const { px, py } = tilePx(x, y);
  ctx.fillStyle = color;
  ctx.fillRect(px + 1, py + 1, BOARD.tile - 2, BOARD.tile - 2);
}

function strokeTile(ctx, x, y, color, width = 2.5) {
  const { px, py } = tilePx(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
}

export function drawBoard(ctx) {
  if (terrainChapter !== G.chapterIdx || !terrainCanvas) buildTerrain();
  ctx.drawImage(terrainCanvas, 0, 0);

  const unit = activeUnit();
  const pulse = 0.5 + 0.5 * Math.sin(G.time * 4);

  // Movement range (blue) — also under attack targeting so the cover shot
  // and the player both see move + strike options at once.
  if (unit && unit.team === 'player' && !G.hasMoved &&
      ['select', 'target-attack', 'target-skill'].includes(G.phase)) {
    for (const key of G.moveRange.keys()) {
      const [x, y] = key.split(',').map(Number);
      fillTile(ctx, x, y, `rgba(77,163,255,${0.4 + pulse * 0.1})`);
      strokeTile(ctx, x, y, 'rgba(160,210,255,0.55)', 1.5);
    }
  }
  // Attack range (red).
  for (const t of G.attackTiles) {
    const foe = unitAt(G.units, t.x, t.y);
    fillTile(ctx, t.x, t.y, foe && foe.team === 'enemy'
      ? 'rgba(229,83,75,0.58)' : 'rgba(229,83,75,0.42)');
    if (foe && foe.team === 'enemy') strokeTile(ctx, t.x, t.y, '#ff8a75');
  }
  // Skill area (violet), with the hovered blast/line previewed in gold.
  for (const t of G.skillTiles) fillTile(ctx, t.x, t.y, 'rgba(195,155,232,0.42)');
  if (G.phase === 'target-skill' && unit && G.hover) {
    const skill = SKILLS[unit.skill];
    if (skill.kind === 'tile') {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = G.hover.x + dx, y = G.hover.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) {
          fillTile(ctx, x, y, 'rgba(255,157,92,0.5)');
          strokeTile(ctx, x, y, '#ff9d5c');
        }
      }
    } else if (skill.kind === 'line') {
      for (const t of lineTiles(unit.x, unit.y, G.hover.x, G.hover.y, skill.range)) {
        fillTile(ctx, t.x, t.y, 'rgba(255,233,168,0.55)');
        strokeTile(ctx, t.x, t.y, '#ffe9a8');
      }
    }
  }

  // Hover path with step dots + movement cost.
  if (G.hoverPath && G.hoverPath.length > 1) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    G.hoverPath.forEach((step, i) => {
      const cx = BOARD.x + step.x * BOARD.tile + BOARD.tile / 2;
      const cy = BOARD.y + step.y * BOARD.tile + BOARD.tile / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Cursor: corner brackets on the keyboard/hover tile.
  const cursor = G.hover || G.cursor;
  if (G.screen === 'battle' && cursor) {
    const { px, py } = tilePx(cursor.x, cursor.y);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    const L = 14, T = BOARD.tile;
    for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + T, py, -1, 1],
                                    [px, py + T, 1, -1], [px + T, py + T, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * L);
      ctx.stroke();
    }
  }
}
