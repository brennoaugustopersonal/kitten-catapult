# Kitten Catapult

A browser physics game built solo in Brazil. Drag a kitten in the catapult, read the dotted trajectory, collect Chroma Yarn to charge a MEGA power, and bring the towers down on the naughty mice who stole the yarn.

**▶ Play now:** https://kitten-catapult.pages.dev/

No install — runs instantly in the browser, desktop and mobile.

## What's inside

- **Root (`index.html`) — v6**, the current best build: 9 themed levels, three kittens with special powers (Super Meow, Turbo, Yarn Explosion), the Chroma Yarn mechanic (collect colored yarn to charge a MEGA power), exploding barrels, ice, cuttable ropes, seesaw, a 3-phase King Mouse boss, daily challenge, 2-player pass-and-play, achievements, stars and score.
- **`game-3d/` — Kitten Catapult 3D**: open-world 3D rebuild in Babylon.js + Havok physics with Blender-made GLB characters. One valley, four themed outposts (Wooden Meadow, Glass Garden, Ice Yard, Rat King Citadel), POV slingshot aiming with a dotted trajectory and landing reticle, Chroma Yarn pickups that charge the MEGA power, English UI, desktop and mobile. Build and run it with:
  ```bash
  cd game-3d
  npm install
  npm run build      # outputs dist/
  npm run dev        # or develop at http://localhost:5173
  ```
  Deploy pending approval; once published it is expected to live alongside v6 at https://kitten-catapult.pages.dev/.
- **`v7-stitch-yank/`** — experimental redesign: dye the yarn, stitch the tower with the exact color recipe, then YANK the thread to tear it down.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Built with

- [Matter.js](https://brm.io/matter-js/) physics engine (MIT)
- Original procedural art and code, AI-assisted for code, art direction and iteration
- Built solo by an indie developer in Imperatriz, Maranhão, Brazil

## Credits & licenses

- Music: "Happy Adventure" — TinyWorlds (CC0)
- SFX: Kenney Impact / Interface / Music Jingles / RPG Audio / Emotes (CC0)
- "Meow" — IgnasD (CC0); "Mouse Imitation" — AntumDeluge (CC0); "Chunky Explosion" — Joth (CC0)
- Physics: Matter.js (MIT)
- Fonts: Fredoka / Nunito (SIL Open Font License)

Full credits are also in the game's Settings & Credits screen.
