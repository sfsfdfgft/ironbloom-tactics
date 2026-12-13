// data-classes.js — terrain rules, unit classes and their signature skills.
// Pure data: no logic lives here, so balance tweaks never touch the engine.

// Terrain: moveCost = movement points to enter (Infinity = impassable),
// defense = damage soaked, avoid = hit-chance penalty for attackers,
// attackBonus/hitBonus apply to a unit standing on the tile, heal = HP
// restored at the start of the unit's turn.
export const TERRAIN = {
  '.': { name: 'Plains',  moveCost: 1, defense: 0, avoid: 0,  attackBonus: 0, hitBonus: 0,  heal: 0,
         blurb: 'Open ground. No bonuses.' },
  '=': { name: 'Road',    moveCost: 1, defense: 0, avoid: 0,  attackBonus: 0, hitBonus: 0,  heal: 0,
         blurb: 'Fast going, no cover.' },
  'B': { name: 'Bridge',  moveCost: 1, defense: 0, avoid: 0,  attackBonus: 0, hitBonus: 0,  heal: 0,
         blurb: 'A plank bridge over the river.' },
  'F': { name: 'Forest',  moveCost: 2, defense: 2, avoid: 20, attackBonus: 0, hitBonus: 0,  heal: 0,
         blurb: '+2 defense, attackers −20% hit. Move cost 2.' },
  'H': { name: 'Hill',    moveCost: 2, defense: 1, avoid: 10, attackBonus: 2, hitBonus: 10, heal: 0,
         blurb: 'High ground: +2 attack, +10% hit, +1 defense. Move cost 2.' },
  'V': { name: 'Village', moveCost: 1, defense: 3, avoid: 15, attackBonus: 0, hitBonus: 0,  heal: 4,
         blurb: '+3 defense, −15% enemy hit, heals 4 HP per turn.' },
  'T': { name: 'Fort',    moveCost: 1, defense: 3, avoid: 15, attackBonus: 0, hitBonus: 0,  heal: 5,
         blurb: 'The keep. +3 defense, heals 5 HP per turn.' },
  '~': { name: 'River',   moveCost: Infinity, defense: 0, avoid: 0, attackBonus: 0, hitBonus: 0, heal: 0,
         blurb: 'Impassable. Find a bridge.' },
  'M': { name: 'Crags',   moveCost: Infinity, defense: 0, avoid: 0, attackBonus: 0, hitBonus: 0, heal: 0,
         blurb: 'Sheer rock. Impassable.' },
};

// Skills: kind decides targeting — self / ally / enemy / tile (area) / line.
// cooldown is in the owner's own turns.
export const SKILLS = {
  shieldWall: { name: 'Shield Wall', kind: 'self', cooldown: 3,
    blurb: 'Bram and adjacent allies gain +4 defense for 2 rounds.' },
  piercing:   { name: 'Piercing Shot', kind: 'line', cooldown: 3, range: 4,
    blurb: 'A shot through up to 4 tiles in a line, ignoring half of defense.' },
  fireball:   { name: 'Fireball', kind: 'tile', cooldown: 3, range: 3,
    blurb: '3×3 blast. Burns survivors for 3 HP a round. Allies are spared.' },
  mend:       { name: 'Mend', kind: 'ally', cooldown: 2, range: 2, amount: 15,
    blurb: 'Restore 15 HP to an ally within 2 tiles (or Mira herself).' },
  charge:     { name: 'Charge', kind: 'enemy', cooldown: 2,
    blurb: 'Lance strike: +2 damage per tile Rook moved this turn (max +10).' },
  backstab:   { name: 'Backstab', kind: 'enemy', cooldown: 2,
    blurb: '+8 damage when an ally stands on the foe’s far side, else +3.' },
  slam:       { name: 'War Slam', kind: 'self', cooldown: 3,
    blurb: 'Karg smashes every adjacent foe and shoves them back.' },
  hexBolt:    { name: 'Hex Bolt', kind: 'enemy', cooldown: 2,
    blurb: 'Poisons the target: 3 HP a round for 2 rounds.' },
};

// Player classes. range is [min, max] in Manhattan tiles.
export const PLAYER_CLASSES = {
  knight:   { title: 'Knight',   hp: 36, atk: 11, def: 8, spd: 5,  mov: 4, range: [1, 1], crit: 5,
              magic: false, skill: 'shieldWall', color: '#7fb2e5', accent: '#d8b25c',
              blurb: 'A wall with a banner. Holds chokepoints.' },
  archer:   { title: 'Archer',   hp: 25, atk: 11, def: 3, spd: 8,  mov: 5, range: [2, 3], crit: 12,
              magic: false, skill: 'piercing', color: '#8fd18a', accent: '#e8e3c8',
              blurb: 'Deadly at 2–3 tiles, helpless up close.' },
  mage:     { title: 'Mage',     hp: 23, atk: 13, def: 2, spd: 6,  mov: 4, range: [1, 2], crit: 8,
              magic: true, skill: 'fireball', color: '#c39be8', accent: '#ff9d5c',
              blurb: 'Magic halves armor. Fireball breaks formations.' },
  cleric:   { title: 'Cleric',   hp: 27, atk: 8,  def: 4, spd: 7,  mov: 5, range: [1, 2], crit: 5,
              magic: true, skill: 'mend', color: '#f2e6c9', accent: '#d8b25c',
              blurb: 'Mends wounds; smites at range when pressed.' },
  cavalier: { title: 'Cavalier', hp: 31, atk: 11, def: 5, spd: 9,  mov: 7, range: [1, 1], crit: 8,
              magic: false, skill: 'charge', color: '#e5a37f', accent: '#7fb2e5',
              blurb: 'Seven tiles of momentum. Charge converts distance to damage.' },
  rogue:    { title: 'Rogue',    hp: 27, atk: 10, def: 3, spd: 11, mov: 6, range: [1, 1], crit: 28,
              magic: false, skill: 'backstab', color: '#9ad1c8', accent: '#2b3a3f',
              blurb: 'Fast, fragile, and always behind someone.' },
};

// The named company — the same six heroes carry through all three chapters.
export const COMPANY = [
  { name: 'Bram',  cls: 'knight' },
  { name: 'Sella', cls: 'archer' },
  { name: 'Odo',   cls: 'mage' },
  { name: 'Mira',  cls: 'cleric' },
  { name: 'Rook',  cls: 'cavalier' },
  { name: 'Vex',   cls: 'rogue' },
];

// Enemy archetypes. Bosses override stats in the map data.
export const ENEMY_CLASSES = {
  raider: { title: 'Raider', hp: 26, atk: 10, def: 4, spd: 7,  mov: 5, range: [1, 1], crit: 6,
            magic: false, skill: null, color: '#b8544c', accent: '#3a2a28',
            blurb: 'Sellsword of the Ashen Company.' },
  brute:  { title: 'Brute',  hp: 42, atk: 13, def: 6, spd: 4,  mov: 4, range: [1, 1], crit: 5,
            magic: false, skill: null, color: '#8c4a3f', accent: '#d8b25c',
            blurb: 'Slow, armored, and very hard to move.' },
  bowman: { title: 'Bowman', hp: 23, atk: 10, def: 3, spd: 8,  mov: 5, range: [2, 3], crit: 10,
            magic: false, skill: null, color: '#a05a4c', accent: '#e8e3c8',
            blurb: 'Keeps his distance and picks at stragglers.' },
  hexer:  { title: 'Hexer',  hp: 24, atk: 11, def: 3, spd: 6,  mov: 4, range: [1, 2], crit: 8,
            magic: true, skill: 'hexBolt', color: '#7d5ba6', accent: '#b8e986',
            blurb: 'Her bolts leave poison in the wound.' },
  wolf:   { title: 'War Wolf', hp: 22, atk: 10, def: 2, spd: 12, mov: 7, range: [1, 1], crit: 15,
            magic: false, skill: null, color: '#6e6259', accent: '#b8544c',
            blurb: 'Runs down whoever strays from the banner.' },
  warlord:{ title: 'Warlord', hp: 58, atk: 14, def: 7, spd: 7, mov: 5, range: [1, 1], crit: 10,
            magic: false, skill: 'slam', color: '#93392f', accent: '#1c1c22',
            blurb: 'Karg the Ashen. His slam scatters formations.' },
};

export function classData(unit) {
  return unit.team === 'player' ? PLAYER_CLASSES[unit.cls] : ENEMY_CLASSES[unit.cls];
}
