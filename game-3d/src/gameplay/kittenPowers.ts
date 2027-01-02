import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import type { createAudio } from '../presentation/audio';
import type { createVfx } from '../presentation/vfx';
import type { ImpactSystem } from './impacts';
import type { KittenId } from './types';

export const POWER_NAMES: Record<KittenId, string> = {
  ginger: 'Super Meow', snowy: 'Turbo', shadow: 'Yarn Explosion',
};

export function createKittenPowers(impacts: ImpactSystem, vfx: ReturnType<typeof createVfx>, audio: ReturnType<typeof createAudio>,
  meter: (charged: boolean) => void, activated: (id: KittenId, mega: boolean, bonus: number) => void) {
  let charged = false;
  const velocity = Vector3.Zero();
  return {
    charge() {
      charged = true;
      meter(true);
    },
    activate(id: KittenId, body: PhysicsBody, position: Vector3, direction: Vector3): boolean {
      const mega = charged;
      if (mega) {
        charged = false;
        meter(false);
      }
      if (id === 'ginger') {
        impacts.burst(position, mega ? 12 : 8, mega ? 40 : 27, body);
      } else if (id === 'snowy') {
        body.getLinearVelocityToRef(velocity);
        const boost = mega ? 25.6 : 16;
        velocity.x += direction.x * boost;
        velocity.z += direction.z * boost;
        body.setLinearVelocity(velocity);
      } else {
        impacts.burst(position, mega ? 13.5 : 7.5, mega ? 60 : 38, body);
      }
      audio.play(id, mega);
      if (mega) audio.play('yarn');
      vfx.power(id, position, mega);
      activated(id, mega, mega ? 500 : 0);
      return id === 'shadow';
    },
  };
}
