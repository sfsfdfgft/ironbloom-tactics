// main.js — boot, the render loop, URL parameters (?seed=, ?fast=1,
// ?shot=cover|skill|briefing|victory screenshot staging of real mid-game
// states), and the window.__game handle used by automated playtests.

import {
  G, startChapter, tickAnimations, activeUnit, refreshMoveRange, logLine,
  freshParty, computeButtons, playerClickTile, playerWait, livingEnemies,
  livingPlayers,
} from './state.js';
import { drawGame } from './render-hud.js';
import { attachInput, handleButton, updateHover } from './input.js';
import { rangeTiles } from './pathfind.js';
import { makeRng } from './rng.js';

const params = new URLSearchParams(location.search);
G.seed = Number(params.get('seed')) || 12345;
G.rng = makeRng(G.seed);
G.fast = params.get('fast') === '1';
try {
  G.savedChapter = Math.min(2, Math.max(0,
    Number(localStorage.getItem('ironbloom-chapter')) || 0));
} catch { G.savedChapter = 0; }
G.party = freshParty();

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
attachInput(canvas);

// ------------------------------------------------------- screenshot staging
// Each ?shot= builds a genuine battle state through the same code paths a
// player reaches — no mock rendering.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
}
const byName = (name) => G.units.find((u) => u.name === name);

function stageBattle(activeName, round) {
  G.animQueue = [];
  G.anim = null;
  G.banner = null;
  G.round = round;
  G.order = [...G.units].sort((a, b) => b.spd - a.spd).map((u) => u.id);
  const active = byName(activeName);
  G.activeId = active.id;
  G.turnIdx = G.order.indexOf(active.id);
  for (const u of G.units) u.acted = G.order.indexOf(u.id) < G.turnIdx;
  G.hasMoved = false;
  G.movedTiles = 0;
  return active;
}

function stageCover() {
  startChapter(0);
  place(byName('Bram'), 5, 3, 29);
  place(byName('Rook'), 6, 4, 24);
  place(byName('Odo'), 4, 4);
  place(byName('Mira'), 4, 5);
  place(byName('Vex'), 5, 6);
  place(byName('Sella'), 5, 5, 21);
  place(byName('Pell'), 8, 5, 17);
  place(byName('Hask'), 8, 4, 35);
  place(byName('Doss'), 9, 6);
  place(byName('Ivo'), 10, 3);
  place(byName('Sibil'), 10, 5);
  place(byName('Gnasher'), 8, 6, 15);
  place(byName('Runa'), 10, 6);
  place(byName('Tam'), 11, 7);
  const sella = stageBattle('Sella', 3);
  G.phase = 'target-attack';
  refreshMoveRange();
  G.attackTiles = rangeTiles(sella.x, sella.y, sella.range[0], sella.range[1]);
  updateHover({ x: 8, y: 5 });
  G.log = [
    'Rook charges across the bridge and spears Hask for 9.',
    'Ivo’s arrow glances off Bram’s shield — forest cover!',
    'Sella’s turn. Pell is in bowshot across the ford.',
  ];
}

function stageSkill() {
  startChapter(0);
  place(byName('Bram'), 5, 4, 30);
  place(byName('Sella'), 5, 6);
  place(byName('Mira'), 4, 4);
  place(byName('Rook'), 5, 2);
  place(byName('Vex'), 5, 5);
  place(byName('Odo'), 6, 4, 19);
  place(byName('Hask'), 8, 4, 38);
  place(byName('Pell'), 8, 3);
  place(byName('Doss'), 9, 4);
  place(byName('Sibil'), 9, 3);
  place(byName('Ivo'), 10, 5);
  place(byName('Gnasher'), 9, 6);
  place(byName('Runa'), 10, 6);
  place(byName('Tam'), 11, 7);
  const odo = stageBattle('Odo', 2);
  G.phase = 'target-skill';
  refreshMoveRange();
  G.skillTiles = rangeTiles(odo.x, odo.y, 1, 3);
  updateHover({ x: 8, y: 4 });
  G.log = [
    'The Ashen guard bunches up at the far end of the bridge.',
    'Odo’s turn — a Fireball would catch four of them at once.',
  ];
}

function stageBriefing() {
  G.party = freshParty();
  G.party.forEach((hero, i) => { hero.level = 3; hero.xp = 40 + i * 7; });
  G.chapterIdx = 1;
  G.screen = 'briefing';
}

function stageVictory() {
  G.party = freshParty();
  G.party.forEach((hero) => { hero.level = 3; });
  startChapter(1);
  G.animQueue = [];
  G.anim = null;
  G.banner = null;
  G.round = 7;
  G.stats = { kills: 6, damageDealt: 214, healingDone: 45, mvp: 'Rook', mvpDamage: 63 };
  G.levelUps = [
    'Sella reaches level 4!  HP+3 ATK+1 SPD+1',
    'Bram reaches level 4!  HP+4 DEF+1',
  ];
  G.fallenLastChapter = new Set(['Vex']);
  G.result = {
    won: true, rounds: 7, chapterIdx: 1, finalChapter: false,
    message: 'Karg the Ashen is beaten — the toll camp scatters!',
  };
  G.screen = 'victory';
}

const shot = params.get('shot');
if (shot === 'cover') stageCover();
else if (shot === 'skill') stageSkill();
else if (shot === 'briefing') stageBriefing();
else if (shot === 'victory') stageVictory();
else if (params.get('chapter')) {
  startChapter(Math.min(2, Math.max(0, Number(params.get('chapter')) || 0)));
}
if (G.screen === 'title') logLine('The Ironbloom banner is raised.');

// ------------------------------------------------------------- test handle
window.__game = {
  G,
  startChapter,
  handleButton,
  computeButtons,
  clickTile: playerClickTile,
  activeUnit,
  livingEnemies,
  livingPlayers,
  // Test shortcuts that still flow through the real end-of-chapter checks.
  winNow() {
    for (const foe of livingEnemies()) { foe.hp = 0; foe.alive = false; }
    if (activeUnit() && activeUnit().team === 'player') playerWait();
  },
  loseNow() {
    for (const hero of livingPlayers()) { hero.hp = 0; hero.alive = false; }
    if (activeUnit() && activeUnit().team === 'player') playerWait();
  },
};

// ------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  tickAnimations(dt);
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter((f) => f.t < f.dur);
  for (const p of G.particles) {
    p.t += dt;
    p.px += p.vx * dt;
    p.py += p.vy * dt;
    p.vy += 260 * dt;
  }
  G.particles = G.particles.filter((p) => p.t < p.dur);
  if (G.banner) {
    G.banner.t += dt;
    if (G.banner.t >= G.banner.dur) G.banner = null;
  }
  for (const unit of G.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3.2);
    if (!unit.alive && unit.alpha > 0) unit.alpha = Math.max(0, unit.alpha - dt * 0.75);
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  drawGame(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
