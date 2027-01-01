import { Color3, Color4, Vector3 } from '@babylonjs/core/Maths/math';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';

function radialTexture(scene, name, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const texture = new DynamicTexture(name, { width: 128, height: 128 }, scene, true);
  const ctx = texture.getContext();
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.45, inner.replace(',1)', ',0.8)'));
  gradient.addColorStop(1, outer);
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  texture.update();
  texture.hasAlpha = true;
  return texture;
}

class BurstPool {
  constructor(scene, name, texture, count = 4) {
    this.scene = scene;
    this.systems = [];
    this.index = 0;
    for (let i = 0; i < count; i += 1) {
      const ps = new ParticleSystem(`${name}_${i}`, 90, scene);
      ps.particleTexture = texture;
      ps.emitter = Vector3.Zero();
      ps.minSize = 0.12;
      ps.maxSize = 0.55;
      ps.minLifeTime = 0.25;
      ps.maxLifeTime = 0.75;
      ps.emitRate = 500;
      ps.manualEmitCount = 0;
      ps.direction1 = new Vector3(-1, 1, -1);
      ps.direction2 = new Vector3(1, 2.2, 1);
      ps.minEmitPower = 1;
      ps.maxEmitPower = 4;
      ps.gravity = new Vector3(0, -7, 0);
      ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      ps.stop();
      this.systems.push(ps);
    }
  }

  burst(position, { count = 30, color = [1, 1, 1], power = 4, size = 0.5, life = 0.7, additive = false } = {}) {
    const ps = this.systems[this.index];
    this.index = (this.index + 1) % this.systems.length;
    ps.stop();
    ps.reset();
    ps.emitter = position.clone();
    ps.manualEmitCount = count;
    ps.minEmitPower = power * 0.35;
    ps.maxEmitPower = power;
    ps.minSize = size * 0.25;
    ps.maxSize = size;
    ps.minLifeTime = life * 0.45;
    ps.maxLifeTime = life;
    ps.color1 = new Color4(color[0], color[1], color[2], 0.85);
    ps.color2 = new Color4(Math.min(1, color[0] + 0.2), Math.min(1, color[1] + 0.2), Math.min(1, color[2] + 0.2), 0.65);
    ps.colorDead = new Color4(color[0], color[1], color[2], 0);
    ps.blendMode = additive ? ParticleSystem.BLENDMODE_ONEONE : ParticleSystem.BLENDMODE_STANDARD;
    ps.start();
  }
}

export class Vfx {
  constructor(scene) {
    this.scene = scene;
    this.softTexture = radialTexture(scene, 'soft_particle');
    this.sparkTexture = radialTexture(scene, 'spark_particle', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.dust = new BurstPool(scene, 'dust', this.softTexture, 5);
    this.spark = new BurstPool(scene, 'spark', this.sparkTexture, 4);
    this.transients = [];
  }

  impact(position, color, strength = 1) {
    this.dust.burst(position, { count: Math.round(24 * strength), color, power: 3.5 + strength * 2, size: 0.45 + strength * 0.18, life: 0.75 });
  }

  sparks(position, color, count = 28, power = 6) {
    this.spark.burst(position, { count, color, power, size: 0.24, life: 0.45, additive: true });
  }

  ring(position, color, maxScale = 5, duration = 0.45) {
    const material = new StandardMaterial('ring_mat', this.scene);
    material.emissiveColor = new Color3(color[0], color[1], color[2]);
    material.diffuseColor = Color3.Black();
    material.alpha = 0.75;
    material.disableLighting = true;
    const mesh = MeshBuilder.CreateTorus('shock_ring', { diameter: 1.6, thickness: 0.07, tessellation: 48 }, this.scene);
    mesh.material = material;
    mesh.position = position.clone();
    mesh.position.y = Math.max(0.12, position.y + 0.08);
    mesh.rotation.x = Math.PI / 2;
    this.transients.push({ mesh, material, age: 0, duration, maxScale, kind: 'ring' });
  }

  flash(position, color, scale = 1.8, duration = 0.22) {
    const material = new StandardMaterial('flash_mat', this.scene);
    material.emissiveColor = new Color3(color[0], color[1], color[2]);
    material.diffuseColor = Color3.Black();
    material.alpha = 0.85;
    material.disableLighting = true;
    const mesh = MeshBuilder.CreateSphere('power_flash', { diameter: 1, segments: 12 }, this.scene);
    mesh.material = material;
    mesh.position = position.clone();
    this.transients.push({ mesh, material, age: 0, duration, maxScale: scale, kind: 'flash' });
  }

  update(dt) {
    for (let i = this.transients.length - 1; i >= 0; i -= 1) {
      const item = this.transients[i];
      item.age += dt;
      const t = Math.min(1, item.age / item.duration);
      if (item.kind === 'ring') {
        const s = 0.2 + item.maxScale * (1 - Math.pow(1 - t, 2));
        item.mesh.scaling.set(s, s, s);
        item.material.alpha = 0.75 * (1 - t);
      } else {
        const s = 0.3 + item.maxScale * Math.sin(t * Math.PI);
        item.mesh.scaling.set(s, s, s);
        item.material.alpha = 0.85 * (1 - t);
      }
      if (t >= 1) {
        item.mesh.dispose();
        item.material.dispose();
        this.transients.splice(i, 1);
      }
    }
  }
}
