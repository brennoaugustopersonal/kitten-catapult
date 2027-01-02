import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import type { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoaderAnimation.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_emissive_strength.js';

export function createAssetManager(scene: Scene) {
  const containers = new Map<string, Promise<AssetContainer>>();

  function load(file: `${string}.glb`): Promise<AssetContainer> {
    const cached = containers.get(file);
    if (cached) return cached;

    const pending = LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/export/${file}`, scene)
      .catch((error: unknown) => {
        containers.delete(file);
        throw error;
      });
    containers.set(file, pending);
    return pending;
  }

  return { load };
}
