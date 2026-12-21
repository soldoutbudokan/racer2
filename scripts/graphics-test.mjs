import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GRAPHICS, createGraphicsController, renderPixelRatio } from '../src/graphics.js';
import { makeForest } from '../src/scenery/forest/index.js';

for (const preset of Object.keys(GRAPHICS)) {
  for (const [w, h, dpr] of [[3840, 2160, 2], [1920, 1080, 1.25], [390, 844, 3]]) {
    const r = renderPixelRatio(w, h, dpr, preset);
    assert(w * h * r * r <= GRAPHICS[preset].pixels + 1);
    assert(r <= dpr);
  }
}
const applied = [];
const controller = createGraphicsController((preset, scale) => applied.push([preset, scale]));
for (let i = 0; i < 500; i++) controller.sample(16.7);
assert.equal(controller.preset, 'balanced', 'healthy frames preserve quality');
controller.sample(5000);
assert.equal(controller.preset, 'balanced', 'a suspended tab cannot lower quality');
for (let i = 0; i < 120; i++) controller.sample(16.7);
controller.sample(900);
for (let i = 0; i < 120; i++) controller.sample(16.7);
assert.equal(controller.preset, 'balanced', 'one long hitch between smooth frames cannot lower quality');
for (let i = 0; i < 300; i++) controller.sample(40);
assert.equal(controller.preset, 'performance', 'sustained slow frames lower quality');
for (let i = 0; i < 1500; i++) controller.sample(80);
assert.equal(controller.scale, 0.65, 'resolution has a readable floor');
controller.select('high');
for (let i = 0; i < 300; i++) controller.sample(80);
assert.equal(controller.preset, 'high', 'manual choice is respected');
controller.select('corrupt-setting');
assert.equal(controller.choice, 'auto');

// The forest: every site is planted once, and a view gets a model of each tree
// near its camera, in the place and at the size of the picture it stands in for.
const context = new Proxy({}, { get: (_t, key) => (key === 'getImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const parent = new THREE.Group(), planted = makeForest(parent, 'broadleaf'), { species } = planted;
const sites = [[0, -20], [6, -40], [-9, -60], [0, 30], [3, -400], [500, 500]].map(([x, z], i) => ({
  x, y: i / 4, z, kind: i % species.length, size: 0.8 + i / 10, slim: 1, yaw: i, up: new THREE.Vector3(0, 1, 0), tint: [0.9, 1.1, 0.7], crowd: i / 8 }));
planted.plant(sites);
parent.updateMatrixWorld(true);
const near = parent.children.filter((o) => o.name.startsWith('trees-near-')), batches = parent.children.filter((o) => !near.includes(o));
assert(batches.every((o) => o.isInstancedMesh && o.name.startsWith('trees-') && o.castShadow && o.customDepthMaterial));
const matrix = new THREE.Matrix4(), color = new THREE.Color(), read = (meshes) => meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => {
  mesh.getMatrixAt(i, matrix); mesh.getColorAt(i, color);
  return { at: matrix.elements.slice(12, 15), scale: new THREE.Vector3().setFromMatrixScale(matrix), color: color.clone(), mesh };
}));
const pictures = read(batches);
assert.equal(pictures.length, sites.length);
for (const s of sites) {
  const p = pictures.find((q) => q.at[0] === s.x && q.at[2] === s.z);
  assert(p, 'a planted tree keeps its place');
  // The three things packed into an instance colour come apart again.
  assert.equal(Math.floor(p.color.r / 4), s.kind); assert.equal(Math.floor(p.color.g / 4) / 8, s.crowd);
  s.tint.forEach((c, k) => assert(Math.abs(['r', 'g', 'b'].map((n) => p.color[n] % 4)[k] - c) < 1e-5));
  assert(Math.abs(p.scale.y - s.size * species[s.kind].height) < 1e-4);
}
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.6, 3000);
camera.position.set(0, 2.7, 0); camera.updateMatrixWorld();
let drawn = 0;
const renderer = { shadowMap: {}, getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 1, setClearColor() {}, setRenderTarget() {}, clear() {}, render() { drawn++; } };
planted.show(renderer, camera);
const once = drawn; planted.show(renderer, camera);
assert(once > 0 && drawn === once, 'pictures are drawn once');
const models = read(near);
assert.deepEqual(models.map((m) => m.at[2]).sort((a, b) => a - b), [-60, -40, -20], 'in view and in reach, and nothing else');
for (const m of models) {
  const s = sites.find((q) => q.z === m.at[2]);
  assert.equal(m.mesh.name, `trees-near-${species[s.kind].name}`);
  assert(Math.abs(m.scale.y - s.size) < 1e-4 && Math.abs(m.scale.x - s.size) < 1e-4);
}
camera.rotation.y = Math.PI; camera.updateMatrixWorld(); planted.show(renderer, camera);
assert.deepEqual(read(near).map((m) => m.at[2]), [30], 'looking back shows the tree behind');
console.log('PASS: pixel budgets, adaptive quality, manual settings, planted trees and the models near a camera');
