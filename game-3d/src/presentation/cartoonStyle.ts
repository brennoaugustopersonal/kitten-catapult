import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import '@babylonjs/core/Rendering/outlineRenderer.js';
import '@babylonjs/core/Shaders/outline.fragment.js';
import '@babylonjs/core/Shaders/outline.vertex.js';

const ink = Color3.FromHexString('#2a1b3d');

export function outlineInteractive(meshes: readonly AbstractMesh[], width: number) {
  for (const mesh of meshes) {
    if (!mesh.getTotalVertices()) continue;
    mesh.outlineColor.copyFrom(ink);
    mesh.outlineWidth = width;
    mesh.renderOutline = true;
  }
}

export function outlineAtDistance(anchor: TransformNode, meshes: readonly AbstractMesh[], width: number, distance: number) {
  const geometry = meshes.filter((mesh) => mesh.getTotalVertices() > 0);
  outlineInteractive(geometry, width);
  let outlined = true;
  const limit = distance * distance;
  return (camera: Vector3) => {
    if (anchor.isDisposed()) return;
    const visible = Vector3.DistanceSquared(anchor.position, camera) < limit;
    if (outlined === visible) return;
    outlined = visible;
    for (const mesh of geometry) mesh.renderOutline = visible;
  };
}
