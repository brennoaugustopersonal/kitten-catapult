import { Color3, Color4, Vector3 } from '@babylonjs/core/Maths/math';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { MATERIAL_INFO, WORLD, seededRandom } from './config.js';

function mat(scene, name, color, alpha = 1, emissive = false) {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  material.alpha = alpha;
  if (emissive) material.emissiveColor = Color3.FromHexString(color).scale(0.35);
  material.freeze();
  return material;
}

function freezeInstance(item) {
  item.root.computeWorldMatrix(true);
  item.root.freezeWorldMatrix();
  for (const mesh of item.root.getChildMeshes(false)) mesh.freezeWorldMatrix();
}

function basis(angle) {
  return {
    forward: new Vector3(Math.sin(angle), 0, Math.cos(angle)),
    right: new Vector3(Math.cos(angle), 0, -Math.sin(angle))
  };
}

function addVec(origin, right, forward, x, y, z) {
  return origin.add(right.scale(x)).add(forward.scale(z)).add(new Vector3(0, y, 0));
}

export class World {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.blocks = [];
    this.mice = [];
    this.yarns = [];
    this.clouds = [];
    this.decor = [];
    this.materials = {};
    this.time = 0;
  }

  build() {
    this.setupLighting();
    this.createTerrain();
    this.createScenery();
    this.createCamps();
  }

  setupLighting() {
    this.scene.clearColor = Color4.FromHexString('#8fd4ff');
    this.scene.ambientColor = Color3.FromHexString('#c8e6ff').scale(0.25);
    const hemi = new HemisphericLight('soft_sky', new Vector3(0.2, 1, 0.1), this.scene);
    hemi.intensity = 0.78;
    hemi.diffuse = Color3.FromHexString('#eaf6ff');
    hemi.groundColor = Color3.FromHexString('#77a961');
    const sun = new DirectionalLight('soft_sun', new Vector3(0.45, -1, 0.35), this.scene);
    sun.position = new Vector3(-24, 38, -20);
    sun.intensity = 0.48;
    this.scene.fogMode = 3;
    this.scene.fogColor = Color3.FromHexString('#a9ddff');
    this.scene.fogStart = 72;
    this.scene.fogEnd = 145;
  }

  createTerrain() {
    this.materials.grass = mat(this.scene, 'grass', '#65b85c');
    this.materials.meadowLight = mat(this.scene, 'meadow_light', '#8bd36e', 0.72);
    this.materials.dirt = mat(this.scene, 'dirt', '#b9824f', 0.62);
    this.materials.shadow = mat(this.scene, 'blob_shadow', '#182018', 0.24);

    const ground = MeshBuilder.CreateGround('meadow_ground', { width: WORLD.radius * 2.2, height: WORLD.radius * 2.2, subdivisions: 4 }, this.scene);
    ground.material = this.materials.grass;
    ground.receiveShadows = false;
    ground.freezeWorldMatrix();

    for (const [x, z, diameter, material] of [
      [0, 0, 12, this.materials.dirt],
      [0, 38, 20, this.materials.meadowLight],
      [-35, 24, 18, this.materials.meadowLight],
      [35, 24, 18, this.materials.meadowLight]
    ]) {
      const patch = MeshBuilder.CreateDisc('ground_patch', { radius: diameter / 2, tessellation: 36 }, this.scene);
      patch.rotation.x = Math.PI / 2;
      patch.position.set(x, 0.018, z);
      patch.material = material;
      patch.freezeWorldMatrix();
    }
  }

  blobShadow(parent, radius = 0.55) {
    const shadow = MeshBuilder.CreateDisc('blob_shadow', { radius, tessellation: 24 }, this.scene);
    shadow.rotation.x = Math.PI / 2;
    shadow.position.y = 0.025;
    shadow.material = this.materials.shadow;
    shadow.parent = parent;
    return shadow;
  }

  placeProp(name, position, scale = 1, yaw = 0, parent = null, frozen = true) {
    const item = this.assets.instantiate(name, { instanced: true, parent });
    item.root.position.copyFrom(position);
    item.root.scaling.setAll(scale);
    item.root.rotation.y = yaw;
    if (frozen) freezeInstance(item);
    this.decor.push(item);
    return item;
  }

  createScenery() {
    const rand = seededRandom(22);
    for (let i = 0; i < 28; i += 1) {
      const angle = rand() * Math.PI * 2;
      const radius = 50 + rand() * 24;
      const pos = new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      this.placeProp('tree', pos, 1.25 + rand() * 0.85, rand() * Math.PI * 2);
    }
    for (let i = 0; i < 20; i += 1) {
      const angle = rand() * Math.PI * 2;
      const radius = 38 + rand() * 31;
      this.placeProp('rock', new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius), 0.55 + rand() * 0.9, rand() * Math.PI * 2);
    }
    for (let i = 0; i < 42; i += 1) {
      const angle = rand() * Math.PI * 2;
      const radius = 15 + rand() * 55;
      this.placeProp('flower', new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius), 0.8 + rand() * 0.8, rand() * Math.PI * 2);
    }
    for (let i = 0; i < 22; i += 1) {
      const angle = (i / 22) * Math.PI * 2;
      const radius = 70 + Math.sin(i * 1.7) * 4;
      this.placeProp('fence', new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius), 1.35, angle + Math.PI / 2);
    }
    for (let i = 0; i < 9; i += 1) {
      const angle = rand() * Math.PI * 2;
      const radius = 28 + rand() * 46;
      const cloud = this.placeProp('cloud', new Vector3(Math.sin(angle) * radius, 12 + rand() * 7, Math.cos(angle) * radius), 1.4 + rand() * 1.3, rand() * Math.PI * 2, null, false);
      cloud.speed = 0.25 + rand() * 0.35;
      cloud.baseY = cloud.root.position.y;
      this.clouds.push(cloud);
    }
  }

  addBlock(type, position, yaw = 0) {
    const item = this.assets.instantiate(type, { instanced: true });
    item.root.position.copyFrom(position);
    item.root.rotation.y = yaw;
    const kind = type.replace('block_', '');
    const info = MATERIAL_INFO[kind] || MATERIAL_INFO.wood;
    const block = {
      item,
      root: item.root,
      type: kind,
      position: item.root.position,
      velocity: Vector3.Zero(),
      angularVelocity: Vector3.Zero(),
      dynamic: false,
      destroyed: false,
      hp: kind === 'stone' ? 2.2 : kind === 'wood' ? 1.4 : 1,
      half: new Vector3(0.43, 0.43, 0.43),
      initialPosition: position.clone(),
      initialYaw: yaw,
      info
    };
    this.blocks.push(block);
    return block;
  }

  addMouse(kind, position, campName) {
    const item = this.assets.instantiate(kind, { instanced: true });
    item.root.position.copyFrom(position);
    const mouse = {
      kind,
      campName,
      item,
      root: item.root,
      baseY: position.y,
      initialBaseY: position.y,
      alive: true,
      defeated: false,
      hitTimer: 0,
      phase: Math.random() * Math.PI * 2,
      radius: kind === 'king_mouse' ? 0.82 : 0.58,
      score: kind === 'king_mouse' ? 500 : 120
    };
    item.root.rotation.y = Math.atan2(-position.x, -position.z);
    this.blobShadow(item.root, kind === 'king_mouse' ? 0.62 : 0.44);
    this.mice.push(mouse);
    return mouse;
  }

  addYarn(position, campIndex) {
    const item = this.assets.instantiate('yarn_ball', { instanced: true });
    item.root.position.copyFrom(position);
    const yarn = { item, root: item.root, campIndex, collected: false, baseY: position.y, phase: Math.random() * 6 };
    this.yarns.push(yarn);
    return yarn;
  }

  createCamps() {
    const camps = [
      { angle: 0, distance: 42, style: 'wood', name: 'Meadow Tower' },
      { angle: Math.PI * 2 / 3, distance: 46, style: 'ice', name: 'Ice Warren' },
      { angle: Math.PI * 4 / 3, distance: 49, style: 'stone', name: 'King Burrow' }
    ];

    camps.forEach((camp, campIndex) => {
      const b = basis(camp.angle);
      const origin = b.forward.scale(camp.distance);
      const yaw = camp.angle;
      const type = camp.style === 'ice' ? 'block_ice' : camp.style === 'stone' ? 'block_stone' : 'block_wood';
      const glass = camp.style === 'ice' ? 'block_glass' : type;
      const h = 0.84;
      const add = (x, layer, z, blockType = type) => this.addBlock(blockType, addVec(origin, b.right, b.forward, x, layer * h, z), yaw);

      for (const z of [-0.9, 0.9]) {
        for (const x of [-0.9, 0, 0.9]) add(x, 0, z, type);
      }
      for (const x of [-0.9, 0.9]) {
        add(x, 1, -0.9, type);
        add(x, 1, 0.9, type);
        add(x, 2, -0.9, glass);
        add(x, 2, 0.9, type);
      }
      for (const x of [-0.9, 0, 0.9]) add(x, 3, 0, type);
      add(-0.45, 4, 0, glass);
      add(0.45, 4, 0, type);
      if (camp.style !== 'wood') add(0, 5, 0, glass);

      const barrelPos = addVec(origin, b.right, b.forward, campIndex === 1 ? 1.55 : -1.55, 0, 0.15);
      this.addBlock('barrel', barrelPos, yaw);

      const mouseY = camp.style === 'stone' ? [0, 2.55, 4.15] : [0, 2.55];
      this.addMouse(camp.style === 'stone' && campIndex === 2 ? 'mouse' : 'mouse', addVec(origin, b.right, b.forward, 0, mouseY[0], -1.45), camp.name);
      this.addMouse('mouse', addVec(origin, b.right, b.forward, 0.05, mouseY[1], 0.2), camp.name);
      if (camp.style === 'stone') {
        this.addMouse('king_mouse', addVec(origin, b.right, b.forward, 0, mouseY[2], 0.05), camp.name);
      } else {
        this.addMouse('mouse', addVec(origin, b.right, b.forward, -1.45, 0, 1.35), camp.name);
      }

      for (let i = 0; i < 3; i += 1) {
        const t = (i + 1) / 4;
        const distance = camp.distance * t;
        const arcHeight = 5.5 + Math.sin(t * Math.PI) * (6 + campIndex * 0.8);
        const side = (i - 1) * 1.8;
        this.addYarn(addVec(b.forward.scale(distance), b.right, b.forward, side, arcHeight, 0), campIndex);
      }
    });
  }

  update(dt) {
    this.time += dt;
    for (const cloud of this.clouds) {
      cloud.root.position.x += cloud.speed * dt;
      cloud.root.position.y = cloud.baseY + Math.sin(this.time * 0.4 + cloud.speed * 8) * 0.25;
      if (cloud.root.position.x > WORLD.radius + 25) cloud.root.position.x = -WORLD.radius - 25;
    }
    for (const yarn of this.yarns) {
      if (yarn.collected) continue;
      yarn.root.rotation.y += dt * 1.8;
      yarn.root.position.y = yarn.baseY + Math.sin(this.time * 2.2 + yarn.phase) * 0.25;
    }
    for (const mouse of this.mice) {
      if (!mouse.alive) continue;
      const idle = Math.sin(this.time * 4 + mouse.phase);
      mouse.root.position.y = mouse.baseY + idle * 0.025;
      mouse.root.scaling.y = 1 + idle * 0.025;
      const tail = mouse.item.parts.get('tail');
      if (tail) tail.rotation.z = Math.sin(this.time * 7 + mouse.phase) * 0.25;
      const earL = mouse.item.parts.get('ear_l');
      const earR = mouse.item.parts.get('ear_r');
      if (earL) earL.rotation.z = Math.sin(this.time * 5 + mouse.phase) * 0.06;
      if (earR) earR.rotation.z = -Math.sin(this.time * 5 + mouse.phase) * 0.06;
    }
  }
}
