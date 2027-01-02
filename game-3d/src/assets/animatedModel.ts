import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { createAnimationController } from '../animation/animationController';

export function instantiateAnimatedModel(scene: Scene, asset: AssetContainer, name: string) {
  const entries = asset.instantiateModelsToScene((source) => source, false, { doNotInstantiate: true });
  const anchor = new TransformNode(name, scene);
  for (const root of entries.rootNodes) root.parent = anchor;
  const animation = createAnimationController(entries.animationGroups);
  return {
    anchor,
    animation,
    meshes: anchor.getChildMeshes().filter((mesh) => mesh.getTotalVertices() > 0),
    dispose() {
      animation.stop();
      entries.dispose();
      anchor.dispose();
    },
  };
}
