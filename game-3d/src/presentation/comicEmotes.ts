import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';

type Emote = 'tease' | 'panic' | 'aim-panic' | 'dizzy' | 'kitten';
export const AIM_PANIC_RADIUS = 3.8;
export type Speak = (anchor: TransformNode, text: string, height: number, kind: Emote) => void;

export function createComicEmotes(scene: Scene, layer: HTMLElement) {
  const slots = Array.from({ length: 10 }, () => {
    const label = document.createElement('span');
    label.hidden = true;
    layer.append(label);
    return { label, anchor: null as TransformNode | null, height: 0, life: 0, kind: 'tease' as Emote };
  });
  const point = Vector3.Zero(), screen = Vector3.Zero();
  const viewport = new Viewport(0, 0, 0, 0);
  const duration = 1.05;
  const maxDistanceSquared = 60 ** 2;
  const speak: Speak = (anchor, text, height, kind) => {
    const slot = slots.find((entry) => entry.anchor === anchor) ?? slots.reduce((a, b) => a.life <= b.life ? a : b);
    slot.anchor = anchor;
    slot.life = duration;
    slot.height = height;
    slot.kind = kind;
    slot.label.className = `comic-emote comic-${kind === 'aim-panic' ? 'panic' : kind}`;
    slot.label.textContent = text;
    slot.label.hidden = true;
  };
  return {
    speak,
    update(dt: number, aiming: boolean, contact: Vector3 | null) {
      viewport.width = layer.clientWidth;
      viewport.height = layer.clientHeight;
      const camera = scene.activeCamera;
      if (!camera) return;
      for (const slot of slots) {
        if (!slot.anchor) continue;
        slot.life -= dt;
        if (slot.life <= 0 || slot.anchor.isDisposed()) {
          slot.anchor = null;
          slot.label.hidden = true;
          continue;
        }
        const age = duration - slot.life;
        slot.anchor.computeWorldMatrix();
        point.copyFrom(slot.anchor.getAbsolutePosition());
        const visibleInAim = slot.kind === 'aim-panic' && contact !== null &&
          Vector3.DistanceSquared(point, contact) <= AIM_PANIC_RADIUS ** 2;
        const distance = Vector3.DistanceSquared(point, camera.globalPosition);
        point.y += slot.height + age * .64;
        Vector3.ProjectToRef(point, Matrix.IdentityReadOnly, scene.getTransformMatrix(), viewport, screen);
        slot.label.hidden = (aiming ? !visibleInAim : slot.kind === 'aim-panic') ||
          distance > maxDistanceSquared || screen.z < 0 || screen.z > 1 ||
          screen.x < 34 || screen.x > viewport.width - 34 || screen.y < 58 || screen.y > viewport.height - 70;
        if (slot.label.hidden) continue;
        const scale = Math.min(1.06, .72 + age * 3) + Math.sin(age * 13) * .045;
        slot.label.style.opacity = String(Math.min(1, slot.life * 5));
        slot.label.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-100%) rotate(-7deg) scale(${scale})`;
      }
    },
  };
}
