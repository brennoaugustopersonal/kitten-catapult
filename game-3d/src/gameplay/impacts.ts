import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { PhysicsActivationControl, PhysicsEventType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import type { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import type { Scene } from '@babylonjs/core/scene.js';

type Target = { body: PhysicsBody; onHit?: (impulse: number) => void; group?: StagingGroup };
type StagingGroup = { awake: boolean; bodies: Set<PhysicsBody> };
type Hit = { force: number; from?: Vector3 };

export function createImpactSystem(scene: Scene) {
  const plugin = scene.getPhysicsEngine()!.getPhysicsPlugin() as HavokPlugin;
  const targets = new Map<PhysicsBody, Target>();
  let pending = new Map<PhysicsBody, Hit>();
  const queue = (body: PhysicsBody, force: number, from?: Vector3) => {
    if (!targets.get(body)?.onHit) return;
    if (force > (pending.get(body)?.force ?? 0)) pending.set(body, { force, from });
  };
  const wake = (group: StagingGroup) => {
    if (group.awake) return;
    group.awake = true;
    const nudge = new Vector3(0, -0.035, 0);
    for (const body of group.bodies) {
      plugin.setActivationControl(body, PhysicsActivationControl.SIMULATION_CONTROLLED);
      body.applyImpulse(nudge, body.transformNode.getAbsolutePosition());
    }
  };
  function collide(body: Target, source: Target, force: number) {
    if (source.group && !source.group.awake) return;
    if (body.group && !body.group.awake) {
      if (force < 0.8) return;
      queue(body.body, force, source.body.transformNode.getAbsolutePosition().clone());
    } else {
      queue(body.body, force);
    }
  }
  const collisions = plugin.onCollisionObservable.add((event) => {
    if (event.type !== PhysicsEventType.COLLISION_STARTED || event.impulse < 0.4) return;
    const a = targets.get(event.collider), b = targets.get(event.collidedAgainst);
    if (!a || !b) return;
    collide(a, b, event.impulse);
    collide(b, a, event.impulse);
  });
  scene.onAfterPhysicsObservable.add(() => {
    if (!pending.size) return;
    const events = pending;
    pending = new Map();
    for (const [body, { force, from }] of events) {
      const target = targets.get(body);
      if (!target) continue;
      if (target.group && !target.group.awake) wake(target.group);
      if (from) {
        const position = body.transformNode.getAbsolutePosition();
        const direction = position.subtract(from).normalize();
        direction.y += .15;
        body.applyImpulse(direction.normalize().scaleInPlace(force * .76), position);
      }
      target.onHit?.(force);
    }
  });
  scene.onDisposeObservable.addOnce(() => {
    collisions.remove();
    targets.clear();
    pending.clear();
  });
  return {
    stage(): StagingGroup {
      return { awake: false, bodies: new Set() };
    },
    register(body: PhysicsBody, onHit?: Target['onHit'], group?: StagingGroup) {
      targets.set(body, { body, onHit, group });
      if (group) {
        group.bodies.add(body);
        if (!group.awake) plugin.setActivationControl(body, PhysicsActivationControl.ALWAYS_INACTIVE);
      }
      body.setCollisionCallbackEnabled(true);
      return () => {
        group?.bodies.delete(body);
        return targets.delete(body);
      };
    },
    burst(center: Vector3, radius: number, strength: number, source?: PhysicsBody, damage = true) {
      for (const { body, onHit, group } of targets.values()) {
        if (body === source || (!damage && onHit)) continue;
        const position = body.transformNode.getAbsolutePosition();
        const offset = position.subtract(center);
        const distance = offset.length();
        if (distance > radius) continue;
        const force = strength * (1 - distance / radius) ** .8;
        if (group && !group.awake) wake(group);
        const direction = distance > 0.01 ? offset.scale(1 / distance) : Vector3.Up();
        direction.y += 0.48;
        body.applyImpulse(direction.normalize().scale(force), position);
        if (damage) queue(body, force);
      }
    },
  };
}

export type ImpactSystem = ReturnType<typeof createImpactSystem>;
