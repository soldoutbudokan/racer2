/**
 * The observation wheel on the point: two rings and a spine laced together,
 * hung from its hub by cables, with the cabins outside the rim.
 *
 * The cables are a few centimetres thick and seen from hundreds of metres, so
 * they are drawn as the share of each pixel they cover.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { forest } from '../forest/crownLight.js';
import { wet } from '../../rain/shared.js';

export const WHEEL = { radius: 54, hub: 63, foot: [23, 9] };
const CABINS = 28, LACES = 56, CABLES = 56;

function strut(ax, ay, az, bx, by, bz, r0, r1 = r0, sides = 3) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, true);
  g.translate(0, a.distanceTo(b) / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate(ax, ay, az);
  return g;
}

/** @param {number} yaw which way its axle points */
export function addWheel(group, x, z, yaw) {
  const { radius: R, hub: H, foot } = WHEEL, parts = [], on = (a, r) => [Math.cos(a) * r, H + Math.sin(a) * r];
  for (const [r, tube, off] of [[R, 0.42, 0], [R - 2.6, 0.26, 1.7], [R - 2.6, 0.26, -1.7]]) parts.push(new THREE.TorusGeometry(r, tube, 5, 112).translate(0, H, off));
  for (let i = 0; i < LACES; i++) {
    const a = i / LACES * Math.PI * 2, b = (i + 0.5) / LACES * Math.PI * 2, c = (i + 1) / LACES * Math.PI * 2;
    for (const k of [1.7, -1.7]) parts.push(strut(...on(a, R), 0, ...on(b, R - 2.6), k, 0.12), strut(...on(b, R - 2.6), k, ...on(c, R), 0, 0.12));
    parts.push(strut(...on(b, R - 2.6), 1.7, ...on(b, R - 2.6), -1.7, 0.12));
  }
  // The axle, and four legs leaning in to it.
  parts.push(new THREE.CylinderGeometry(1.5, 1.5, 11, 14).rotateX(Math.PI / 2).translate(0, H, 0), new THREE.CylinderGeometry(2.7, 2.7, 0.8, 18).rotateX(Math.PI / 2).translate(0, H, 4.6), new THREE.CylinderGeometry(2.7, 2.7, 0.8, 18).rotateX(Math.PI / 2).translate(0, H, -4.6));
  for (const i of [1, -1]) for (const k of [1, -1]) parts.push(strut(i * foot[0], 0, k * foot[1], i * 0.9, H - 0.6, k * 5.7, 1.25, 0.8, 10));
  for (const k of [1, -1]) parts.push(strut(-foot[0] * 0.56, H * 0.44, k * 7.6, foot[0] * 0.56, H * 0.44, k * 7.6, 0.45, 0.45, 6));
  const frame = mergeGeometries(parts.map((g) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); return f; }));

  const cabin = new THREE.SphereGeometry(1, 12, 8), p = cabin.attributes.position, tint = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), glass = y > -0.5 && y < 0.72, side = Math.abs(p.getZ(i)) > 0.9; tint.set(glass && !side ? [0.03, 0.045, 0.055] : [0.74, 0.74, 0.72], i * 3); }
  cabin.setAttribute('color', new THREE.BufferAttribute(tint, 3)); cabin.scale(1.35, 1.35, 2.5);

  const wheel = new THREE.Group(); wheel.name = 'observation-wheel'; wheel.position.set(x, 0, z); wheel.rotation.y = yaw;
  const steel = new THREE.Mesh(frame, new THREE.MeshStandardMaterial({ color: 0xdfe1e0, roughness: 0.55, metalness: 0, envMapIntensity: 0.6 }));
  const cabins = new THREE.InstancedMesh(cabin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, envMapIntensity: 0.9 }), CABINS), m = new THREE.Matrix4();
  for (let i = 0; i < CABINS; i++) { const [u, v] = on((i + 0.5) / CABINS * Math.PI * 2, R + 2.1); cabins.setMatrixAt(i, m.makeTranslation(u, v, 0)); }
  for (const o of [steel, cabins]) { o.castShadow = o.receiveShadow = true; o.name = 'observation-wheel'; wheel.add(o); }
  cabins.computeBoundingSphere();

  // The cables: a cone of them to either end of the axle.
  const at = [], spoke = [], index = [];
  for (const k of [1, -1]) for (let i = 0; i <= CABLES; i++) { const a = (i + (k > 0 ? 0 : 0.5)) / CABLES * Math.PI * 2, first = at.length / 3; for (const [r, off] of [[2.4, 4.6], [R - 2.7, 1.5]]) { const [u, v] = on(a, r); at.push(u, v, off * k); spoke.push(i, r); } if (i) index.push(first - 2, first, first + 1, first - 2, first + 1, first - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('spoke', new THREE.Float32BufferAttribute(spoke, 2)); g.setIndex(index);
  const cables = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSkyUp: forest.uSkyUp, uSkyDown: forest.uSkyDown, uWet: wet.uWet }, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec2 spoke; varying vec2 vSpoke;
void main() {
	#include <begin_vertex>
	#include <project_vertex>
	vSpoke = spoke * vec2( 1.0, 1.0 );
	#include <fog_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform vec3 uSkyUp, uSkyDown; uniform float uWet; varying vec2 vSpoke;
void main() {
	float per = 6.28319 * max( vSpoke.y, 1.0 ) / ${CABLES.toFixed(1)}, w = length( vec2( dFdx( vSpoke.x ), dFdy( vSpoke.x ) ) ) + 1e-5, d = min( 0.11 / per, 1.0 );
	float lo = vSpoke.x - 0.5 * w + 0.5 * d, hi = lo + w, k0 = floor( lo ), k1 = floor( hi ), cover = clamp( ( ( k1 - k0 ) * d + min( hi - k1, d ) - min( lo - k0, d ) ) / w, 0.0, 1.0 );
	gl_FragColor = vec4( vec3( 0.5 ) * ( uSkyUp * 0.55 + uSkyDown * 0.2 + vec3( 0.42, 0.4, 0.36 ) * ( 1.0 - uWet ) ), cover );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,
  }));
  cables.name = 'observation-wheel-cables'; cables.renderOrder = -1; wheel.add(cables);
  group.add(wheel);
}
