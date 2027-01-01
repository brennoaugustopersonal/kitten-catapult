import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math';
import { ASSET_PATH } from './config.js';

function collectParts(root) {
  const parts = new Map();
  const visit = (node) => {
    if (!parts.has(node.name)) parts.set(node.name, node);
    if (node.getChildren) node.getChildren().forEach(visit);
  };
  visit(root);
  return parts;
}

export class AssetLibrary {
  constructor(scene) {
    this.scene = scene;
    this.containers = new Map();
    this.flatMaterials = new Map();
  }

  async load(names, onProgress = () => {}) {
    let completed = 0;
    await Promise.all(names.map(async (name) => {
      const container = await SceneLoader.LoadAssetContainerAsync(ASSET_PATH, `${name}.glb`, this.scene, undefined, '.glb');
      this.containers.set(name, container);
      completed += 1;
      onProgress(completed / names.length, name);
    }));
  }

  instantiate(name, { instanced = true, parent = null, prefix = '' } = {}) {
    const container = this.containers.get(name);
    if (!container) throw new Error(`Asset not loaded: ${name}`);
    for (const material of container.materials || []) {
      if (material.getClassName?.() !== 'PBRMaterial') continue;
      if (!this.flatMaterials.has(material.name)) {
        const flat = new StandardMaterial(`${material.name}_flat`, this.scene);
        flat.diffuseColor = material.albedoColor?.clone?.() || Color3.White();
        flat.emissiveColor = flat.diffuseColor.scale(0.72);
        flat.specularColor = Color3.Black();
        flat.alpha = material.alpha ?? 1;
        flat.disableLighting = false;
        flat.freeze();
        this.flatMaterials.set(material.name, flat);
      }
      const flat = this.flatMaterials.get(material.name);
      for (const mesh of container.meshes || []) {
        if (mesh.material === material) mesh.material = flat;
      }
    }
    const entries = container.instantiateModelsToScene((sourceName) => sourceName, false, {
      doNotInstantiate: !instanced
    });
    const root = new TransformNode(`${prefix}${name}_instance`, this.scene);
    for (const node of entries.rootNodes) {
      node.parent = root;
    }
    if (parent) root.parent = parent;
    return {
      name,
      root,
      entries,
      parts: collectParts(root),
      dispose: () => {
        root.dispose();
        entries.dispose();
      }
    };
  }
}
