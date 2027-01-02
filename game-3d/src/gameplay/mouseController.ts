import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { instantiateAnimatedModel } from '../assets/animatedModel';
import { AIM_PANIC_RADIUS, type Speak } from '../presentation/comicEmotes';
import { touchesPond, WATER_HEIGHT } from '../presentation/valleyAtmosphere';
import type { ImpactSystem } from './impacts';
import type { MouseId } from './types';
import type { WorldFeedback } from './worldBuilder';

const MICE = {
  scoutMouse: { radius: 0.32, halfHeight: 0.54, mass: 1.7, hp: 1, threshold: 2.6, score: 150 },
  guardMouse: { radius: 0.38, halfHeight: 0.60, mass: 2.6, hp: 2, threshold: 3.7, score: 275 },
  kingMouse: { radius: 0.46, halfHeight: 0.75, mass: 5.2, hp: 4, threshold: 5.2, score: 900 },
} as const;
// A clean, powerful direct hit counts double: well-made shots clear Glass and the Rat King in 4 shots.
const SOLID_HIT = 2.1;

export function createMouseController(scene: Scene, asset: AssetContainer, type: MouseId, name: string, base: Vector3, home: Vector3,
  yaw: number, order: number, impacts: ImpactSystem, staging: ReturnType<ImpactSystem['stage']>, feedback: WorldFeedback,
  onHeavyImpact: () => void, speak: Speak, splash: (position: Vector3) => void) {
  const stats = MICE[type];
  const king = type === 'kingMouse';
  const boundarySquared = (king ? 16 : 14) ** 2;
  const collider = new TransformNode(`body-${name}`, scene);
  collider.position.copyFrom(base).y += stats.halfHeight + 0.016;
  const halfCylinder = stats.halfHeight - stats.radius;
  const hitbox = new PhysicsAggregate(collider, PhysicsShapeType.CAPSULE, {
    mass: stats.mass, friction: 0.52, restitution: 0.48, radius: stats.radius,
    pointA: new Vector3(0, -halfCylinder, 0), pointB: new Vector3(0, halfCylinder, 0), startAsleep: true,
  }, scene);
  hitbox.body.setAngularDamping(0.74);
  hitbox.body.setLinearDamping(0.30);
  const { anchor, animation, meshes, dispose } = instantiateAnimatedModel(scene, asset, name);
  anchor.position.copyFrom(base);
  const facing = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
  const tilt = Quaternion.Identity();
  anchor.rotationQuaternion = facing.clone();
  animation.play('idle_nervous', true);

  let hp: number = stats.hp;
  let pose: 'idle_nervous' | 'taunt' | 'panic' | 'hit' | 'defeat' | 'king_attack' = 'idle_nervous';
  let time = 0;
  let lockedUntil = 0;
  let tauntAt = 2.8 + order * 0.69;
  let attackAt = 0;
  let waveAt = Infinity;
  let removed = false;
  let aimCryAt = 0;
  const wavePosition = Vector3.Zero();
  const tumble = Vector3.Zero(), rebound = Vector3.Zero();
  let tumbleTime = 0, reboundFloor = 0;
  let wet = false;

  function checkWater() {
    const { x, y, z } = anchor.position;
    const inPond = touchesPond(x, y, z);
    if (inPond && !wet) splash(anchor.position);
    wet = inPond;
  }

  function play(next: typeof pose, duration = 0, aim = false) {
    if (pose === next && !duration) return;
    pose = next;
    lockedUntil = time + duration;
    animation.play(next, next === 'idle_nervous' || next === 'panic');
    const height = king ? 1.85 : 1.15;
    if (next === 'taunt' || next === 'king_attack') {
      speak(anchor, king ? '👑 Bow!' : order % 2 ? '😛' : 'Hehe!', height, 'tease');
    } else if (next === 'panic' && !aim) {
      speak(anchor, order % 2 ? '😱' : '!?', height, 'panic');
    }
  }

  function defeat(outOfBounds = false) {
    if (pose === 'defeat') return;
    hp = 0;
    waveAt = Infinity;
    hitbox.body.getLinearVelocityToRef(rebound);
    hitbox.body.getAngularVelocityToRef(tumble);
    rebound.scaleInPlace(.30);
    rebound.y = Math.min(5.4, Math.max(3.8, rebound.y + 3.5));
    tumble.x = Math.max(-6, Math.min(6, tumble.x)) + (order % 2 ? 4 : -4);
    tumble.z = (order % 2 ? -1 : 1) * 3.4;
    reboundFloor = Math.min(.18, anchor.position.y);
    play('defeat', 1.19);
    speak(anchor, outOfBounds ? 'OUT!' : order % 2 ? '💫' : 'X_X', king ? 1.85 : 1.15, 'dizzy');
    unregister();
    collider.dispose();
    feedback('mouse', anchor.position, stats.score);
  }

  const unregister = impacts.register(hitbox.body, (impulse) => {
    if (!hp || impulse < stats.threshold || pose === 'hit') return;
    if (king) onHeavyImpact();
    hp -= impulse >= stats.threshold * SOLID_HIT ? 2 : 1;
    if (hp <= 0) {
      defeat();
    } else {
      waveAt = Infinity;
      play('hit', 0.59);
    }
  }, staging);

  return {
    anchor,
    meshes,
    update(dt: number, flight: Vector3 | null, contact: Vector3 | null) {
      if (removed) return;
      time += dt;
      if (pose === 'defeat') {
        tumbleTime += dt;
        rebound.y -= 15 * dt;
        anchor.position.addInPlaceFromFloats(rebound.x * dt, rebound.y * dt, rebound.z * dt);
        const floor = touchesPond(anchor.position.x, anchor.position.y, anchor.position.z) ? WATER_HEIGHT : reboundFloor;
        checkWater();
        if (anchor.position.y < floor) {
          anchor.position.y = floor;
          rebound.y = Math.max(0, -rebound.y * .47);
        }
        const turn = (1 - Math.exp(-2.2 * tumbleTime)) / 2.2;
        Quaternion.RotationYawPitchRollToRef(tumble.y * turn, tumble.x * turn, tumble.z * turn, tilt);
        tilt.multiplyToRef(facing, anchor.rotationQuaternion!);
        if (time >= lockedUntil) {
          removed = true;
          dispose();
        }
        return;
      }
      anchor.position.copyFrom(collider.position).y -= stats.halfHeight;
      checkWater();
      if (collider.rotationQuaternion) collider.rotationQuaternion.multiplyToRef(facing, anchor.rotationQuaternion!);
      else anchor.rotationQuaternion!.copyFrom(facing);
      const dx = anchor.position.x - home.x, dz = anchor.position.z - home.z;
      if (dx * dx + dz * dz > boundarySquared || anchor.position.y < -2) {
        defeat(true);
        return;
      }
      if (contact && Vector3.DistanceSquared(contact, anchor.position) <= AIM_PANIC_RADIUS ** 2) {
        play('panic', 0, true);
        if (time >= aimCryAt) {
          speak(anchor, order % 2 ? '😱' : '!?', king ? 1.85 : 1.15, 'aim-panic');
          aimCryAt = time + .82;
        }
        return;
      }
      aimCryAt = 0;
      const near = flight !== null && Vector3.DistanceSquared(flight, anchor.position) < (king ? 180 : 61);
      if (time >= waveAt) {
        waveAt = Infinity;
        wavePosition.copyFrom(anchor.position).y += 0.55;
        feedback('wave', wavePosition);
        impacts.burst(wavePosition, 4.7, 9.6, hitbox.body, false);
      }
      if (time < lockedUntil) return;
      if (king && near && time >= attackAt) {
        play('king_attack', 1.5);
        attackAt = time + 4.8;
        waveAt = time + 0.68;
      } else if (near) {
        play('panic');
      } else if (time >= tauntAt) {
        play('taunt', 1.07);
        tauntAt = time + 6 + (order % 4) * 0.64;
      } else {
        play('idle_nervous');
      }
    },
  };
}
