// combat.js — hit/damage maths, the forecast the player sees before
// committing, strike resolution with animation, and every skill effect.
// All randomness comes from G.rng so battles are reproducible per seed.

import { SKILLS } from './data-classes.js';
import { terrainAt, unitAt, inBounds } from './pathfind.js';
import { clamp, manhattan, chance } from './rng.js';
import {
  G, addFloater, logLine, gainXp, killUnit, enqueueAnim, enqueueWait,
  tileCenterPx, isFlanked,
} from './state.js';
import { sfx } from './audio.js';

// Effective defense: armor + terrain + Shield Wall buff. Magic halves armor.
export function effectiveDefense(defender, magic, ignoreHalf = false) {
  const terrain = terrainAt(G.grid, defender.x, defender.y);
  let armor = defender.def + defender.buffDef;
  if (magic || ignoreHalf) armor = Math.floor(armor / 2);
  return armor + terrain.defense;
}

// The numbers shown in the forecast panel — and the exact numbers rolled.
export function forecast(attacker, defender, opts = {}) {
  const atkTerrain = terrainAt(G.grid, attacker.x, attacker.y);
  const defTerrain = terrainAt(G.grid, defender.x, defender.y);
  const magic = opts.magic ?? attacker.magic;
  const power = attacker.atk + atkTerrain.attackBonus + (opts.bonusDamage || 0);
  const dmg = Math.max(1, power - effectiveDefense(defender, magic, opts.ignoreHalfDef));
  const hit = clamp(
    92 + (attacker.spd - defender.spd) * 2 + atkTerrain.hitBonus - defTerrain.avoid
      + (opts.hitBonus || 0),
    35, 100);
  const crit = clamp(attacker.crit + (opts.critBonus || 0), 0, 80);

  const notes = [];
  if (defTerrain.avoid > 0) notes.push(`${defTerrain.name}: −${defTerrain.avoid}% to be hit`);
  if (atkTerrain.attackBonus > 0) notes.push(`High ground: +${atkTerrain.attackBonus} attack`);
  if (magic) notes.push('Magic halves armor');
  if (opts.note) notes.push(opts.note);

  let counter = null;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (!opts.noCounter && dist >= defender.range[0] && dist <= defender.range[1]) {
    const cPower = defender.atk + defTerrain.attackBonus;
    counter = {
      dmg: Math.max(1, Math.floor((cPower -
        effectiveDefense(attacker, defender.magic)) * 0.7)),
      hit: clamp(88 + (defender.spd - attacker.spd) * 2 +
        defTerrain.hitBonus - atkTerrain.avoid, 30, 100),
    };
  }
  return { attacker, defender, hit, dmg, crit, counter, notes,
           lethal: dmg >= defender.hp };
}

export function spawnParticles(x, y, color, count = 14, speed = 90) {
  const { px, py } = tileCenterPx(x, y);
  for (let i = 0; i < count; i++) {
    const angle = G.rng() * Math.PI * 2;
    const v = speed * (0.35 + G.rng() * 0.85);
    G.particles.push({
      px, py, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 40,
      t: 0, dur: 0.45 + G.rng() * 0.4, color, size: 2 + G.rng() * 3,
    });
  }
}

function applyDamage(target, dmg, source) {
  target.hp -= dmg;
  target.flash = 1;
  if (source && source.team === 'player' && target.team === 'enemy') {
    G.stats.damageDealt += dmg;
    G.damageByHero[source.name] = (G.damageByHero[source.name] || 0) + dmg;
  }
  if (target.hp <= 0 && target.alive) killUnit(target, source);
}

// Why a shot missed — the feedback judges and players both want.
function missReason(defender) {
  const terrain = terrainAt(G.grid, defender.x, defender.y);
  if (terrain.name === 'Forest') return 'Miss — forest cover!';
  if (terrain.name === 'Village' || terrain.name === 'Fort') return `Miss — ${terrain.name.toLowerCase()} walls!`;
  if (terrain.name === 'Hill') return 'Miss — high ground!';
  return 'Miss!';
}

// One animated strike (no counter). Calls done() when the dust settles.
function strikeOnce(attacker, defender, opts, done) {
  const fc = forecast(attacker, defender, { ...opts, noCounter: true });
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const ranged = dist > 1;

  const impact = () => {
    if (!chance(G.rng, fc.hit)) {
      addFloater(defender.x, defender.y, missReason(defender), '#cfd8dc');
      logLine(`${attacker.name} attacks ${defender.name} — ${missReason(defender).toLowerCase()}`);
      sfx.miss();
      return enqueueWait(0.34, done);
    }
    const isCrit = chance(G.rng, fc.crit);
    const dmg = isCrit ? Math.floor(fc.dmg * 1.6) : fc.dmg;
    applyDamage(defender, dmg, attacker);
    addFloater(defender.x, defender.y, isCrit ? `CRIT −${dmg}` : `−${dmg}`,
      isCrit ? '#ffd166' : '#ff8a75', isCrit);
    spawnParticles(defender.x, defender.y, isCrit ? '#ffd166' : '#e5534b', isCrit ? 22 : 13);
    if (isCrit) G.shake = Math.max(G.shake, 5);
    logLine(`${attacker.name} hits ${defender.name} for ${dmg}${isCrit ? ' (critical!)' : ''}` +
      (defender.alive ? ` — ${defender.hp}/${defender.maxHp} HP left.` : '.'));
    if (isCrit) sfx.crit(); else sfx.hit();
    if (opts.onHit && defender.alive) opts.onHit(defender);
    gainXp(attacker, 12);
    enqueueWait(0.36, done);
  };

  if (ranged) {
    if (attacker.magic) sfx.magic(); else sfx.bow();
    const from = tileCenterPx(attacker.x, attacker.y);
    const to = tileCenterPx(defender.x, defender.y);
    const proj = { x0: from.px, y0: from.py - 14, x1: to.px, y1: to.py - 10,
                   t: 0, magic: attacker.magic, color: attacker.magic ? '#c39be8' : '#e8e3c8' };
    G.projectiles.push(proj);
    enqueueAnim(0.3, (k) => { proj.t = k; }, () => {
      G.projectiles = G.projectiles.filter((p) => p !== proj);
      impact();
    });
  } else {
    sfx.swing();
    const dx = Math.sign(defender.x - attacker.x) * 16;
    const dy = Math.sign(defender.y - attacker.y) * 16;
    enqueueAnim(0.26, (k) => {
      const lunge = Math.sin(k * Math.PI);
      attacker.lungeX = dx * lunge;
      attacker.lungeY = dy * lunge;
    }, () => {
      attacker.lungeX = 0; attacker.lungeY = 0;
      impact();
    });
  }
}

// Full exchange: strike, then counterattack if the defender can answer.
export function resolveStrike(attacker, defender, opts, done) {
  strikeOnce(attacker, defender, opts, () => {
    const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    const canCounter = !opts.noCounter && defender.alive && attacker.alive &&
      dist >= defender.range[0] && dist <= defender.range[1];
    if (!canCounter) return done && done();
    enqueueWait(0.18, () => {
      logLine(`${defender.name} counterattacks!`);
      // Counter hits at reduced power: model as negative bonus damage.
      const full = forecast(defender, attacker, { noCounter: true });
      const reduced = Math.max(1, Math.floor(full.dmg * 0.7));
      strikeOnce(defender, attacker,
        { bonusDamage: reduced - full.dmg, hitBonus: -4 }, done);
    });
  });
}

// ------------------------------------------------------------------ skills
export function resolveSkill(unit, target, tile, done) {
  const skill = SKILLS[unit.skill];
  unit.cooldown = skill.cooldown + 1; // ticks down at each of unit's turns
  logLine(`${unit.name} uses ${skill.name}!`);

  switch (unit.skill) {
    case 'shieldWall': {
      const allies = G.units.filter((u) => u.alive && u.team === unit.team &&
        manhattan(u.x, u.y, unit.x, unit.y) <= 1);
      for (const ally of allies) {
        ally.buffDef = 4;
        ally.buffRounds = 2;
        addFloater(ally.x, ally.y, '🛡 +4 DEF', '#7fb2e5');
        spawnParticles(ally.x, ally.y, '#7fb2e5', 8, 60);
      }
      sfx.buff();
      gainXp(unit, 10);
      return enqueueWait(0.55, done);
    }
    case 'mend': {
      const amount = Math.min(skill.amount, target.maxHp - target.hp);
      target.hp += amount;
      addFloater(target.x, target.y, `+${amount} HP`, '#9be15d', amount >= 10);
      spawnParticles(target.x, target.y, '#9be15d', 16, 55);
      logLine(`${unit.name} mends ${target.name} for ${amount} HP.`);
      G.stats.healingDone += amount;
      sfx.heal();
      gainXp(unit, 15);
      return enqueueWait(0.55, done);
    }
    case 'fireball': {
      sfx.magic();
      const from = tileCenterPx(unit.x, unit.y);
      const to = tileCenterPx(tile.x, tile.y);
      const proj = { x0: from.px, y0: from.py - 16, x1: to.px, y1: to.py,
                     t: 0, magic: true, color: '#ff9d5c', big: true };
      G.projectiles.push(proj);
      return enqueueAnim(0.38, (k) => { proj.t = k; }, () => {
        G.projectiles = G.projectiles.filter((p) => p !== proj);
        sfx.boom();
        G.shake = Math.max(G.shake, 7);
        let hitAny = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = tile.x + dx, y = tile.y + dy;
          if (!inBounds(x, y)) continue;
          spawnParticles(x, y, '#ff9d5c', 10, 110);
          const victim = unitAt(G.units, x, y);
          if (victim && victim.team !== unit.team) {
            hitAny = true;
            const dmg = Math.max(1, unit.atk + 3 -
              effectiveDefense(victim, true));
            applyDamage(victim, dmg, unit);
            addFloater(x, y, `−${dmg}`, '#ffb27a', true);
            if (victim.alive) victim.status.burn = 2;
            logLine(`Fireball scorches ${victim.name} for ${dmg} and sets them burning.`);
          }
        }
        if (!hitAny) logLine('The fireball bursts on empty ground.');
        gainXp(unit, hitAny ? 16 : 6);
        enqueueWait(0.5, done);
      });
    }
    case 'piercing': {
      sfx.bow();
      const victims = tile.line
        .map((t) => unitAt(G.units, t.x, t.y))
        .filter((u) => u && u.team !== unit.team);
      const end = tile.line[tile.line.length - 1];
      const from = tileCenterPx(unit.x, unit.y);
      const to = tileCenterPx(end.x, end.y);
      const proj = { x0: from.px, y0: from.py - 14, x1: to.px, y1: to.py - 10,
                     t: 0, magic: false, color: '#ffe9a8' };
      G.projectiles.push(proj);
      return enqueueAnim(0.34, (k) => { proj.t = k; }, () => {
        G.projectiles = G.projectiles.filter((p) => p !== proj);
        if (!victims.length) {
          addFloater(end.x, end.y, 'No target in line', '#cfd8dc');
          logLine('The piercing shot finds only air.');
        }
        for (const victim of victims) {
          const dmg = Math.max(1, unit.atk + 2 -
            effectiveDefense(victim, false, true));
          applyDamage(victim, dmg, unit);
          addFloater(victim.x, victim.y, `−${dmg}`, '#ffe9a8', true);
          spawnParticles(victim.x, victim.y, '#ffe9a8', 12);
          logLine(`Piercing shot skewers ${victim.name} for ${dmg}.`);
        }
        sfx.hit();
        gainXp(unit, victims.length ? 16 : 6);
        enqueueWait(0.5, done);
      });
    }
    case 'charge': {
      const bonus = Math.min(10, G.movedTiles * 2);
      return resolveStrike(unit, target,
        { bonusDamage: bonus, note: `Charge momentum +${bonus}` }, done);
    }
    case 'backstab': {
      const flanked = isFlanked(unit, target);
      return resolveStrike(unit, target,
        { bonusDamage: flanked ? 8 : 3, critBonus: 15,
          note: flanked ? 'Flanked! +8 damage' : 'No flank: +3 damage' }, done);
    }
    case 'hexBolt': {
      return resolveStrike(unit, target, {
        onHit: (victim) => {
          victim.status.poison = 2;
          addFloater(victim.x, victim.y, '☠ POISONED', '#b8e986');
          logLine(`${victim.name} is poisoned!`);
        },
      }, done);
    }
    case 'slam': {
      sfx.boom();
      G.shake = Math.max(G.shake, 8);
      spawnParticles(unit.x, unit.y, '#d8b25c', 30, 150);
      const victims = G.units.filter((u) => u.alive && u.team !== unit.team &&
        manhattan(u.x, u.y, unit.x, unit.y) === 1);
      for (const victim of victims) {
        const dmg = Math.max(1, unit.atk - 2 - effectiveDefense(victim, false));
        applyDamage(victim, dmg, unit);
        addFloater(victim.x, victim.y, `SLAM −${dmg}`, '#ffd166', true);
        logLine(`Karg’s War Slam crushes ${victim.name} for ${dmg}.`);
        // Shove one tile away if the landing tile is free.
        if (victim.alive) {
          const nx = victim.x + Math.sign(victim.x - unit.x);
          const ny = victim.y + Math.sign(victim.y - unit.y);
          if (inBounds(nx, ny) && !unitAt(G.units, nx, ny) &&
              Number.isFinite(terrainAt(G.grid, nx, ny).moveCost)) {
            victim.x = nx; victim.y = ny; victim.px = nx; victim.py = ny;
            addFloater(nx, ny, 'Shoved!', '#cfd8dc');
          }
        }
      }
      return enqueueWait(0.6, done);
    }
    default:
      return enqueueWait(0.2, done);
  }
}
