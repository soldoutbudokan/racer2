/**
 * What stands round the track, as the side of a car mirrors it.
 *
 * Paint shows a dark line of trees along the shoulder, broken by a stand or a
 * tower, and the line slides back along the car as it drives. To have that for
 * the price of one texture read, each circuit is drawn once from above, height
 * and colour, and from every five metres of the lap a ray is run outward over
 * that plan in every direction. What is kept is how high the skyline stands
 * there and what colour it is: across the picture the direction, up it the lap.
 */
import * as THREE from 'three';
import { brush, canvasFor, paint } from './scenery/paint.js';
import { eachStanding, standIn } from './scenery/standIns.js';

const ROUND = 256, LAP = 512, PLAN = 1024;    // texels
const MARGIN = 160;                           // m of ground beyond the circuit
const EYE = 0.55;                             // m, the middle of a car's flank
/** Slope (rise over distance) stored as 1. */
export const STEEPEST = 1.5;

/** Shared with every car's paint and glass. */
export const skyline = { value: null };

const PLAN_VERTEX = /* glsl */`
uniform vec4 uArea;
varying float vHigh; varying vec2 vPatch; varying vec2 vMap; varying vec3 vTint;
#ifndef PATCH
	uniform mat3 uMapTurn;
	#ifdef TINTED
		attribute vec3 color;
	#endif
	#ifdef PAINTED
		attribute vec4 paint; uniform vec3 uMeans[ PAINTED ];
	#endif
#endif
void main() {
	vMap = vec2( 0.0 ); vTint = vec3( 1.0 );
	#ifdef PATCH
		mat4 at = modelMatrix * instanceMatrix; vec4 world = at[ 3 ]; float wide = length( at[ 0 ].xyz ), tall = length( at[ 1 ].xyz );
		world.xz += position.xz * max( wide, 0.8 ); vPatch = position.xz; vHigh = tall;
	#else
		mat4 at = modelMatrix;
		#ifdef USE_INSTANCING
			at = modelMatrix * instanceMatrix;
			#ifdef USE_INSTANCING_COLOR
				vTint = instanceColor;
			#endif
		#endif
		#ifdef TINTED
			vTint *= color;
		#endif
		#ifdef PAINTED
			vTint *= paint.rgb * paint.rgb * uMeans[ int( paint.a * 255.0 + 0.5 ) ];
		#endif
		vec4 world = at * vec4( position, 1.0 );
		// A wall seen from straight above is only a line: give it some width.
		vec3 out_ = mat3( at ) * normal; world.xz += out_.xz / max( length( out_ ), 1e-4 ) * 0.7;
		vPatch = vec2( 0.0 ); vHigh = world.y; vMap = ( uMapTurn * vec3( uv, 1.0 ) ).xy;
	#endif
	gl_Position = vec4( ( world.xz - uArea.xy ) * uArea.zw * 2.0 - 1.0, 1.0 - vHigh / 80.0, 1.0 );
}
`;
const PLAN_FRAGMENT = /* glsl */`
uniform vec3 uColour; uniform sampler2D tMap;
varying float vHigh; varying vec2 vPatch; varying vec2 vMap; varying vec3 vTint;
void main() {
	#ifdef PATCH
		float r = dot( vPatch, vPatch ); if ( r > 1.0 ) discard;
		gl_FragColor = vec4( uColour, vHigh * ( 0.3 + 0.7 * sqrt( 1.0 - r ) ) );
	#else
		vec3 c = uColour * vTint;
		#ifdef MAPPED
			c *= textureLod( tMap, vMap, 7.0 ).rgb;
		#endif
		gl_FragColor = vec4( c, vHigh );
	#endif
}
`;

const LOOK_ROUND = /* glsl */`
precision highp float;
uniform sampler2D tPlan, tLine, tHills; uniform vec4 uArea; uniform vec2 uHillRing, uHillGrid, uMiddle; uniform vec3 uHillColour;
layout( location = 0 ) out vec4 result;
void main() {
	float a = gl_FragCoord.x / ${ROUND.toFixed(1)} * 6.2831853; vec2 dir = vec2( cos( a ), sin( a ) );
	vec2 eye = texelFetch( tLine, ivec2( int( gl_FragCoord.y ), 0 ), 0 ).xy;
	float best = 0.0; vec3 colour = uHillColour;
	if ( uHillRing.x > 0.0 ) for ( int i = 0; i < 28; i ++ ) {
		vec2 p = eye - uMiddle + dir * ( uHillRing.x + ( uHillRing.y - uHillRing.x ) * float( i ) / 27.0 ); float r = length( p );
		vec4 h = textureLod( tHills, vec2( atan( p.x, p.y ) / 6.2831853, ( clamp( ( r - uHillRing.x ) / ( uHillRing.y - uHillRing.x ), 0.0, 1.0 ) * ( uHillGrid.y - 1.0 ) + 0.5 ) / uHillGrid.y ), 0.0 );
		best = max( best, step( uHillRing.x, r ) * ( h.x + h.y + h.z * 0.6 ) / length( p - eye + uMiddle ) );
	}
	float far = 5.0;
	for ( int i = 0; i < 88; i ++ ) {
		vec2 at = ( eye + dir * far - uArea.xy ) * uArea.zw;
		if ( min( at.x, at.y ) < 0.0 || max( at.x, at.y ) > 1.0 ) break;
		vec4 s = textureLod( tPlan, at, log2( max( far * 0.0245 * uArea.z * ${PLAN.toFixed(1)}, 1.0 ) ) );
		float up = ( s.a - ${EYE.toFixed(2)} ) / far;
		if ( up > best ) { best = up; colour = mix( s.rgb, uHillColour, 1.0 - exp( - far / 1100.0 ) ); }
		far *= 1.06;
	}
	result = vec4( sqrt( colour ), clamp( best / ${STEEPEST.toFixed(1)}, 0.0, 1.0 ) );
}
`;

export function createSkyline() {
  let group = null, line = null, hills = null, leaf = null, stale = false;

  function drop() { skyline.value?.dispose(); skyline.value = null; }

  function draw(renderer) {
    drop();
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const { pos } of line) { x0 = Math.min(x0, pos.x); x1 = Math.max(x1, pos.x); z0 = Math.min(z0, pos.z); z1 = Math.max(z1, pos.z); }
    x0 -= MARGIN; z0 -= MARGIN; x1 += MARGIN; z1 += MARGIN;
    const area = new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));

    const scene = new THREE.Scene(), made = [], square = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const dress = (uniforms, defines) => {
      const m = new THREE.ShaderMaterial({ uniforms: { uArea: { value: area }, ...uniforms }, defines, vertexShader: PLAN_VERTEX, fragmentShader: PLAN_FRAGMENT, side: THREE.DoubleSide });
      made.push(m);
      return m;
    };
    const crown = dress({ uColour: { value: leaf } }, { PATCH: 1 }), known = new Map();
    const from = (m, geometry) => {
      const tinted = m.vertexColors && geometry.hasAttribute('color'), mapped = !!m.map, means = m.userData.means, key = `${m.uuid}${tinted}`;
      if (!known.has(key)) {
        if (mapped) m.map.updateMatrix();
        known.set(key, dress({ uColour: { value: m.color ?? new THREE.Color(0.3, 0.3, 0.3) }, tMap: { value: m.map ?? null }, uMapTurn: { value: mapped ? m.map.matrix : new THREE.Matrix3() }, ...(means ? { uMeans: { value: means } } : {}) },
          { ...(tinted ? { TINTED: 1 } : {}), ...(means ? { PAINTED: means.length } : {}), ...(mapped ? { MAPPED: 1 } : {}) }));
      }
      return known.get(key);
    };
    eachStanding(group, (o, material, card, cutout) => {
      if (cutout && !card) return;
      scene.add(standIn(o, card ? square : o.geometry, card ? crown : from(material, o.geometry), false));
    });

    const plan = canvasFor(PLAN, PLAN, { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping };
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(plan); renderer.render(scene, new THREE.Camera());
    renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); renderer.shadowMap.autoUpdate = was.shadows; renderer.toneMapping = was.tone;

    const spots = new Float32Array(LAP * 4);
    for (let i = 0; i < LAP; i++) {
      const t = (i + 0.5) / LAP * line.length, a = line[Math.floor(t) % line.length].pos, b = line[(Math.floor(t) + 1) % line.length].pos, k = t % 1;
      spots[i * 4] = a.x + (b.x - a.x) * k; spots[i * 4 + 1] = a.z + (b.z - a.z) * k;
    }
    const lineMap = new THREE.DataTexture(spots, LAP, 1, THREE.RGBAFormat, THREE.FloatType); lineMap.needsUpdate = true;
    const seen = canvasFor(ROUND, LAP, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    paint(renderer, seen, brush(LOOK_ROUND, {
      tPlan: { value: plan.texture }, tLine: { value: lineMap }, uArea: { value: area }, tHills: { value: hills?.high ?? null },
      uHillRing: { value: hills?.ring ?? new THREE.Vector2() }, uHillGrid: { value: hills?.grid ?? new THREE.Vector2(1, 1) }, uMiddle: { value: hills?.middle ?? new THREE.Vector2() },
      uHillColour: { value: hills?.colour ?? new THREE.Color(0.2, 0.24, 0.28) },
    }), 4);
    plan.dispose(); lineMap.dispose(); square.dispose(); for (const m of made) m.dispose();
    skyline.value = seen.texture;
  }

  return {
    /** A new circuit: what stands on it, its centreline, the country round it and the colour of its leaves. */
    fit(on, frames, country, leaves = 0x3a4a24) { group = on; line = frames; hills = country ?? null; leaf = new THREE.Color(leaves); stale = true; },
    clear() { group = line = hills = null; stale = false; drop(); },
    /** Before a view is drawn, once the country has been painted. */
    show(renderer) { if (!stale || !group) return; stale = false; draw(renderer); },
  };
}
