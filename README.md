# Kitten Catapult 3D

A Babylon.js 3D browser game built solo in Brazil. Aim in a compact 360-degree meadow, launch powered kittens, collect Chroma Yarn, and bring the mouse towers down.

**▶ Play now:** https://kitten-catapult.pages.dev/

No install — runs in the browser, desktop and mobile.

## Current remake

- Compact open-world/360-degree arena around the catapult.
- POV/over-shoulder aiming while dragging, with a dotted ballistic preview.
- Three kittens: Ginger/Super Meow, Snowy/Turbo and Shadow/Yarn Explosion.
- Mouse camps, a King Mouse, destructible towers, exploding barrels and collectible Chroma Yarn.
- Blender-generated GLB characters, catapult, props and environment pieces.
- Procedural animation, impact particles, camera shake/FOV punch and lightweight WebAudio feedback.
- Mobile-first rendering: instanced assets, merged static props, no realtime shadow map, flat unlit materials and adaptive resolution targeting 60 FPS.

## Run locally

```bash
npm install
npm run build
npm run dev
# then visit http://localhost:8000
```

`dist/bundle.js` is committed so the repository can also be served as a static site.

## Rebuild the GLB assets

Requires Blender 5+ available as `blender`:

```bash
npm run assets
```

The generator is `assets/blender/build_assets.py`; exported files are in `assets/export/`.

## Built with

- [Babylon.js](https://www.babylonjs.com/) (Apache-2.0)
- [Blender](https://www.blender.org/) procedural asset generation
- Original procedural art and code, AI-assisted for code, art direction and iteration
- Built solo by an indie developer in Imperatriz, Maranhão, Brazil
