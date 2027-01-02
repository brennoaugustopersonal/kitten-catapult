import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';

const VERTEX = `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec3 point;
varying vec2 map;
void main() {
  point = position;
  map = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

function paint(scene: Scene, name: string, fragment: string, transparent = false) {
  return new ShaderMaterial(name, scene, { vertexSource: VERTEX, fragmentSource: fragment }, {
    attributes: ['position', 'uv'],
    uniforms: ['worldViewProjection', 'time'],
    needAlphaBlending: transparent,
  });
}

export function createSky(scene: Scene) {
  const sky = CreateSphere('peach-horizon-dome', { diameter: 380, segments: 20, sideOrientation: Mesh.BACKSIDE }, scene);
  sky.material = paint(scene, 'blue silk and peach horizon', `
    varying vec3 point;
    void main() {
      vec3 direction = normalize(point);
      float h = max(0.0, direction.y);
      vec3 color = mix(vec3(1.0, .91, .77), vec3(.56, .88, 1.0), smoothstep(.0, .17, h));
      color = mix(color, vec3(.27, .68, .98), smoothstep(.15, .75, h));
      float sun = max(0.0, dot(direction, normalize(vec3(.54, .42, .73))));
      color += vec3(.13, .09, .045) * pow(sun, 17.0);
      color = mix(color, vec3(1.0, .97, .81), smoothstep(.997, .999, sun));
      gl_FragColor = vec4(color, 1.0);
    }`);
  sky.infiniteDistance = true;
  sky.isPickable = false;
}

export function createCloudShadows(scene: Scene, ground: Mesh) {
  const shadow = new Mesh('drifting cloud shadows', scene);
  ground.geometry!.applyToMesh(shadow);
  shadow.position.y += 0.04;
  shadow.isPickable = false;
  const shade = paint(scene, 'soft projected cotton shadows', `
    uniform float time;
    varying vec3 point;
    void main() {
      vec2 p = (point.xz - vec2(time * .76, time * .33)) / vec2(37.0, 29.0);
      vec2 f = fract(p) - .5;
      float a = length((f + vec2(.12, .01)) * vec2(2.2, 3.5));
      float b = length((f - vec2(.12, .06)) * vec2(2.8, 4.0));
      float cloud = 1.0 - smoothstep(.38, .83, min(a, b));
      gl_FragColor = vec4(.24, .38, .30, cloud * .26);
    }`, true);
  shadow.material = shade;
  shadow.freezeWorldMatrix();
  return (time: number) => shade.setFloat('time', time);
}

function pondCenter(z: number) { return 10.6 + 1.5 * Math.sin((z - 18) * .28); }
export const WATER_HEIGHT = .027;

export function pondRadius(x: number, z: number) {
  return Math.hypot((x - pondCenter(z)) / 5.8, (z - 18) / 11.7);
}

export function touchesPond(x: number, y: number, z: number) {
  return y <= WATER_HEIGHT && pondRadius(x, z) < 1;
}

export function createPond(scene: Scene) {
  const mesh = new Mesh('turquoise yarn creek', scene);
  const positions = [pondCenter(18), WATER_HEIGHT, 18], uvs = [0, 0], indices = [];
  for (let i = 0; i < 64; i++) {
    const t = i * Math.PI / 32;
    const x = Math.cos(t), y = Math.sin(t), z = 18 + 11.7 * y;
    positions.push(pondCenter(z) + x * 5.8, WATER_HEIGHT, z);
    uvs.push(x, y);
    indices.push(0, i + 1, (i + 1) % 64 + 1);
  }
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.indices = indices;
  geometry.uvs = uvs;
  geometry.applyToMesh(mesh);
  const water = paint(scene, 'rippling teal and stitched foam', `
    uniform float time;
    varying vec3 point;
    varying vec2 map;
    void main() {
      float bank = length(map);
      float sparkle = sin(point.z * 4.1 + sin(point.x * 2.2 + time) - time * 2.5);
      float current = sin(point.z * 1.18 + point.x * .45 - time * 1.18);
      vec3 water = mix(vec3(.07,.57,.65), vec3(.25,.83,.76), smoothstep(.15, .99, bank) + current * .11);
      water += vec3(.24,.31,.23) * pow(max(0., sparkle), 16.) * pow(max(0., sin(point.x * 1.9 + time * .6)), 6.);
      float lace = .962 + .009 * sin(point.z * 3.4 + time * 2.1) + .009 * current;
      float foam = (1. - smoothstep(.004,.019,abs(bank - lace))) * (.63 + .28 * current);
      gl_FragColor = vec4(mix(water, vec3(.89, 1., .92), foam), 1.);
    }`);
  water.backFaceCulling = false;
  mesh.material = water;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return (time: number) => water.setFloat('time', time);
}
