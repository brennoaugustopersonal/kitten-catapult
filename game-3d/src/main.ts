import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { createAssetManager } from './assets/assetManager';
import { createEngine } from './engine/createEngine';
import { createCampLauncher, KITTENS } from './gameplay/campLauncher';
import { createImpactSystem } from './gameplay/impacts';
import { createKittenPowers } from './gameplay/kittenPowers';
import { bindLauncherInput } from './gameplay/launcherInput';
import { OUTPOSTS } from './gameplay/outposts';
import { buildOutposts, type WorldFeedback } from './gameplay/worldBuilder';
import { configureLighting } from './presentation/lighting';
import { createComicEmotes } from './presentation/comicEmotes';
import { outlineInteractive } from './presentation/cartoonStyle';
import { createAudio } from './presentation/audio';
import { buildOpenWorld } from './presentation/openWorld';
import { createPovCamera } from './presentation/povCamera';
import { createVfx } from './presentation/vfx';
import { createHaptics } from './presentation/haptics';
import { createHud } from './ui/hud';
import { createTutorial } from './ui/tutorial';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#renderCanvas');
const game = document.querySelector<HTMLElement>('#game');
const status = document.querySelector<HTMLElement>('#hud-status');
const effectsLayer = document.querySelector<HTMLElement>('#world-effects');
if (!canvas || !game || !status || !effectsLayer) throw new Error('The game canvas or HUD is missing.');

const hud = createHud(game, status);
const tutorial = createTutorial(game);
const audio = createAudio();

async function boot(renderCanvas: HTMLCanvasElement, root: HTMLElement, feedbackLayer: HTMLElement) {
  const { engine, scene } = await createEngine(renderCanvas);
  try {
    const sun = configureLighting(scene);
    const view = createPovCamera(scene);
    const { camera } = view;

    const shadow = new ShadowGenerator(1024, sun);
    shadow.usePercentageCloserFiltering = true;
    shadow.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadow.bias = 0.001;
    shadow.normalBias = 0.035;
    scene.onMeshRemovedObservable.add((mesh) => shadow.removeShadowCaster(mesh, false));
    const shadows = (meshes: AbstractMesh[], enabled: boolean) => {
      for (const mesh of meshes) {
        if (mesh.isDisposed() || (mesh.material?.alpha ?? 1) < 1) continue;
        if (enabled) shadow.addShadowCaster(mesh, false);
        else shadow.removeShadowCaster(mesh, false);
      }
    };
    // Small props (battlements, trims) read as texture at distance: skip their shadow passes.
    const significant = (meshes: AbstractMesh[]) => meshes.filter((mesh) => {
      const box = mesh.getBoundingInfo().boundingBox;
      return Math.max(box.maximum.x - box.minimum.x, box.maximum.y - box.minimum.y, box.maximum.z - box.minimum.z) >= 1.0;
    });

    const effects = createVfx(scene, feedbackLayer);
    const emotes = createComicEmotes(scene, feedbackLayer);
    const impacts = createImpactSystem(scene);
    const haptic = createHaptics();
    let hitStopUntil = 0;
    const hitStop = () => { hitStopUntil = performance.now() + 65; };
    const heavyImpact = () => { hitStop(); view.punch(); haptic('heavy'); };
    const splash = (position: Parameters<typeof effects.tactile>[1]) => effects.tactile('splash', position);
    let score = 0;
    let yarnCount = 0;
    const feedback: WorldFeedback = (kind, position, points) => {
      effects.show(kind, position, points);
      audio.play(kind);
      if (kind === 'yarn') {
        yarnCount++;
        tutorial.yarn();
        powers.charge();
      }
      if (points) {
        score += points;
        hud.totals(score, yarnCount);
      }
    };
    const powers = createKittenPowers(impacts, effects, audio, hud.charge, (id, mega, bonus) => {
      if (mega) { hitStop(); haptic('heavy'); }
      if (id === 'snowy') view.turbo(mega);
      score += bonus;
      hud.totals(score, yarnCount);
      hud.showPower(id, mega);
      tutorial.power();
    });
    const assets = createAssetManager(scene);
    let onMouseDefeat: (index: number) => void;
    const [camp, world] = await Promise.all([
      buildOpenWorld(scene, assets), buildOutposts(scene, assets, impacts, feedback, (index) => onMouseDefeat(index), heavyImpact, emotes.speak, splash),
    ]);
    outlineInteractive(camp.meshes, .017);
    shadows(camp.meshes, true);
    const launcher = await createCampLauncher(scene, assets, camp, view, impacts, shadows, {
      phase(phase) { hud.phase(phase); tutorial.phase(phase); },
      power: powers.activate, sound: audio.play, speak: emotes.speak,
      tactile: effects.tactile, haptic, offerReplay: hud.offerReplay,
      impact(impulse) {
        if (impulse >= 11) hitStop();
        haptic(impulse >= 11 ? 'heavy' : 'impact');
        hud.impact();
        tutorial.impact();
      },
    });
    let focused = 0;
    function nextPost() {
      if (world.remaining[focused] > 0) return;
      for (let offset = 1; offset < OUTPOSTS.length; offset++) {
        const index = (focused + offset) % OUTPOSTS.length;
        if (world.remaining[index] > 0) return index;
      }
    }
    function showProgress(cleared?: number) {
      const all = world.remaining.every((count) => count === 0);
      const next = nextPost();
      const completed = next !== undefined ? focused : cleared;
      hud.progress(all ? 'Yarnball Valley saved!' : completed === undefined ? '' : `Outpost cleared! ${OUTPOSTS[completed].name}`, next, all);
    }
    onMouseDefeat = (index) => {
      const remaining = world.remaining[index];
      hud.remaining(index, remaining);
      if (remaining) return;
      showProgress(index);
      audio.play('victory');
      effects.celebrate(OUTPOSTS[index].center);
      launcher.celebrate();
    };
    function focus(index: number) {
      if (index !== focused && nextPost() !== undefined) tutorial.advance();
      shadows(significant(world.groups[focused]), false);
      focused = index;
      shadows(significant(world.groups[index]), true);
      launcher.focus(OUTPOSTS[index]);
      audio.focus(index);
      hud.setStatus(`Outpost ${index + 1} · ${OUTPOSTS[index].name}`);
      hud.focus(index);
      showProgress();
    }
    const reset = () => location.reload();
    hud.bind(OUTPOSTS, KITTENS, world.remaining, {
      focus, select: launcher.select, action: launcher.action, reset, resetTutorial: tutorial.reset,
      togglePov: view.toggle, toggleMusic: audio.toggleMusic, toggleSfx: audio.toggleSfx,
    });
    focus(0);
    bindLauncherInput(renderCanvas, launcher, view, {
      select: hud.selectShortcut, reset, keyboardAim: hud.keyboardAim, touchPull: hud.touchPull,
    });
    tutorial.start();
    window.setTimeout(() => launcher.preload(), 1400);

    const instrumentation = new SceneInstrumentation(scene);
    let statsAt = 0;
    scene.onDisposeObservable.addOnce(() => instrumentation.dispose());
    engine.runRenderLoop(() => {
      const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
      camp.updateWeather(dt);
      const held = performance.now() < hitStopUntil;
      scene.physicsEnabled = !held;
      scene.animationsEnabled = !held;
      const flight = launcher.update(held ? 0 : dt);
      const contact = launcher.aimContact;
      world.update(held ? 0 : dt, flight, camera.position, contact);
      scene.render();
      effects.update(held ? dt * .3 : dt, view.state === 'flight_pov' ? flight : null);
      emotes.update(dt, launcher.phase === 'aim', contact);
      if (root.dataset.cameraState !== view.state) root.dataset.cameraState = view.state;
      const dots = String(launcher.trajectoryDots);
      if (root.dataset.trajectoryDots !== dots) root.dataset.trajectoryDots = dots;
      const reticle = String(launcher.landingReticle);
      if (root.dataset.landingReticle !== reticle) root.dataset.landingReticle = reticle;
      if (performance.now() >= statsAt) {
        root.dataset.activeMeshes = String(scene.getActiveMeshes().length);
        root.dataset.drawCalls = String(instrumentation.drawCallsCounter.current);
        statsAt = performance.now() + 500;
      }
    });
  } catch (error) {
    engine.dispose();
    throw error;
  }
}

void boot(canvas, game, effectsLayer).catch((error: unknown) => {
  console.error(error);
  hud.setStatus('The 3D scene could not start.');
});
