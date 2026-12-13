// input.js — mouse and keyboard. Hover drives the path preview, terrain
// readout and damage forecast; clicks confirm; every menu action also has
// a key. Buttons come from state.computeButtons() so what is drawn is
// exactly what is clickable.

import {
  G, BOARD, activeUnit, computeButtons, playerClickTile, playerWait,
  openAttackTargeting, openSkillTargeting, cancelTargeting, startChapter,
  freshParty, targetsInRange,
} from './state.js';
import { COLS, ROWS } from './data-maps.js';
import { findPath, unitAt } from './pathfind.js';
import { tileKey, clamp } from './rng.js';
import { unlockAudio, setMuted, isMuted, sfx } from './audio.js';
import { invalidateBoardCache } from './render-board.js';

export function handleButton(id) {
  unlockAudio();
  switch (id) {
    case 'start':
      G.party = freshParty();
      G.fallenLastChapter = new Set();
      G.chapterIdx = 0;
      G.screen = 'briefing';
      break;
    case 'continue':
      if (!G.party) G.party = freshParty();
      G.chapterIdx = G.savedChapter;
      G.screen = 'briefing';
      break;
    case 'begin':
      invalidateBoardCache();
      startChapter(G.chapterIdx);
      break;
    case 'next':
      G.chapterIdx++;
      G.screen = 'briefing';
      break;
    case 'retry':
      G.fallenLastChapter = new Set(); // a fresh attempt, full strength
      invalidateBoardCache();
      startChapter(G.chapterIdx);
      break;
    case 'again':
      G.party = freshParty();
      G.fallenLastChapter = new Set();
      G.chapterIdx = 0;
      G.screen = 'briefing';
      break;
    case 'title':
      G.screen = 'title';
      break;
    case 'help':
      G.helpOpen = true;
      break;
    case 'close-help':
      G.helpOpen = false;
      break;
    case 'mute':
      setMuted(!isMuted());
      break;
    case 'attack':
      if (targetsInRange(activeUnit()).length) openAttackTargeting();
      break;
    case 'skill':
      openSkillTargeting();
      break;
    case 'cancel':
      cancelTargeting();
      break;
    case 'wait':
      playerWait();
      break;
  }
  sfx.select();
}

function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (1280 / rect.width);
  const py = (event.clientY - rect.top) * (800 / rect.height);
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return { px, py, tile: x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null };
}

export function updateHover(tile) {
  G.hover = tile;
  G.hoverTargetId = null;
  G.hoverPath = null;
  if (!tile || G.screen !== 'battle') return;
  G.cursor = { ...tile };
  const unit = activeUnit();
  const occupant = unitAt(G.units, tile.x, tile.y);
  if (occupant && (G.phase === 'target-attack' || G.phase === 'target-skill')) {
    G.hoverTargetId = occupant.id;
  }
  if (unit && unit.team === 'player' && G.phase === 'select' &&
      G.moveRange.has(tileKey(tile.x, tile.y))) {
    G.hoverPath = findPath(G.grid, G.units, unit, tile.x, tile.y);
  }
}

export function attachInput(canvas) {
  canvas.addEventListener('mousemove', (event) => {
    const { px, py, tile } = tileFromEvent(canvas, event);
    G.mouse = { x: px, y: py };
    updateHover(tile);
  });

  canvas.addEventListener('click', (event) => {
    unlockAudio();
    const { px, py, tile } = tileFromEvent(canvas, event);
    for (const b of computeButtons()) {
      if (b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        handleButton(b.id);
        return;
      }
    }
    if (G.helpOpen || G.screen !== 'battle' || !tile) return;
    updateHover(tile);
    playerClickTile(tile.x, tile.y);
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cancelTargeting();
  });

  window.addEventListener('keydown', (event) => {
    unlockAudio();
    const key = event.key.toLowerCase();
    if (key === 'h') { G.helpOpen = !G.helpOpen; return; }
    if (key === 'm') { setMuted(!isMuted()); return; }
    if (key === 'escape') {
      if (G.helpOpen) G.helpOpen = false;
      else cancelTargeting();
      return;
    }
    if (G.helpOpen) return;
    if (G.screen === 'title' && (key === 'enter' || key === ' ')) return handleButton('start');
    if (G.screen === 'briefing' && (key === 'enter' || key === ' ')) return handleButton('begin');
    if (G.screen !== 'battle') return;

    const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (moves[key]) {
      event.preventDefault();
      G.cursor = {
        x: clamp(G.cursor.x + moves[key][0], 0, COLS - 1),
        y: clamp(G.cursor.y + moves[key][1], 0, ROWS - 1),
      };
      updateHover({ ...G.cursor });
      return;
    }
    const unit = activeUnit();
    if (!unit || unit.team !== 'player') return;
    if (key === 'enter' || key === ' ') {
      event.preventDefault();
      updateHover({ ...G.cursor });
      playerClickTile(G.cursor.x, G.cursor.y);
    } else if (key === '1') {
      if (targetsInRange(unit).length) openAttackTargeting();
    } else if (key === '2') {
      openSkillTargeting();
    } else if (key === '3' || key === 'e') {
      playerWait();
    } else if (key === 'tab') {
      event.preventDefault();
      // Cycle the inspection cursor through living heroes.
      const heroes = G.units.filter((u) => u.alive && u.team === 'player');
      const idx = heroes.findIndex((u) => u.x === G.cursor.x && u.y === G.cursor.y);
      const next = heroes[(idx + 1) % heroes.length];
      if (next) updateHover({ x: next.x, y: next.y });
    }
  });
}
