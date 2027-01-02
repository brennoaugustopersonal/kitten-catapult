import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';

export function configureLighting(scene: Scene) {
  scene.clearColor = new Color4(0.75, 0.88, 0.97, 1);
  const grade = scene.imageProcessingConfiguration;
  grade.contrast = 1.14;
  grade.exposure = 1.10;
  grade.toneMappingEnabled = true;
  grade.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;

  const sky = new HemisphericLight('sky-fill', Vector3.Up(), scene);
  sky.intensity = 0.89;
  sky.diffuse = Color3.FromHexString('#FAF4FF');
  sky.groundColor = Color3.FromHexString('#CEBC92');

  const sun = new DirectionalLight('sun', new Vector3(-1, -1.85, -1.25), scene);
  sun.position.set(24, 32, 15);
  sun.intensity = 1.02;
  sun.diffuse = Color3.FromHexString('#FFE9BB');
  sun.autoCalcShadowZBounds = true;
  return sun;
}
