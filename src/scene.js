import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GRAPHICS, renderPixelRatio, createGraphicsController } from './graphics.js';
import { DepthAOPass, FinishPass, GlowPass } from './postfx.js';
import { createSky, SKY_DEFAULTS } from './sky.js';
import { createWeather } from './rain/index.js';
import { STORM_FALLOFF } from './rain/shared.js';
import { SUN_DIR } from './sun.js';
import { createStandingShade } from './standingShade.js';
import { createSkyline } from './skyline.js';
import { forest, nearTrees } from './scenery/forest/crownLight.js';
import { meadowReach } from './scenery/ground/meadow.js';
import { turfDepth } from './scenery/ground/land.js';
import { setGroundProbes } from './scenery/ground/textures.js';

/**
 * Colour grade, folded into the tone-mapping function so every path gets it
 * at no cost: Performance tone-maps in each material, Balanced and High in
 * the OutputPass, and both call ACESFilmicToneMapping. Applied after ACES, in
 * display-linear: a little saturation back (ACES greys out bright colour),
 * cool shadows and warm highlights for the afternoon light (under a rain cloud
 * white is white), and a gentle S-curve so the frame has a black and a white in
 * it.
 */
const GRADE_GLSL = /* glsl */`
vec3 ACESFilmicToneMapping( vec3 color ) {
  vec3 c = ACESFilmicToneMappingBase( color );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( vec3( 0.0 ), mix( vec3( l ), c, 1.025 ) );
  float rain = smoothstep( 1.0, 1.25, toneMappingExposure );
  c *= mix( vec3( 0.975, 1.0, 1.035 ), mix( vec3( 1.025, 1.0, 0.965 ), vec3( 1.0 ), rain ), smoothstep( 0.04, 0.55, l ) );
  vec3 s = c * c * ( 3.0 - 2.0 * c );
  // Rain is shot with the lens opened up (rain/index.js) and printed harder:
  // under a cloud, through grey air, nothing is black or white by itself. But
  // a wet lens spreads some of that light over everything.
  c = mix( c, s, 0.18 + 0.40 * rain ) + 0.0034 * rain;
  return clamp( c, 0.0, 1.0 );
}
`;
if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes('ACESFilmicToneMappingBase')) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment
    .replace('vec3 ACESFilmicToneMapping( vec3 color ) {', 'vec3 ACESFilmicToneMappingBase( vec3 color ) {')
    + GRADE_GLSL;
}

// Aerial perspective: how much air a circuit's view crosses. Each circuit's
// linear fog only starts 650-1000 m out, so everything nearer had no air in
// front of it at all and the treelines, stands and towers all sat on one
// flat plane. This adds the exponential extinction of real air, scaled to
// the circuit's own visibility (its fog's far distance): about 7 % at 300 m
// and 20 % at 900 m on the GP, where its linear fog begins and takes over.
const AERIAL_PER_FOG_FAR = 1.1;
// Haze thins with height (scale height in metres), so a ray climbing to a
// peak crosses far less of it than one skimming the ground: mountains keep
// their crests while their feet sink into the air. Without it the extra
// haze, stacked on the circuit's own fog, erased the distant ranges.
const AERIAL_SCALE_HEIGHT = 90;
// Only scenes with circuit-scale fog get it. The garage's paper fog ends at
// 21 m and must keep resolving to the page colour exactly.
const AERIAL_MIN_FOG_FAR = 1000;

/**
 * The haze colour is the sky's own horizon in that direction, not one flat
 * colour: brighter and warmer under the sun and a little cooler away from it,
 * evaluated with the same terms as the sky dome (sky.js) at the horizon. A
 * fogged treeline therefore melts into the sky behind it instead of standing
 * as a pale grey band against the warm glow. In the direct-to-screen paths
 * (Performance, split screen) three mixes fog after tone mapping and sRGB
 * encoding, so the colour goes through the same two transforms first;
 * otherwise those modes fogged toward a darker colour than the sky's horizon.
 */
function aerialFogChunks(sunColor) {
  const v3 = (v) => `vec3( ${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)} )`;
  const c3 = (c) => `vec3( ${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)} )`;
  const flat = new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).normalize();
  return {
    fog_pars_vertex: /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogRay;
#endif
`,
    fog_vertex: /* glsl */`
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	// World-space offset from the camera (the view matrix is rigid, so its
	// transpose undoes the rotation).
	vFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif
`,
    fog_pars_fragment: /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	float rainOnLand( const in float metres ) { return 1.0 - 0.22 * smoothstep( 140.0, 900.0, metres ) + 0.08 * smoothstep( 1000.0, 3000.0, metres ); }
	const vec3 AERIAL_SUN_DIR = ${v3(SUN_DIR)};
	const vec2 AERIAL_SUN_FLAT = vec2( ${flat.x.toFixed(5)}, ${flat.y.toFixed(5)} );
	const vec3 AERIAL_SUN_COLOR = ${c3(sunColor)};
	vec3 aerialHazeColor( const in vec3 base, const in vec3 dir ) {
		float cosT = dot( dir, AERIAL_SUN_DIR );
		vec3 c = base * ( 0.92 + 0.04 * ( 1.0 - cosT ) + 0.08 * cosT * cosT );
		float az = max( dot( normalize( dir.xz + 1e-5 ), AERIAL_SUN_FLAT ), 0.0 );
		float low = pow( 1.0 - max( dir.y, 0.0 ), 6.0 );
		c = mix( c, c * AERIAL_SUN_COLOR * 1.25, low * az * az * 0.55 );
		float s = max( cosT, 0.0 );
		return c + AERIAL_SUN_COLOR * ( pow( s, 7.0 ) * 0.16 + pow( s, 60.0 ) * 0.42 );
	}
#endif
`,
    fog_fragment: /* glsl */`
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		vec3 fogTint = fogColor;
		if ( fogNear < 0.0 ) {
			// Rain (rain/index.js): falling water hangs in the air from the lens
			// outward, with no clear stretch first. The near distance carries the
			// mean free path and the far one how much darker the cloud is straight
			// up than at the horizon, so a hill fades into the sky behind it.
			float fogDist = length( vFogRay );
			fogFactor = 1.0 - exp( fogDist / fogNear );
			fogTint *= mix( 1.0, fogFar, 1.0 - exp( - max( vFogRay.y, 0.0 ) / fogDist * ${STORM_FALLOFF} ) );
			// Land a mile off in the rain is one flat tone, a little darker than the
			// sky over it: the cloud lights the rain in front of it from fewer sides.
			fogTint *= rainOnLand( fogDist );
			#ifdef TONE_MAPPING
				fogTint = toneMapping( fogTint );
			#endif
			fogTint = linearToOutputTexel( vec4( fogTint, 1.0 ) ).rgb;
		} else if ( fogFar >= ${AERIAL_MIN_FOG_FAR.toFixed(1)} ) {
			float fogDist = length( vFogRay );
			// Optical depth through air whose density falls off exponentially
			// with height, relative to a level ray at the ground.
			float rise = vFogRay.y / ${AERIAL_SCALE_HEIGHT.toFixed(1)};
			float column = abs( rise ) > 1e-3 ? ( 1.0 - exp( - rise ) ) / rise : 1.0;
			column *= exp( - max( cameraPosition.y, 0.0 ) / ${AERIAL_SCALE_HEIGHT.toFixed(1)} );
			float airHaze = 1.0 - exp( - fogDist * column * ( ${AERIAL_PER_FOG_FAR.toFixed(3)} / fogFar ) );
			// The circuit's own fog was tuned for the far ranges, so it keeps
			// them; the haze only fills the near and middle distance it left bare.
			fogFactor = max( fogFactor, airHaze );
			fogTint = aerialHazeColor( fogColor, vFogRay / max( fogDist, 1e-3 ) );
			// Thin air scatters blue, whatever dust there is in it; only a long
			// way through is it the colour of the horizon. (Blue on the dust's own
			// yellow made desert air green.)
			vec3 thinAir = mix( vec3( dot( fogTint, vec3( 0.2126, 0.7152, 0.0722 ) ) ), fogTint, 0.35 ) * vec3( 0.74, 0.92, 1.16 );
			fogTint = mix( thinAir, fogTint, smoothstep( 0.0, 0.75, fogFactor ) );
			#ifdef TONE_MAPPING
				fogTint = toneMapping( fogTint );
			#endif
			fogTint = linearToOutputTexel( vec4( fogTint, 1.0 ) ).rgb;
		}
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
	#endif
#endif
`,
  };
}
/**
 * Under a rain cloud (fogNear below zero, see above) the light that stands for
 * the sun is the brighter part of the whole cloud. A sharp glint of it on
 * chrome or lacquer would be a sun that is not there, so its highlight is as
 * wide as that part of the sky.
 */
function wideCloudLight(chunk) {
  const from = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n';
  const at = chunk.indexOf(from, chunk.indexOf('void RE_Direct_Physical('));
  if (at < 0) throw new Error('three has changed RE_Direct_Physical');
  const end = chunk.indexOf('void RE_IndirectDiffuse_Physical', at);
  return `${chunk.slice(0, at)}PhysicalMaterial lit = material;
	#if defined( USE_FOG ) && ! defined( FOG_EXP2 )
		if ( fogNear < 0.0 ) {
			lit.roughness = max( lit.roughness, 0.55 );
			#ifdef USE_CLEARCOAT
				lit.clearcoatRoughness = max( lit.clearcoatRoughness, 0.55 );
			#endif
		}
	#endif
	${chunk.slice(at, end).replaceAll('geometryNormal, material )', 'geometryNormal, lit )').replaceAll('geometryClearcoatNormal, material )', 'geometryClearcoatNormal, lit )')}${chunk.slice(end)}`;
}
if (!THREE.ShaderChunk.fog_fragment.includes('aerialHazeColor')) {
  Object.assign(THREE.ShaderChunk, aerialFogChunks(new THREE.Color(SKY_DEFAULTS.sun)));
  THREE.ShaderChunk.lights_physical_pars_fragment = wideCloudLight(THREE.ShaderChunk.lights_physical_pars_fragment);
}

/**
 * Build a high-fidelity scene: physically-based renderer, ACES tone mapping,
 * sky dome + sun, IBL from a PMREM of the sky, soft shadows, post FX.
 */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // MSAA on the default framebuffer serves the paths that render directly:
    // Performance and split-screen. Balanced and High draw into the composer's
    // own targets and only pay a resolve on the final blit.
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // (fog set after PMREM so it doesn't tint the env map)

  // near 0.6 (not 0.3) doubles far-field depth precision — together with the
  // polygon offsets it keeps the road/ground layering stable at distance.
  const camera = new THREE.PerspectiveCamera(
    62,
    window.innerWidth / window.innerHeight,
    0.6,
    3000
  );

  // Mid-afternoon sun: warm light, shadows long but not raking.
  const sunPos = SUN_DIR.clone();
  const sky = createSky(sunPos);
  scene.add(sky.mesh);
  // track.js sets the horizon to each circuit's haze through this.
  scene.userData.sky = sky;

  // Warm, near-neutral key light keeps white paint and concrete clean. A
  // stronger key / softer fill gives bodywork and kerbs a readable profile.
  const sun = new THREE.DirectionalLight(0xffefd9, 2.95);
  sun.position.copy(sunPos).multiplyScalar(800);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 1600;
  // The shadow map only has to hold what moves and what is close: past its
  // edge the circuit's own shade takes over (standingShade.js). It covers a
  // square of ground this far each way, which seen along a low sun is a wide,
  // flat window, so no texels are spent on sky; aimSun() shapes it.
  const SHADOW_HALF_M = 48, SHADOW_BIAS_M = 0.062, SHADOW_LIFT_M = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const shade = createStandingShade(scene);
  // track.js hands it each new circuit through this.
  scene.userData.shade = shade;
  scene.userData.skyline = createSkyline();

  const sunDir = new THREE.Vector3(), shadowRight = new THREE.Vector3(), shadowUp = new THREE.Vector3();
  let halfUp = SHADOW_HALF_M, lane = null;
  // Which way the light comes from. The shadow camera looks down -sunDir with
  // world up as its up vector, so the axes of the shadow map's image stay the
  // same until the weather changes (three's lookAt: right = up x z, up' = z x
  // right). Returns the direction in use.
  function aimSun(direction) {
    if (direction) sunDir.copy(direction).normalize();
    shadowRight.crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
    shadowUp.crossVectors(sunDir, shadowRight).normalize();
    // The ground, foreshortened, and room for a car standing on its far edge.
    halfUp = SHADOW_HALF_M * sunDir.y + 2;
    Object.assign(sun.shadow.camera, { left: -SHADOW_HALF_M, right: SHADOW_HALF_M, top: halfUp, bottom: -halfUp });
    layShadow(null);
    shade.aim(sunDir);
    return sunDir;
  }
  // Television looks along a narrow lane of ground, up to 250 m of it, and
  // cars may be anywhere between the camera and the one it follows. So there
  // the map covers that lane: coarse along the view, where the road is most
  // foreshortened, and fine across it. It stays put until the next camera
  // takes over. Null lays it out as a square again.
  function layShadow(on) {
    const { camera, mapSize } = sun.shadow, room = camera.far - camera.near;
    lane = on; camera.updateProjectionMatrix(); sun.shadow.bias = -SHADOW_BIAS_M / room; sun.shadow.normalBias = SHADOW_LIFT_M;
    if (!lane) return;
    // The image is what the light sees of the ground; undo its slant so that
    // the lane fills it. Mirrored, it would draw the wrong sides of things.
    const { dx, dz, long, wide } = lane, way = dx * shadowUp.x + dz * shadowUp.z, over = dx * shadowRight.x + dz * shadowRight.z;
    let ex = dz, ez = -dx, a = ex * shadowRight.x + ez * shadowRight.z, c = ex * shadowUp.x + ez * shadowUp.z, det = a * way - over * c;
    if (det < 0) { ex = -ex; ez = -ez; a = -a; c = -c; det = -det; }
    const e = camera.projectionMatrix.elements;
    e[0] = way / det / wide; e[4] = -over / det / wide; e[1] = -c / det / long; e[5] = a / det / long;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // How far apart along the light two neighbours in the map may be on the flat.
    const step = Math.max(Math.abs(dx * sunDir.x + dz * sunDir.z) * long, Math.abs(ex * sunDir.x + ez * sunDir.z) * wide) * 2 / mapSize.x;
    sun.shadow.bias = -Math.max(SHADOW_BIAS_M * 0.6, step * 1.1) / room;
    // A wing's end plate stands nearly along the light: coarse texels need more
    // room there, or they lay stripes of the plate's own shade on it.
    sun.shadow.normalBias = Math.min(0.15, SHADOW_LIFT_M + 1.4 * Math.max(long, wide) / mapSize.x);
  }
  aimSun(sunPos);
  // How far ahead of the car, along the camera's view over the ground, the
  // shadowed square is centred: far enough that little of it is spent on road
  // the chase camera has passed (it never sits more than about 10 m behind).
  const SHADOW_LEAD_M = 35;
  const shadowFocus = new THREE.Vector3();
  const shadowLead = new THREE.Vector3();
  function updateShadowTarget(focus, view, tvLane = null) {
    if (tvLane !== lane) layShadow(tvLane);
    keepDepth();
    if (lane) {
      sun.target.position.set(lane.x, 0, lane.z);
      sun.position.copy(sun.target.position).addScaledVector(sunDir, 800);
      return;
    }
    shadowFocus.set(focus.x, 0, focus.z);
    if (view) {
      view.getWorldDirection(shadowLead);
      shadowLead.y = 0;
      const len = shadowLead.length();
      if (len > 1e-3) shadowFocus.addScaledVector(shadowLead, SHADOW_LEAD_M / len);
    }
    // Quantise the target to whole shadow texels so the shadow edges don't
    // shimmer as the car moves. The steps have to be taken along the shadow
    // map's own axes: snapping world x and z (as this used to) moves the map
    // by fractions of a texel whenever the sun is not on a world axis, which
    // it never is, so every edge crawled as the car drove.
    const wide = 2 * SHADOW_HALF_M / sun.shadow.mapSize.x, tall = 2 * halfUp / sun.shadow.mapSize.y;
    const u = Math.round(shadowFocus.dot(shadowRight) / wide) * wide, v = Math.round(shadowFocus.dot(shadowUp) / tall) * tall;
    sun.target.position.copy(shadowRight).multiplyScalar(u)
      .addScaledVector(shadowUp, v)
      .addScaledVector(sunDir, shadowFocus.dot(sunDir));
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 800);
  }

  // Sky-tinted hemisphere fill — keeps shadows from being pure black
  const hemi = new THREE.HemisphereLight(0xb4c8d6, 0x4a483b, 0.72);
  scene.add(hemi);

  // Subtle cool fill from the opposite azimuth — gives shaded car panels
  // a blue-gray kick that reads as sky bounce rather than pure black.
  const fill = new THREE.DirectionalLight(0x96b4ca, 0.24);
  fill.position.set(-sunPos.x * 300, 200, -sunPos.z * 300);
  scene.add(fill);

  // IBL: the sky alone through PMREM, in its own scene so the capture never
  // depends on what else has been added. Captured brighter than the visible
  // dome, which keeps image-based fill near the level every material was
  // tuned under, and with a small sun disc so the blur has no hot spot.
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(sky.mesh.geometry, sky.mesh.material).copy(sky.mesh));
  const ENV = { uIntensity: 3.2, uDisc: 6, uSaturation: 0.45, uGroundMix: 1 }, CLOUDS_IN_ENV = 0.5;
  function captureEnv(change) {
    const shown = {}, settings = { ...ENV, ...change };
    for (const k in settings) { shown[k] = sky.uniforms[k].value; sky.uniforms[k].value = settings[k]; }
    // Clouds belong in the reflections but add little to the light: the
    // materials were tuned without them.
    shown.uClouds = sky.uniforms.uClouds.value; sky.uniforms.uClouds.value *= CLOUDS_IN_ENV;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    for (const k in shown) sky.uniforms[k].value = shown[k];
    return target;
  }
  const env = captureEnv();
  scene.environment = env.texture;

  // Atmospheric haze, pushed far back so the circuit itself stays crisp and
  // only the distant scenery melts into the horizon. Each circuit replaces
  // this with its own (track.js).
  scene.fog = new THREE.Fog(0xc9d3d6, 900, 4200);

  // Balanced uses only the output transform and anti-aliasing. AO and bloom
  // are allocated lazily for High, then released when leaving it.
  const composer = new EffectComposer(renderer);
  composer.addPass({ enabled: true, needsSwap: false, setSize() {}, dispose() {}, render: (r) => weather.prepare(r) });
  composer.addPass(new RenderPass(scene, camera));
  const finish = new FinishPass(camera);
  composer.addPass(finish);
  // No pass swaps buffers, so this is where the scene is always drawn.
  const sceneTarget = composer.readBuffer;
  let gtao = null, bloom = null;
  let activePreset = 'balanced', activeScale = 1;

  const weather = finish.weather = createWeather({
    renderer, scene, camera, sky, sun, hemi, fill, aimSun, captureEnv, dryEnv: env, sceneTarget, finish,
    cloudWidth: () => GRAPHICS[activePreset].clouds,
    onChange: keepDepth,
  });

  // The occlusion pass, the rain, a long lens and the shutter read the scene's
  // depth, so where there is a composer it has to be a texture. Disposing the
  // target makes three rebuild it with, or without, the attachment.
  function keepDepth() {
    const wanted = activePreset !== 'performance';
    if (wanted === !!sceneTarget.depthTexture) return;
    sceneTarget.dispose();
    sceneTarget.depthTexture = wanted ? new THREE.DepthTexture(sceneTarget.width, sceneTarget.height) : null;
  }

  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const ratio = renderPixelRatio(w, h, window.devicePixelRatio || 1, activePreset, activeScale);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    // Performance renders directly; its unused composer stays tiny.
    composer.setPixelRatio(activePreset === 'performance' ? 1 : ratio);
    composer.setSize(activePreset === 'performance' ? 1 : w, activePreset === 'performance' ? 1 : h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function applyGraphics(preset, scale) {
    activePreset = preset; activeScale = scale;
    keepDepth();
    if (preset === 'high' && !gtao) {
      gtao = new DepthAOPass(scene, camera);
      bloom = new GlowPass(new THREE.Vector2(1, 1), 0.12, 0.5, 1.05);
      composer.insertPass(gtao, 2);
      composer.insertPass(bloom, 3);
    } else if (preset !== 'high' && gtao) {
      composer.removePass(gtao); composer.removePass(bloom);
      gtao.dispose(); bloom.dispose();
      gtao = null; bloom = null;
    }
    nearTrees.metres = GRAPHICS[preset].trees;
    meadowReach.value = GRAPHICS[preset].grass;
    turfDepth.value.set(...GRAPHICS[preset].turf);
    setGroundProbes(GRAPHICS[preset].probes);
    const shadowSize = GRAPHICS[preset].shadow;
    if (sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.map?.dispose(); sun.shadow.map = null;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      layShadow(lane);
    }
    resize();
  }
  let saved = 'auto';
  try { saved = localStorage.getItem('racer2.graphics') || 'auto'; } catch { /* Private browsing. */ }
  const graphics = createGraphicsController(applyGraphics, saved);
  const renderComposer = composer.render.bind(composer);
  composer.render = (dt) => {
    camera.userData.streaked = activePreset !== 'performance';
    if (activePreset === 'performance') {
      renderer.render(scene, camera);
      weather.drawDirect(camera, renderer.domElement.width, renderer.domElement.height);
    } else renderComposer(dt);
  };
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, composer, sun, updateShadowTarget, graphics, weather };
}
