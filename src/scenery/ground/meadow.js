/**
 * Grass that stands up. A mower cannot reach the foot of a barrier or the lip
 * of the tarmac, so that is where the grass is longest and what breaks those
 * edges up; behind the barrier it grows in drifts.
 *
 * It is drawn only near the camera: a square of blade cards, repeated on a 12 m grid
 * round it, that asks the circuit map (map.js) in the vertex shader what
 * grows where each tuft stands. Tufts that land on the mown verge are slid to
 * the nearest edge, the tarmac's or the barrier's, which is what makes those
 * two lines dense. Nothing is stored per tuft and one draw does it all.
 */
import * as THREE from 'three';
import { makeRandom } from '../rng.js';
import { forest, KEEP_COVERAGE_GLSL } from '../forest/crownLight.js';
import { makeTuftTexture } from './textures.js';
import { MAP_GLSL } from './map.js';
import { TINT_GLSL, turfDepth } from './land.js';
import { lensOf } from '../thin.js';

const PATCH = 12, CARDS = 1200, MOST = 110;

// Metres from the camera to the last blade; each graphics preset sets its own.
export const meadowReach = { value: 42 };

function squareOfTufts() {
  const random = makeRandom('meadow'), position = [], root = [], seed = [], uv = [], index = [];
  for (let k = 0; k < CARDS; k++) {
    // One card to a cell of a loose grid: random, with no bald spots. Cards
    // that shared a root would make stars seen from above; each stands alone,
    // facing its own way and leaning over by up to its own height.
    const side = Math.ceil(Math.sqrt(CARDS)), x = (k % side + random()) / side * PATCH, z = (Math.floor(k / side) + random()) / side * PATCH;
    const s = [random(), random(), random(), random()], turn = random() * Math.PI * 2, lean = (random() < 0.5 ? -1 : 1) * (0.15 + 0.7 * random()), o = k * 4, flip = random() < 0.5;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { position.push(u - 0.5, v, lean); root.push(x, z, turn); seed.push(...s); uv.push(flip ? 1 - u : u, v); }
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('root', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(PATCH / 2, 0, PATCH / 2), PATCH);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(PATCH, 1, PATCH));
  return g;
}

/**
 * @param {THREE.Object3D} parent
 * @param {object} o  land (land.js) and the terrain
 * @returns {{ show(camera) }}  to be called before each view is drawn
 */
export function makeMeadow(parent, { land, terrain }) {
  const { texture, match } = makeTuftTexture(land.mean), geometry = squareOfTufts(), uReach = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.96, metalness: 0, envMapIntensity: 0.3 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, forest, land.uniforms, { uReach, uMatch: { value: new THREE.Vector3(...match) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec3 root;
attribute vec4 seed;
uniform vec3 uSunWorld;
uniform float uReach, uForestTime, uWind;
varying vec4 vBlade;       // tint and height up the tuft
varying float vInto;
${MAP_GLSL}
${TINT_GLSL}`)
      .replace('#include <begin_vertex>', /* glsl */`
	vec2 home = instanceMatrix[ 3 ].xz, at = root.xy + home;
	vec4 here = groundAt( at );
	float tall = 0.0, wide = 0.0, kind = 0.0;
	if ( here.r > - 3.6 ) {
		vec2 lean = vec2( groundAt( at + vec2( 1.5, 0.0 ) ).r - groundAt( at - vec2( 1.5, 0.0 ) ).r, groundAt( at + vec2( 0.0, 1.5 ) ).r - groundAt( at - vec2( 0.0, 1.5 ) ).r );
		lean /= max( length( lean ), 1e-3 );
		float spared = unmown( here );
		if ( spared > 0.3 + 0.5 * seed.x ) {
			tall = ( 0.10 + 0.20 * seed.z ) * spared; wide = 0.40 + 0.35 * seed.w;
			kind = 1.0 + step( 0.62, seed.y ) + step( 0.86, seed.y );
		} else if ( here.a < 0.25 ) {
			if ( seed.x < 0.6 || here.r < 0.0 ) {
				at -= lean * ( here.r - 0.05 - 0.3 * seed.y * seed.y );
				tall = 0.05 + 0.07 * seed.z * seed.w; wide = 0.11 + 0.10 * seed.w;
			} else {
				at -= lean * ( here.a - mix( - 0.36, 0.34, seed.y ) );
				tall = 0.12 + 0.24 * seed.z * seed.z; wide = 0.42 + 0.3 * seed.w; kind = 1.0 + step( 0.86, seed.w );
			}
		} else {
			float rank = leftLong( at, here.a );
			tall = rank * ( 0.1 + 0.2 * seed.z ); wide = 0.5 + 0.45 * seed.w;
			kind = 1.0 + step( 0.7, seed.y ) + step( 0.88, seed.y );
		}
		here = groundAt( at );
		// Beside something small and solid the way to the edge is misjudged: none of those may land on the road.
		tall *= smoothstep( - 0.6, - 0.2, here.r );
		tall *= ( 1.0 - smoothstep( - 0.35, - 0.05, here.g ) ) * ( 1.0 - smoothstep( 0.3, 0.6, here.b ) );
		tall *= 1.0 - smoothstep( 0.62, 1.0, distance( at, cameraPosition.xz ) / uReach + ( seed.x - 0.5 ) * 0.3 );
	}
	vec2 ahead = normalize( at - cameraPosition.xz );
	vec3 transformed = vec3( root.x, 0.0, root.y );
	if ( tall > 0.015 ) {
		float sway = sin( uForestTime * 1.7 + at.x * 0.31 + at.y * 0.23 + seed.y * 2.0 ) * 0.05 * uWind + 0.05 * uWind;
		// Seen edge-on a card is a dark sliver, so each is swung part of the way
		// round to face the camera.
		vec2 along = vec2( cos( root.z ), sin( root.z ) ), broadside = vec2( - ahead.y, ahead.x );
		along = normalize( along + broadside * ( dot( along, broadside ) < 0.0 ? - 0.9 : 0.9 ) );
		transformed.y = position.y * tall;
		transformed.xz = at - home + along * position.x * wide + vec2( - along.y, along.x ) * position.z * position.y * tall;
		transformed.xz += vec2( 0.8, 0.6 ) * sway * position.y * position.y * tall * 2.0;
	}
	vBlade = vec4( coverTint( at ) * ( 0.88 + 0.24 * seed.y ), position.y );
	vec2 sun = normalize( uSunWorld.xz );
	vInto = max( dot( ahead, sun ), 0.0 );
	vMapUv.x = ( kind + 0.012 + vMapUv.x * 0.976 ) * 0.25;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vBlade;\nvarying float vInto;\nuniform vec3 uMatch;\n${KEEP_COVERAGE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */`{
	vec4 tuft = texture2D( map, vMapUv );
	diffuseColor = vec4( tuft.rgb * uMatch * vBlade.rgb * mix( 0.74, 1.1, vBlade.a ), tuft.a * ( 1.0 + 0.2 * mipOf( vMapUv * vec2( 1024.0, 256.0 ) ) ) );
}`)
      // Lit like the ground they stand on, whichever way a card faces.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vec3( 1.28, 1.26, 1.1 ) + vInto * vInto * vec3( 0.55, 0.48, 0.05 ) * vBlade.a;');
  };
  material.customProgramCacheKey = () => 'meadow';

  const mesh = new THREE.InstancedMesh(geometry, material, MOST);
  mesh.name = 'meadow'; mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.position.y = -0.02; mesh.userData.wet = 'soil';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(mesh);

  // Only the flat land the circuit stands on has a map to grow by.
  const flat = new Map(), level = (i, j) => {
    const key = `${i},${j}`; let ok = flat.get(key);
    if (ok === undefined) {
      ok = true;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) if (terrain.height((i + a) * PATCH, (j + b) * PATCH) !== 0) ok = false;
      flat.set(key, ok);
    }
    return ok;
  };
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), box = new THREE.Box3(), m = new THREE.Matrix4();
  return {
    mesh,
    show(camera) {
      // Past a run the streaks of motion hide what is between the blades, and
      // through a long lens they stand too close behind one another to see
      // between: there the ground is spared the work of looking.
      const lens = lensOf(camera), { then, streaked, pace } = camera.userData, seen = then && streaked ? 1 - THREE.MathUtils.smoothstep(pace, 9, 17) : 1;
      const into = seen * (1 - THREE.MathUtils.smoothstep(lens, 1.5, 3));
      land.uniforms.uDeep.value.set(into > 0 ? turfDepth.value.x : 0, turfDepth.value.y * lens * into, turfDepth.value.z * seen);
      const x = camera.matrixWorld.elements[12], z = camera.matrixWorld.elements[14], reach = uReach.value = meadowReach.value * lens, r = Math.ceil(reach / PATCH), ci = Math.floor(x / PATCH), cj = Math.floor(z / PATCH);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let n = 0;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        const dx = Math.max(i * PATCH - x, 0, x - (i + 1) * PATCH), dz = Math.max(j * PATCH - z, 0, z - (j + 1) * PATCH);
        if (n >= MOST || dx * dx + dz * dz > reach * reach || !level(i, j)) continue;
        // A tuft can be slid up to 7 m out of its square, to an edge.
        box.min.set(i * PATCH - 5, -0.1, j * PATCH - 5); box.max.set((i + 1) * PATCH + 5, 0.8, (j + 1) * PATCH + 5);
        if (frustum.intersectsBox(box)) mesh.setMatrixAt(n++, m.makeTranslation(i * PATCH, 0, j * PATCH));
      }
      mesh.count = n;
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
