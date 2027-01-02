import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import { Scene } from '@babylonjs/core/scene.js';
import { instantiateAnimatedModel } from '../assets/animatedModel';
import type { createAssetManager } from '../assets/assetManager';
import { OUTPOSTS } from '../gameplay/outposts';
import { createCloudShadows, createPond, createSky, pondRadius } from './valleyAtmosphere';

export const CAMP_HEIGHT = 1.45;
const SIZE = 160;
const PALETTE = {
  grass: '#72B850', highGrass: '#CBE66C', path: '#F0BC76', sky: '#DBEEF3',
  cloud: '#FFF8EC', mountains: '#A2BAEF', nearerMountains: '#90C9B5',
};

function smooth(start: number, end: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x: number, z: number) {
  const radius = Math.hypot(x, z);
  const camp = CAMP_HEIGHT * (1 - smooth(4, 9, radius));
  const hills = smooth(47, 76, radius) * (2.8 + 2 * Math.sin(x * 0.115 + z * 0.05) + 1.3 * Math.cos(z * 0.17));
  const roll = smooth(39, 51, radius) * (1 + 0.7 * Math.cos(x * 0.18 - z * 0.13));
  return camp + hills + roll - 0.52 * (1 - smooth(0.68, 1, pondRadius(x, z)));
}

function material(scene: Scene, name: string, color: string, unlit = false) {
  const mat = new StandardMaterial(name, scene);
  mat.specularColor.set(0, 0, 0);
  mat.diffuseColor = Color3.FromHexString(color);
  if (unlit) {
    mat.disableLighting = true;
    mat.diffuseColor.set(0, 0, 0);
    mat.emissiveColor = Color3.FromHexString(color);
  }
  return mat;
}

function terrain(scene: Scene) {
  const ground = CreateGround('vale-dos-novelos-terrain', { width: SIZE, height: SIZE, subdivisions: 112 }, scene);
  const vertices = ground.getVerticesData(VertexBuffer.PositionKind)!;
  const normals = new Float32Array(vertices.length);
  const colors = new Float32Array(vertices.length / 3 * 4);
  const low = Color3.FromHexString(PALETTE.grass);
  const high = Color3.FromHexString(PALETTE.highGrass);
  const path = Color3.FromHexString(PALETTE.path);
  const shore = Color3.FromHexString('#E4D790');
  const tint = new Color3();
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], z = vertices[i + 2];
    const y = terrainHeight(x, z);
    vertices[i + 1] = y;
    const patch = 0.46 + 0.25 * Math.sin(x * 0.24 + z * .16) * Math.cos(z * 0.31) + 0.12 * Math.sin(z * .94 - x * .81);
    Color3.LerpToRef(low, high, patch + y * 0.022, tint);
    const along = Math.max(Math.abs(x), Math.abs(z));
    const across = Math.min(Math.abs(x), Math.abs(z));
    if (along < 38) {
      const center = 0.6 * Math.sin(along * 0.29);
      const blend = (1 - smooth(1.1, 2.75, Math.abs(across - center))) * smooth(2.7, 4.4, along) * (1 - smooth(32, 37, along));
      Color3.LerpToRef(tint, path, blend, tint);
    }
    const bank = pondRadius(x, z);
    Color3.LerpToRef(tint, shore, (1 - smooth(1.04, 1.20, bank)) * 0.82, tint);
    colors.set([tint.r, tint.g, tint.b, 1], i / 3 * 4);
  }
  VertexData.ComputeNormals(vertices, ground.getIndices()!, normals);
  ground.setVerticesData(VertexBuffer.PositionKind, vertices);
  ground.setVerticesData(VertexBuffer.NormalKind, normals);
  ground.setVerticesData(VertexBuffer.ColorKind, colors);
  ground.refreshBoundingInfo();
  ground.material = material(scene, 'meadow felt', '#FFFFFF');
  ground.receiveShadows = true;
  new PhysicsAggregate(ground, PhysicsShapeType.MESH, { mass: 0, friction: 0.73 }, scene);
  ground.freezeWorldMatrix();
  ground.material.freeze();
  return ground;
}

function fixed(mesh: AbstractMesh) {
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  mesh.material?.freeze();
}

function atmosphere(scene: Scene) {
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 48;
  scene.fogEnd = 146;
  scene.fogColor = Color3.FromHexString(PALETTE.sky);
  createSky(scene);

  const cloudParts = [];
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.39996;
    const x = Math.cos(angle) * (50 + i % 3 * 9), z = Math.sin(angle) * (50 + i % 3 * 9);
    for (let lobe = -2; lobe <= 2; lobe++) {
      const cloud = CreateSphere('cotton-cloud', { segments: 10, diameter: 2 }, scene);
      cloud.position.set(x + lobe * 2.6, 12 + (i % 4) * 3 - Math.abs(lobe) * 0.92, z + lobe * 0.7);
      cloud.scaling.set(4.35 - Math.abs(lobe) * 0.55, 3.1 - Math.abs(lobe) * 0.62, 3.1 + Math.cos(lobe) * 0.8);
      cloudParts.push(cloud);
    }
  }
  const clouds = Mesh.MergeMeshes(cloudParts, true)!;
  clouds.name = 'cotton-clouds';
  const cotton = material(scene, 'warm cotton', PALETTE.cloud);
  cotton.emissiveColor.set(0.10, 0.09, 0.13);
  clouds.material = cotton;
  clouds.applyFog = false;
  clouds.isPickable = false;
  clouds.material.freeze();

  for (const [layer, color] of [PALETTE.mountains, PALETTE.nearerMountains].entries()) {
    const mountains = [];
    for (let i = 0; i < 14; i++) {
      const a = (i + layer * 0.55) * Math.PI / 7;
      const peak = CreateSphere('toy-mountain', { diameter: 2, segments: 8 }, scene);
      const distance = 104 - layer * 14;
      peak.position.set(Math.cos(a) * distance, -6 - layer * 1.5, Math.sin(a) * distance);
      peak.scaling.set(19 + (i % 4) * 3, 15 + (i % 3) * 4 - layer * 4, 22 + (i % 4) * 2);
      mountains.push(peak);
    }
    const range = Mesh.MergeMeshes(mountains, true)!;
    range.name = `soft-mountains-${layer}`;
    range.material = material(scene, `matte mountains ${layer}`, color, true);
    range.applyFog = false;
    fixed(range);
  }
  return (time: number) => { clouds.position.x = Math.sin(time * 0.034) * 19; clouds.position.z = Math.sin(time * 0.023) * 12; };
}

type Placement = { x: number; z: number; yaw: number; scale: number };
const PROP_NAMES = ['prop_tree_round', 'prop_tree_pine', 'prop_fence', 'prop_bush', 'prop_rock', 'prop_flower'] as const;
type Prop = typeof PROP_NAMES[number];

async function scatter(scene: Scene, assets: ReturnType<typeof createAssetManager>) {
  const pack = await assets.load('env_props.glb');
  pack.addAllToScene();
  const layout = new Map<Prop, Placement[]>(PROP_NAMES.map((name) => [name, []]));
  let seed = 29351;
  const wind: { source: Mesh; world: Matrix; inverse: Matrix; matrices: Float32Array; placements: Placement[]; amount: number }[] = [];
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const add = (name: Prop, x: number, z: number, scale: number, yaw = random() * Math.PI * 2) =>
    layout.get(name)!.push({ x, z, scale, yaw });
  for (let i = 0; i < 310; i++) {
    const x = (random() - 0.5) * 151, z = (random() - 0.5) * 151;
    if (Math.hypot(x, z) < 10 || pondRadius(x, z) < 1.15 || OUTPOSTS.some(({ center }) => Math.hypot(x - center.x, z - center.z) < 9)) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) < 41 && Math.min(Math.abs(x), Math.abs(z)) < 4) continue;
    const type = PROP_NAMES.filter((name) => name !== 'prop_fence')[i % 5];
    add(type, x, z, (0.65 + random() * 0.62) * (type.includes('tree') ? 2.15 : 1.25));
  }
  for (const { center } of OUTPOSTS) {
    const dx = center.x / Math.hypot(center.x, center.z), dz = center.z / Math.hypot(center.x, center.z);
    const yaw = Math.atan2(dx, dz);
    for (const side of [-1, 1]) {
      add('prop_tree_round', center.x + dx * 4 + dz * side * 7, center.z + dz * 4 - dx * side * 7, 1.85);
      add('prop_bush', center.x + dz * side * 6.0, center.z - dx * side * 6.0, 1.8);
      add('prop_fence', center.x + dx * 3.3 + dz * side * 5.7, center.z + dz * 3.3 - dx * side * 5.7, 1.6, yaw + Math.PI / 2);
      add('prop_flower', center.x - dx * 2 + dz * side * 5.2, center.z - dz * 2 - dx * side * 5.2, 1.15);
      for (let i = 0; i < 7; i++) {
        const along = 9 + i * 2.6;
        const off = side * (2.7 + 0.56 * random());
        const x = dx * along + dz * off, z = dz * along - dx * off;
        if (pondRadius(x, z) < 1.1) continue;
        add(i % 3 ? 'prop_flower' : 'prop_bush', x, z, 0.77 + random() * 0.55);
      }
    }
  }
  for (const [name, placements] of layout) {
    const root = scene.getNodeByName(name);
    if (!root) throw new Error(`Missing environmental prop: ${name}`);
    const sources = [root, ...root.getChildMeshes()].filter((part): part is Mesh => part instanceof Mesh && part.getTotalVertices() > 0);
    for (const source of sources) {
      const world = source.computeWorldMatrix(true);
      const inverse = Matrix.Invert(world);
      const matrix = new Float32Array(placements.length * 16);
      for (const [i, { x, z, yaw, scale }] of placements.entries()) {
        const placement = Matrix.Compose(new Vector3(scale, scale, scale), Quaternion.RotationAxis(Vector3.Up(), yaw),
          new Vector3(x, terrainHeight(x, z) - 0.04, z));
        world.multiply(placement).multiply(inverse).copyToArray(matrix, i * 16);
      }
      const amount = name.includes('tree') ? 0.038 : name === 'prop_bush' ? 0.045 : name === 'prop_flower' ? 0.11 : 0;
      source.thinInstanceSetBuffer('matrix', matrix, 16, !amount);
      if (amount) wind.push({ source, world, inverse, matrices: matrix, placements, amount });
      fixed(source);
    }
  }
  for (const node of pack.transformNodes) node.freezeWorldMatrix();
  for (const mat of pack.materials) mat.freeze();
  const scaleVector = Vector3.One(), origin = Vector3.Zero(), rotation = Quaternion.Identity();
  const pose = Matrix.Identity(), scratch = Matrix.Identity(), local = Matrix.Identity();
  let next = 0;
  return (time: number) => {
    if (time < next) return;
    next = time + 0.055;
    for (const { source, world, inverse, matrices, placements, amount } of wind) {
      for (let i = 0; i < placements.length; i++) {
        const { x, z, yaw, scale } = placements[i];
        const phase = time * 1.65 + x * 0.13 - z * 0.079;
        scaleVector.setAll(scale);
        origin.set(x, terrainHeight(x, z) - 0.04, z);
        Quaternion.RotationYawPitchRollToRef(yaw, Math.cos(phase) * amount * .55, Math.sin(phase) * amount, rotation);
        Matrix.ComposeToRef(scaleVector, rotation, origin, pose);
        world.multiplyToRef(pose, scratch);
        scratch.multiplyToRef(inverse, local);
        local.copyToArray(matrices, i * 16);
      }
      source.thinInstanceBufferUpdated('matrix');
    }
  };
}

export async function buildOpenWorld(scene: Scene, assets: ReturnType<typeof createAssetManager>) {
  const ground = terrain(scene);
  const clouds = atmosphere(scene);
  const shadows = createCloudShadows(scene, ground);
  const water = createPond(scene);
  const mat = material(scene, 'camp felt ring', '#BA8661');
  const camp = CreateCylinder('slingshot-camp-pad', { diameter: 6.8, height: 0.22, tessellation: 36 }, scene);
  camp.position.y = CAMP_HEIGHT + 0.11;
  camp.material = mat;
  camp.receiveShadows = true;
  new PhysicsAggregate(camp, PhysicsShapeType.CYLINDER, { mass: 0, friction: 0.8 }, scene);
  fixed(camp);
  const [wind, launcher] = await Promise.all([scatter(scene, assets), assets.load('slingshot.glb')]);
  const model = instantiateAnimatedModel(scene, launcher, 'slingshot-camp');
  model.anchor.position.y = CAMP_HEIGHT + 0.22;
  model.animation.play('idle', true);
  let time = 0;
  return { ...model, updateWeather(dt: number) {
    time += dt;
    clouds(time);
    shadows(time);
    water(time);
    wind(time);
  } };
}
