// state.js — the single game state object and the turn-flow engine:
// chapter setup, initiative order, player actions, animation queue,
// experience/levels, and victory/defeat. Rendering reads G; input calls
// the action functions; combat.js and ai.js plug into the flow here.

import { CHAPTERS, COLS, ROWS } from './data-maps.js';
import { COMPANY, PLAYER_CLASSES, ENEMY_CLASSES, SKILLS, TERRAIN } from './data-classes.js';
import { movementRange, findPath, rangeTiles, lineTiles, unitAt, terrainAt } from './pathfind.js';
import { makeRng, manhattan, tileKey, clamp } from './rng.js';
import { resolveStrike, resolveSkill, forecast } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { sfx } from './audio.js';

export const VIEW = { w: 1280, h: 800 };
export const BOARD = { x: 24, y: 104, tile: 64, cols: COLS, rows: ROWS };
export const HUD = { x: 872, w: 384 };
export const tileCenterPx = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

export const G = {
  screen: 'title',           // title | briefing | battle | victory | defeat
  helpOpen: false,
  seed: 12345,
  rng: makeRng(12345),
  fast: false,               // ?fast=1 shortens animations (tests)
  chapterIdx: 0,
  chapter: CHAPTERS[0],
  grid: CHAPTERS[0].grid,
  round: 1,
  units: [],
  order: [],                 // unit ids in initiative order this round
  turnIdx: -1,
  activeId: null,
  phase: 'select',           // select | menu | target-attack | target-skill | anim | enemy
  hasMoved: false,
  movedTiles: 0,
  cursor: { x: 1, y: 4 },
  hover: null,               // {x,y} tile under mouse
  hoverTargetId: null,       // enemy/ally under cursor while targeting
  moveRange: new Map(),
  attackTiles: [],
  skillTiles: [],
  hoverPath: null,
  log: [],
  floaters: [],              // rising damage / feedback text
  projectiles: [],
  particles: [],
  animQueue: [],
  anim: null,
  banner: null,              // {text, sub, t, dur}
  shake: 0,
  time: 0,
  party: null,               // persistent heroes between chapters
  fallenLastChapter: new Set(),
  stats: { kills: 0, damageDealt: 0, healingDone: 0, mvp: null, mvpDamage: 0 },
  damageByHero: {},
  levelUps: [],              // shown on the victory screen
  result: null,
  savedChapter: 0,
};

export const activeUnit = () => G.units.find((u) => u.id === G.activeId) || null;
export const unitById = (id) => G.units.find((u) => u.id === id) || null;
export const livingPlayers = () => G.units.filter((u) => u.alive && u.team === 'player');
export const livingEnemies = () => G.units.filter((u) => u.alive && u.team === 'enemy');
export const chapter = () => CHAPTERS[G.chapterIdx];

export function logLine(text) {
  G.log.push(text);
  if (G.log.length > 30) G.log.shift();
}

export function addFloater(x, y, text, color = '#fff', big = false) {
  const { px, py } = tileCenterPx(x, y);
  G.floaters.push({ px, py: py - 26, text, color, big, t: 0, dur: big ? 1.5 : 1.15 });
}

export function showBanner(text, sub = '', dur = 1.6) {
  G.banner = { text, sub, t: 0, dur };
}

// ------------------------------------------------------------------ party
export function freshParty() {
  return COMPANY.map((hero) => ({
    name: hero.name, cls: hero.cls, level: 1, xp: 0,
    bonus: { hp: 0, atk: 0, def: 0, spd: 0 },
  }));
}

function makeUnit(id, name, cls, team, x, y, extra = {}) {
  const base = team === 'player' ? PLAYER_CLASSES[cls] : ENEMY_CLASSES[cls];
  const bonus = extra.bonus || { hp: 0, atk: 0, def: 0, spd: 0 };
  const maxHp = base.hp + bonus.hp;
  return {
    id, name, cls, team, x, y, px: x, py: y,
    hp: extra.hp ?? maxHp, maxHp,
    atk: base.atk + bonus.atk, def: base.def + bonus.def,
    spd: base.spd + bonus.spd, mov: base.mov,
    range: base.range, crit: base.crit, magic: base.magic,
    skill: base.skill, level: extra.level || 1, xp: extra.xp || 0,
    bonus, alive: true, acted: false, boss: !!extra.boss,
    cooldown: 0, status: { burn: 0, poison: 0 },
    buffDef: 0, buffRounds: 0, flash: 0, alpha: 1, lungeX: 0, lungeY: 0,
  };
}

export function startChapter(idx) {
  G.chapterIdx = idx;
  G.chapter = CHAPTERS[idx];
  G.grid = G.chapter.grid;
  G.round = 1;
  G.log = [];
  G.floaters = []; G.projectiles = []; G.particles = [];
  G.animQueue = []; G.anim = null; G.banner = null;
  G.stats = { kills: 0, damageDealt: 0, healingDone: 0, mvp: null, mvpDamage: 0 };
  G.damageByHero = {};
  G.levelUps = [];
  G.result = null;
  if (!G.party) G.party = freshParty();

  G.units = [];
  G.party.forEach((hero, i) => {
    const [x, y] = G.chapter.playerSpawns[i];
    const base = PLAYER_CLASSES[hero.cls];
    const maxHp = base.hp + hero.bonus.hp;
    const hp = G.fallenLastChapter.has(hero.name) ? Math.ceil(maxHp / 2) : maxHp;
    G.units.push(makeUnit('p' + i, hero.name, hero.cls, 'player', x, y,
      { bonus: hero.bonus, level: hero.level, xp: hero.xp, hp }));
  });
  G.chapter.enemies.forEach((spec, i) => {
    G.units.push(makeUnit('e' + i, spec.name, spec.cls, 'enemy', spec.x, spec.y,
      { boss: spec.boss }));
  });
  G.screen = 'battle';
  logLine(`${G.chapter.title} — ${G.chapter.objective}.`);
  beginRound(true);
  showBanner(G.chapter.title.split('—')[1].trim(), G.chapter.objective, 1.8);
}

function syncPartyFromBattle() {
  G.fallenLastChapter = new Set();
  for (const unit of G.units) {
    if (unit.team !== 'player') continue;
    const hero = G.party.find((h) => h.name === unit.name);
    if (!hero) continue;
    hero.level = unit.level;
    hero.xp = unit.xp;
    hero.bonus = unit.bonus;
    if (!unit.alive) G.fallenLastChapter.add(unit.name);
  }
}

// ------------------------------------------------------------- turn flow
function beginRound(first = false) {
  if (!first) G.round++;
  const ch = chapter();
  if (ch.objectiveKind === 'survive' && G.round > ch.surviveRounds) {
    return endChapter(true, 'The militia arrives — the Bloomkeep stands!');
  }
  // Initiative: speed decides, seeded jitter breaks ties. Acted flags reset.
  G.order = G.units.filter((u) => u.alive)
    .map((u) => ({ id: u.id, roll: u.spd * 10 + G.rng() * 9 }))
    .sort((a, b) => b.roll - a.roll)
    .map((entry) => entry.id);
  for (const u of G.units) u.acted = false;
  G.turnIdx = -1;
  if (!first) {
    logLine(`— Round ${G.round} —`);
    showBanner(`Round ${G.round}`, ch.objectiveKind === 'survive'
      ? `Hold for ${ch.surviveRounds - G.round + 1} more round(s)` : '', 1.1);
  }
  advanceTurn();
}

function advanceTurn() {
  if (G.screen !== 'battle') return;
  if (checkChapterEnd()) return;
  G.turnIdx++;
  while (G.turnIdx < G.order.length) {
    const unit = unitById(G.order[G.turnIdx]);
    if (unit && unit.alive) return beginUnitTurn(unit);
    G.turnIdx++;
  }
  beginRound();
}

function beginUnitTurn(unit) {
  G.activeId = unit.id;
  G.hasMoved = false;
  G.movedTiles = 0;
  G.hoverTargetId = null;
  G.cursor = { x: unit.x, y: unit.y };

  // Start-of-turn upkeep: terrain healing, status ticks, cooldowns, buffs.
  const terrain = terrainAt(G.grid, unit.x, unit.y);
  if (terrain.heal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    addFloater(unit.x, unit.y, `+${healed} ${terrain.name}`, '#9be15d');
    logLine(`${unit.name} rests on the ${terrain.name.toLowerCase()} (+${healed} HP).`);
  }
  for (const kind of ['burn', 'poison']) {
    if (unit.status[kind] > 0) {
      unit.status[kind]--;
      const dmg = kind === 'burn' ? 3 : 2;
      unit.hp -= dmg;
      addFloater(unit.x, unit.y, `${kind === 'burn' ? '🔥' : '☠'} −${dmg}`,
        kind === 'burn' ? '#ff9d5c' : '#b8e986');
      logLine(`${unit.name} suffers ${dmg} ${kind} damage.`);
      if (unit.hp <= 0) {
        killUnit(unit, null);
        if (!checkChapterEnd()) advanceTurn();
        return;
      }
    }
  }
  if (unit.cooldown > 0) unit.cooldown--;
  if (unit.buffRounds > 0 && --unit.buffRounds === 0) unit.buffDef = 0;

  if (unit.team === 'player') {
    G.phase = 'select';
    refreshMoveRange();
    sfx.turn();
    logLine(`${unit.name}’s turn.`);
  } else {
    G.phase = 'enemy';
    G.moveRange = new Map();
    G.attackTiles = [];
    enqueueWait(G.fast ? 0.05 : 0.42, () => {
      if (G.screen !== 'battle' || !unit.alive) return advanceTurn();
      planEnemyTurn(unit, () => finishUnitTurn(unit));
    });
  }
}

export function refreshMoveRange() {
  const unit = activeUnit();
  G.moveRange = unit && unit.team === 'player' && !G.hasMoved
    ? movementRange(G.grid, G.units, unit) : new Map();
  G.hoverPath = null;
}

export function finishUnitTurn(unit) {
  unit.acted = true;
  G.attackTiles = [];
  G.skillTiles = [];
  G.hoverTargetId = null;
  if (checkChapterEnd()) return;
  advanceTurn();
}

export function killUnit(unit, killer) {
  unit.hp = 0;
  unit.alive = false;
  unit.flash = 1;
  addFloater(unit.x, unit.y, unit.team === 'player' ? 'RETREATS!' : 'DOWN!', '#ffd166', true);
  logLine(unit.team === 'player'
    ? `${unit.name} is carried from the field — back next chapter at half strength.`
    : `${unit.name} falls${killer ? ' to ' + killer.name : ''}.`);
  sfx.death();
  if (killer && killer.team === 'player') {
    G.stats.kills++;
    gainXp(killer, 30);
  }
}

export function gainXp(unit, amount) {
  if (unit.team !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    const gains = { hp: 2 + Math.floor(G.rng() * 3), atk: G.rng() < 0.75 ? 1 : 0,
                    def: G.rng() < 0.55 ? 1 : 0, spd: G.rng() < 0.45 ? 1 : 0 };
    unit.bonus.hp += gains.hp; unit.bonus.atk += gains.atk;
    unit.bonus.def += gains.def; unit.bonus.spd += gains.spd;
    unit.maxHp += gains.hp; unit.hp += gains.hp;
    unit.atk += gains.atk; unit.def += gains.def; unit.spd += gains.spd;
    const text = `${unit.name} reaches level ${unit.level}!  HP+${gains.hp}` +
      (gains.atk ? ` ATK+${gains.atk}` : '') + (gains.def ? ` DEF+${gains.def}` : '') +
      (gains.spd ? ` SPD+${gains.spd}` : '');
    G.levelUps.push(text);
    addFloater(unit.x, unit.y, `LEVEL ${unit.level}!`, '#ffd166', true);
    logLine(text);
    sfx.levelUp();
  }
}

function checkChapterEnd() {
  if (G.screen !== 'battle') return true;
  const ch = chapter();
  if (livingPlayers().length === 0) {
    endChapter(false, 'The banner falls. The valley road belongs to the Ashen… for now.');
    return true;
  }
  if (ch.objectiveKind === 'boss' && !G.units.some((u) => u.boss && u.alive)) {
    endChapter(true, 'Karg the Ashen is beaten — the toll camp scatters!');
    return true;
  }
  if (livingEnemies().length === 0) {
    endChapter(true, ch.objectiveKind === 'survive'
      ? 'The assault breaks against the Bloomkeep walls!'
      : 'The field is yours. The banner of the Ironbloom flies again.');
    return true;
  }
  return false;
}

function endChapter(won, message) {
  syncPartyFromBattle();
  let mvp = null, mvpDamage = 0;
  for (const [name, dmg] of Object.entries(G.damageByHero)) {
    if (dmg > mvpDamage) { mvp = name; mvpDamage = dmg; }
  }
  G.stats.mvp = mvp;
  G.stats.mvpDamage = mvpDamage;
  G.result = { won, message, rounds: G.round, chapterIdx: G.chapterIdx,
               finalChapter: G.chapterIdx === CHAPTERS.length - 1 };
  G.screen = won ? 'victory' : 'defeat';
  G.phase = 'select';
  if (won) {
    sfx.victory();
    G.savedChapter = Math.min(G.chapterIdx + 1, CHAPTERS.length - 1);
    try { localStorage.setItem('ironbloom-chapter', String(G.savedChapter)); } catch { /* offline file */ }
  } else {
    sfx.defeat();
  }
}

// ------------------------------------------------------------ animations
// One animation at a time; each has update(k 0..1) and done().
export function enqueueAnim(dur, update, done) {
  G.animQueue.push({ dur: G.fast ? dur * 0.22 : dur, update, done, t: 0 });
}
export function enqueueWait(dur, done) {
  enqueueAnim(dur, () => {}, done);
}

export function tickAnimations(dt) {
  if (!G.anim && G.animQueue.length) G.anim = G.animQueue.shift();
  if (!G.anim) return;
  G.anim.t += dt;
  const k = clamp(G.anim.t / G.anim.dur, 0, 1);
  G.anim.update(k);
  if (k >= 1) {
    const done = G.anim.done;
    G.anim = null;
    if (done) done();
  }
}

export function animateMoveAlongPath(unit, path, done) {
  if (!path || path.length < 2) { unit.px = unit.x; unit.py = unit.y; return done && done(); }
  sfx.move();
  const segments = path.length - 1;
  enqueueAnim(0.16 * segments + 0.08, (k) => {
    const pos = k * segments;
    const i = Math.min(Math.floor(pos), segments - 1);
    const frac = pos - i;
    unit.px = path[i].x + (path[i + 1].x - path[i].x) * frac;
    unit.py = path[i].y + (path[i + 1].y - path[i].y) * frac;
  }, () => { unit.px = unit.x; unit.py = unit.y; done && done(); });
}

// --------------------------------------------------------- player actions
export function playerMoveTo(x, y) {
  const unit = activeUnit();
  if (!unit || G.phase !== 'select' || G.hasMoved) return false;
  const path = findPath(G.grid, G.units, unit, x, y);
  if (!path) return false;
  G.hasMoved = true;
  G.movedTiles = path.length - 1;
  unit.x = x; unit.y = y;
  G.phase = 'anim';
  G.moveRange = new Map();
  G.hoverPath = null;
  animateMoveAlongPath(unit, path, () => { G.phase = 'menu'; });
  return true;
}

export function openAttackTargeting() {
  const unit = activeUnit();
  if (!unit) return;
  G.phase = 'target-attack';
  G.attackTiles = rangeTiles(unit.x, unit.y, unit.range[0], unit.range[1]);
  G.skillTiles = [];
  sfx.select();
}

export function openSkillTargeting() {
  const unit = activeUnit();
  if (!unit || !unit.skill || unit.cooldown > 0) return;
  const skill = SKILLS[unit.skill];
  if (skill.kind === 'self') {
    G.phase = 'anim';
    resolveSkill(unit, null, null, () => finishUnitTurn(unit));
    return;
  }
  G.phase = 'target-skill';
  G.attackTiles = [];
  if (skill.kind === 'tile') G.skillTiles = rangeTiles(unit.x, unit.y, 1, skill.range);
  else if (skill.kind === 'ally') G.skillTiles = rangeTiles(unit.x, unit.y, 0, skill.range);
  else if (skill.kind === 'line') G.skillTiles = rangeTiles(unit.x, unit.y, 1, skill.range);
  else G.skillTiles = rangeTiles(unit.x, unit.y, unit.range[0], unit.range[1]);
  sfx.select();
}

export function cancelTargeting() {
  if (G.phase === 'target-attack' || G.phase === 'target-skill') {
    G.phase = G.hasMoved ? 'menu' : 'select';
    G.attackTiles = [];
    G.skillTiles = [];
    G.hoverTargetId = null;
    refreshMoveRange();
    return true;
  }
  return false;
}

// Confirm a click on a board tile during the player's turn.
export function playerClickTile(x, y) {
  const unit = activeUnit();
  if (!unit || unit.team !== 'player' || G.screen !== 'battle') return;
  const clicked = unitAt(G.units, x, y);

  if (G.phase === 'select') {
    if (G.moveRange.has(tileKey(x, y))) playerMoveTo(x, y);
    return;
  }
  if (G.phase === 'menu') return; // menu buttons / keys drive this phase

  if (G.phase === 'target-attack') {
    if (clicked && clicked.team === 'enemy' &&
        G.attackTiles.some((t) => t.x === x && t.y === y)) {
      G.phase = 'anim';
      G.attackTiles = [];
      resolveStrike(unit, clicked, {}, () => finishUnitTurn(unit));
    }
    return;
  }
  if (G.phase === 'target-skill') {
    const skill = SKILLS[unit.skill];
    const inTiles = G.skillTiles.some((t) => t.x === x && t.y === y);
    if (!inTiles) return;
    if (skill.kind === 'tile') {
      G.phase = 'anim'; G.skillTiles = [];
      resolveSkill(unit, null, { x, y }, () => finishUnitTurn(unit));
    } else if (skill.kind === 'line') {
      const line = lineTiles(unit.x, unit.y, x, y, skill.range);
      if (!line.length) return;
      G.phase = 'anim'; G.skillTiles = [];
      resolveSkill(unit, null, { x, y, line }, () => finishUnitTurn(unit));
    } else if (skill.kind === 'ally') {
      if (clicked && clicked.team === 'player') {
        G.phase = 'anim'; G.skillTiles = [];
        resolveSkill(unit, clicked, null, () => finishUnitTurn(unit));
      }
    } else if (skill.kind === 'enemy') {
      if (clicked && clicked.team === 'enemy') {
        G.phase = 'anim'; G.skillTiles = [];
        resolveSkill(unit, clicked, null, () => finishUnitTurn(unit));
      }
    }
  }
}

export function playerWait() {
  const unit = activeUnit();
  if (!unit || unit.team !== 'player') return;
  if (G.phase !== 'select' && G.phase !== 'menu') return;
  logLine(`${unit.name} holds position.`);
  finishUnitTurn(unit);
}

// Forecast for the currently hovered target (attack or damaging skill).
export function currentForecast() {
  const unit = activeUnit();
  if (!unit || !G.hoverTargetId) return null;
  const target = unitById(G.hoverTargetId);
  if (!target || !target.alive) return null;
  if (G.phase === 'target-attack') return forecast(unit, target, {});
  if (G.phase === 'target-skill') {
    const skill = SKILLS[unit.skill];
    if (skill.kind === 'enemy') {
      const opts = unit.skill === 'charge'
        ? { bonusDamage: Math.min(10, G.movedTiles * 2) }
        : unit.skill === 'backstab'
          ? { bonusDamage: isFlanked(unit, target) ? 8 : 3 }
          : {};
      return forecast(unit, target, opts);
    }
  }
  return null;
}

// True when an ally of `attacker` stands on the far side of `target`.
export function isFlanked(attacker, target) {
  const dx = Math.sign(target.x - attacker.x);
  const dy = Math.sign(target.y - attacker.y);
  const beyond = unitAt(G.units, target.x + dx, target.y + dy);
  return !!(beyond && beyond.team === attacker.team && beyond !== attacker);
}

export function targetsInRange(unit) {
  return livingEnemies().filter((e) => {
    const d = manhattan(unit.x, unit.y, e.x, e.y);
    return d >= unit.range[0] && d <= unit.range[1];
  });
}

// ---------------------------------------------------------------- buttons
// Single source of truth for clickable rectangles: render draws these,
// input hit-tests them. Coordinates are canvas pixels.
export function computeButtons() {
  const buttons = [];
  const add = (id, label, x, y, w, h, opts = {}) =>
    buttons.push({ id, label, x, y, w, h, enabled: opts.enabled !== false, sub: opts.sub || '' });

  if (G.helpOpen) {
    add('close-help', 'Close  (Esc)', 520, 712, 240, 44);
    return buttons;
  }
  if (G.screen === 'title') {
    add('start', '⚔  Start Campaign', 470, 452, 340, 56);
    if (G.savedChapter > 0) add('continue', `Continue — Chapter ${G.savedChapter + 1}`, 470, 520, 340, 48);
    add('help', 'How to Play  (H)', 470, G.savedChapter > 0 ? 580 : 520, 340, 48);
    return buttons;
  }
  if (G.screen === 'briefing') {
    add('begin', '⚔  To Battle', 470, 664, 340, 56);
    add('title', 'Back to Title', 470, 730, 340, 40);
    return buttons;
  }
  if (G.screen === 'victory') {
    if (!G.result.finalChapter) add('next', `Next: Chapter ${G.chapterIdx + 2}  →`, 440, 620, 400, 56);
    else add('again', 'Play Again', 440, 620, 400, 56);
    add('title', 'Title Screen', 440, 688, 400, 44);
    return buttons;
  }
  if (G.screen === 'defeat') {
    add('retry', '↻  Retry Chapter', 440, 620, 400, 56);
    add('title', 'Title Screen', 440, 688, 400, 44);
    return buttons;
  }
  if (G.screen === 'battle') {
    const unit = activeUnit();
    const mine = unit && unit.team === 'player' &&
      ['select', 'menu'].includes(G.phase);
    if (unit && unit.team === 'player' &&
        ['target-attack', 'target-skill'].includes(G.phase)) {
      add('cancel', '↩ Cancel · Esc', HUD.x + HUD.w - 140, 248, 124, 30);
    }
    if (mine) {
      const bx = HUD.x + 16, bw = HUD.w - 32;
      const foes = targetsInRange(unit).length;
      const skill = unit.skill ? SKILLS[unit.skill] : null;
      add('attack', `⚔ Attack${foes ? `  (${foes} in range)` : ''}`, bx, 286, bw, 46,
        { enabled: foes > 0, sub: '1' });
      add('skill', skill
        ? `✦ ${skill.name}${unit.cooldown > 0 ? `  (ready in ${unit.cooldown})` : ''}` : '✦ No skill',
        bx, 340, bw, 46, { enabled: !!skill && unit.cooldown === 0, sub: '2' });
      add('wait', '⛨ Wait / End Turn', bx, 394, bw, 46, { sub: '3 · E' });
    }
    add('help', '?', 1216, 756, 40, 36);
    add('mute', '♪', 1168, 756, 40, 36);
  }
  return buttons;
}

export { TERRAIN, SKILLS };
