// ai.js — enemy decision-making. Each enemy scores every tile it can reach
// against every hero it could strike from there (expected damage, kill
// chance, counterattack risk, terrain cover, exposure), then commits to
// the best plan. Archers keep their distance; the hexer poisons; Karg
// slams clustered heroes. Nobody charges suicidally at random.

import { movementRange, findPath, terrainAt } from './pathfind.js';
import { manhattan } from './rng.js';
import { G, livingPlayers, animateMoveAlongPath, logLine } from './state.js';
import { forecast, resolveStrike, resolveSkill } from './combat.js';

function terrainScore(x, y) {
  const t = terrainAt(G.grid, x, y);
  return t.defense * 2.2 + t.avoid / 8 + t.attackBonus * 1.5 + (t.heal ? 2 : 0);
}

function exposureAt(unit, x, y) {
  // How many heroes could hit this tile next round (rough threat count).
  let threat = 0;
  for (const hero of livingPlayers()) {
    const d = manhattan(x, y, hero.x, hero.y);
    if (d <= hero.mov + hero.range[1]) threat++;
  }
  return threat;
}

function scoreAttack(unit, tileX, tileY, target) {
  const homeX = unit.x, homeY = unit.y;
  unit.x = tileX; unit.y = tileY;
  const fc = forecast(unit, target, {});
  unit.x = homeX; unit.y = homeY;

  const expected = (fc.hit / 100) * fc.dmg * (1 + fc.crit / 160);
  let score = expected * 3;
  if (fc.dmg >= target.hp) score += 46 + (fc.hit / 100) * 30;      // secure the kill
  score += (1 - target.hp / target.maxHp) * 14;                     // focus the wounded
  if (target.cls === 'cleric' || target.cls === 'mage') score += 5; // soft, dangerous
  if (fc.counter) score -= (fc.counter.hit / 100) * fc.counter.dmg * 1.6;
  score += terrainScore(tileX, tileY);
  score -= exposureAt(unit, tileX, tileY) * (unit.hp < unit.maxHp * 0.4 ? 3.2 : 1.4);
  // Bowmen hate being cornered: penalise ending next to a hero.
  if (unit.range[0] >= 2) {
    for (const hero of livingPlayers()) {
      if (manhattan(tileX, tileY, hero.x, hero.y) === 1) score -= 16;
    }
  }
  return score;
}

export function planEnemyTurn(unit, done) {
  const heroes = livingPlayers();
  if (!heroes.length) return done();
  const reach = movementRange(G.grid, G.units, unit);

  // Karg's slam: worth it whenever two or more heroes crowd him.
  if (unit.skill === 'slam' && unit.cooldown === 0) {
    let bestSlam = null;
    for (const key of reach.keys()) {
      const [x, y] = key.split(',').map(Number);
      const adjacent = heroes.filter((h) => manhattan(x, y, h.x, h.y) === 1).length;
      if (adjacent >= 2 && (!bestSlam || adjacent > bestSlam.adjacent)) {
        bestSlam = { x, y, adjacent };
      }
    }
    if (bestSlam) return moveThen(unit, bestSlam.x, bestSlam.y,
      () => resolveSkill(unit, null, null, done));
  }

  // Best (tile, target) attack plan.
  let best = null;
  for (const key of reach.keys()) {
    const [x, y] = key.split(',').map(Number);
    for (const hero of heroes) {
      const d = manhattan(x, y, hero.x, hero.y);
      if (d < unit.range[0] || d > unit.range[1]) continue;
      const score = scoreAttack(unit, x, y, hero);
      if (!best || score > best.score) best = { x, y, target: hero, score };
    }
  }
  if (best) {
    return moveThen(unit, best.x, best.y, () => {
      if (unit.skill === 'hexBolt' && unit.cooldown === 0 &&
          best.target.status.poison === 0) {
        resolveSkill(unit, best.target, null, done);
      } else {
        resolveStrike(unit, best.target, {}, done);
      }
    });
  }

  // No shot available: advance toward the nearest hero, favouring cover,
  // and (for bowmen) stopping at comfortable range.
  let bestTile = { x: unit.x, y: unit.y, score: -Infinity };
  for (const key of reach.keys()) {
    const [x, y] = key.split(',').map(Number);
    const nearest = Math.min(...heroes.map((h) => manhattan(x, y, h.x, h.y)));
    let score = -nearest * 4 + terrainScore(x, y) - exposureAt(unit, x, y) * 0.8;
    if (unit.range[0] >= 2 && nearest < 2) score -= 20;
    if (score > bestTile.score) bestTile = { x, y, score };
  }
  if (bestTile.x === unit.x && bestTile.y === unit.y) {
    logLine(`${unit.name} holds ground, watching the banner.`);
    return done();
  }
  moveThen(unit, bestTile.x, bestTile.y, done);
}

function moveThen(unit, x, y, after) {
  if (x === unit.x && y === unit.y) return after();
  const path = findPath(G.grid, G.units, unit, x, y);
  unit.x = x; unit.y = y;
  animateMoveAlongPath(unit, path, after);
}
