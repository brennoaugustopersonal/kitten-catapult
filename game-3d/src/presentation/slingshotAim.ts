import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { ShapeCastResult } from '@babylonjs/core/Physics/shapeCastResult.js';
import { PhysicsShapeSphere } from '@babylonjs/core/Physics/v2/physicsShape.js';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import type { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import type { buildOpenWorld } from './openWorld';

export function createSlingshotAim(scene: Scene, camp: Awaited<ReturnType<typeof buildOpenWorld>>) {
  const glow = new StandardMaterial('trajectory-glow', scene);
  glow.disableLighting = true;
  glow.emissiveColor = Color3.FromHexString('#FFF6A0');
  glow.freeze();
  const rubber = new StandardMaterial('elastic-rubber', scene);
  rubber.diffuseColor = Color3.FromHexString('#C26B86');
  rubber.freeze();
  // One mesh + thin instances: the whole dotted line costs a single draw call.
  const DOTS = 24;
  const dotMesh = CreateSphere('trajectory-dots', { diameter: 0.13, segments: 4 }, scene);
  dotMesh.material = glow;
  dotMesh.isPickable = false;
  dotMesh.alwaysSelectAsActiveMesh = true;
  dotMesh.setEnabled(false);
  const dotMatrices = new Float32Array(DOTS * 16);
  for (let i = 0; i < DOTS; i++) {
    const o = i * 16;
    dotMatrices[o] = dotMatrices[o + 5] = dotMatrices[o + 10] = dotMatrices[o + 15] = 1;
  }
  dotMesh.thinInstanceSetBuffer('matrix', dotMatrices, 16, false);
  const sockets = camp.anchor.getChildTransformNodes(false);
  const bands = ['socket_band_left', 'socket_band_right'].map((name, i) => {
    const socket = sockets.find((node) => node.name === name);
    if (!socket) throw new Error(`Slingshot is missing ${name}`);
    const band = CreateCylinder(`elastic-band-${i}`, { diameter: 0.075, height: 1, tessellation: 8 }, scene);
    band.material = rubber;
    band.rotationQuaternion = Quaternion.Identity();
    band.isPickable = false;
    band.setEnabled(false);
    return { band, socket };
  });
  const direction = Vector3.Zero(), endpoint = Vector3.Zero(), up = Vector3.Up();
  const ink = new StandardMaterial('landing-reticle-ink', scene);
  ink.disableLighting = true;
  ink.emissiveColor = Color3.FromHexString('#352048');
  ink.freeze();
  const reticle = CreateTorus('landing-reticle', { diameter: 1.30, thickness: .12, tessellation: 32 }, scene);
  reticle.material = ink;
  reticle.rotationQuaternion = Quaternion.Identity();
  reticle.isPickable = false;
  reticle.setEnabled(false);
  const inlay = CreateTorus('landing-reticle-inlay', { diameter: 1.30, thickness: .066, tessellation: 32 }, scene);
  inlay.parent = reticle;
  inlay.position.y = .055;
  inlay.material = glow;
  inlay.isPickable = false;
  const core = CreateSphere('landing-reticle-center', { diameter: .22, segments: 6 }, scene);
  core.parent = reticle;
  core.position.y = .09;
  core.material = glow;
  core.isPickable = false;
  const havok = scene.getPhysicsEngine()!.getPhysicsPlugin() as HavokPlugin;
  const shapes = new Map<number, PhysicsShapeSphere>();
  const localHit = new ShapeCastResult(), hit = new ShapeCastResult();
  const from = Vector3.Zero(), to = Vector3.Zero(), lastStart = Vector3.Zero(), lastVelocity = Vector3.Zero();
  const gravity = scene.getPhysicsEngine()!.gravity.y * .5;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastRadius = 0, castAt = -Infinity, landingTime = 0, found = false;
  scene.onDisposeObservable.addOnce(() => shapes.forEach((shape) => shape.dispose()));

  function at(start: Vector3, velocity: Vector3, time: number, result: Vector3) {
    result.set(start.x + velocity.x * time, start.y + velocity.y * time + gravity * time * time, start.z + velocity.z * time);
  }

  function predict(start: Vector3, velocity: Vector3, radius: number) {
    let shape = shapes.get(radius);
    if (!shape) {
      shape = new PhysicsShapeSphere(Vector3.Zero(), radius, scene);
      shapes.set(radius, shape);
    }
    const step = .075;
    const query = { shape, rotation: Quaternion.Identity(), startPosition: from, endPosition: to, shouldHitTriggers: false };
    from.copyFrom(start);
    for (let i = 1; i <= 40; i++) {
      at(start, velocity, i * step, to);
      havok.shapeCast(query, localHit, hit);
      if (hit.hasHit) {
        landingTime = (i - 1 + hit.hitFraction) * step;
        const normal = hit.hitNormal;
        reticle.position.copyFrom(hit.hitPoint).addInPlaceFromFloats(normal.x * .09, normal.y * .09, normal.z * .09);
        Quaternion.FromUnitVectorsToRef(up, normal, reticle.rotationQuaternion!);
        return true;
      }
      from.copyFrom(to);
    }
    landingTime = 1.63;
    return false;
  }
  let enabled = false;
  return {
    get count() { return DOTS; },
    get hasReticle() { return reticle.isEnabled(); },
    get contact() { return reticle.isEnabled() ? hit.hitPoint : null; },
    update(visible: boolean, start: Vector3, velocity: Vector3, seat: Vector3, pull: number, radius: number) {
      if (visible !== enabled) {
        enabled = visible;
        dotMesh.setEnabled(visible);
        for (const { band } of bands) band.setEnabled(visible);
        if (!visible) { reticle.setEnabled(false); castAt = -Infinity; }
      }
      if (!visible) return;
      const now = performance.now();
      if (now - castAt > 100 || radius !== lastRadius || Vector3.DistanceSquared(start, lastStart) > .0004 ||
        Vector3.DistanceSquared(velocity, lastVelocity) > .0025) {
        found = predict(start, velocity, radius);
        castAt = now;
        lastRadius = radius;
        lastStart.copyFrom(start);
        lastVelocity.copyFrom(velocity);
      }
      reticle.setEnabled(found);
      reticle.scaling.setAll(reduced.matches ? 1 : 1 + Math.sin(now * .008) * .1);
      for (let i = 0; i < DOTS; i++) {
        const t = Math.min(.13, landingTime * .22) + Math.max(0, landingTime - .18) * i / DOTS;
        at(start, velocity, t, endpoint);
        const o = i * 16;
        dotMatrices[o + 12] = endpoint.x;
        dotMatrices[o + 13] = endpoint.y;
        dotMatrices[o + 14] = endpoint.z;
      }
      dotMesh.thinInstanceBufferUpdated('matrix');
      for (const { band, socket } of bands) {
        socket.computeWorldMatrix(true);
        const fork = socket.getAbsolutePosition();
        endpoint.copyFrom(seat).y += 0.12;
        endpoint.subtractToRef(fork, direction);
        band.scaling.set(1 - pull * 0.25, direction.length(), 1 - pull * 0.25);
        direction.normalize();
        Quaternion.FromUnitVectorsToRef(up, direction, band.rotationQuaternion!);
        Vector3.CenterToRef(fork, endpoint, band.position);
      }
    },
  };
}
