import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Car bodies are modelled, shaded and packed ahead of time (tools/cars) and
 * fetched when a car is first wanted. A file is, gzipped: the length of a JSON
 * header, the header, then the buffers it lists, in the order it lists them.
 */
const FILES = {
  drift: new URL('./built/drift.car', import.meta.url),
  flatsix: new URL('./built/flatsix.car', import.meta.url),
  gt: new URL('./built/gt.car', import.meta.url),
  hatch: new URL('./built/hatch.car', import.meta.url),
  muscle: new URL('./built/muscle.car', import.meta.url),
  'open-wheel': new URL('./built/open-wheel.car', import.meta.url),
  roadster: new URL('./built/roadster.car', import.meta.url),
  supercar: new URL('./built/supercar.car', import.meta.url),
  prototype: new URL('./built/prototype.car', import.meta.url),
  touring: new URL('./built/touring.car', import.meta.url),
};
export const PACKED = Object.keys(FILES);

async function read(url) {
  if (url.protocol === 'file:') { const node = 'node:fs/promises'; return (await import(/* @vite-ignore */ node)).readFile(url); }      // the scripts that build cars without a browser
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url.pathname}: ${answer.status}`);
  return answer.arrayBuffer();
}

/** { key, groups: { paint, kit, ... } of { geometry, ranges }, and what else the header says }. */
async function unpack(url) {
  const [file] = await Promise.all([read(url), MeshoptDecoder.ready]);
  const data = new Uint8Array(await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const long = new DataView(data.buffer).getUint32(0, true), header = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + long)));
  let at = 4 + long; const take = (n) => data.subarray(at, at += n);
  const corners = (count, stride, n) => { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(out, count, stride, take(n)); return out.buffer; };
  const groups = {};
  for (const [name, h] of Object.entries(header.groups)) {
    const { count } = h, v = new Int16Array(corners(count, 16, h.body)), geometry = new THREE.BufferGeometry();
    const position = new Float32Array(count * 3), normal = new Int16Array(count * 4), scale = header.span / 32767;
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { position[i * 3 + k] = v[i * 8 + k] * scale; normal[i * 4 + k] = v[i * 8 + 4 + k]; }
    for (let i = 0; i < count; i++) normal[i * 4 + 3] = v[i * 8 + 7];
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    const both = new THREE.InterleavedBuffer(normal, 4);
    geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(both, 3, 0, true)); geometry.setAttribute('shade', new THREE.InterleavedBufferAttribute(both, 1, 3, true));
    if (h.palette) {
      const color = new Float32Array(count * 3), surface = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { const look = h.palette[v[i * 8 + 3]]; color.set(look.slice(0, 3), i * 3); surface.set(look.slice(3), i * 2); }
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3)); geometry.setAttribute('surface', new THREE.BufferAttribute(surface, 2));
    }
    if (name !== 'glass') geometry.setAttribute('swell', new THREE.BufferAttribute(h.swell ? new Int8Array(corners(count, 4, h.swell)) : new Int8Array(count * 4), 4, true));
    for (const [k, [n, size]] of Object.entries(h.more)) geometry.setAttribute(k, new THREE.BufferAttribute(new Float32Array(corners(count, size * 4, n)), size));
    const index = new Uint32Array(h.ranges.reduce((sum, [, n]) => sum + n, 0));
    h.ranges.forEach(([a, n], i) => { const out = new Uint8Array(n * 4); MeshoptDecoder.decodeIndexBuffer(out, n, 4, take(h.index[i])); index.set(new Uint32Array(out.buffer), a); });
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const [first, long] = h.ranges[0]; geometry.setDrawRange(first, long);
    // Bounds of what is seen, without the shape that throws the shadow.
    const box = new THREE.Box3(), p = new THREE.Vector3(); for (let i = first; i < first + long; i++) box.expandByPoint(p.fromArray(position, index[i] * 3));
    geometry.boundingBox = box; geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    groups[name] = { geometry, ranges: h.ranges };
  }
  return { ...header, groups };
}

const cars = new Map(), coming = new Map();
/** Fetch a car. Asking twice is free. */
export function loadCar(key) {
  if (!FILES[key]) return Promise.resolve();
  if (!coming.has(key)) coming.set(key, unpack(FILES[key]).then((car) => { cars.set(key, car); return car; }, (error) => { coming.delete(key); throw error; }));
  return coming.get(key);
}
export const loadCars = (keys = PACKED) => Promise.all(keys.map(loadCar));
export const packedCar = (key) => cars.get(key);
export const carsLoaded = (keys = PACKED) => keys.every((key) => cars.has(key));
