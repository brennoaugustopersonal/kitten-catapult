import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';

export const OUTPOSTS = [
  { id: 'wood', name: 'Pradaria de Madeira', shortName: 'Madeira', color: '#C38754', center: new Vector3(0, 0, 32) },
  { id: 'glass', name: 'Jardim de Vidro', shortName: 'Vidro', color: '#5EA8AB', center: new Vector3(31, 0, 0) },
  { id: 'ice', name: 'Pátio de Gelo', shortName: 'Gelo', color: '#788CC9', center: new Vector3(0, 0, -33) },
  { id: 'king', name: 'Cidadela do Rei Rato', shortName: 'Rei Rato', color: '#926993', center: new Vector3(-34, 0, 0) },
] as const;

export type Outpost = typeof OUTPOSTS[number];

export type CraftSurface = 'wood' | 'stone' | 'glass' | 'ice' | 'barrel';
export type CraftPiece = [material: CraftSurface, x: number, z: number, bottom: number, width: number, height: number,
  depth: number, tilt?: number, enamel?: string, pennant?: string];

function roof(kind: CraftSurface, x: number, y: number, z: number, width: number, depth: number, color?: string): CraftPiece[] {
  return [-1, 1].map((side) => [kind, x + side * width * .43, z, y, width, .24, depth, -side * .51, color]);
}

function battlements(kind: CraftSurface, xs: number[], z: number, y: number): CraftPiece[] {
  return xs.map((x) => [kind, x, z, y, .52, .55, .68]);
}

export const OUTPOST_CRAFT: Record<Outpost['id'], CraftPiece[]> = {
  wood: [
    ...[-1.6, 1.6].flatMap((x): CraftPiece[] => [-1.25, .46].map((z) => ['wood', x, z, 0, .49, 3.05, .52])),
    ['wood', 0, -.40, 1.91, 3.62, .29, 2.16],
    ['wood', 0, -.40, 3.07, 3.75, .30, 2.48, 0, '#D0985A'],
    ['wood', 0, -.72, .94, 3.5, .18, .27, .48, '#E4B779'],
    ['wood', 0, -.98, .94, 3.5, .18, .27, -.48, '#E4B779'],
    ['wood', 0, -.87, 2.36, 3.34, .55, .20, 0, '#C9894F'],
    ...roof('wood', 0, 3.73, -.40, 2.24, 2.84, '#D9654F'),
    ['wood', 0, -.42, 4.24, .22, .18, 2.88, 0, '#A94E47', '#FFD05A'],
    ['barrel', 0, .53, 0, .96, 1.27, .96],
  ],
  glass: [
    ['wood', 0, -.46, 0, 4.95, .27, 2.69],
    ...[-2.19, 2.19].flatMap((x): CraftPiece[] => [-1.52, .61].map((z) => ['wood', x, z, .27, .22, 2.06, .22, 0, '#CD9658'])),
    ...[-.47, -1.52].map((z): CraftPiece => ['glass', 0, z, .36, 4.16, 1.83, .16]),
    ...[-2.15, 2.15].map((x): CraftPiece => ['glass', x, -.48, .36, .16, 1.83, 1.95]),
    ['wood', 0, -.46, 2.33, 4.65, .16, 2.38],
    ...roof('glass', 0, 2.79, -.46, 2.73, 2.76),
    ...roof('wood', 0, 2.70, .90, 2.73, .18, '#D8A572'),
    ['wood', 0, -.46, 3.48, .20, .18, 2.84, 0, '#CC9C69', '#69DFC6'],
  ],
  ice: [
    ...[-2.69, 2.69].flatMap((x): CraftPiece[] => [
      ['ice', x, -.42, 0, 1.46, 1.20, 2.19],
      ['ice', x, -.42, 1.21, 1.48, 1.31, 2.19],
      ['ice', x, -.42, 2.52, 1.62, .24, 2.25, 0, '#D5F3F8'],
      ...battlements('ice', [x - .48, x + .48], .36, 2.77),
    ]),
    ...[-1.31, 1.31].flatMap((x): CraftPiece[] => [
      ['stone', x, .05, 0, .55, 1.62, .66, 0, '#8092B2'],
      ['stone', x * .75, .05, 1.60, .91, .51, .66, Math.sign(x) * -.64, '#A5B5CB'],
    ]),
    ['stone', 0, .05, 2.07, 1.39, .51, .72, 0, '#A5B5CB'],
    ['ice', 0, -.74, 1.59, 3.77, .37, 1.14],
    ...battlements('ice', [-1.65, 0, 1.65], -.69, 2.42),
    ['ice', 0, -.70, 1.98, 3.79, .43, 1.06],
    ['ice', -2.69, -.60, 2.78, .33, .20, .32, 0, '#B8E5F7', '#ACB7F4'],
    ['barrel', 0, .83, 0, .90, 1.27, .90],
  ],
  king: [
    ...[-2.63, 2.63].flatMap((x): CraftPiece[] => [
      ['stone', x, -.55, 0, 1.7, 1.56, 2.12, 0, '#9586A2'],
      ['stone', x, -.55, 1.57, 1.65, 1.50, 2.04, 0, '#B6A4BC', '#7846AB'],
      ['stone', x, -.55, 3.08, 1.94, .28, 2.25, 0, '#D1AD76'],
      ...battlements('stone', [x - .63, x + .63], .30, 3.37),
      ...roof('wood', x, 3.85, -.73, 1.21, 1.52, '#7850A5'),
    ]),
    ['stone', -1.04, -.60, 0, .67, 2.21, 1.70],
    ['stone', 1.04, -.60, 0, .67, 2.21, 1.70],
    ['wood', 0, -.36, 2.22, 3.68, .35, 2.17, 0, '#D8A85E'],
    ['wood', 0, -1.09, 2.58, 1.21, .42, .67, 0, '#B47CD1'],
    ['wood', 0, -1.45, 2.58, 1.23, 1.06, .27, 0, '#D4A650'],
    ['stone', 0, -1.51, 0, 1.8, 2.17, .30, 0, '#B594B4'],
  ],
};
