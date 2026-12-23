/**
 * Debris fence: posts of galvanised steel leaning in at the top, cables
 * between them, and a woven mesh.
 *
 * The mesh is wires a few millimetres thick, far below a pixel a car's length
 * away, so what is drawn is how much of each pixel they cover. A wire is round
 * and keeps its width from any side while the gaps close up, so the fence is
 * nearly clear beside you and a grey veil up the road.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { storm, wet } from '../rain/shared.js';
import { forest } from './forest/crownLight.js';
import { keepVisible } from './thin.js';

const PITCH = 0.075, WIRE = 0.0027, CABLE = 0.013, CABLES = 0.55;

const VERTEX = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec2 weave;        // metres along the fence and up it
varying vec2 vWeave; varying vec3 vAt; varying vec3 vFace;
void main() {
	vWeave = weave; vFace = normal;
	vec4 world = modelMatrix * vec4( position, 1.0 ); vAt = world.xyz;
	vec4 mvPosition = viewMatrix * world; gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform vec3 uSunWorld, uSkyUp, uSkyDown, uTint; uniform float uWet;
varying vec2 vWeave; varying vec3 vAt; varying vec3 vFace;
// How much of a pixel w wide lies on a strip d wide that comes every per metres.
float strips( const in float x, const in float w, const in float d, const in float per ) {
	float lo = x - 0.5 * w + 0.5 * d, hi = lo + w, k0 = floor( lo / per ), k1 = floor( hi / per );
	return clamp( ( ( k1 - k0 ) * d + min( hi - k1 * per, d ) - min( lo - k0 * per, d ) ) / w, 0.0, 1.0 );
}
float bar( const in float x, const in float w, const in float at, const in float d ) { return clamp( ( min( x + 0.5 * w, at + 0.5 * d ) - max( x - 0.5 * w, at - 0.5 * d ) ) / w, 0.0, 1.0 ); }
void main() {
	vec3 view = normalize( cameraPosition - vAt ), n = normalize( vFace );
	vec2 w = vec2( length( vec2( dFdx( vWeave.x ), dFdy( vWeave.x ) ) ), length( vec2( dFdx( vWeave.y ), dFdy( vWeave.y ) ) ) ) + 1e-5;
	// Seen aslant a round wire covers more of the surface it stands in.
	vec3 along = normalize( vec3( n.z, 0.0, - n.x ) ), up = cross( n, along );
	vec2 slant = vec2( length( view - up * dot( view, up ) ), length( view - along * dot( view, along ) ) ) / max( abs( dot( view, n ) ), 0.02 );
	vec2 q = vec2( vWeave.x + vWeave.y, vWeave.x - vWeave.y ) * 0.70711, wq = vec2( length( w ) ) * 0.70711, d = vec2( WIRE_M * 0.5 * ( slant.x + slant.y ) );
	#ifdef RAILS
	// A handrail: four bars and a post every two metres.
	float up_ = vWeave.y, bars = 1.0 - ( 1.0 - bar( up_, w.y, 1.06, 0.055 * slant.y ) ) * ( 1.0 - bar( up_, w.y, 0.78, 0.024 * slant.y ) ) * ( 1.0 - bar( up_, w.y, 0.5, 0.024 * slant.y ) ) * ( 1.0 - bar( up_, w.y, 0.22, 0.024 * slant.y ) );
	float cover = 1.0 - ( 1.0 - bars ) * ( 1.0 - strips( vWeave.x, w.x, min( 0.06 * slant.x, 2.0 ), 2.0 ) );
	#elif defined( PANELS )
	// Perforated sheet, painted: three fifths metal, and solid from the side.
	float cover = clamp( 0.58 * max( slant.x, slant.y ), 0.0, 1.0 );
	#elif defined( PANE )
	// Clear glass in sheets a metre and a half wide: more of the sky the flatter it is seen.
	float cover = max( 0.17 + 0.6 * pow( 1.0 - abs( dot( view, n ) ), 3.0 ), 0.75 * strips( vWeave.x, w.x, min( 0.02 * slant.x, 1.5 ), 1.5 ) );
	#elif defined( LATTICE )
	// A scaffold: standards every two and a half metres, ledgers every metre and a half, a brace across each bay.
	vec2 bay = vec2( 2.5, 1.5 ), tube = min( vec2( 0.052 ) * slant, bay ); float run = normalize( bay ).y;
	float cover = 1.0 - ( 1.0 - strips( vWeave.x, w.x, tube.x, bay.x ) ) * ( 1.0 - strips( vWeave.y - 0.2, w.y, tube.y, bay.y ) ) * ( 1.0 - 0.9 * strips( vWeave.x * run + vWeave.y * normalize( bay ).x, dot( w, vec2( run, normalize( bay ).x ) ), 0.05 * max( slant.x, slant.y ), 2.0 * bay.x * run ) );
	#else
	float mesh = 1.0 - ( 1.0 - strips( q.x, max( wq.x, 0.002 ), min( d.x, PITCH_M ), PITCH_M ) ) * ( 1.0 - strips( q.y, max( wq.y, 0.002 ), min( d.y, PITCH_M ), PITCH_M ) );
	float cable = strips( vWeave.y - 0.1, w.y, min( CABLE_M * slant.y, CABLES_M ), CABLES_M );
	float cover = 1.0 - ( 1.0 - mesh * 0.92 ) * ( 1.0 - cable );
	#endif
	// Zinc, dull and pale: the sun on round wires, and the sky.
	float sun = max( 0.0, uSunWorld.y > 0.9 ? 0.35 : 0.3 + 0.35 * abs( dot( normalize( uSunWorld.xz ), n.xz ) ) );
	vec3 light = mix( uSkyDown, uSkyUp, 0.55 ) * 0.62 + vec3( 1.0, 0.94, 0.86 ) * sun * ( 1.0 - 0.72 * uWet );
	vec3 zinc = uTint * mix( 1.0, 0.72, uWet );
	gl_FragColor = vec4( zinc * light, cover );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`;

function postGeometry(high, lean) {
	const post = new THREE.BoxGeometry(0.1, high - 0.6, 0.1).translate(0, (high - 0.6) / 2, 0), arm = new THREE.BoxGeometry(0.09, 0.78, 0.09).translate(0, 0.38, 0).rotateX(lean).translate(0, high - 0.63, 0);
	const foot = new THREE.BoxGeometry(0.22, 0.04, 0.26).translate(0, 0.02, 0), stay = new THREE.BoxGeometry(0.06, 1.5, 0.06).translate(0, 0.72, 0).rotateX(0.42).translate(0, 0.02, -0.66);
	const g = mergeGeometries([post, arm, foot, stay]); g.computeBoundingSphere();
	return g;
}

export const veil = (defines = {}, tint = [0.36, 0.37, 0.375]) => new THREE.ShaderMaterial({
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTint: { value: new THREE.Color(...tint) }, uSunWorld: forest.uSunWorld, uSkyUp: forest.uSkyUp, uSkyDown: forest.uSkyDown, uWet: wet.uWet, ...storm },
  defines: { WIRE_M: WIRE, PITCH_M: PITCH, CABLE_M: CABLE, CABLES_M: CABLES, ...defines }, vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

/** A ribbon standing on a run of points, `rows` of it [metres toward n, up, height on the weave]. */
function ribbon(points, s, rows, base) {
  const at = [], turn = [], weave = [], index = [], n = rows.length;
  points.forEach((p, i) => {
    const first = at.length / 3;
    for (const [d, y, w] of rows) { at.push(p.x + p.nx * d, base + y, p.z + p.nz * d); turn.push(p.nx, 0, p.nz); weave.push(s[i], w); }
    if (i) for (let k = 0; k + 1 < n; k++) index.push(first - n + k, first + k, first + 1 + k, first - n + k, first + 1 + k, first - n + 1 + k);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(turn), 3)); g.setAttribute('weave', new THREE.BufferAttribute(new Float32Array(weave), 2)); g.setIndex(index);
  return g;
}
/** A flat piece of it between corners [x, y, z], with its place on the weave [along, up] at each. */
export function veilSheet(corners, weave) {
  const [a, b, c] = corners, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => n), 3)); g.setAttribute('weave', new THREE.Float32BufferAttribute(weave.flat(), 2));
  g.setIndex(corners.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
  return g;
}
const lengths = (points) => { let along = 0; return points.map((p, i) => (along += i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0)); };

/** A handrail over points [{ x, z, nx, nz }]. */
export function addRail(group, points, base = 0) {
  const mesh = new THREE.Mesh(ribbon(points, lengths(points), [[0, 0, 0], [0, 1.12, 1.12]], base), veil({ RAILS: 1 }));
  mesh.name = 'handrail'; mesh.renderOrder = -1; group.add(mesh);
}

/**
 * @param {Array}  runs   [{ points: [{ x, z, nx, nz }], closed }]: the foot of
 *   the fence every couple of metres, n the way to the road
 * @param {object} o      base: height it stands on, high: of the posts, every: metres between them
 */
export function addFence(group, runs, { base = 0, high = 3.4, every = 4, lean = 0.62 } = {}) {
  // The shaded side of each wire counts too, so it is darker than the posts.
  const material = veil({}, [0.20, 0.207, 0.212]);
  const steel = keepVisible(new THREE.MeshStandardMaterial({ color: 0x8f9596, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.6 }), 0.05), shape = postGeometry(high, lean);
  // Mesh from a little above the foot to the bend, and on up the arm.
  const rows = [[0, 0.05, 0.05], [0, high - 0.62, high - 0.62], [Math.sin(lean) * 0.72, high - 0.62 + Math.cos(lean) * 0.72, high + 0.1]], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const { points, closed } of runs) {
    const STEP = 60;                        // points in a piece, so what is behind the camera is culled
    const s = lengths(points);
    for (let from = 0; from < points.length - 1; from += STEP) {
      const to = Math.min(points.length - 1, from + STEP), spots = [], g = ribbon(points.slice(from, to + 1), s.slice(from, to + 1), rows, base);
      for (let i = from; i < (to === points.length - 1 ? to + 1 : to); i++) if (i === 0 || Math.floor(s[i] / every) !== Math.floor(s[i - 1] / every)) spots.push(points[i]);
      // The last panel ends at a post too, not in the air.
      const end = points[points.length - 1], near = spots[spots.length - 1];
      if (!closed && to === points.length - 1 && !(near && Math.hypot(near.x - end.x, near.z - end.z) < 0.5)) spots.push(end);
      const mesh = new THREE.Mesh(g, material); mesh.name = 'debris-fence'; mesh.renderOrder = -1; group.add(mesh);      // behind spray and smoke
      if (!spots.length) continue;
      const posts = new THREE.InstancedMesh(shape, steel, spots.length); posts.name = 'fence-posts'; posts.castShadow = posts.receiveShadow = true;
      spots.forEach((p, i) => posts.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, base, p.z), q.setFromAxisAngle(up, Math.atan2(p.nx, p.nz)), one)));
      posts.computeBoundingSphere(); group.add(posts);
    }
  }
}
