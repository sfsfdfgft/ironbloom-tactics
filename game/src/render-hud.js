// render-hud.js — everything around the board: title bar, initiative
// queue, objective, unit card, action menu / damage forecast, terrain
// legend, forces roster, battle log, and the title / briefing / victory /
// defeat / help screens. Layout is fixed to the 1280×800 stage.

import {
  G, BOARD, HUD, VIEW, activeUnit, unitById, computeButtons, currentForecast,
  livingEnemies, livingPlayers, chapter,
} from './state.js';
import { drawBoard } from './render-board.js';
import { drawUnits, drawProjectiles, drawParticles, drawFloaters, drawUnitFigure }
  from './render-units.js';
import { classData, SKILLS, TERRAIN, PLAYER_CLASSES } from './data-classes.js';
import { terrainAt, unitAt } from './pathfind.js';
import { isMuted } from './audio.js';

const GOLD = '#d8b25c';
const PARCHMENT = '#efe6cf';
const MUTED = '#a9b8a4';
const PANEL = 'rgba(26,36,28,0.94)';
const PANEL_EDGE = 'rgba(216,178,92,0.45)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size = 15, color = PARCHMENT, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function hpBar(ctx, x, y, w, unit, h = 9) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.team === 'player'
    ? (frac > 0.35 ? '#5ec95e' : '#e5c04b') : '#e5534b';
  ctx.fillRect(x + 1, y + 1, (w - 2) * frac, h - 2);
}

function drawButtons(ctx) {
  for (const b of computeButtons()) {
    const hovered = G.mouse && G.mouse.x >= b.x && G.mouse.x <= b.x + b.w &&
      G.mouse.y >= b.y && G.mouse.y <= b.y + b.h;
    ctx.fillStyle = !b.enabled ? 'rgba(60,66,58,0.85)'
      : hovered ? '#8a6d2f' : 'rgba(74,60,34,0.95)';
    ctx.strokeStyle = b.enabled ? GOLD : 'rgba(140,140,130,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 7);
    ctx.fill();
    ctx.stroke();
    const label = b.id === 'mute' ? (isMuted() ? '✕♪' : '♪') : b.label;
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 6,
      b.h > 50 ? 20 : 16, b.enabled ? '#fff6dd' : '#9aa39a', 'center', true);
    if (b.sub) text(ctx, b.sub, b.x + b.w - 10, b.y + b.h / 2 + 5, 12, MUTED, 'right');
  }
}

// ------------------------------------------------------------- top strip
function drawTopBar(ctx) {
  text(ctx, '⚜ IRONBLOOM', 24, 34, 27, GOLD, 'left', true);
  const ch = chapter();
  text(ctx, ch.title, 856, 30, 17, PARCHMENT, 'right', true);
  const roundLabel = ch.objectiveKind === 'survive'
    ? `Round ${Math.min(G.round, ch.surviveRounds)} / ${ch.surviveRounds}`
    : `Round ${G.round}`;
  text(ctx, roundLabel, 856, 48, 13, MUTED, 'right');
  text(ctx, 'TURN ORDER →', 24, 72, 12, MUTED, 'left', true);
  text(ctx, '(speed decides)', 24, 88, 11, MUTED);
}

function drawTurnQueue(ctx) {
  const alive = G.order.map(unitById).filter((u) => u && u.alive);
  if (!alive.length) return;
  const x0 = 128, width = 856 - x0;
  const chipW = Math.min(64, width / alive.length);
  alive.forEach((unit, i) => {
    const x = x0 + i * chipW;
    const isActive = unit.id === G.activeId;
    ctx.fillStyle = isActive ? 'rgba(216,178,92,0.92)'
      : unit.acted ? 'rgba(40,48,40,0.75)' : 'rgba(34,46,36,0.95)';
    ctx.strokeStyle = unit.team === 'player' ? '#4da3ff' : '#e5534b';
    ctx.lineWidth = isActive ? 3 : 1.6;
    ctx.beginPath();
    ctx.roundRect(x + 1.5, 54, chipW - 3, 44, 6);
    ctx.fill();
    ctx.stroke();
    const ink = isActive ? '#241c08' : unit.acted ? '#7d8a7c' : PARCHMENT;
    text(ctx, unit.name.slice(0, 7), x + chipW / 2, 70, chipW < 56 ? 11 : 12.5, ink, 'center', true);
    text(ctx, `SPD ${unit.spd}`, x + chipW / 2, 83, 10,
      isActive ? '#5a4a1c' : MUTED, 'center');
    hpBar(ctx, x + 6, 88, chipW - 12, unit, 6);
  });
}

// -------------------------------------------------------------- HUD side
function drawObjective(ctx) {
  panel(ctx, HUD.x, 8, HUD.w, 72);
  text(ctx, '🎯 OBJECTIVE', HUD.x + 16, 32, 13, GOLD, 'left', true);
  text(ctx, chapter().objective, HUD.x + 16, 56, 18, PARCHMENT, 'left', true);
  const foes = livingEnemies().length;
  const status = chapter().objectiveKind === 'boss'
    ? `${foes} foes stand · fell Karg to win`
    : `${foes} ${foes === 1 ? 'enemy' : 'enemies'} remain`;
  text(ctx, status, HUD.x + HUD.w - 16, 32, 12.5, MUTED, 'right');
}

function drawUnitCard(ctx) {
  panel(ctx, HUD.x, 88, HUD.w, 148);
  const hovered = G.hover ? unitAt(G.units, G.hover.x, G.hover.y) : null;
  const unit = hovered || activeUnit();
  if (!unit) return;
  const data = classData(unit);
  const isActive = unit.id === G.activeId;
  text(ctx, isActive ? '▶ NOW ACTING' : hovered ? 'INSPECTING' : 'UNIT',
    HUD.x + 16, 110, 12, GOLD, 'left', true);
  drawUnitFigure(ctx, unit, HUD.x + 48, 156, 1.05);
  text(ctx, `${unit.name}${unit.boss ? ' ★' : ''}`, HUD.x + 92, 132, 22,
    unit.team === 'player' ? '#bcd8ff' : '#ffb3ab', 'left', true);
  text(ctx, `${data.title} · Lv ${unit.level}${unit.team === 'enemy' ? ' · Ashen Company' : ' · Ironbloom'}`,
    HUD.x + 92, 152, 13.5, MUTED);
  hpBar(ctx, HUD.x + 92, 162, 190, unit, 13);
  text(ctx, `${unit.hp} / ${unit.maxHp} HP`, HUD.x + 290, 173, 14, PARCHMENT, 'left', true);
  const range = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}–${unit.range[1]}`;
  text(ctx, `ATK ${unit.atk}   DEF ${unit.def}${unit.buffDef ? `+${unit.buffDef}` : ''}   ` +
    `SPD ${unit.spd}   MOV ${unit.mov}   RNG ${range}   CRIT ${unit.crit}%`,
    HUD.x + 16, 202, 14.5, PARCHMENT, 'left', true);
  if (unit.skill) {
    const skill = SKILLS[unit.skill];
    const full = `✦ ${skill.name}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''}: ${skill.blurb}`;
    // Wrap to the card width (two lines fit under the stats row).
    const words = full.split(' ');
    let line = '', lineY = 220;
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 56 && line && lineY < 232) {
        text(ctx, line.trim(), HUD.x + 16, lineY, 12, '#cdbfe8');
        lineY += 15;
        line = '';
      }
      line += ' ' + word;
    }
    if (line.trim()) text(ctx, line.trim(), HUD.x + 16, lineY, 12, '#cdbfe8');
  } else {
    text(ctx, data.blurb, HUD.x + 16, 220, 12.5, MUTED);
  }
  const status = [];
  if (unit.status.burn > 0) status.push('🔥 burning');
  if (unit.status.poison > 0) status.push('☠ poisoned');
  if (unit.buffDef > 0) status.push('🛡 shielded');
  if (status.length) text(ctx, status.join('   '), HUD.x + HUD.w - 16, 198, 12.5, '#ffb27a', 'right');
}

function drawForecast(ctx, fc) {
  const x = HUD.x + 16, w = HUD.w - 32;
  text(ctx, '⚔ DAMAGE FORECAST', x, 268, 13, GOLD, 'left', true);
  text(ctx, `${fc.attacker.name}`, x, 296, 19, '#bcd8ff', 'left', true);
  text(ctx, '→', x + w / 2, 296, 19, MUTED, 'center');
  text(ctx, `${fc.defender.name}  (${fc.defender.hp} HP)`, x + w, 296, 19, '#ffb3ab', 'right', true);
  const cells = [
    ['HIT', `${fc.hit}%`, fc.hit >= 85 ? '#9be15d' : fc.hit >= 60 ? '#e5c04b' : '#ff8a75'],
    ['DAMAGE', `${fc.dmg}`, '#fff6dd'],
    ['CRIT', `${fc.crit}%`, '#ffd166'],
  ];
  cells.forEach(([label, value, color], i) => {
    const cx = x + (w / 3) * i + w / 6;
    text(ctx, label, cx, 322, 12, MUTED, 'center', true);
    text(ctx, value, cx, 350, 27, color, 'center', true);
  });
  if (fc.lethal) text(ctx, '☠ LETHAL — this strike can finish them', x + w / 2, 374, 14, '#ffd166', 'center', true);
  if (fc.counter) {
    text(ctx, `Counterattack: ${fc.counter.hit}% hit · ${fc.counter.dmg} damage back`,
      x + w / 2, 398, 14, '#ffb3ab', 'center');
  } else {
    text(ctx, 'No counterattack — they cannot reach you', x + w / 2, 398, 14, '#9be15d', 'center');
  }
  fc.notes.slice(0, 2).forEach((note, i) =>
    text(ctx, note, x + w / 2, 420 + i * 18, 12.5, MUTED, 'center'));
}

function drawActionPanel(ctx) {
  panel(ctx, HUD.x, 244, HUD.w, 196);
  const unit = activeUnit();
  const fc = currentForecast();
  if (fc && (G.phase === 'target-attack' || G.phase === 'target-skill')) {
    drawForecast(ctx, fc);
    drawButtons(ctx);
    return;
  }
  const x = HUD.x + 16;
  if (!unit) return;
  if (unit.team === 'enemy') {
    text(ctx, '☠ ENEMY TURN', x, 272, 14, '#ff8a75', 'left', true);
    text(ctx, `${unit.name} the ${classData(unit).title} is moving…`, x, 300, 16, PARCHMENT);
    text(ctx, 'Watch the queue — your next hero acts soon.', x, 326, 13, MUTED);
    drawButtons(ctx);
    return;
  }
  const prompts = {
    select: `Move ${unit.name} (blue tiles), or act from here:`,
    menu: `${unit.name} — choose an action:`,
    'target-attack': 'Choose a target in the red tiles.',
    'target-skill': `✦ ${SKILLS[unit.skill].name} — choose a target:`,
    anim: '…',
  };
  text(ctx, prompts[G.phase] || '', x, 270, 14.5, PARCHMENT, 'left', true);
  if (G.phase === 'target-attack' || G.phase === 'target-skill') {
    const blurb = G.phase === 'target-skill' && SKILLS[unit.skill]
      ? SKILLS[unit.skill].blurb
      : 'Hover a foe for the forecast, then click to strike.';
    // Wrap the blurb to the panel width, two lines at most.
    const words = blurb.split(' ');
    let line = '', lineY = 296;
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 52 && line) {
        text(ctx, line.trim(), x, lineY, 13, MUTED);
        lineY += 20;
        line = '';
      }
      line += ' ' + word;
    }
    if (line.trim()) text(ctx, line.trim(), x, lineY, 13, MUTED);
    if (G.phase === 'target-skill' && SKILLS[unit.skill].kind === 'tile') {
      text(ctx, 'Gold tiles show the 3×3 blast — allies are spared.', x, 352, 13, '#ffb27a');
    }
    if (G.phase === 'target-skill' && SKILLS[unit.skill].kind === 'line') {
      text(ctx, 'Aim along a row or column; the shot pierces the line.', x, 352, 13, '#ffe9a8');
    }
    text(ctx, 'Blue tiles: where you could still move. Red/violet: reach.',
      x, 384, 12.5, MUTED);
  }
  drawButtons(ctx);
}

const LEGEND = [
  ['F', '#2f5527', 'Forest +2 DEF, −20% hit'],
  ['H', '#93865a', 'Hill +2 ATK, +10% hit'],
  ['V', '#c9b18c', 'Village/Fort heal + cover'],
  ['~', '#2e5f7a', 'River — bridge only'],
  ['=', '#9a8a68', 'Road — fast, exposed'],
];

function drawTerrainPanel(ctx) {
  panel(ctx, HUD.x, 448, HUD.w, 142);
  const x = HUD.x + 16;
  text(ctx, '⛰ TERRAIN', x, 472, 13, GOLD, 'left', true);
  const tile = G.hover || G.cursor;
  if (tile) {
    const t = terrainAt(G.grid, tile.x, tile.y);
    text(ctx, t.name, HUD.x + HUD.w - 16, 472, 15, PARCHMENT, 'right', true);
    text(ctx, t.blurb, x, 494, 13, MUTED);
  }
  LEGEND.forEach(([, color, label], i) => {
    const lx = x + (i % 2) * 184;
    const ly = 518 + Math.floor(i / 2) * 24;
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly - 11, 14, 14);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.strokeRect(lx, ly - 11, 14, 14);
    text(ctx, label, lx + 20, ly, 12, PARCHMENT);
  });
}

function drawForcesPanel(ctx) {
  panel(ctx, HUD.x, 598, HUD.w, 146);
  const x = HUD.x + 16;
  text(ctx, '⚜ THE COMPANY', x, 622, 13, GOLD, 'left', true);
  text(ctx, `${livingPlayers().length} standing · ${livingEnemies().length} foes left`,
    HUD.x + HUD.w - 16, 622, 12.5, MUTED, 'right');
  G.units.filter((u) => u.team === 'player').forEach((unit, i) => {
    const colX = x + (i % 2) * 184;
    const rowY = 646 + Math.floor(i / 2) * 32;
    const ink = unit.alive ? PARCHMENT : '#7d8a7c';
    text(ctx, `${unit.alive ? '' : '✝ '}${unit.name} Lv${unit.level}`, colX, rowY, 13.5, ink, 'left', true);
    hpBar(ctx, colX, rowY + 6, 120, unit, 7);
    text(ctx, unit.alive ? `${unit.hp}` : 'retreated', colX + 126, rowY + 13, 12, MUTED);
  });
}

function drawBottomStrip(ctx) {
  panel(ctx, 24, 688, 832, 104);
  const lines = G.log.slice(-3);
  lines.forEach((line, i) =>
    text(ctx, line, 40, 716 + i * 22, 14, i === lines.length - 1 ? PARCHMENT : MUTED));
  text(ctx, 'Click: move / target · Arrows+Enter: cursor · 1 Attack · 2 Skill · 3/E Wait · Esc cancel · H help · M mute',
    40, 782, 12, MUTED);
}

// ---------------------------------------------------------------- screens
function backdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#1c2a20');
  grad.addColorStop(0.6, '#141d16');
  grad.addColorStop(1, '#0d120e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Distant hills + a banner pole.
  ctx.fillStyle = '#223626';
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.quadraticCurveTo(300, 480, 620, 600);
  ctx.quadraticCurveTo(940, 700, 1280, 540);
  ctx.lineTo(1280, 800); ctx.lineTo(0, 800);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b4630';
  ctx.beginPath();
  ctx.moveTo(0, 700);
  ctx.quadraticCurveTo(420, 590, 860, 690);
  ctx.quadraticCurveTo(1100, 740, 1280, 660);
  ctx.lineTo(1280, 800); ctx.lineTo(0, 800);
  ctx.closePath(); ctx.fill();
}

function drawTitle(ctx) {
  backdrop(ctx);
  text(ctx, '⚜', VIEW.w / 2, 150, 54, GOLD, 'center');
  text(ctx, 'IRONBLOOM', VIEW.w / 2, 232, 84, '#fff6dd', 'center', true);
  text(ctx, 'A turn-based tactics campaign in three chapters', VIEW.w / 2, 272, 20, MUTED, 'center');
  text(ctx, 'Six heroes. One banner. Hold the valley road against the Ashen Company.',
    VIEW.w / 2, 304, 16, PARCHMENT, 'center');
  // The company, drawn large.
  const heroes = ['knight', 'archer', 'mage', 'cleric', 'cavalier', 'rogue'];
  heroes.forEach((cls, i) => {
    const fake = { cls, team: 'player' };
    drawUnitFigure(ctx, fake, 400 + i * 96, 392, 1.7);
    text(ctx, PLAYER_CLASSES[cls].title, 400 + i * 96, 442, 13, MUTED, 'center');
  });
  drawButtons(ctx);
  text(ctx, 'Keyboard + mouse · works fully offline · ?seed= replays the same battle',
    VIEW.w / 2, 700, 13, MUTED, 'center');
}

function drawBriefing(ctx) {
  backdrop(ctx);
  const ch = chapter();
  panel(ctx, 240, 70, 800, 560);
  text(ctx, ch.title, VIEW.w / 2, 132, 32, '#fff6dd', 'center', true);
  text(ctx, `🎯 ${ch.objective}`, VIEW.w / 2, 168, 19, GOLD, 'center', true);
  ch.briefing.forEach((line, i) =>
    text(ctx, line, VIEW.w / 2, 216 + i * 27, 17, PARCHMENT, 'center'));
  const tipY = 216 + ch.briefing.length * 27 + 14;
  text(ctx, `💡 ${ch.tip}`, VIEW.w / 2, tipY, 15, '#9be15d', 'center');
  // Squad cards with carried-over levels.
  const party = G.party || [];
  party.forEach((hero, i) => {
    const x = 282 + i * 122;
    const y = tipY + 34;
    panel(ctx, x, y, 112, 118);
    drawUnitFigure(ctx, { cls: hero.cls, team: 'player' }, x + 56, y + 52, 1.15);
    text(ctx, hero.name, x + 56, y + 92, 15, '#bcd8ff', 'center', true);
    const fallen = G.fallenLastChapter.has(hero.name);
    text(ctx, `${PLAYER_CLASSES[hero.cls].title} · Lv ${hero.level}${fallen ? ' · half HP' : ''}`,
      x + 56, y + 110, 11.5, fallen ? '#ffb27a' : MUTED, 'center');
  });
  text(ctx, `${ch.enemies.length} Ashen foes await${ch.enemies.some((e) => e.boss) ? ', led by a warlord ★' : ''}.`,
    VIEW.w / 2, tipY + 186, 15, '#ffb3ab', 'center');
  drawButtons(ctx);
}

function drawResult(ctx) {
  backdrop(ctx);
  const r = G.result;
  panel(ctx, 300, 80, 680, 520);
  text(ctx, r.won ? (r.finalChapter ? '⚜ THE VALLEY IS FREE ⚜' : '⚜ VICTORY ⚜') : '☠ DEFEAT',
    VIEW.w / 2, 158, 44, r.won ? GOLD : '#ff8a75', 'center', true);
  text(ctx, chapter().title, VIEW.w / 2, 192, 17, MUTED, 'center');
  text(ctx, r.message, VIEW.w / 2, 230, 17, PARCHMENT, 'center');
  const stats = [
    ['Rounds', `${r.rounds}`],
    ['Foes felled', `${G.stats.kills}`],
    ['Damage dealt', `${G.stats.damageDealt}`],
    ['Healing done', `${G.stats.healingDone}`],
    ['MVP', G.stats.mvp ? `${G.stats.mvp} (${G.stats.mvpDamage} dmg)` : '—'],
  ];
  stats.forEach(([label, value], i) => {
    const y = 282 + i * 34;
    text(ctx, label, 470, y, 16, MUTED, 'right');
    text(ctx, value, 500, y, 17, PARCHMENT, 'left', true);
  });
  let y = 282 + stats.length * 34 + 16;
  for (const line of G.levelUps.slice(0, 4)) {
    text(ctx, `⬆ ${line}`, VIEW.w / 2, y, 15, '#ffd166', 'center');
    y += 24;
  }
  if (G.fallenLastChapter.size) {
    text(ctx, `Carried from the field: ${[...G.fallenLastChapter].join(', ')} — back next chapter at half HP.`,
      VIEW.w / 2, y + 4, 14, '#ffb27a', 'center');
  }
  drawButtons(ctx);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,12,9,0.82)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 170, 60, 940, 640);
  text(ctx, '⚜ HOW TO PLAY', VIEW.w / 2, 112, 32, GOLD, 'center', true);
  const left = [
    ['Goal', 'Win all three chapters. Each hero acts once per round,'],
    ['', 'in speed order — watch the TURN ORDER queue up top.'],
    ['Move', 'Click a blue tile (or arrows + Enter). Forest and'],
    ['', 'hills cost 2 movement; rivers block; bridges cross.'],
    ['Attack', 'Press 1 or Attack, hover a foe in the red tiles to'],
    ['', 'see hit / damage / crit and the counterattack,'],
    ['', 'then click to strike. Archers need 2–3 tiles.'],
    ['Skills', 'Press 2. Shield Wall, Piercing Shot, Fireball,'],
    ['', 'Mend, Charge, Backstab — each on a cooldown.'],
    ['Wait', '3 or E ends the turn. Esc cancels targeting.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · H help · M mute'],
  ];
  left.forEach(([label, line], i) => {
    const y = 156 + i * 26;
    if (label) text(ctx, label, 230, y, 15, GOLD, 'left', true);
    text(ctx, line, 320, y, 15, PARCHMENT);
  });
  const right = [
    'Terrain matters:',
    '· Forest: +2 DEF, attackers −20% hit',
    '· Hill: +2 ATK, +10% hit, +1 DEF',
    '· Village / Fort: +3 DEF, heals each turn',
    '· Magic halves armor; crits deal ×1.6',
    '· Counterattacks hit back at 70% power',
    '',
    'Heroes who fall retreat and return next',
    'chapter at half HP. XP levels them up for',
    'the whole campaign. Combine skills:',
    'Shield Wall on a fort, Charge after a long',
    'ride, Backstab with a friend opposite.',
  ];
  right.forEach((line, i) =>
    text(ctx, line, 700, 156 + i * 26, 15, i === 0 ? GOLD : PARCHMENT, 'left', i === 0));
  drawButtons(ctx);
}

function drawBanner(ctx) {
  if (!G.banner) return;
  const { text: label, sub, t, dur } = G.banner;
  const k = t / dur;
  const alpha = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.fillStyle = 'rgba(13,18,14,0.72)';
  ctx.fillRect(BOARD.x, 330, BOARD.cols * BOARD.tile, sub ? 104 : 78);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(BOARD.x, 330, BOARD.cols * BOARD.tile, sub ? 104 : 78);
  text(ctx, label, BOARD.x + BOARD.cols * BOARD.tile / 2, 382, 38, '#fff6dd', 'center', true);
  if (sub) text(ctx, sub, BOARD.x + BOARD.cols * BOARD.tile / 2, 414, 17, GOLD, 'center');
  ctx.restore();
}

// ------------------------------------------------------------------- root
export function drawGame(ctx) {
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  if (G.screen === 'title') drawTitle(ctx);
  else if (G.screen === 'briefing') drawBriefing(ctx);
  else if (G.screen === 'victory' || G.screen === 'defeat') drawResult(ctx);
  else {
    backdrop(ctx);
    drawTopBar(ctx);
    drawTurnQueue(ctx);
    drawBoard(ctx);
    drawUnits(ctx);
    drawProjectiles(ctx);
    drawParticles(ctx);
    drawFloaters(ctx);
    drawObjective(ctx);
    drawUnitCard(ctx);
    drawActionPanel(ctx);
    drawTerrainPanel(ctx);
    drawForcesPanel(ctx);
    drawBottomStrip(ctx);
    drawBanner(ctx);
  }
  ctx.restore();
  if (G.helpOpen) drawHelp(ctx);
}

export { TERRAIN };
