export const ASSET_PATH = 'assets/export/';

export const ASSET_NAMES = [
  'cat_ginger', 'cat_snowy', 'cat_shadow', 'mouse', 'king_mouse', 'catapult',
  'block_wood', 'block_stone', 'block_glass', 'block_ice', 'barrel', 'yarn_ball',
  'tree', 'flower', 'cloud', 'fence', 'rock'
];

export const CATS = [
  {
    id: 'cat_ginger', name: 'Ginger', power: 'super_meow', label: 'Super Meow',
    description: 'onda de choque radial', color: '#ff6a21', accent: '#ff2f78'
  },
  {
    id: 'cat_snowy', name: 'Snowy', power: 'turbo', label: 'Turbo',
    description: 'impulso rápido em voo', color: '#eaf6ff', accent: '#22c7ff'
  },
  {
    id: 'cat_shadow', name: 'Shadow', power: 'yarn_explosion', label: 'Yarn Explosion',
    description: 'explosão de lã', color: '#38334f', accent: '#ffd13d'
  }
];

export const MATERIAL_INFO = {
  wood: { impulse: 5.5, damage: 1, color: 0xffa45c, dust: [0.72, 0.42, 0.18] },
  stone: { impulse: 3.7, damage: 1, color: 0x9aa5b1, dust: [0.55, 0.58, 0.62] },
  glass: { impulse: 6.5, damage: 2, color: 0x8edfff, dust: [0.55, 0.85, 1.0] },
  ice: { impulse: 6.0, damage: 1.5, color: 0x7fd8ff, dust: [0.45, 0.8, 1.0] },
  barrel: { impulse: 8.0, damage: 2, color: 0xff3344, dust: [0.5, 0.18, 0.1] }
};

export const WORLD = {
  radius: 78,
  gravity: 18,
  catRadius: 0.48,
  maxAimPower: 39,
  minAimPower: 12,
  aimYawSensitivity: 0.0065,
  projectileLife: 6.5,
  yarnNeeded: 100
};

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function seededRandom(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
