import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';

export type CameraState = 'overview' | 'aim_pov' | 'flight_pov' | 'impact';

function spring(current: Vector3, speed: Vector3, goal: Vector3, frequency: number, dt: number, delta: Vector3) {
  const decay = Math.exp(-frequency * dt);
  current.subtractToRef(goal, delta);
  speed.addInPlaceFromFloats(delta.x * frequency, delta.y * frequency, delta.z * frequency);
  current.set(goal.x + (delta.x + speed.x * dt) * decay, goal.y + (delta.y + speed.y * dt) * decay,
    goal.z + (delta.z + speed.z * dt) * decay);
  speed.set((speed.x * (1 - frequency * dt) - frequency * delta.x) * decay,
    (speed.y * (1 - frequency * dt) - frequency * delta.y) * decay,
    (speed.z * (1 - frequency * dt) - frequency * delta.z) * decay);
}

export function createPovCamera(scene: Scene) {
  const camera = new FreeCamera('slingshot-pov', new Vector3(0, 6.7, -15.5), scene);
  camera.minZ = 0.08;
  camera.maxZ = 300;
  camera.fov = 0.80;
  const engine = scene.getEngine();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const look = new Vector3(0, 3.45, 0);
  const position = Vector3.Zero(), target = Vector3.Zero(), lens = Vector3.Zero();
  const positionSpeed = Vector3.Zero(), lookSpeed = Vector3.Zero(), delta = Vector3.Zero();
  const impact = Vector3.Zero();
  let state: CameraState = 'overview';
  let pov = true, orbit = 0, impactYaw = 0, shake = 0, time = 0, turbo = 0;
  camera.setTarget(look);

  return {
    camera,
    get state() { return state; },
    setState(next: Exclude<CameraState, 'impact'>) { state = next; shake = turbo = 0; },
    toggle() { pov = !pov; orbit = 0; return pov; },
    orbit(delta: number) { if (!pov) orbit += delta; },
    focus() { orbit = 0; },
    turbo(mega: boolean) { turbo = mega ? .19 : .12; },
    punch() { if (state === 'flight_pov' || state === 'impact') shake = Math.max(shake, .68); },
    showcase(point: Vector3, yaw: number, impulse: number) {
      if (state === 'impact') return;
      state = 'impact';
      impact.copyFrom(point);
      impactYaw = yaw;
      shake = Math.max(shake, Math.min(.78, Math.max(0, (impulse - 4) * .038)));
    },
    update(dt: number, yaw: number, kitten: Vector3, velocity: Vector3, pull: number, distance = 32, focusYaw = yaw) {
      const framing = Math.max(0, Math.min(1, (engine.getAspectRatio(camera) - .66) / 1.05));
      const motion = reduced.matches ? 0 : 1;
      let fov = .82 - framing * .065, response = state === 'overview' ? 12 : 10;
      const x = Math.sin(yaw), z = Math.cos(yaw);
      if (state === 'aim_pov' && pov) {
        const back = 5.55 - framing * .55;
        const shoulder = .63 + framing * .14;
        position.set(kitten.x - x * back + z * shoulder, kitten.y + 2.72 - framing * .22, kitten.z - z * back - x * shoulder);
        target.set(kitten.x + x * 20, kitten.y - 2.25, kitten.z + z * 20);
        fov = .80 - framing * .075 - pull * .12;
        response = 15;
      } else if (state === 'flight_pov' && pov) {
        const back = 3.12 - framing * .35;
        position.set(kitten.x - x * back, kitten.y + 1.64, kitten.z - z * back);
        target.set(kitten.x + x * 8, kitten.y + 0.4 + Math.max(-2.6, Math.min(2.6, velocity.y * 0.13)), kitten.z + z * 8);
        const speed = Math.hypot(velocity.x, velocity.z);
        fov = .85 - framing * .060 + motion * (Math.min(.18, speed * .006) + turbo);
        response = 25;
      } else if (state === 'impact' && pov) {
        const azimuth = impactYaw + 0.52;
        const back = 13.7 - framing * 2.5;
        position.set(impact.x - back * Math.sin(azimuth), Math.max(impact.y + 5, 6.4), impact.z - back * Math.cos(azimuth));
        target.set(impact.x + 2 * Math.sin(impactYaw), Math.max(impact.y, 2.2), impact.z + 2 * Math.cos(impactYaw));
        fov = .94 - framing * .075;
        response = 13;
      } else {
        const breath = motion * Math.sin(time * 1.45);
        // Frame the focused outpost, not just the camp: sit further back and look
        // at a point halfway to the target so both fit in every orientation. In the true
        // overview use the focus yaw — the live aim yaw may still point along the last
        // off-axis shot. Free-camera aim/flight must keep following the live yaw, or the
        // landing marker drifts off-screen while adjusting a shot.
        const baseYaw = state === 'overview' ? focusYaw : yaw;
        const fx = Math.sin(baseYaw), fz = Math.cos(baseYaw);
        const back = 15.5 - framing * 2.1 + distance * .34 + breath * .23;
        const angle = baseYaw + orbit;
        position.set(-back * Math.sin(angle), 7.6 - framing * .65 + breath * .13, -back * Math.cos(angle));
        target.set(fx * distance * .55, 3.55 + breath * .08, fz * distance * .55);
      }
      spring(camera.position, positionSpeed, position, response, dt, delta);
      spring(look, lookSpeed, target, response + 1, dt, delta);
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-response * dt));
      time += dt;
      shake *= Math.exp(-8 * dt);
      turbo *= Math.exp(-2.5 * dt);
      lens.copyFrom(look);
      if (state === 'impact' && pov && shake > 0.001) {
        const sway = Math.sin(time * 83) * shake * motion;
        lens.x += Math.cos(impactYaw) * sway;
        lens.z -= Math.sin(impactYaw) * sway;
        lens.y += Math.cos(time * 69) * shake * .68 * motion;
      }
      camera.setTarget(lens);
    },
  };
}
