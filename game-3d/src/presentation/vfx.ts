import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { KittenId } from '../gameplay/types';
import { BARREL_RADIUS, type WorldFeedback } from '../gameplay/worldBuilder';
import { WATER_HEIGHT } from './valleyAtmosphere';

const BURSTS = {
  wood: ['#E1A366', 1.3, 0.47, 0.059, 0.135, 2.2],
  stone: ['#AD9DAF', 0.95, 0.14, 0.115, 0.165, 4.3],
  glass: ['#79F2F0', 1.3, 0.14, 0.27, 0.041, 3.9],
  ice: ['#C6EDFF', 1.15, 0.11, 0.26, 0.11, 3.6],
  barrel: ['#FC9D55', 2.6, 0.24, 0.26, 0.23, 3.8],
  mouse: ['#FFDE76', 1.1, 0.22, 0.44, 0.58, 0.4],
  yarn: ['#FF43B8', 1.0, 0.21, 0.26, 0.25, 0],
  wave: ['#DCABE1', 0, 0, 0, 0, 0],
  ginger: ['#F5C470', 0.85, 0.22, 0.32, 0.48, 0.9],
  snowy: ['#39E5F5', 0, 0, 0, 0, 0],
  shadow: ['#B38CF6', 3.25, 0.30, 0.52, 0.70, 3.8],
} as const;
type Kind = keyof typeof BURSTS;
type Party = 'pickup' | 'mega' | 'victory';
export type TactileEffect = 'greeting' | 'tension' | 'dust' | 'splash';

export function createVfx(scene: Scene, layer: HTMLElement) {
  function material(name: string, color: string, lit: boolean, alpha = 1) {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    if (!lit) {
      mat.disableLighting = true;
      mat.emissiveColor.copyFrom(mat.diffuseColor);
    }
    mat.specularColor.setAll(name === 'vfx-glass' ? .86 : name === 'vfx-ice' ? .54 : 0);
    mat.alpha = alpha;
    if (name === 'vfx-glass') mat.emissiveColor.set(.07, .22, .23);
    mat.freeze();
    return mat;
  }
  const materials = new Map(Object.entries(BURSTS).map(([kind, [color]]) =>
    [kind, material(`vfx-${kind}`, color, ['wood', 'stone', 'glass', 'ice'].includes(kind))]));
  const chroma = ['#FF49B5', '#39E8E8', '#FFDC58'].map((color, i) => material(`chroma-vfx-${i}`, color, false));
  const breeze = material('cream flight streaks', '#FFF4D8', false);
  const dustMaterials = ['#FFF9ED', '#FFE4B8'].map((color, i) => material(`impact-dust-${i}`, color, false, .79));
  const waveMaterial = material('hollow impact light', '#FFCB75', false, .64);
  const waveChroma = ['#F765C9', '#6BFFED', '#FFE08D'].map((color, i) => material(`shockwave-chroma-${i}`, color, false, .65));
  const partyColors = ['#FF36AE', '#26E9FF', '#FFDF38', '#A9F347', '#FF725C'].map(Color3.FromHexString);
  const cards = CreateBox('party-confetti', { width: .22, height: .008, depth: .37 }, scene);
  cards.material = material('party confetti paper', '#FFFFFF', false);
  cards.isPickable = false;
  cards.alwaysSelectAsActiveMesh = true;
  cards.setEnabled(false);
  const paper = Array.from({ length: 120 }, () => ({
    life: 0, size: 1, color: 0, position: Vector3.Zero(), velocity: Vector3.Zero(), spin: Vector3.Zero(), angle: Vector3.Zero(),
  }));
  const paperMatrices = new Float32Array(paper.length * 16), paperColors = new Float32Array(paper.length * 4);
  cards.thinInstanceSetBuffer('matrix', paperMatrices, 16, false);
  cards.thinInstanceSetBuffer('color', paperColors, 4, false);
  const cardScale = Vector3.One(), cardRotation = Quaternion.Identity(), cardMatrix = Matrix.Identity();
  let paperNext = 0;

  function confetti(kind: Party, origin: Vector3) {
    const count = kind === 'victory' ? 60 : kind === 'mega' ? 42 : 9;
    const strength = kind === 'pickup' ? .57 : 1;
    for (let i = 0; i < count; i++) {
      const card = paper[paperNext++ % paper.length];
      const angle = i * 2.39996;
      const speed = (2 + Math.random() * 5) * strength;
      card.position.copyFrom(origin);
      if (kind === 'victory') {
        card.position.addInPlaceFromFloats(Math.cos(angle) * 2.3, 2.3 + Math.random(), Math.sin(angle) * 2.3);
      }
      card.velocity.set(Math.cos(angle) * speed, (3 + Math.random() * 6) * strength, Math.sin(angle) * speed);
      card.spin.set(5 + Math.random() * 7, (Math.random() - .5) * 12, (Math.random() - .5) * 16);
      card.angle.set(angle, angle * .69, angle * .33);
      card.size = (.62 + Math.random() * .68) * (kind === 'pickup' ? .70 : 1);
      card.life = (kind === 'victory' ? 1.9 : kind === 'mega' ? 1.35 : .65) + Math.random() * .6;
      card.color = paperNext % partyColors.length;
    }
  }

  function updateConfetti(dt: number) {
    let count = 0;
    const drag = Math.exp(-1.5 * dt);
    for (const card of paper) {
      if (card.life <= 0) continue;
      card.life -= dt;
      if (card.life <= 0) continue;
      card.velocity.scaleInPlace(drag).y -= 9 * dt;
      card.angle.addInPlaceFromFloats(card.spin.x * dt, card.spin.y * dt, card.spin.z * dt);
      card.position.addInPlaceFromFloats((card.velocity.x + Math.sin(card.angle.x) * .75) * dt,
        card.velocity.y * dt, card.velocity.z * dt);
      const size = card.size * Math.min(1, card.life * 4);
      cardScale.set(size, size, size);
      Quaternion.RotationYawPitchRollToRef(card.angle.y, card.angle.x, card.angle.z, cardRotation);
      Matrix.ComposeToRef(cardScale, cardRotation, card.position, cardMatrix);
      cardMatrix.copyToArray(paperMatrices, count * 16);
      const { r, g, b } = partyColors[card.color];
      const offset = count++ * 4;
      paperColors[offset] = r;
      paperColors[offset + 1] = g;
      paperColors[offset + 2] = b;
      paperColors[offset + 3] = 1;
    }
    cards.setEnabled(count !== 0);
    cards.thinInstanceCount = count;
    if (!count) return;
    cards.thinInstanceBufferUpdated('matrix');
    cards.thinInstanceBufferUpdated('color');
  }
  const dustStock = CreateSphere('impact-dust-stock', { segments: 4 }, scene);
  dustStock.setEnabled(false);
  const star = new VertexData();
  star.positions = [0, 0, 0];
  star.indices = [];
  star.normals = [0, 0, -1];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * i / 5;
    const radius = i % 2 ? 0.37 : 0.78;
    star.positions.push(Math.sin(angle) * radius, Math.cos(angle) * radius, 0);
    star.normals.push(0, 0, -1);
    star.indices.push(0, i + 1, (i + 1) % 10 + 1, 0, (i + 1) % 10 + 1, i + 1);
  }
  function store<T extends Mesh>(mesh: T) {
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }
  const shapes = {
    plank: store(CreateBox('splinter-stock', {}, scene)),
    shard: store(CreatePolyhedron('glass-sliver', { type: 0 }, scene)),
    crystal: store(CreatePolyhedron('ice-crystal', { type: 1 }, scene)),
    pebble: store(CreatePolyhedron('stone-pebble', { type: 2 }, scene)),
    puff: store(CreatePolyhedron('yarn-puff', { type: 3 }, scene)),
    loop: store(CreateTorus('wool-loop', { diameter: 1, thickness: .27, tessellation: 9 }, scene)),
    sparkle: store(new Mesh('impact-star', scene)),
  };
  star.applyToMesh(shapes.sparkle);
  const soap = material('water foam', '#EFFFFF', false, .82);
  const drops = material('turquoise droplets', '#55EBDD', false);
  const glints = material('honey glints', '#FFF1A2', false);
  const tactileSlots = Array.from({ length: 6 }, (_, i) => {
    const ring = store(CreateTorus(`surface-ripple-${i}`, { diameter: 1, thickness: .065, tessellation: 24 }, scene));
    const particles = Array.from({ length: 8 }, (_, j) => ({
      mesh: store(new Mesh(`tactile-particle-${i}-${j}`, scene)), velocity: Vector3.Zero(),
    }));
    return { ring, particles, origin: Vector3.Zero(), life: 0, duration: 0, kind: 'dust' as TactileEffect };
  });
  let tactileNext = 0;

  function tactile(kind: TactileEffect, origin: Vector3) {
    const slot = tactileSlots[tactileNext++ % tactileSlots.length];
    const splash = kind === 'splash', dust = kind === 'dust';
    slot.origin.copyFrom(origin);
    if (splash) slot.origin.y = WATER_HEIGHT;
    slot.kind = kind;
    slot.life = slot.duration = splash ? .56 : dust ? .32 : kind === 'tension' ? .17 : .43;
    slot.ring.setEnabled(splash);
    if (splash) {
      slot.ring.material = soap;
      slot.ring.position.copyFrom(slot.origin).y += .045;
      slot.ring.scaling.setAll(.16);
    }
    const stock = splash ? shapes.crystal : dust ? dustStock : shapes.sparkle;
    for (const [i, particle] of slot.particles.entries()) {
      const { mesh, velocity } = particle;
      mesh.setEnabled(false);
      if (i >= (splash ? 8 : kind === 'tension' ? 4 : 6)) continue;
      stock.geometry!.applyToMesh(mesh);
      mesh.material = splash ? (i % 3 ? drops : soap) : dust ? dustMaterials[i % 2] : glints;
      const angle = i * 2.39996;
      const speed = (splash ? 2.8 : dust ? 1.35 : kind === 'tension' ? 1.8 : 2.5) * (.68 + Math.random() * .65);
      velocity.set(Math.cos(angle) * speed, splash ? 2.1 + Math.random() * 2.4 : dust ? .65 : 1.1 + Math.random(), Math.sin(angle) * speed);
      mesh.position.copyFrom(slot.origin);
      mesh.scaling.setAll(.03);
      mesh.setEnabled(true);
    }
  }

  function updateTactile(dt: number) {
    for (const slot of tactileSlots) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      const { ring, particles, origin, kind, duration, life } = slot;
      const t = Math.min(1, 1 - life / duration), age = t * duration;
      if (ring.isEnabled()) {
        const spread = .20 + t * 2.5;
        ring.scaling.set(spread, .76 * (1 - t), spread);
        if (life <= 0) ring.setEnabled(false);
      }
      for (const { mesh, velocity } of particles) {
        if (!mesh.isEnabled()) continue;
        if (life <= 0) { mesh.setEnabled(false); continue; }
        mesh.position.set(origin.x + velocity.x * age, origin.y + velocity.y * age -
          (kind === 'splash' ? 6 : 1) * age ** 2, origin.z + velocity.z * age);
        mesh.rotation.set(kind === 'dust' ? 0 : age * 7, age * 12, age * 8);
        mesh.scaling.setAll((kind === 'splash' ? .22 : kind === 'dust' ? .38 : .21) * Math.sin(Math.PI * t ** .53));
      }
    }
  }
  function shape(kind: Kind, index: number): keyof typeof shapes {
    if (kind === 'wood') return 'plank';
    if (kind === 'stone') return 'pebble';
    if (kind === 'glass') return 'shard';
    if (kind === 'ice') return 'crystal';
    if (kind === 'mouse') return 'sparkle';
    if ((kind === 'shadow' || kind === 'yarn') && index % 2) return 'loop';
    return 'puff';
  }
  const debrisSlots = 10;
  const slots = Array.from({ length: debrisSlots + 2 }, (_, index) => {
    const particles = Array.from({ length: 7 }, (_, i) => {
      const mesh = store(new Mesh(`debris-${index}-${i}`, scene));
      shapes.puff.geometry!.applyToMesh(mesh);
      return { mesh, velocity: Vector3.Zero(), spin: Vector3.Zero(), size: 0, gravity: 0 };
    });
    const dust = Array.from({ length: 3 }, (_, i) => {
      const mesh = store(new Mesh(`impact-dust-${index}-${i}`, scene));
      dustStock.geometry!.applyToMesh(mesh);
      mesh.material = dustMaterials[i % 2];
      return { mesh, offset: Vector3.Zero(), size: 0 };
    });
    const rings = Array.from({ length: 3 }, (_, i) =>
      store(CreateTorus(`burst-ring-${index}-${i}`, { diameter: 1, thickness: .044, tessellation: 40 }, scene)));
    const label = document.createElement('span');
    label.className = 'score-popup';
    label.hidden = true;
    layer.append(label);
    return { particles, dust, rings, label, life: 0, origin: Vector3.Zero(), kind: 'wood' as Kind, mega: false, radius: 0 };
  });
  const comboLabel = document.createElement('span');
  comboLabel.className = 'score-popup combat-callout combo-callout';
  comboLabel.hidden = true;
  layer.append(comboLabel);
  const comboOrigin = Vector3.Zero();
  const trail = Array.from({ length: 14 }, (_, i) => ({
    mesh: store(CreatePolyhedron(`flight-trail-${i}`, { type: 1 }, scene)), life: 0, boosted: false,
  }));
  const viewport = new Viewport(0, 0, 0, 0);
  const projected = Vector3.Zero(), labelPoint = Vector3.Zero();
  const trailOrigin = Vector3.Zero();
  let next = 0, trailNext = 0, trailTime = 0, trailTimer = 0, trailMega = false;
  let flying = false, comboTimer = 0, comboCount = 0;

  function emit(kind: Kind, position: Vector3, score: number, mega = false, radius = 0) {
    const slot = slots[mega ? debrisSlots + 1 : kind === 'barrel' ? debrisSlots : next++ % debrisSlots];
    slot.origin.copyFrom(position);
    slot.life = 0.90;
    slot.kind = kind;
    slot.mega = mega;
    slot.radius = radius;
    const burst = BURSTS[kind];
    const weight = mega ? 1.5 : kind === 'barrel' ? 1.3 : 1;
    for (let i = 0; i < slot.particles.length; i++) {
      const particle = slot.particles[i];
      const sparkle = radius > 2 && (i < 3 || kind === 'wave' || kind === 'ginger');
      const angle = i * 2.4 + Math.random() * .9;
      const speed = (1.2 + Math.random() * 2.2) * Math.max(.8, burst[1]) * weight;
      particle.velocity.set(Math.cos(angle) * speed, (1.7 + Math.random() * 3.5) * weight, Math.sin(angle) * speed);
      particle.spin.set((Math.random() - .5) * 17, (Math.random() - .5) * 20, (Math.random() - .5) * 23);
      particle.gravity = kind === 'mouse' || sparkle ? 3 : 8 + 5 * Math.random();
      particle.size = (.60 + Math.random() * .9) * weight;
      particle.mesh.setEnabled(false);
      shapes[sparkle ? 'sparkle' : shape(kind, i)].geometry!.applyToMesh(particle.mesh);
      particle.mesh.material = mega || kind === 'yarn' ? chroma[i % 3] : materials.get(kind)!;
      particle.mesh.position.copyFrom(position);
      particle.mesh.scaling.setAll(0.02);
      particle.mesh.setEnabled(kind !== 'snowy');
    }
    for (let i = 0; i < slot.dust.length; i++) {
      const puff = slot.dust[i];
      const angle = Math.random() * Math.PI * 2;
      const drift = (.3 + Math.random() * .5) * weight;
      puff.offset.set(Math.cos(angle) * drift, .32 + Math.random() * .5, Math.sin(angle) * drift);
      puff.size = (.20 + Math.random() * .23) * weight;
      puff.mesh.position.copyFrom(position);
      puff.mesh.scaling.setAll(.02);
      puff.mesh.setEnabled(kind !== 'snowy' && kind !== 'yarn' && kind !== 'wave');
    }
    for (let i = 0; i < slot.rings.length; i++) {
      const ring = slot.rings[i];
      ring.material = mega ? waveChroma[i] : waveMaterial;
      ring.position.copyFrom(position).y += .33 + i * .13;
      ring.scaling.setAll(0.12);
      ring.setEnabled(radius > 0 && (mega || i === 0 || (i === 1 && kind !== 'yarn')));
    }
    const callout = mega ? 'MEGA!' : kind === 'barrel' ? 'BOOM!' : '';
    slot.label.classList.toggle('combat-callout', Boolean(callout));
    slot.label.classList.toggle('mega-callout', mega);
    slot.label.textContent = callout ? `${callout} +${score}` : score ? `+${score}` : '';
    slot.label.hidden = !callout && !score;
  }

  const show: WorldFeedback = (kind, position, score) => {
    emit(kind, position, score ?? 0, false, kind === 'wave' ? 4.7 : kind === 'barrel' ? BARREL_RADIUS : kind === 'yarn' ? 1.2 : 0);
    if (kind === 'yarn') confetti('pickup', position);
    if (kind !== 'mouse' || !score) return;
    comboCount = comboTimer > 0 ? comboCount + 1 : 1;
    comboTimer = .78;
    if (comboCount < 2) return;
    comboOrigin.copyFrom(position);
    comboLabel.textContent = `COMBO x${comboCount}!`;
    comboLabel.hidden = false;
  };

  function float(label: HTMLElement, origin: Vector3, t: number, shout: boolean, rise: number) {
    labelPoint.copyFrom(origin).y += rise + t * 1.65;
    Vector3.ProjectToRef(labelPoint, Matrix.IdentityReadOnly, scene.getTransformMatrix(), viewport, projected);
    const scale = shout ? 1 + Math.sin(Math.min(1, t * 3) * Math.PI) * .23 : 1;
    label.style.opacity = String(projected.z < 0 || projected.z > 1 ? 0 : Math.min(1, (1 - t) * 3));
    label.style.transform = `translate(${projected.x}px, ${projected.y}px) translate(-50%, -50%) rotate(${shout ? -7 : 0}deg) scale(${scale})`;
  }

  return {
    show,
    tactile,
    celebrate(position: Vector3) { confetti('victory', position); },
    power(id: KittenId, position: Vector3, mega: boolean) {
      if (mega) confetti('mega', position);
      if (id === 'snowy') {
        trailTime = mega ? 1.1 : 0.72;
        trailTimer = 0;
        trailMega = mega;
        trailOrigin.copyFrom(position);
      }
      emit(id, position, mega ? 500 : 0, mega,
        id === 'ginger' ? (mega ? 12 : 8) : id === 'shadow' ? (mega ? 13.5 : 7.5) : 0);
    },
    update(dt: number, flight: Vector3 | null) {
      updateConfetti(dt);
      updateTactile(dt);
      viewport.width = layer.clientWidth;
      viewport.height = layer.clientHeight;
      comboTimer = Math.max(0, comboTimer - dt);
      if (!comboLabel.hidden) {
        float(comboLabel, comboOrigin, 1 - comboTimer / .78, true, 3);
        if (!comboTimer) comboLabel.hidden = true;
      }
      if (flight) {
        if (!flying) trailOrigin.copyFrom(flight);
        trailTime = Math.max(0, trailTime - dt);
        trailTimer -= dt;
        if (Vector3.DistanceSquared(flight, trailOrigin) > .045 && trailTimer <= 0) {
          const i = trailNext++ % trail.length;
          const dot = trail[i];
          dot.boosted = trailTime > 0;
          dot.life = dot.boosted ? .34 : .21;
          dot.mesh.material = dot.boosted ? (trailMega ? chroma[i % 3] : materials.get('snowy')!) : breeze;
          const yaw = Math.atan2(flight.x - trailOrigin.x, flight.z - trailOrigin.z);
          const spread = (i % 2 ? -1 : 1) * (dot.boosted ? .48 : .82);
          dot.mesh.position.set(flight.x + Math.cos(yaw) * spread, flight.y - .29 + i % 3 * .23, flight.z - Math.sin(yaw) * spread);
          dot.mesh.rotation.y = yaw;
          dot.mesh.setEnabled(true);
          trailOrigin.copyFrom(flight);
          trailTimer = dot.boosted ? .03 : .055;
        }
      } else {
        trailTime = trailTimer = 0;
      }
      flying = flight !== null;
      for (const dot of trail) {
        if (dot.life <= 0) continue;
        dot.life -= dt;
        const scale = Math.max(0.02, dot.life / (dot.boosted ? .34 : .21));
        const width = dot.boosted ? .085 : .039;
        dot.mesh.scaling.set(width * scale, width * scale, (dot.boosted ? .87 : .53) * scale);
        if (dot.life <= 0) dot.mesh.setEnabled(false);
      }
      for (const slot of slots) {
        if (slot.life <= 0) continue;
        slot.life -= dt;
        const t = 1 - Math.max(slot.life, 0) / 0.90;
        const burst = BURSTS[slot.kind];
        const zoom = slot.mega ? 1.72 : slot.kind === 'yarn' || slot.kind === 'mouse' ? 1 : 1.38;
        for (let i = 0; i < slot.particles.length; i++) {
          const { mesh, velocity, spin, size, gravity } = slot.particles[i];
          if (!mesh.isEnabled()) continue;
          if (t > 0.84) { mesh.setEnabled(false); continue; }
          const age = t * .9;
          mesh.position.set(slot.origin.x + velocity.x * age,
            slot.origin.y + velocity.y * age - .5 * gravity * age * age, slot.origin.z + velocity.z * age);
          mesh.rotation.set(age * spin.x, i + age * spin.y, age * spin.z);
          const scale = Math.max(.03, (1 - t) * 1.18) * zoom * size;
          const sparkle = slot.radius > 2 && (i < 3 || slot.kind === 'wave' || slot.kind === 'ginger');
          if (sparkle) mesh.scaling.setAll(scale * .65);
          else mesh.scaling.set(scale * burst[2], scale * burst[3], scale * burst[4]);
        }
        for (const { mesh, offset, size } of slot.dust) {
          if (!mesh.isEnabled()) continue;
          if (t >= .58) { mesh.setEnabled(false); continue; }
          const spread = .5 + t * 2.5;
          mesh.position.set(slot.origin.x + offset.x * spread,
            slot.origin.y + offset.y * spread, slot.origin.z + offset.z * spread);
          mesh.scaling.setAll(size * Math.sin(Math.PI * (t / .58) ** .55));
        }
        for (let i = 0; i < slot.rings.length; i++) {
          const ring = slot.rings[i];
          if (!ring.isEnabled()) continue;
          if (t > 0.88) { ring.setEnabled(false); continue; }
          const diameter = 0.15 + slot.radius * 2 * Math.max(0, (t - 0.04 * i)) / 0.88;
          const spread = diameter * (i === 1 && !slot.mega ? .78 : 1);
          ring.scaling.set(spread, Math.max(0.15, 1.28 - t), spread);
        }
        if (!slot.label.hidden) {
          const shout = slot.mega || slot.kind === 'barrel';
          float(slot.label, slot.origin, t, shout, shout ? 1.22 : .58);
          if (slot.life <= 0) slot.label.hidden = true;
        }
      }
    },
  };
}
