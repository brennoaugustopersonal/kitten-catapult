import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Scene } from '@babylonjs/core/scene.js';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic.js';

const spec = JSON.parse(await readFile(new URL('../spec.json', import.meta.url), 'utf8'));
const output = new URL('../../' + spec.exportDirectory + '/', import.meta.url);
registerBuiltInLoaders();
const engine = new NullEngine();

try {
  for (const asset of Object.values(spec.assets)) {
    const scene = new Scene(engine);
    const container = await LoadAssetContainerAsync(await readFile(new URL(asset.file, output)), scene, {
      name: asset.file,
      pluginExtension: '.glb',
    });
    container.addAllToScene();
    assert.deepEqual(container.animationGroups.map(({ name }) => name), asset.clips, asset.file);
    assert.equal(container.skeletons.length, asset.bones ? 1 : 0, asset.file);
    if (asset.bones) {
      assert.deepEqual(container.skeletons[0].bones.map(({ name }) => name).sort(), [...asset.bones].sort(), asset.file);
    }
    for (const entry of [...container.meshes, ...container.transformNodes]) {
      entry.computeWorldMatrix(true);
      assert.ok(entry.getWorldMatrix().asArray().every(Number.isFinite), entry.name);
      assert.ok(entry.scaling.asArray().every((v) => Math.abs(Math.abs(v) - 1) < 1e-5), entry.name);
    }

    for (const name of asset.meshes ?? [asset.root + '_lod0']) {
      const base = scene.getNodeByName(name);
      assert.ok(base, name);
      const geometry = [...base.getChildMeshes(), base].filter((mesh) => mesh.getTotalVertices?.());
      assert.ok(geometry.length, name);
      const ground = Math.min(...geometry.map((mesh) => mesh.getBoundingInfo().boundingBox.minimumWorld.y));
      assert.ok(Math.abs(ground) < 1e-5, name + ': ground = ' + ground);
    }
    for (const name of asset.sockets) {
      const anchor = scene.getTransformNodeByName(name);
      assert.ok(anchor, name);
      assert.ok(anchor.getAbsolutePosition().y > 0, name);
      if (name === 'socket_muzzle') assert.ok(anchor.getAbsolutePosition().z > 0.5, 'Muzzle must face +Z in Babylon');
    }

    for (const group of container.animationGroups) {
      group.start(false);
      assert.ok(group.isPlaying && group.to > group.from, group.name);
      const moving = group.targetedAnimations.some(({ animation, target }) => {
        const property = animation.targetProperty;
        const first = animation.getKeys()[0].frame;
        group.goToFrame(first);
        const a = target[property].asArray();
        return animation.getKeys().slice(1).some(({ frame }) => {
          group.goToFrame(frame);
          return target[property].asArray().some((value, i) => Math.abs(value - a[i]) > 1e-5);
        });
      });
      assert.ok(moving, asset.file + ': ' + group.name + ' did not move its rig');
      group.stop();
    }
    console.log(asset.file + ': ' + asset.clips.length + ' AnimationGroups, ' + (asset.bones?.length ?? 0) + ' bones; import and pose checks passed');
    scene.dispose();
  }
} finally {
  engine.dispose();
}
