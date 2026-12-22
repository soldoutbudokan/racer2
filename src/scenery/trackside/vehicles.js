/**
 * Vehicles that are only parked: cars, vans, and what people sleep in. They
 * are here for their size: nothing tells the eye how large a field or a street
 * is as well as a row of cars.
 *
 * Those near the camera are drawn in full (bodies.js), kind by kind. Those
 * farther off have a third of the triangles, whose corners are all corners of
 * the full shape, and stand together in one mesh for each stretch of the
 * circuit; a vehicle there folds away while its full shape is drawn.
 */
import * as THREE from 'three';
import { KINDS, makeBody } from './bodies.js';
import { makeBodySheet } from './bodyPaint.js';
import { makeRandom } from '../rng.js';
import { lensOf } from '../thin.js';

const COATS = [[0xcccdce, 22], [0x17181a, 20], [0x5b5f63, 17], [0xa4a8ab, 14], [0x1c2f4c, 8], [0x8e1b1b, 7], [0x31506f, 4], [0x3c4a3c, 3], [0x6d5a43, 2], [0xc7b48b, 1.5], [0xb8892a, 1]];
const NEAR = 48, FARTHEST = 190;     // m: how close a car is drawn in full, and how close at most through a long lens

function paintwork({ map, rough }, near) {
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNear = near;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vCoat;
#ifndef USE_INSTANCING
	uniform vec3 uNear; attribute vec3 coat; attribute vec2 home;
#endif`)
      .replace('#include <color_vertex>', `#ifdef USE_INSTANCING
	vCoat = instanceColor;
#else
	vCoat = coat * coat;
#endif`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
#ifndef USE_INSTANCING
	if ( distance( home, uNear.xy ) < uNear.z ) transformed = vec3( home.x, - 5.0, home.y );
#endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoat;')
      .replace('#include <map_fragment>', 'vec4 look = texture2D( map, vMapUv ); diffuseColor.rgb = look.rgb + vCoat * look.a;')
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = texture2D( roughnessMap, vMapUv ).r;');
  };
  material.customProgramCacheKey = () => 'parked';
  return material;
}

/**
 * @returns `add(x, z, yaw, { y, kind, colour })`; `finish()` when all are
 *   parked; and `show(camera)` to call before a view is drawn. Kinds are
 *   numbered in bodies.js; a camper's colour is that of its stripes.
 */
export function makeCars(parent, name = 'cars', square = 160) {
  const r = makeRandom(`cars ${name}`), all = [], sum = COATS.reduce((a, [, w]) => a + w, 0), near = { value: new THREE.Vector3(0, 0, -1) };
  const coat = () => { let x = r() * sum; for (const [hex, w] of COATS) if ((x -= w) < 0) return hex; return COATS[0][0]; };
  let full = [];
  function add(x, z, yaw, { y = 0, kind = null, colour = null } = {}) {
    const which = kind ?? [0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 4][Math.floor(r() * 11)];
    all.push({ x, y, z, yaw, kind: which, colour: new THREE.Color(colour ?? (which === 4 && r() < 0.6 ? 0xcccdce : coat())) });
  }
  function finish() {
    if (!all.length) return;
    const sheet = makeBodySheet(), material = paintwork(sheet, near), kinds = [...new Set(all.map((v) => v.kind))], far = new Map(kinds.map((k) => [k, makeBody(k, sheet, true)]));
    const squares = new Map(); for (const v of all) { const key = `${Math.floor(v.x / square)},${Math.floor(v.z / square)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(v); }
    for (const [key, some] of squares) {
      const n = some.reduce((a, v) => a + far.get(v.kind).attributes.position.count, 0), at = new Float32Array(n * 3), turn = new Int8Array(n * 4), uv = new Uint16Array(n * 2), coats = new Uint8Array(n * 4), home = new Float32Array(n * 2), index = []; let i = 0;
      for (const v of some) {
        const g = far.get(v.kind), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, c = Math.cos(v.yaw), s = Math.sin(v.yaw), first = i; for (const k of g.index.array) index.push(first + k);
        for (let k = 0; k < P.count; k++, i++) { const x = P.getX(k), z = P.getZ(k), nx = N.getX(k), nz = N.getZ(k); at.set([v.x + c * x + s * z, v.y + P.getY(k), v.z - s * x + c * z], i * 3); turn.set([(c * nx + s * nz) * 127, N.getY(k) * 127, (c * nz - s * nx) * 127], i * 4); uv.set([T.getX(k) * 65535, T.getY(k) * 65535], i * 2); coats.set([v.colour.r, v.colour.g, v.colour.b].map((q) => Math.round(Math.sqrt(q) * 255)), i * 4); home.set([v.x, v.z], i * 2); }
      }
      const g = new THREE.BufferGeometry(), put = (what, array, size, unit) => g.setAttribute(what, new THREE.BufferAttribute(array, size, unit)); put('position', at, 3); put('normal', turn, 4, true); put('uv', uv, 2, true); put('coat', coats, 4, true); put('home', home, 2); g.setIndex(index); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material); mesh.name = `${name}-${key}`; mesh.castShadow = mesh.receiveShadow = mesh.userData.parked = true; parent.add(mesh);
    }
    for (const g of far.values()) g.dispose();
    const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    full = kinds.map((kind) => {
      const parked = all.filter((v) => v.kind === kind), mesh = new THREE.InstancedMesh(makeBody(kind, sheet), material, parked.length); mesh.name = `${name}-full-${KINDS[kind].name}`; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, parked[0].colour); mesh.count = 0; parent.add(mesh);
      for (const v of parked) v.matrix = new THREE.Matrix4().compose(new THREE.Vector3(v.x, v.y, v.z), new THREE.Quaternion().setFromAxisAngle(up, v.yaw), one);
      return { mesh, parked };
    });
  }
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 4.2);
  function show(camera, close = NEAR) {
    if (!full.length) return; const { elements: e } = camera.matrixWorld, reach = Math.min(FARTHEST, close * lensOf(camera)); near.value.set(e[12], e[14], reach);
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, parked } of full) {
      let n = 0; for (const v of parked) if (Math.hypot(v.x - e[12], v.z - e[14]) < reach && frustum.intersectsSphere(ball.set(ball.center.set(v.x, v.y + 1, v.z), 4.2))) { mesh.setMatrixAt(n, v.matrix); mesh.setColorAt(n++, v.colour); }
      mesh.count = n; if (n) { mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; }
    }
  }
  return { add, finish, show };
}
