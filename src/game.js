import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { AssetLibrary } from './assets.js';
import { ASSET_NAMES, CATS, WORLD, clamp, lerp } from './config.js';
import { World } from './world.js';
import { Vfx } from './vfx.js';
import { GameUI } from './ui.js';
import { GameAudio } from './audio.js';

const CAT_CENTER = new Vector3(0, 0.55, 0);
const BLOCK_CENTER = new Vector3(0, 0.42, 0);

export class KittenCatapultGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.engine = new Engine(canvas, true, { antialias: true, adaptToDeviceRatio: false, powerPreference: 'high-performance' }, false);
    this.scene = new Scene(this.engine);
    this.scene.skipFrustumClipping = false;
    this.ui = new GameUI();
    this.audio = new GameAudio();
    this.assets = new AssetLibrary(this.scene);
    this.world = new World(this.scene, this.assets);
    this.vfx = null;
    this.camera = new UniversalCamera('catapult_camera', new Vector3(0, 4.2, -8), this.scene);
    this.camera.minZ = 0.08;
    this.camera.maxZ = 180;
    this.camera.fov = 0.82;
    this.camera.setTarget(new Vector3(0, 1.8, 8));

    this.state = 'loading';
    this.aimYaw = 0;
    this.aimPower = 24;
    this.drag = null;
    this.selectedCat = CATS[0].id;
    this.kittensLeft = 6;
    this.score = 0;
    this.chroma = 0;
    this.cat = null;
    this.catapult = null;
    this.catapultParts = [];
    this.catapultKick = 0;
    this.projectileVelocity = Vector3.Zero();
    this.powerUsed = false;
    this.flightTime = 0;
    this.resolveTime = 0;
    this.aimDots = [];
    this.time = 0;
    this.fps = 0;
    this.screenShake = 0;
    this.cameraPunch = 0;
    this.lastMessageScore = 0;
    this.perfTimer = 0;
    this.hardwareScale = (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 700) ? 1.25 : 1;
    this.engine.setHardwareScalingLevel(this.hardwareScale);
  }

  async start() {
    await this.assets.load(ASSET_NAMES, (progress, name) => this.ui.loading(progress, `Carregando ${name}`));
    this.vfx = new Vfx(this.scene);
    this.world.build();
    this.createCatapult();
    this.createAimDots();
    this.bindInput();
    this.ui.onPlay = () => { this.audio.unlock(); this.beginGame(); };
    this.ui.onRestart = () => { this.audio.unlock(); this.resetGame(); };
    this.ui.onPower = () => this.usePower();
    this.ui.onSelectCat = (id) => this.selectCat(id);
    this.ui.loading(1, 'Pronto');
    this.state = 'menu';
    this.engine.runRenderLoop(() => this.update());
    window.addEventListener('resize', () => this.engine.resize());
    this.updateHud();
  }

  createCatapult() {
    this.catapult = this.assets.instantiate('catapult', { instanced: false });
    this.catapult.root.position.set(0, 0, 0);
    this.catapultParts = [];
    for (const name of ['arm', 'cup', 'rope_l', 'rope_r']) {
      const node = this.catapult.parts.get(name);
      if (!node) continue;
      const baseRotation = node.rotationQuaternion ? node.rotationQuaternion.toEulerAngles() : node.rotation.clone();
      node.rotationQuaternion = null;
      this.catapultParts.push({ name, node, baseRotation, basePosition: node.position.clone() });
    }
    this.world.blobShadow(this.catapult.root, 1.05);
  }

  createAimDots() {
    const material = new StandardMaterial('aim_dot_mat', this.scene);
    material.emissiveColor = Color3.FromHexString('#ff2f78');
    material.diffuseColor = Color3.Black();
    material.alpha = 0.62;
    material.disableLighting = true;
    for (let i = 0; i < 13; i += 1) {
      const dot = MeshBuilder.CreateSphere(`aim_dot_${i}`, { diameter: 0.16 + i * 0.012, segments: 8 }, this.scene);
      dot.material = material;
      dot.setEnabled(false);
      this.aimDots.push(dot);
    }
  }

  bindInput() {
    this.canvas.addEventListener('pointerdown', (event) => {
      this.audio.unlock();
      if (this.state !== 'ready') return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startYaw: this.aimYaw, startPower: this.aimPower };
      try { this.canvas.setPointerCapture(event.pointerId); } catch {}
      this.state = 'aiming';
      this.ui.aiming(true);
    });
    window.addEventListener('pointermove', (event) => {
      if (!this.drag || event.pointerId !== this.drag.id || this.state !== 'aiming') return;
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      this.aimYaw = this.drag.startYaw - dx * WORLD.aimYawSensitivity;
      this.aimPower = clamp(this.drag.startPower + dy * 0.075, WORLD.minAimPower, WORLD.maxAimPower);
      this.updateAimDots();
    });
    const release = (event) => {
      if (!this.drag || event.pointerId !== this.drag.id || this.state !== 'aiming') return;
      this.drag = null;
      this.ui.aiming(false);
      this.hideAimDots();
      this.launch();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (this.state === 'flying') this.usePower();
      }
      if (event.code === 'KeyR') this.resetGame();
    });
  }

  beginGame() {
    this.ui.startGame();
    this.resetGame(false);
  }

  resetGame(closeEnd = true) {
    if (this.cat) {
      this.cat.dispose();
      this.cat = null;
    }
    this.state = 'ready';
    this.kittensLeft = 6;
    this.score = 0;
    this.chroma = 0;
    this.powerUsed = false;
    this.projectileVelocity = Vector3.Zero();
    this.aimYaw = 0;
    this.aimPower = 24;
    for (const block of this.world.blocks) {
      block.destroyed = false;
      block.dynamic = false;
      block.hp = block.type === 'stone' ? 2.2 : block.type === 'wood' ? 1.4 : 1;
      block.velocity.setAll(0);
      block.angularVelocity.setAll(0);
      block.position.copyFrom(block.initialPosition);
      block.root.rotation.set(0, block.initialYaw, 0);
      block.root.setEnabled(true);
    }
    for (const mouse of this.world.mice) {
      mouse.alive = true;
      mouse.defeated = false;
      mouse.hitTimer = 0;
      mouse.root.setEnabled(true);
      mouse.root.rotation.z = 0;
      mouse.root.scaling.setAll(1);
      mouse.baseY = mouse.initialBaseY;
      mouse.root.position.y = mouse.baseY;
      mouse.falling = false;
      mouse.velocityY = 0;
    }
    for (const yarn of this.world.yarns) {
      yarn.collected = false;
      yarn.root.setEnabled(true);
    }
    if (closeEnd) this.ui.startGame();
    this.spawnCat();
    this.ui.message('Arraste para mirar em 360°. Solte para lançar!');
    this.updateHud();
  }

  selectCat(id) {
    if (!CATS.some((cat) => cat.id === id) || this.state === 'flying') return;
    this.selectedCat = id;
    if (this.state === 'ready' || this.state === 'aiming') this.spawnCat();
    this.updateHud();
  }

  catData() {
    return CATS.find((cat) => cat.id === this.selectedCat) || CATS[0];
  }

  cupPosition() {
    return new Vector3(Math.sin(this.aimYaw) * 1.05, 1.15, Math.cos(this.aimYaw) * 1.05);
  }

  spawnCat() {
    if (this.cat) this.cat.dispose();
    this.cat = this.assets.instantiate(this.selectedCat, { instanced: true });
    this.cat.root.position.copyFrom(this.cupPosition());
    this.cat.root.rotation.y = this.aimYaw;
    this.cat.root.scaling.setAll(1);
    this.world.blobShadow(this.cat.root, 0.45);
    this.powerUsed = false;
  }

  launchDirection() {
    const pitch = 0.67;
    const horizontal = Math.cos(pitch);
    return new Vector3(
      Math.sin(this.aimYaw) * horizontal,
      Math.sin(pitch),
      Math.cos(this.aimYaw) * horizontal
    ).normalize();
  }

  launch() {
    if (!this.cat || this.kittensLeft <= 0) return;
    this.state = 'flying';
    this.kittensLeft -= 1;
    this.powerUsed = false;
    this.flightTime = 0;
    this.resolveTime = 0;
    this.projectileVelocity = this.launchDirection().scale(this.aimPower);
    this.catapultKick = 1;
    this.cat.root.scaling.set(1.16, 0.78, 1.16);
    this.audio.launch();
    this.vfx.impact(this.cat.root.position.clone(), [1, 0.55, 0.12], 0.8);
    this.ui.powerAvailable(true, this.chroma >= WORLD.yarnNeeded);
    this.updateHud();
  }

  updateAimDots() {
    if (!this.cat) return;
    const origin = this.cat.root.position.clone();
    const velocity = this.launchDirection().scale(this.aimPower);
    const step = 0.18;
    for (let i = 0; i < this.aimDots.length; i += 1) {
      const t = (i + 1) * step;
      const pos = origin.add(velocity.scale(t));
      pos.y -= 0.5 * WORLD.gravity * t * t;
      this.aimDots[i].position.copyFrom(pos);
      this.aimDots[i].setEnabled(pos.y > 0.05);
    }
  }

  hideAimDots() {
    for (const dot of this.aimDots) dot.setEnabled(false);
  }

  usePower() {
    if (this.state !== 'flying' || this.powerUsed || !this.cat) return;
    this.powerUsed = true;
    const catInfo = this.catData();
    const mega = this.chroma >= WORLD.yarnNeeded;
    const pos = this.cat.root.position.clone().add(CAT_CENTER);
    if (mega) this.chroma = 0;
    this.cameraPunch = 1;
    if (catInfo.power === 'super_meow') {
      const radius = mega ? 10 : 6.5;
      const force = mega ? 14 : 8;
      this.audio.meow(mega);
      this.vfx.ring(pos, mega ? [1, 0.15, 0.55] : [1, 0.42, 0.1], radius, mega ? 0.72 : 0.48);
      this.vfx.sparks(pos, [1, 0.2, 0.55], mega ? 70 : 38, mega ? 11 : 7);
      this.radialImpulse(pos, radius, force, mega);
    } else if (catInfo.power === 'turbo') {
      this.audio.turbo();
      const boost = this.projectileVelocity.normalizeToNew().scale(mega ? 19 : 12).add(new Vector3(0, mega ? 3 : 1.5, 0));
      this.projectileVelocity.addInPlace(boost);
      this.vfx.sparks(pos, [0.1, 0.8, 1], mega ? 70 : 42, mega ? 12 : 8);
      this.vfx.flash(pos, [0.15, 0.8, 1], mega ? 3.2 : 2.1, 0.25);
    } else {
      this.audio.explosion();
      const radius = mega ? 9 : 5.8;
      this.vfx.flash(pos, [1, 0.75, 0.1], mega ? 4.4 : 2.8, 0.32);
      this.vfx.ring(pos, [1, 0.75, 0.08], radius, 0.55);
      this.vfx.sparks(pos, [1, 0.65, 0.05], mega ? 90 : 55, mega ? 13 : 8);
      this.radialImpulse(pos, radius, mega ? 16 : 10, true);
    }
    this.screenShake = Math.max(this.screenShake, mega ? 0.8 : 0.45);
    this.ui.powerAvailable(false);
    this.updateHud();
  }

  radialImpulse(center, radius, force, destructive = false) {
    for (const block of this.world.blocks) {
      if (block.destroyed) continue;
      const blockCenter = block.position.add(BLOCK_CENTER);
      const delta = blockCenter.subtract(center);
      const dist = delta.length();
      if (dist > radius) continue;
      const falloff = 1 - dist / radius;
      const dir = dist > 0.001 ? delta.scale(1 / dist) : new Vector3(0, 1, 0);
      this.wakeBlock(block, dir.scale(force * falloff).add(new Vector3(0, force * 0.35 * falloff, 0)));
      if (destructive) this.damageBlock(block, 1.8 * falloff + 0.4, center);
    }
    for (const mouse of this.world.mice) {
      if (!mouse.alive) continue;
      const mouseCenter = mouse.root.position.add(new Vector3(0, mouse.radius * 0.55, 0));
      const dist = Vector3.Distance(center, mouseCenter);
      if (dist < radius * 0.85) this.defeatMouse(mouse, center);
    }
  }

  wakeBlock(block, impulse) {
    block.dynamic = true;
    block.velocity.addInPlace(impulse.scale(block.info.impulse / 6));
    block.angularVelocity.addInPlace(new Vector3(
      (Math.random() - 0.5) * impulse.length() * 0.25,
      (Math.random() - 0.5) * impulse.length() * 0.16,
      (Math.random() - 0.5) * impulse.length() * 0.25
    ));
  }

  damageBlock(block, amount, source) {
    if (block.destroyed) return;
    block.hp -= amount;
    this.vfx.impact(block.position.add(BLOCK_CENTER), block.info.dust, clamp(amount, 0.5, 2));
    if (block.type === 'barrel' && (block.hp <= 0 || amount > 1.1)) {
      this.explodeBarrel(block);
    } else if (block.hp <= 0 || amount > 2.7) {
      block.destroyed = true;
      block.root.setEnabled(false);
      this.vfx.impact(block.position.add(BLOCK_CENTER), block.info.dust, 1.7);
      this.vfx.sparks(block.position.add(BLOCK_CENTER), block.info.dust, 18, 4.5);
      this.score += 25;
    } else if (source) {
      const dir = block.position.add(BLOCK_CENTER).subtract(source).normalize();
      this.wakeBlock(block, dir.scale(amount * 2.2));
    }
  }

  explodeBarrel(block) {
    if (block.destroyed) return;
    block.destroyed = true;
    block.root.setEnabled(false);
    const center = block.position.add(BLOCK_CENTER);
    this.score += 80;
    this.audio.explosion();
    this.vfx.flash(center, [1, 0.24, 0.08], 3.4, 0.3);
    this.vfx.ring(center, [1, 0.35, 0.05], 6.2, 0.52);
    this.vfx.sparks(center, [1, 0.28, 0.04], 62, 9);
    this.vfx.impact(center, [0.24, 0.16, 0.1], 2.2);
    this.screenShake = Math.max(this.screenShake, 0.62);
    this.radialImpulse(center, 6.4, 12, true);
  }

  defeatMouse(mouse, source = null) {
    if (!mouse.alive) return;
    mouse.alive = false;
    mouse.defeated = true;
    mouse.hitTimer = 1.2;
    mouse.root.rotation.z = source ? 1.2 : -1.2;
    mouse.root.scaling.set(1.18, 0.62, 1.18);
    this.score += mouse.score;
    this.chroma = clamp(this.chroma + 8, 0, WORLD.yarnNeeded);
    this.audio.defeatMouse();
    this.vfx.sparks(mouse.root.position.add(new Vector3(0, 0.5, 0)), mouse.kind === 'king_mouse' ? [1, 0.75, 0.1] : [0.8, 0.45, 1], mouse.kind === 'king_mouse' ? 46 : 26, 6);
    this.vfx.ring(mouse.root.position, [1, 1, 1], mouse.kind === 'king_mouse' ? 3.6 : 2.2, 0.35);
    if (mouse.kind === 'king_mouse') this.ui.message('Rei Rato derrotado! +500');
  }

  collectYarn(yarn) {
    yarn.collected = true;
    yarn.root.setEnabled(false);
    this.chroma = clamp(this.chroma + 17, 0, WORLD.yarnNeeded);
    this.score += 40;
    this.audio.pickup();
    this.vfx.sparks(yarn.root.position, [1, 0.1, 0.6], 24, 5);
    if (this.chroma >= WORLD.yarnNeeded) {
      this.ui.message('CHROMA YARN carregado: próximo poder vira MEGA!');
      this.ui.powerAvailable(this.state === 'flying' && !this.powerUsed, true);
    }
  }

  updateCatPhysics(dt) {
    if (!this.cat) return;
    const root = this.cat.root;
    root.position.addInPlace(this.projectileVelocity.scale(dt));
    this.projectileVelocity.y -= WORLD.gravity * dt;
    this.projectileVelocity.scaleInPlace(Math.max(0.985, 1 - dt * 0.025));
    if (this.projectileVelocity.lengthSquared() > 0.1) {
      root.rotation.y = Math.atan2(this.projectileVelocity.x, this.projectileVelocity.z);
    }
    root.rotation.x = clamp(-this.projectileVelocity.y * 0.018, -0.45, 0.35);
    this.flightTime += dt;

    const center = root.position.add(CAT_CENTER);
    for (const yarn of this.world.yarns) {
      if (!yarn.collected && Vector3.Distance(center, yarn.root.position) < 1.25) this.collectYarn(yarn);
    }
    for (const mouse of this.world.mice) {
      if (!mouse.alive) continue;
      const mouseCenter = mouse.root.position.add(new Vector3(0, mouse.radius * 0.55, 0));
      if (Vector3.Distance(center, mouseCenter) < WORLD.catRadius + mouse.radius) {
        this.defeatMouse(mouse, center);
        this.projectileVelocity.scaleInPlace(0.72);
        this.screenShake = Math.max(this.screenShake, 0.35);
      }
    }
    this.collideBlocks(center);
    this.collideGround(root);
    const radial = Math.hypot(root.position.x, root.position.z);
    const slow = this.projectileVelocity.length() < 3.2 && root.position.y <= 0.12;
    if ((slow && this.flightTime > 1.2) || this.flightTime > WORLD.projectileLife || radial > WORLD.radius + 18 || root.position.y < -8) {
      this.state = 'resolving';
      this.resolveTime = 0;
      this.ui.powerAvailable(false);
    }
  }

  collideBlocks(center) {
    for (const block of this.world.blocks) {
      if (block.destroyed) continue;
      block.cooldown = Math.max(0, (block.cooldown || 0) - 1 / 60);
      if (block.cooldown > 0) continue;
      const bc = block.position.add(BLOCK_CENTER);
      const closest = new Vector3(
        clamp(center.x, bc.x - block.half.x, bc.x + block.half.x),
        clamp(center.y, bc.y - block.half.y, bc.y + block.half.y),
        clamp(center.z, bc.z - block.half.z, bc.z + block.half.z)
      );
      const delta = center.subtract(closest);
      const dist = delta.length();
      if (dist >= WORLD.catRadius) continue;
      const speed = this.projectileVelocity.length();
      const normal = dist > 0.001 ? delta.scale(1 / dist) : new Vector3(0, 1, 0);
      block.cooldown = 0.22;
      this.damageBlock(block, (speed / 15) * block.info.damage, center.subtract(this.projectileVelocity.normalizeToNew().scale(2)));
      const hitImpulse = this.projectileVelocity.normalizeToNew().scale(speed * 0.12).add(normal.scale(1.5));
      this.wakeBlock(block, hitImpulse);
      for (const other of this.world.blocks) {
        if (other === block || other.destroyed || other.dynamic) continue;
        if (Vector3.Distance(other.position, block.position) < 1.45) this.wakeBlock(other, hitImpulse.scale(0.32).add(new Vector3(0, 0.6, 0)));
      }
      const dot = Vector3.Dot(this.projectileVelocity, normal);
      if (dot < 0) this.projectileVelocity.subtractInPlace(normal.scale(dot * 1.45));
      this.projectileVelocity.scaleInPlace(block.type === 'ice' || block.type === 'glass' ? 0.66 : 0.5);
      this.cat.root.position.addInPlace(normal.scale(WORLD.catRadius - dist + 0.02));
      this.audio.impact(speed / 12);
      this.screenShake = Math.max(this.screenShake, clamp(speed / 40, 0.12, 0.5));
      this.vfx.impact(closest, block.info.dust, clamp(speed / 13, 0.5, 2.2));
    }
  }

  collideGround(root) {
    if (root.position.y > 0) return;
    root.position.y = 0;
    if (this.projectileVelocity.y < 0) {
      const impact = Math.abs(this.projectileVelocity.y);
      this.projectileVelocity.y = impact > 5 ? impact * 0.22 : 0;
      this.projectileVelocity.x *= 0.58;
      this.projectileVelocity.z *= 0.58;
      if (impact > 4) {
        this.vfx.impact(root.position.clone(), [0.45, 0.55, 0.28], clamp(impact / 11, 0.5, 1.8));
        this.audio.impact(impact / 12);
        this.screenShake = Math.max(this.screenShake, clamp(impact / 55, 0.08, 0.28));
      }
    }
  }

  updateBlocks(dt) {
    for (const block of this.world.blocks) {
      if (!block.dynamic || block.destroyed) continue;
      block.velocity.y -= WORLD.gravity * 0.72 * dt;
      block.position.addInPlace(block.velocity.scale(dt));
      block.root.rotation.x += block.angularVelocity.x * dt;
      block.root.rotation.y += block.angularVelocity.y * dt;
      block.root.rotation.z += block.angularVelocity.z * dt;
      if (block.position.y < 0) {
        block.position.y = 0;
        if (Math.abs(block.velocity.y) > 2) this.vfx.impact(block.position.clone(), block.info.dust, 0.45);
        block.velocity.y *= -0.18;
        block.velocity.x *= 0.72;
        block.velocity.z *= 0.72;
        block.angularVelocity.scaleInPlace(0.72);
      }
      if (block.velocity.lengthSquared() < 0.04 && block.position.y === 0) {
        block.velocity.setAll(0);
        block.angularVelocity.setAll(0);
        block.dynamic = false;
      }
    }
    for (const mouse of this.world.mice) {
      if (!mouse.defeated || mouse.hitTimer <= 0) continue;
      mouse.hitTimer -= dt;
      mouse.root.position.y = Math.max(0, mouse.root.position.y - dt * 1.2);
      if (mouse.hitTimer <= 0) mouse.root.setEnabled(false);
    }
  }

  updateMicePhysics(dt) {
    for (const mouse of this.world.mice) {
      if (!mouse.alive) continue;
      if (!mouse.falling && mouse.baseY > 0.5) {
        const supported = this.world.blocks.some((block) => {
          if (block.destroyed) return false;
          const horizontal = Math.hypot(block.position.x - mouse.root.position.x, block.position.z - mouse.root.position.z);
          const top = block.position.y + 0.84;
          return horizontal < 1.15 && Math.abs(top - mouse.root.position.y) < 0.55;
        });
        if (!supported) {
          mouse.falling = true;
          mouse.velocityY = 0;
          mouse.fallFrom = mouse.root.position.y;
        }
      }
      if (!mouse.falling) continue;
      mouse.velocityY -= WORLD.gravity * 0.85 * dt;
      mouse.root.position.y += mouse.velocityY * dt;
      mouse.root.rotation.z = Math.sin(this.time * 12 + mouse.phase) * 0.18;
      if (mouse.root.position.y <= 0) {
        const impact = Math.abs(mouse.velocityY);
        mouse.root.position.y = 0;
        mouse.root.rotation.z = 0;
        mouse.falling = false;
        mouse.baseY = 0;
        if (impact > 6 || mouse.fallFrom > 1.8) this.defeatMouse(mouse, mouse.root.position);
        else this.vfx.impact(mouse.root.position.clone(), [0.45, 0.55, 0.28], 0.5);
      }
    }
  }

  updateCatAnimation(dt) {
    if (!this.cat) return;
    const parts = this.cat.parts;
    const t = this.time;
    const moving = this.state === 'flying';
    const amp = moving ? 0.42 : 0.08;
    const speed = moving ? 15 : 3.2;
    for (const [name, phase] of [['paw_front_l', 0], ['paw_back_r', 0], ['paw_front_r', Math.PI], ['paw_back_l', Math.PI]]) {
      const paw = parts.get(name);
      if (paw) paw.rotation.x = Math.sin(t * speed + phase) * amp;
    }
    const tailMid = parts.get('tail_mid');
    const tailTip = parts.get('tail_tip');
    if (tailMid) tailMid.rotation.z = Math.sin(t * (moving ? 8 : 2.5)) * (moving ? 0.25 : 0.14);
    if (tailTip) tailTip.rotation.z = Math.sin(t * (moving ? 8 : 2.5) + 0.8) * (moving ? 0.32 : 0.18);
    const head = parts.get('head');
    if (head) head.rotation.x = moving ? Math.sin(t * 10) * 0.04 : Math.sin(t * 1.7) * 0.035;
    this.cat.root.scaling.x = lerp(this.cat.root.scaling.x, 1, dt * 8);
    this.cat.root.scaling.y = lerp(this.cat.root.scaling.y, 1, dt * 8);
    this.cat.root.scaling.z = lerp(this.cat.root.scaling.z, 1, dt * 8);
  }

  updateCatapult(dt) {
    if (!this.catapult) return;
    if (this.state === 'ready' || this.state === 'aiming' || this.state === 'menu') {
      this.catapult.root.rotation.y = this.aimYaw;
    }
    this.catapultKick = Math.max(0, this.catapultKick - dt * 4.8);
    const pull = this.state === 'aiming' ? (this.aimPower - WORLD.minAimPower) / (WORLD.maxAimPower - WORLD.minAimPower) : 0;
    const snap = Math.sin(this.catapultKick * Math.PI) * 0.9;
    const delta = -pull * 0.62 + snap;
    for (const part of this.catapultParts) {
      part.node.rotation.copyFrom(part.baseRotation);
      part.node.position.copyFrom(part.basePosition);
      if (part.name === 'arm') {
        part.node.rotation.x += delta;
      } else if (part.name === 'cup') {
        const relY = 0.32;
        const relZ = 0.74;
        const cos = Math.cos(delta);
        const sin = Math.sin(delta);
        part.node.position.y += (cos - 1) * relY - sin * relZ;
        part.node.position.z += sin * relY + (cos - 1) * relZ;
        part.node.rotation.x += delta * 0.35;
      } else {
        part.node.rotation.x += delta * 0.22;
      }
    }
  }

  updateCamera(dt) {
    const target = new Vector3(0, 1.8, 9);
    let desired = new Vector3(0, 4.2, -8);
    let fov = 0.82;
    if (this.state === 'aiming' && this.cat) {
      const back = new Vector3(Math.sin(this.aimYaw + Math.PI), 0, Math.cos(this.aimYaw + Math.PI));
      const forward = new Vector3(Math.sin(this.aimYaw), 0, Math.cos(this.aimYaw));
      desired = this.cat.root.position.add(back.scale(3.1)).add(new Vector3(0, 1.55, 0));
      const aimTarget = this.cat.root.position.add(forward.scale(18)).add(new Vector3(0, 3.2, 0));
      target.copyFrom(aimTarget);
      fov = 0.72;
    } else if ((this.state === 'flying' || this.state === 'resolving') && this.cat) {
      const vel = this.projectileVelocity.lengthSquared() > 1 ? this.projectileVelocity.normalizeToNew() : new Vector3(Math.sin(this.aimYaw), 0.2, Math.cos(this.aimYaw));
      const horizontal = new Vector3(vel.x, 0, vel.z);
      if (horizontal.lengthSquared() < 0.01) horizontal.set(Math.sin(this.aimYaw), 0, Math.cos(this.aimYaw));
      horizontal.normalize();
      desired = this.cat.root.position.subtract(horizontal.scale(6.3)).add(new Vector3(0, 3.1, 0));
      target.copyFrom(this.cat.root.position.add(horizontal.scale(5)).add(new Vector3(0, 1.2, 0)));
      fov = 0.78 + this.cameraPunch * 0.16;
    }
    const smoothing = 1 - Math.pow(0.001, dt);
    this.camera.position.x = lerp(this.camera.position.x, desired.x, smoothing);
    this.camera.position.y = lerp(this.camera.position.y, desired.y, smoothing);
    this.camera.position.z = lerp(this.camera.position.z, desired.z, smoothing);
    if (this.screenShake > 0) {
      const s = this.screenShake * 0.08;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    }
    this.cameraPunch = Math.max(0, this.cameraPunch - dt * 2.2);
    this.camera.fov = lerp(this.camera.fov, fov, dt * 6);
    this.camera.setTarget(target);
  }

  updateResolution(dt) {
    this.resolveTime += dt;
    if (this.resolveTime < 0.9) return;
    if (this.cat) {
      this.cat.dispose();
      this.cat = null;
    }
    if (this.world.mice.every((mouse) => !mouse.alive)) {
      this.state = 'won';
      this.audio.win();
      this.ui.end(true, `Pontuação ${this.score}. Todos os ratos foram derrotados no prado 360°.`);
      return;
    }
    if (this.kittensLeft <= 0) {
      this.state = 'lost';
      this.audio.lose();
      this.ui.end(false, `Pontuação ${this.score}. Ainda restam ${this.world.mice.filter((mouse) => mouse.alive).length} ratos.`);
      return;
    }
    this.state = 'ready';
    const nextAlive = this.world.mice.find((mouse) => mouse.alive);
    if (nextAlive) this.aimYaw = Math.atan2(nextAlive.root.position.x, nextAlive.root.position.z);
    this.spawnCat();
    this.updateHud();
  }

  updateHud() {
    const miceLeft = this.world.mice.filter((mouse) => mouse.alive).length;
    const catInfo = this.catData();
    this.ui.update({
      score: this.score,
      miceLeft,
      kittensLeft: this.kittensLeft,
      power: catInfo.label,
      chroma: this.chroma,
      mega: this.chroma >= WORLD.yarnNeeded,
      selectedCat: this.selectedCat,
      fps: this.fps
    });
  }

  update() {
    const rawDt = this.engine.getDeltaTime() / 1000 || 0.016;
    const dt = Math.min(0.033, rawDt);
    this.time += dt;
    this.fps = lerp(this.fps || 60, 1 / Math.max(rawDt, 0.001), 0.04);
    this.perfTimer += rawDt;
    if (this.perfTimer > 1.2) {
      this.perfTimer = 0;
      const targetScale = this.fps < 52 ? Math.min(2.4, this.hardwareScale + 0.18) : this.fps > 58 ? Math.max(1, this.hardwareScale - 0.08) : this.hardwareScale;
      if (Math.abs(targetScale - this.hardwareScale) > 0.01) {
        this.hardwareScale = targetScale;
        this.engine.setHardwareScalingLevel(this.hardwareScale);
      }
    }
    this.world.update(dt);
    this.vfx?.update(dt);
    this.updateBlocks(dt);
    this.updateMicePhysics(dt);
    this.updateCatapult(dt);
    this.updateCatAnimation(dt);
    if (this.state === 'flying') this.updateCatPhysics(dt);
    if (this.state === 'resolving') this.updateResolution(dt);
    this.updateCamera(dt);
    if ((this.time * 5 | 0) !== this.lastHudTick) {
      this.lastHudTick = this.time * 5 | 0;
      this.updateHud();
    }
    this.scene.render();
  }
}
