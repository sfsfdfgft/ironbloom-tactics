// render-units.js — hand-drawn unit figures. Every class has its own
// silhouette (shield knight, hooded archer, horse, wolf, horned warlord…)
// in team colours, with HP bar, level pips, status marks and an active
// pulse ring. No sprites, no letters-as-units: pure canvas shapes.

import { G, BOARD, activeUnit } from './state.js';
import { classData } from './data-classes.js';

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function tri(ctx, x1, y1, x2, y2, x3, y3, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
  ctx.closePath(); ctx.fill();
}
function limb(ctx, x1, y1, x2, y2, color, width = 4) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

// Cloaked body + head shared by the humanoid classes; gear differs.
function body(ctx, cx, cy, color, accent, scale = 1) {
  const w = 13 * scale, top = cy - 8 * scale, bottom = cy + 20 * scale;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - w, bottom);
  ctx.lineTo(cx - w * 0.55, top);
  ctx.lineTo(cx + w * 0.55, top);
  ctx.lineTo(cx + w, bottom);
  ctx.closePath(); ctx.fill();
  rect(ctx, cx - w * 0.55, cy + 6 * scale, w * 1.1, 4 * scale, accent); // belt/sash
  circle(ctx, cx, cy - 15 * scale, 8 * scale, '#e8c39a');               // head
}

const FIGURES = {
  knight(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    rect(ctx, cx - 8, cy - 25, 16, 9, '#b9c4cc');                 // helm
    tri(ctx, cx, cy - 34, cx - 3, cy - 24, cx + 9, cy - 25, '#4da3ff'); // plume
    ctx.fillStyle = '#d8b25c';                                     // great shield
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - 6); ctx.lineTo(cx + 2, cy - 6);
    ctx.lineTo(cx + 2, cy + 12); ctx.lineTo(cx - 7, cy + 20);
    ctx.lineTo(cx - 16, cy + 12); ctx.closePath(); ctx.fill();
    circle(ctx, cx - 7, cy + 3, 4, '#4da3ff');
    limb(ctx, cx + 10, cy - 2, cx + 19, cy - 14, '#cfd8dc', 3.5);  // sword
  },
  archer(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    tri(ctx, cx, cy - 30, cx - 10, cy - 12, cx + 10, cy - 12, '#3d6b35'); // hood
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 3.5;              // bow
    ctx.beginPath(); ctx.arc(cx + 14, cy - 4, 15, -1.25, 1.25); ctx.stroke();
    limb(ctx, cx + 20, cy - 17, cx + 20, cy + 9, '#e8e3c8', 1.4);  // string
    limb(ctx, cx + 2, cy - 4, cx + 22, cy - 4, '#e8e3c8', 2);      // arrow
  },
  mage(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    tri(ctx, cx + 3, cy - 42, cx - 12, cy - 18, cx + 12, cy - 18, '#6d4c9e'); // hat
    rect(ctx, cx - 13, cy - 20, 26, 4, '#6d4c9e');
    limb(ctx, cx + 13, cy + 18, cx + 15, cy - 22, '#8a6a44', 3.5); // staff
    circle(ctx, cx + 15, cy - 26, 6, '#ff9d5c');                   // orb
    circle(ctx, cx + 15, cy - 26, 3, '#ffd166');
  },
  cleric(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    ctx.strokeStyle = '#d8b25c'; ctx.lineWidth = 4;                // hood trim
    ctx.beginPath(); ctx.arc(cx, cy - 15, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
    limb(ctx, cx + 13, cy + 18, cx + 13, cy - 24, '#8a6a44', 3.5); // cross staff
    rect(ctx, cx + 7, cy - 30, 12, 4, '#ffd166');
    rect(ctx, cx + 11, cy - 34, 4, 12, '#ffd166');
  },
  cavalier(ctx, cx, cy, c) {
    ctx.fillStyle = '#8a6a52';                                     // horse body
    ctx.beginPath(); ctx.ellipse(cx, cy + 10, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
    tri(ctx, cx + 14, cy + 4, cx + 27, cy - 8, cx + 28, cy + 6, '#8a6a52'); // neck/head
    tri(ctx, cx + 24, cy - 9, cx + 28, cy - 14, cx + 29, cy - 7, '#6e5138'); // ear
    limb(ctx, cx - 18, cy + 6, cx - 25, cy + 18, '#4a3826', 4);     // tail
    for (const lx of [-13, -6, 8, 15]) limb(ctx, cx + lx, cy + 16, cx + lx, cy + 26, '#6e5138', 4);
    rect(ctx, cx - 9, cy - 1, 18, 7, c.accent);                    // saddle cloth
    body(ctx, cx, cy - 14, c.color, c.accent, 0.85);               // rider
    limb(ctx, cx + 8, cy - 16, cx + 30, cy - 26, '#cfd8dc', 3);    // lance
    tri(ctx, cx + 30, cy - 26, cx + 22, cy - 21, cx + 24, cy - 28, '#e5534b');
  },
  rogue(ctx, cx, cy, c) {
    body(ctx, cx, cy + 3, c.color, c.accent, 0.92);
    tri(ctx, cx - 2, cy - 26, cx - 11, cy - 9, cx + 9, cy - 9, '#22333a'); // dark hood
    limb(ctx, cx - 11, cy + 4, cx - 19, cy + 12, '#cfd8dc', 3);    // daggers
    limb(ctx, cx + 11, cy + 4, cx + 19, cy - 3, '#cfd8dc', 3);
    rect(ctx, cx - 6, cy - 13, 12, 3, '#22333a');                  // mask band
  },
  raider(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    rect(ctx, cx - 8, cy - 24, 16, 7, '#5c4a3a');                  // cap helm
    circle(ctx, cx - 12, cy + 4, 10, '#8c6a4a');                   // round shield
    circle(ctx, cx - 12, cy + 4, 4, '#b8544c');
    limb(ctx, cx + 10, cy, cx + 20, cy - 13, '#cfd8dc', 3.5);
  },
  brute(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent, 1.25);
    rect(ctx, cx - 10, cy - 27, 20, 10, '#4a4a52');                // horned helm
    tri(ctx, cx - 10, cy - 24, cx - 20, cy - 32, cx - 8, cy - 18, '#e8e3c8');
    tri(ctx, cx + 10, cy - 24, cx + 20, cy - 32, cx + 8, cy - 18, '#e8e3c8');
    limb(ctx, cx + 14, cy + 12, cx + 22, cy - 16, '#8a6a44', 4.5);  // axe haft
    tri(ctx, cx + 22, cy - 20, cx + 33, cy - 12, cx + 21, cy - 4, '#b9c4cc');
  },
  bowman(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    tri(ctx, cx, cy - 30, cx - 10, cy - 12, cx + 10, cy - 12, '#6e3a30');
    ctx.strokeStyle = '#6e5138'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx + 14, cy - 4, 15, -1.25, 1.25); ctx.stroke();
    limb(ctx, cx + 2, cy - 4, cx + 22, cy - 4, '#e8e3c8', 2);
  },
  hexer(ctx, cx, cy, c) {
    body(ctx, cx, cy, c.color, c.accent);
    tri(ctx, cx - 3, cy - 40, cx - 12, cy - 18, cx + 12, cy - 18, '#4a3266');
    rect(ctx, cx - 13, cy - 20, 26, 4, '#4a3266');
    limb(ctx, cx + 13, cy + 18, cx + 14, cy - 20, '#4a3826', 3.5);
    circle(ctx, cx + 14, cy - 24, 6, '#b8e986');
    circle(ctx, cx - 14, cy + 8, 4.5, '#7fb069');                  // poison vial
  },
  wolf(ctx, cx, cy, c) {
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.ellipse(cx, cy + 8, 19, 9, 0, 0, Math.PI * 2); ctx.fill();
    circle(ctx, cx + 18, cy, 8, c.color);                          // head
    tri(ctx, cx + 13, cy - 6, cx + 15, cy - 14, cx + 19, cy - 6, c.color); // ears
    tri(ctx, cx + 20, cy - 6, cx + 23, cy - 13, cx + 25, cy - 5, c.color);
    tri(ctx, cx + 23, cy + 2, cx + 31, cy + 5, cx + 22, cy + 7, '#57504a'); // snout
    circle(ctx, cx + 20, cy - 2, 1.8, '#e5534b');                  // eye
    limb(ctx, cx - 17, cy + 4, cx - 26, cy - 4, c.color, 5);       // tail
    for (const lx of [-12, -5, 9, 15]) limb(ctx, cx + lx, cy + 14, cx + lx, cy + 25, '#57504a', 4);
    rect(ctx, cx + 11, cy - 3, 5, 9, c.accent);                    // war collar
  },
  warlord(ctx, cx, cy, c) {
    tri(ctx, cx - 16, cy - 4, cx - 24, cy + 22, cx - 4, cy + 22, '#3a2320'); // cape
    body(ctx, cx, cy, c.color, c.accent, 1.3);
    rect(ctx, cx - 11, cy - 29, 22, 11, '#2b2b33');                // black helm
    tri(ctx, cx - 11, cy - 26, cx - 24, cy - 36, cx - 9, cy - 19, '#d8b25c');
    tri(ctx, cx + 11, cy - 26, cx + 24, cy - 36, cx + 9, cy - 19, '#d8b25c');
    circle(ctx, cx - 4, cy - 21, 2, '#ff6b5c');                    // eyes
    circle(ctx, cx + 4, cy - 21, 2, '#ff6b5c');
    limb(ctx, cx + 15, cy + 14, cx + 24, cy - 18, '#4a3826', 5);   // great axe
    tri(ctx, cx + 24, cy - 24, cx + 38, cy - 13, cx + 23, cy - 2, '#b9c4cc');
  },
};

export function drawUnitFigure(ctx, unit, cx, cy, scale = 1) {
  const data = classData(unit);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  (FIGURES[unit.cls] || FIGURES.raider)(ctx, cx, cy, data);
  ctx.restore();
}

export function drawUnits(ctx) {
  const active = activeUnit();
  const sorted = [...G.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (!unit.alive && unit.alpha <= 0) continue;
    const cx = BOARD.x + unit.px * BOARD.tile + BOARD.tile / 2 + unit.lungeX;
    const bob = unit === active && unit.alive ? Math.sin(G.time * 5) * 2.2 : 0;
    const cy = BOARD.y + unit.py * BOARD.tile + BOARD.tile / 2 + unit.lungeY + bob;

    ctx.save();
    ctx.globalAlpha = unit.alive ? 1 : unit.alpha;

    // Ground ring: team colour; gold pulse for the active unit.
    ctx.beginPath();
    ctx.ellipse(cx, cy + 24, 21, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fill();
    ctx.lineWidth = unit === active ? 3.5 : 2.5;
    ctx.strokeStyle = unit === active
      ? `rgba(255,209,102,${0.75 + 0.25 * Math.sin(G.time * 5)})`
      : unit.team === 'player' ? '#4da3ff' : '#e5534b';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 24, unit === active ? 23 : 20, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    drawUnitFigure(ctx, unit, cx, cy - 2, unit.boss ? 1.08 : 1);

    if (unit.flash > 0) { // hit flash
      ctx.globalAlpha = unit.flash * 0.55;
      circle(ctx, cx, cy, 24, '#ffffff');
      ctx.globalAlpha = unit.alive ? 1 : unit.alpha;
    }
    if (unit.acted && unit.alive && unit !== active) { // spent this round
      ctx.globalAlpha = 0.26;
      circle(ctx, cx, cy + 2, 20, '#10160f');
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (!unit.alive) continue;

    // HP bar + numeric HP for the wounded.
    const bw = 46, bx = cx - bw / 2, by = cy - 40;
    rect(ctx, bx - 1, by - 1, bw + 2, 8, 'rgba(10,14,10,0.85)');
    const frac = Math.max(0, unit.hp / unit.maxHp);
    rect(ctx, bx, by, bw * frac, 6,
      unit.team === 'player' ? (frac > 0.35 ? '#5ec95e' : '#e5c04b') : '#e5534b');
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    const label = unit.boss ? `★ ${unit.name} ${unit.hp}` : `${unit.hp}`;
    ctx.strokeText(label, cx, by - 4);
    ctx.fillText(label, cx, by - 4);

    // Level pips (heroes) / status marks.
    if (unit.team === 'player' && unit.level > 1) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.fillText('◆'.repeat(Math.min(5, unit.level - 1)), cx, cy + 38);
    }
    const marks = [];
    if (unit.status.burn > 0) marks.push(['🔥', '#ff9d5c']);
    if (unit.status.poison > 0) marks.push(['☠', '#b8e986']);
    if (unit.buffDef > 0) marks.push(['🛡', '#7fb2e5']);
    marks.forEach(([glyph], i) => {
      ctx.font = '13px Georgia, serif';
      ctx.fillText(glyph, cx + 20 + i * 2, cy - 22 + i * 15);
    });
  }
}

export function drawProjectiles(ctx) {
  for (const p of G.projectiles) {
    const x = p.x0 + (p.x1 - p.x0) * p.t;
    const y = p.y0 + (p.y1 - p.y0) * p.t - Math.sin(p.t * Math.PI) * 26;
    if (p.magic) {
      circle(ctx, x, y, p.big ? 9 : 6, p.color);
      circle(ctx, x, y, p.big ? 5 : 3, '#fff3d6');
    } else {
      const angle = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      rect(ctx, -11, -1.2, 20, 2.4, '#e8e3c8');
      tri(ctx, 9, -3, 15, 0, 9, 3, '#b9c4cc');
      tri(ctx, -11, 0, -16, -4, -15, 1, '#e5534b');
      ctx.restore();
    }
  }
}

export function drawParticles(ctx) {
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.dur);
    circle(ctx, p.px, p.py, p.size, p.color);
  }
  ctx.globalAlpha = 1;
}

export function drawFloaters(ctx) {
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const k = f.t / f.dur;
    ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    ctx.font = `bold ${f.big ? 21 : 16}px Georgia, serif`;
    ctx.strokeStyle = 'rgba(8,10,8,0.9)';
    ctx.lineWidth = 4;
    const y = f.py - k * 34;
    ctx.strokeText(f.text, f.px, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.px, y);
  }
  ctx.globalAlpha = 1;
}
