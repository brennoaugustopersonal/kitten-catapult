import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import type { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { instantiateAnimatedModel } from '../assets/animatedModel';
import type { createAssetManager } from '../assets/assetManager';
import { outlineInteractive } from '../presentation/cartoonStyle';
import type { createHaptics } from '../presentation/haptics';
import type { Speak } from '../presentation/comicEmotes';
import type { buildOpenWorld } from '../presentation/openWorld';
import type { createPovCamera } from '../presentation/povCamera';
import { createSlingshotAim } from '../presentation/slingshotAim';
import { touchesPond } from '../presentation/valleyAtmosphere';
import type { TactileEffect } from '../presentation/vfx';
import type { ImpactSystem } from './impacts';
import type { Outpost } from './outposts';
import type { KittenId } from './types';

export const KITTENS = [
  { id: 'ginger', name: 'Ginger' }, { id: 'snowy', name: 'Snowy' }, { id: 'shadow', name: 'Shadow' },
] as const satisfies readonly { id: KittenId; name: string }[];

type Phase = 'ready' | 'aim' | 'flying';
type LauncherEvents = {
  phase(phase: Phase): void;
  power(id: KittenId, body: PhysicsBody, position: Vector3, direction: Vector3): boolean;
  sound(kind: 'stretch' | 'snap' | 'launch'): void;
  impact(impulse: number): void;
  tactile(kind: TactileEffect, position: Vector3): void;
  haptic: ReturnType<typeof createHaptics>;
  offerReplay(): void;
  speak: Speak;
};

export async function createCampLauncher(scene: Scene, assets: ReturnType<typeof createAssetManager>,
  camp: Awaited<ReturnType<typeof buildOpenWorld>>, view: ReturnType<typeof createPovCamera>, impacts: ImpactSystem,
  shadows: (meshes: AbstractMesh[], enabled: boolean) => void, events: LauncherEvents) {
  // Only the starter kitten blocks boot; the rest stream in afterwards (see preload()).
  const kittens = new Map(KITTENS.map(({ id }) => [id, id === KITTENS[0].id ? assets.load(`kitten_${id}.glb`) : undefined] as const));
  await kittens.get(KITTENS[0].id)!;
  const kittenAsset = (id: KittenId) => {
    let pending = kittens.get(id);
    if (!pending) {
      pending = assets.load(`kitten_${id}.glb`);
      kittens.set(id, pending);
    }
    return pending;
  };
  const pouch = camp.anchor.getChildTransformNodes(false).find(({ name }) => name === 'socket_pouch');
  if (!pouch) throw new Error('Slingshot is missing socket_pouch');
  const aim = createSlingshotAim(scene, camp);
  let selected: KittenId = KITTENS[0].id;
  let kitten = instantiateAnimatedModel(scene, await kittens.get(selected)!, `camp-${selected}`);
  let selectTicket = 0;
  let pendingSelect: KittenId | undefined;
  let phase: Phase = 'ready';
  let time = 0, yaw = 0, baseYaw = 0, focusYaw = 0, distance = 32, pull = 0.5;
  let impactAt = Infinity, powerUntil = 0, recoil = false, celebrate = false, celebrateUntil = 0;
  let glanceAt = -Infinity;
  let greetingAt = -Infinity, sparkAt = 0, tensionTicked = false;
  let skipImpact = false, replayOffered = false, inWater = false, dustAt = -Infinity;
  let squashAt = -Infinity, squashStrength = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let flight: { node: TransformNode; rigid: PhysicsAggregate; unregister: () => boolean; used: boolean } | null = null;
  const seat = Vector3.Zero(), origin = Vector3.Zero(), velocity = Vector3.Zero(), forward = new Vector3(0, 0, 1);
  const shotRadius = () => selected === 'shadow' ? 0.48 : 0.41;

  function rest() {
    kitten.anchor.parent = pouch!;
    kitten.anchor.position.setAll(0);
    kitten.anchor.rotation.setAll(0);
    kitten.anchor.scaling.setAll(1);
    kitten.animation.play('idle', true);
    glanceAt = -Infinity;
    greetingAt = -Infinity;
  }
  function turnAndCelebrate() {
    glanceAt = time;
    celebrateUntil = time + 1.6;
    kitten.animation.play('celebrate');
    events.speak(kitten.anchor, 'YAY!', 1.15, 'kitten');
  }
  rest();
  outlineInteractive(kitten.meshes, .015);
  shadows(kitten.meshes, true);

  function aimShot() {
    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    camp.anchor.rotation.y = yaw;
    kitten.anchor.position.z = -(0.18 + 0.92 * pull);
    kitten.anchor.computeWorldMatrix(true);
    seat.copyFrom(kitten.anchor.getAbsolutePosition());
    origin.copyFrom(seat).y += shotRadius();
    const horizon = 1.45 + 0.38 * pull;
    const speed = (distance * (0.83 + 0.34 * pull) - (origin.x * forward.x + origin.z * forward.z)) / horizon;
    velocity.set(forward.x * speed, (1.33 - origin.y) / horizon + 4.905 * horizon, forward.z * speed);
  }

  function begin() {
    if (phase !== 'ready') return;
    phase = 'aim';
    kitten.anchor.rotation.y = 0;
    kitten.anchor.position.y = 0;
    kitten.anchor.rotation.z = 0;
    baseYaw = yaw;
    pull = 0.5;
    sparkAt = 0;
    tensionTicked = false;
    camp.animation.play('pull');
    kitten.animation.play('stretch_pull');
    view.setState('aim_pov');
    events.phase(phase);
    events.sound('stretch');
  }

  function setPull(value: number) {
    pull = Math.max(.16, Math.min(1, value));
    if (pull >= .8 && !tensionTicked) {
      tensionTicked = true;
      events.haptic('tick');
    } else if (pull < .77) {
      tensionTicked = false;
    }
  }

  function release() {
    if (phase !== 'aim') return;
    aimShot();
    aim.update(false, origin, velocity, seat, pull, shotRadius());
    const node = new TransformNode('airborne-kitten', scene);
    node.position.copyFrom(origin);
    kitten.anchor.parent = null;
    kitten.anchor.position.copyFrom(seat);
    kitten.anchor.rotation.set(0, yaw, 0);
    const rigid = new PhysicsAggregate(node, PhysicsShapeType.SPHERE, {
      radius: shotRadius(), mass: selected === 'shadow' ? 4.6 : 3.65, friction: 0.30, restitution: 0.52,
    }, scene);
    rigid.body.setLinearVelocity(velocity);
    const unregister = impacts.register(rigid.body);
    flight = { node, rigid, unregister, used: false };
    rigid.body.getCollisionObservable().add((event) => {
      if (flight?.node !== node) return;
      const point = event.point;
      if (point && event.impulse >= 1.4 && time >= dustAt && !touchesPond(point.x, point.y, point.z) &&
        event.collidedAgainst.getMotionType() === PhysicsMotionType.STATIC) {
        events.tactile('dust', point);
        dustAt = time + .22;
      }
      if (event.impulse > 2 && time - squashAt > .12) {
        squashAt = time;
        squashStrength = Math.min(.34, .16 + event.impulse * .012);
      }
      if (impactAt !== Infinity) return;
      impactAt = time;
      view.showcase(node.position, yaw, event.impulse);
      events.impact(event.impulse);
      if (time >= powerUntil) kitten.animation.play('hit');
    });
    camp.animation.play('release');
    kitten.animation.play('launch');
    phase = 'flying';
    time = 0;
    squashAt = -Infinity;
    impactAt = Infinity;
    skipImpact = false;
    replayOffered = false;
    inWater = false;
    dustAt = -Infinity;
    powerUntil = 0;
    recoil = false;
    view.setState('flight_pov');
    events.phase(phase);
    events.sound('snap');
    events.haptic('snap');
    events.sound('launch');
    events.speak(kitten.anchor, 'MEOW!', 1.0, 'kitten');
  }

  function swapKitten(id: KittenId, asset: Awaited<ReturnType<typeof kittenAsset>>) {
    shadows(kitten.meshes, false);
    kitten.dispose();
    selected = id;
    kitten = instantiateAnimatedModel(scene, asset, `camp-${id}`);
    rest();
    glanceAt = time;
    greetingAt = time;
    kitten.anchor.computeWorldMatrix(true);
    seat.copyFrom(kitten.anchor.getAbsolutePosition()).y += .65;
    events.tactile('greeting', seat);
    events.haptic('tick');
    events.speak(kitten.anchor, id === 'ginger' ? 'Hi!' : id === 'snowy' ? 'Mrrp!' : 'Prrr!', 1.04, 'kitten');
    outlineInteractive(kitten.meshes, .015);
    shadows(kitten.meshes, true);
  }
  async function select(id: KittenId) {
    if (phase !== 'ready' || id === selected) return;
    const ticket = ++selectTicket;
    const asset = await kittenAsset(id);
    if (ticket !== selectTicket) return;
    // Loading can outlive the ready phase: hold the choice and apply it after the
    // shot lands instead of dropping it (the HUD chip already shows it as selected).
    if (phase !== 'ready') { pendingSelect = id; return; }
    swapKitten(id, asset);
  }
  function applyPendingSelect() {
    if (!pendingSelect) return;
    const id = pendingSelect;
    pendingSelect = undefined;
    void select(id);
  }
  function finishFlight() {
    if (!flight) return;
    flight.unregister();
    flight.node.dispose();
    flight = null;
    phase = 'ready';
    camp.animation.play('idle', true);
    rest();
    if (celebrate) {
      turnAndCelebrate();
      celebrate = false;
    }
    view.setState('overview');
    events.phase(phase);
    applyPendingSelect();
  }

  return {
    get phase() { return phase; },
    get yaw() { return yaw; },
    get trajectoryDots() { return phase === 'aim' ? aim.count : 0; },
    get landingReticle() { return aim.hasReticle; },
    get aimContact() { return phase === 'aim' ? aim.contact : null; },
    focus(outpost: Outpost) {
      finishFlight();
      if (phase !== 'ready') return;
      distance = outpost.center.length();
      yaw = Math.atan2(outpost.center.x, outpost.center.z);
      focusYaw = yaw;
      view.focus();
    },
    select,
    preload() {
      for (const { id } of KITTENS) void kittenAsset(id).catch(() => kittens.delete(id));
    },
    begin,
    drag(dx: number, dy: number) {
      if (phase !== 'aim') return;
      yaw = baseYaw - dx * 0.014;
      setPull(.5 + (dy - 80) / 190);
      return pull;
    },
    nudge(turn: number, tension: number) {
      begin();
      if (phase !== 'aim') return;
      yaw += turn;
      setPull(pull + tension);
    },
    release,
    cancel() {
      if (phase !== 'aim') return;
      phase = 'ready';
      camp.animation.play('idle', true);
      rest();
      view.setState('overview');
      events.phase(phase);
      applyPendingSelect();
    },
    action() {
      // Never fire blind: the first press only readies the shot; a second one releases it.
      if (phase === 'ready') { begin(); return; }
      if (phase === 'aim') { release(); return; }
      if (!flight) return;
      if (impactAt !== Infinity) {
        if (time - impactAt >= .8) skipImpact = true;
        return;
      }
      if (flight.used) return;
      const { node, rigid } = flight;
      if (events.power(selected, rigid.body, node.position, forward)) {
        impactAt = time;
        view.showcase(node.position, yaw, 19);
      }
      flight.used = true;
      powerUntil = time + 0.9;
      kitten.animation.play('power_burst');
      events.speak(kitten.anchor, selected === 'snowy' ? 'ZOOOM!' : selected === 'shadow' ? 'KABOOM!' : 'MEOW!', 1.05, 'kitten');
    },
    celebrate() {
      if (phase === 'ready') {
        turnAndCelebrate();
      } else {
        celebrate = true;
      }
    },
    update(dt: number) {
      time += dt;
      if (phase === 'aim') {
        aimShot();
        aim.update(true, origin, velocity, seat, pull, shotRadius());
        if (pull > .75 && time >= sparkAt) {
          events.tactile('tension', seat);
          sparkAt = time + .24;
        }
        kitten.anchor.rotation.z = !reducedMotion.matches && pull > .75 ? Math.sin(time * 64) * (pull - .75) * .14 : 0;
      } else {
        aim.update(false, origin, velocity, seat, pull, shotRadius());
      }
      if (flight) {
        const current = flight;
        const pos = current.node.position;
        const wet = touchesPond(pos.x, pos.y - shotRadius(), pos.z);
        if (wet && !inWater) events.tactile('splash', pos);
        inWater = wet;
        if (!replayOffered && time - impactAt >= .8) {
          replayOffered = true;
          events.offerReplay();
        }
        if (skipImpact || time > 4.4 || time - impactAt >= 1.9 || current.node.position.y < -4) {
          finishFlight();
        } else {
          if (time >= 0.50 && !recoil) {
            recoil = true;
            camp.animation.play('recoil');
          }
          if (time >= 1.17) camp.animation.play('idle', true);
          current.rigid.body.getLinearVelocityToRef(velocity);
          kitten.anchor.position.copyFrom(current.node.position).y -= shotRadius();
          if (impactAt === Infinity) {
            kitten.anchor.rotation.x = -Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z));
            if (time >= 0.5 && time >= powerUntil) kitten.animation.play('fly', true);
          }
          seat.copyFrom(current.node.position);
        }
      } else if (phase === 'ready') {
        camp.anchor.rotation.y = yaw;
        const glance = Math.min(1, (time - glanceAt) / 1.25);
        kitten.anchor.rotation.y = reducedMotion.matches ? 0 : Math.sin(glance * Math.PI) ** 2 * 2.72;
        const greeting = Math.min(1, (time - greetingAt) / .45);
        kitten.anchor.position.y = reducedMotion.matches ? 0 : .38 * Math.sin(greeting * Math.PI) ** 2;
        if (celebrateUntil && time > celebrateUntil) {
          celebrateUntil = 0;
          kitten.animation.play('idle', true);
        }
      }
      if (reducedMotion.matches) {
        kitten.anchor.scaling.setAll(1);
      } else if (phase === 'aim') {
        const k = 1 - Math.exp(-18 * dt);
        const target = kitten.anchor.scaling;
        target.x += (1 + pull * .13 - target.x) * k;
        target.y += (1 - pull * .28 - target.y) * k;
        target.z += (1 + pull * .30 - target.z) * k;
      } else if (flight) {
        const stretch = time < .32 ? .48 * Math.sin(Math.PI * Math.min(1, time / .32) ** .49) : 0;
        const age = (time - squashAt) / .18;
        const squash = age < 1 ? squashStrength * (1 - age) ** 2 * Math.cos(age * 10) : 0;
        kitten.anchor.scaling.set(1 - stretch * .40 + squash * .55,
          1 - stretch * .45 - squash, 1 + stretch + squash * .55);
      }
      view.update(dt, yaw, seat, velocity, pull, distance, focusYaw);
      return flight?.node.position ?? null;
    },
  };
}
