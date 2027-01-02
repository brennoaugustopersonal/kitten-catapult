import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import '@babylonjs/core/Physics/v2/physicsEngineComponent.js';
import '@babylonjs/core/Shaders/default.fragment.js';
import '@babylonjs/core/Shaders/default.vertex.js';
import '@babylonjs/core/Shaders/pbr.fragment.js';
import '@babylonjs/core/Shaders/pbr.vertex.js';
import '@babylonjs/core/Shaders/postprocess.vertex.js';
import '@babylonjs/core/Shaders/rgbdDecode.fragment.js';
import '@babylonjs/core/Shaders/shadowMap.fragment.js';
import '@babylonjs/core/Shaders/shadowMap.vertex.js';
import { Scene } from '@babylonjs/core/scene.js';
import HavokPhysics from '@babylonjs/havok';

export async function createEngine(canvas: HTMLCanvasElement) {
  const havok = await HavokPhysics();
  const engine = new Engine(canvas, true);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene(engine);

  if (!scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok))) {
    engine.dispose();
    throw new Error('Havok physics could not be enabled.');
  }

  const resize = () => engine.resize();
  window.addEventListener('resize', resize);
  engine.onDisposeObservable.addOnce(() => window.removeEventListener('resize', resize));

  return { engine, scene };
}
