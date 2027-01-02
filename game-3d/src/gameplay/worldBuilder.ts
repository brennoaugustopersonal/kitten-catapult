import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { instantiateAnimatedModel } from '../assets/animatedModel';
import { outlineAtDistance, outlineInteractive } from '../presentation/cartoonStyle';
import type { Speak } from '../presentation/comicEmotes';
import type { createAssetManager } from '../assets/assetManager';
import type { ImpactSystem } from './impacts';
import { createMouseController } from './mouseController';
import { OUTPOSTS, OUTPOST_CRAFT } from './outposts';
import type { MouseId } from './types';

const SURFACES = {
  wood: { color: '#BA7C48', mass: 2.0, friction: 0.48, restitution: 0.30, hp: 7, threshold: 2.8, score: 25 },
  stone: { color: '#82908F', mass: 5.0, friction: 0.87, restitution: 0.13, hp: 24, threshold: 7.5, score: 45 },
  glass: { color: '#7CCBD5', mass: 1.4, friction: 0.28, restitution: 0.13, hp: 0, threshold: 0.8, score: 35 },
  ice: { color: '#97B9EB', mass: 2.4, friction: 0.012, restitution: 0.22, hp: 5, threshold: 2.1, score: 35 },
  barrel: { color: '#CF584D', mass: 2.6, friction: 0.56, restitution: 0.22, hp: 4, threshold: 2.4, score: 80 },
} as const;
export const BARREL_RADIUS = 9;
export type Surface = keyof typeof SURFACES;
export type WorldFeedback = (kind: Surface | 'yarn' | 'mouse' | 'wave', position: Vector3, score?: number) => void;
type Mouse = [type: MouseId, x: number, z: number, floor?: number];
const MICE: Record<typeof OUTPOSTS[number]['id'], Mouse[]> = {
  wood: [['scoutMouse', -2.25, .65], ['scoutMouse', 2.25, .65]],
  glass: [['scoutMouse', -2.85, 1.10], ['scoutMouse', 2.86, 1.10], ['guardMouse', 0, 1.57]],
  ice: [['guardMouse', -1.75, 1.50], ['guardMouse', 1.75, 1.50]],
  king: [['guardMouse', -2.10, 1.50], ['guardMouse', 2.10, 1.50], ['kingMouse', 0, .23, 2.57]],
};

const FLOOR = 0.18;
// fraction along camp→outpost, height, lateral offset perpendicular to the firing line.
// Kept off the exact sightline so balls never block the aim, and past the camera ring.
const YARN_ARC = [[0.46, 6.35, -2.05], [0.66, 6.9, 2.2], [0.86, 5.7, -1.75]] as const;
const YARN_SCALE = 0.46;
const YARN_CAMERA_HIDE = 3.2 ** 2;

function paint(scene: Scene, name: string, color: string) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.specularColor.set(0.12, 0.11, 0.11);
  return m;
}

function addPennant(scene: Scene, parent: Mesh, depth: number, height: number, color: string, royal: boolean) {
  const flag = new Mesh(`${parent.name}-pennant`, scene);
  flag.parent = parent;
  flag.position.set(royal ? 0 : .36, royal ? height * .48 : .55, depth * .5 + .07);
  const points = new Float32Array([
    -.45, 0, 0, 0, 0, 0, .45, 0, 0,
    -.45, -.47, 0, 0, -.47, 0, .45, -.47, 0,
    -.45, -.94, 0, 0, -1.22, 0, .45, -.94, 0,
  ]);
  const cloth = new VertexData();
  cloth.positions = points;
  cloth.indices = [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5, 3, 6, 4, 4, 6, 7, 4, 7, 5, 5, 7, 8];
  const clothColor = Color3.FromHexString(color);
  const trim = Color3.FromHexString(royal ? '#FFCA58' : '#FFF2CC');
  cloth.colors = [];
  for (let i = 0; i < 9; i++) {
    const tone = i === 0 || i === 2 || i === 6 || i === 7 || i === 8 ? trim : clothColor;
    cloth.colors.push(tone.r, tone.g, tone.b, 1);
  }
  cloth.applyToMesh(flag, true);
  const fabric = paint(scene, `cloth-${color}`, color);
  fabric.backFaceCulling = false;
  fabric.disableLighting = true;
  fabric.emissiveColor.setAll(.91);
  fabric.freeze();
  flag.material = fabric;
  if (!royal) {
    flag.scaling.set(.79, .63, 1);
    const pin = CreateCylinder(`${parent.name}-flagpin`, { height: .78, diameter: .075, tessellation: 8 }, scene);
    pin.parent = flag;
    pin.position.set(-.43, -.20, 0);
    pin.material = parent.material;
  }
  return (time: number, camera?: Vector3, nearSquared = Infinity) => {
    if (flag.isDisposed()) return;
    if (camera) {
      flag.computeWorldMatrix(true);
      if (Vector3.DistanceSquared(flag.getAbsolutePosition(), camera) > nearSquared) return;
    }
    for (let i = 0; i < points.length; i += 3) {
      points[i + 2] = Math.sin(time * 3.8 + points[i] * 3 + points[i + 1] * 2 + depth) * points[i + 1] * .16;
    }
    flag.updateVerticesData(VertexBuffer.PositionKind, points);
  };
}

export async function buildOutposts(scene: Scene, assets: ReturnType<typeof createAssetManager>, impacts: ImpactSystem,
  feedback: WorldFeedback, onMouseDefeat: (index: number) => void, onHeavyImpact: () => void, speak: Speak,
  splash: (position: Vector3) => void) {
  const [scoutMouse, guardMouse, kingMouse, yarnAsset] = await Promise.all([
    assets.load('mouse_scout.glb'), assets.load('mouse_guard.glb'), assets.load('mouse_king.glb'), assets.load('chroma_yarn.glb'),
  ]);
  const mouseAssets = { scoutMouse, guardMouse, kingMouse };
  const materials = new Map<Surface, StandardMaterial>();
  for (const kind of Object.keys(SURFACES) as Surface[]) {
    const m = paint(scene, kind, SURFACES[kind].color);
    if (kind === 'glass') {
      m.alpha = 0.45;
      m.specularColor.set(0.63, 0.79, 0.80);
      m.emissiveColor.set(.01, .10, .12);
    } else if (kind === 'ice') {
      m.alpha = 0.88;
      m.specularColor.set(0.40, 0.55, 0.74);
    }
    m.freeze();
    materials.set(kind, m);
  }
  const hazard = paint(scene, 'barrel hazard yellow', '#F9CD72');
  hazard.freeze();
  const barrelRim = paint(scene, 'barrel dark rim', '#813E46');
  barrelRim.freeze();
  const mice: ReturnType<typeof createMouseController>[] = [];
  const outlineLods: ((camera: Vector3) => void)[] = [];
  const yarn: { model: ReturnType<typeof instantiateAnimatedModel>; collected: boolean }[] = [];
  const remaining = OUTPOSTS.map((outpost) => MICE[outpost.id].length);
  const pennants: ((time: number, camera?: Vector3, nearSquared?: number) => void)[] = [];
  const flashes = new Set<() => boolean>();
  const flash = paint(scene, 'block impact flash', '#FFFFFF');
  flash.emissiveColor.set(1, 1, 1);
  flash.freeze();
  const enamelMaterials = new Map<string, StandardMaterial>();
  let windTime = 0;
  const groups = OUTPOSTS.map((outpost, index) => {
    const yaw = Math.atan2(-outpost.center.x, -outpost.center.z);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const place = (x: number, y: number, z: number) =>
      new Vector3(outpost.center.x + x * cos + z * sin, y, outpost.center.z - x * sin + z * cos);
    const meshes: AbstractMesh[] = [];
    const staging = impacts.stage();
    const pad = CreateBox(`outpost-${outpost.id}`, { width: outpost.id === 'king' ? 8.6 : 7.8, height: FLOOR, depth: 5.0 }, scene);
    pad.position.copyFrom(place(0, FLOOR / 2, -0.13));
    pad.rotation.y = yaw;
    pad.material = paint(scene, `mat-${outpost.id}`, outpost.color);
    pad.material.freeze();
    pad.receiveShadows = true;
    new PhysicsAggregate(pad, PhysicsShapeType.BOX, {
      mass: 0, friction: outpost.id === 'ice' ? 0.035 : 0.72, restitution: .24,
    }, scene);
    pad.freezeWorldMatrix();

    for (const [i, [kind, x, z, bottom, width, height, depth, tilt = 0, enamel, pennant]] of OUTPOST_CRAFT[outpost.id].entries()) {
      const barrel = kind === 'barrel';
      const name = `${outpost.id}-${kind}-${i}`;
      const mesh = barrel
        ? CreateCylinder(name, { diameter: width, height, tessellation: 12 }, scene)
        : CreateBox(name, { width, height, depth }, scene);
      mesh.position.copyFrom(place(x, FLOOR + bottom + height / 2 + 0.007, z));
      mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, tilt);
      mesh.material = materials.get(kind)!;
      if (enamel) {
        const key = `${kind}-${enamel}`;
        if (!enamelMaterials.has(key)) {
          const finish = paint(scene, key, enamel);
          finish.specularColor.copyFrom(materials.get(kind)!.specularColor);
          finish.freeze();
          enamelMaterials.set(key, finish);
        }
        mesh.material = enamelMaterials.get(key)!;
      }
      meshes.push(mesh);
      if (barrel) outlineInteractive([mesh], .010);
      mesh.receiveShadows = kind !== 'glass';
      if (pennant) pennants.push(addPennant(scene, mesh, depth, height, pennant, outpost.id === 'king'));
      if (barrel) {
        for (const [offset, bandHeight, mat] of [[0, 0.22, hazard], [-0.49, 0.09, barrelRim], [0.49, 0.09, barrelRim]] as const) {
          const band = CreateCylinder(`${name}-band`, { diameter: width + 0.035, height: bandHeight, tessellation: 12 }, scene);
          band.parent = mesh;
          band.position.y = offset;
          band.material = mat;
        }
      }
      const surface = SURFACES[kind];
      const rigid = new PhysicsAggregate(mesh, barrel ? PhysicsShapeType.CYLINDER : PhysicsShapeType.BOX, {
        mass: surface.mass * Math.max(0.7, width * depth * height / 1.97),
        friction: surface.friction, restitution: surface.restitution, startAsleep: true,
      }, scene);
      rigid.body.setLinearDamping(kind === 'ice' ? .045 : .12);
      const finish = mesh.material;
      let hp: number = surface.hp;
      let flashUntil = 0;
      const finishFlash = () => {
        if (windTime < flashUntil) return false;
        if (hp <= 0) {
          const position = mesh.position.clone();
          mesh.dispose();
          feedback(kind, position, surface.score);
        } else {
          mesh.material = finish;
        }
        return true;
      };
      const unregister = impacts.register(rigid.body, (impulse) => {
        if (impulse < surface.threshold) return;
        mesh.material = flash;
        flashUntil = windTime + .035;
        flashes.add(finishFlash);
        hp -= impulse - surface.threshold * 0.65;
        if (hp > 0) return;
        unregister();
        if (barrel) {
          impacts.burst(mesh.position, BARREL_RADIUS, 42, rigid.body);
          onHeavyImpact();
        }
      }, staging);
    }

    const mouseFeedback: WorldFeedback = (kind, position, score) => {
      feedback(kind, position, score);
      if (kind === 'mouse') {
        remaining[index]--;
        onMouseDefeat(index);
      }
    };
    for (const [i, [type, x, z, floor]] of MICE[outpost.id].entries()) {
      const mouse = createMouseController(scene, mouseAssets[type], type, `${outpost.id}-${type}-${i}`,
        place(x, FLOOR + (floor ?? 0), z), outpost.center, yaw, mice.length, impacts, staging, mouseFeedback, onHeavyImpact, speak, splash);
      mice.push(mouse);
      outlineLods.push(outlineAtDistance(mouse.anchor, mouse.meshes, type === 'kingMouse' ? .018 : .012, 34));
      meshes.push(...mouse.meshes);
    }

    const firing = outpost.center.clone().normalize();
    const sideways = new Vector3(firing.z, 0, -firing.x);
    for (const [index, [fraction, y, lateral]] of YARN_ARC.entries()) {
      const model = instantiateAnimatedModel(scene, yarnAsset, `${outpost.id}-chroma-${index}`);
      outlineLods.push(outlineAtDistance(model.anchor, model.meshes, .010, 31));
      model.anchor.position.copyFrom(outpost.center).scaleInPlace(fraction)
        .addInPlace(sideways.scale(lateral)).y = y;
      model.anchor.scaling.setAll(YARN_SCALE);
      model.anchor.rotation.y = index * 0.73;
      model.animation.play('idle', true);
      yarn.push({ model, collected: false });
    }
    return meshes;
  });
  return {
    groups,
    remaining,
    update(dt: number, flight: Vector3 | null, cameraPosition: Vector3, contact: Vector3 | null) {
      windTime += dt;
      for (const done of flashes) if (done()) flashes.delete(done);
      // Flag cloth only animates where the camera can appreciate it.
      const flutterNear = 42 ** 2;
      for (const flutter of pennants) flutter(windTime, cameraPosition, flutterNear);
      for (const mouse of mice) mouse.update(dt, flight, contact);
      for (const updateOutline of outlineLods) updateOutline(cameraPosition);
      for (const collectible of yarn) {
        if (collectible.collected) continue;
        const pos = collectible.model.anchor.position;
        collectible.model.anchor.scaling.setAll(YARN_SCALE * (1 + .065 * Math.sin(windTime * 3.7 + pos.x + pos.z)));
        // Never let a ball turn into a pink wall: hide it while the camera is inside/near it.
        collectible.model.anchor.setEnabled(Vector3.DistanceSquared(pos, cameraPosition) > YARN_CAMERA_HIDE);
        if (!flight || Vector3.DistanceSquared(flight, pos) > 1.45) continue;
        collectible.collected = true;
        feedback('yarn', pos, 70);
        collectible.model.dispose();
      }
    },
  };
}
