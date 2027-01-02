import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';

export function createAnimationController(groups: readonly AnimationGroup[]) {
  const clips = new Map(groups.map((group) => [group.name, group]));
  let active: AnimationGroup | undefined;

  return {
    play(name: string, loop = false): boolean {
      const next = clips.get(name);
      if (!next) return false;
      if (next === active && next.isPlaying && next.loopAnimation === loop) return true;

      active?.stop();
      active = next.start(loop);
      return true;
    },
    stop() {
      active?.stop();
      active = undefined;
    },
  };
}
