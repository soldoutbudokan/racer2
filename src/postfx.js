/**
 * The passes that run after the scene is drawn.
 *
 * Neither one swaps the composer's buffers, and nothing else does either, so
 * the scene always lands in the same target and the composer's second one is
 * never allocated.
 */
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { makeRandom } from './scenery/rng.js';
import { MIST_GLSL } from './rain/spray.js';
import { FOCUS_GLSL, focusUniforms, LongLens } from './longLens.js';
import { Shutter, SHUTTER_GLSL, shutterUniforms } from './shutter.js';

/** Replace text in a three shader, loudly if an upgrade has moved it. */
function patch(source, from, to) {
  if (!source.includes(from)) throw new Error(`postfx: shader text not found: ${from}`);
  return source.replaceAll(from, to);
}

// Colour step between neighbouring pixels, 0-1 on screen, that counts as an
// edge. Three ships 0.2, which skips most edges on this game's dark road and
// foliage; below about 0.1 the search starts working on texture grain.
const EDGE_STEP = 0.125;

/**
 * Three's bloom, but no pixel may light up its surroundings by itself. The sun
 * in a boat's window half a mile off is thousands of times brighter than paper
 * and one pixel wide: blurred as it is, it makes a hard-edged square of light.
 */
export class GlowPass extends UnrealBloomPass {
  constructor(size, strength, radius, threshold) {
    super(size, strength, radius, threshold);
    const m = this.materialHighPassFilter;
    m.fragmentShader = patch(m.fragmentShader, 'vec3 luma =', `float peak = max( texel.r, max( texel.g, texel.b ) );
			texel.rgb = peak < 1e5 ? texel.rgb * min( 1.0, 30.0 / max( peak, 1e-3 ) ) : vec3( 0.0 );
			vec3 luma =`);
  }
}

/**
 * Tone-map and encode the frame, then anti-alias the result onto the screen.
 *
 * FXAA finds edges by comparing neighbouring colours against a fixed step, so
 * it has to see the colours the eye will. Run on the linear HDR scene, as it
 * used to be, the step was blind to edges in shade (two dark greys a viewer
 * can tell apart differ by almost nothing in linear light) and what it did
 * blend could be pulled apart again by the tone curve.
 *
 * The buffer between the two is 8-bit with no depth: a third of the size of
 * the HDR target the passes used to share, and FXAA reads it many times over.
 */
export class FinishPass extends Pass {
  constructor(camera) {
    super();
    this.needsSwap = false;
    this.camera = camera;
    // Made the first time the camera beside the track is used, and the first
    // time one is that travels with a car.
    this.lens = this.shutter = null;
    this.size = new THREE.Vector2(1, 1);
    this.focus = { ...focusUniforms(), ...shutterUniforms() };
    this.output = new OutputPass();
    // In the rain the frame is seen through the spray gathered in a small
    // buffer (rain/spray.js): done here, it costs no pass of its own.
    this.mist = {
      uMist: { value: 0 }, tThick: { value: null }, tDepth: { value: null },
      uThickSize: { value: new THREE.Vector2(1, 1) }, uNearFar: { value: new THREE.Vector2(1, 2) },
      tStormNoise: { value: null }, uSpeck: { value: new THREE.Vector2() },
    };
    // Light the air adds on the way, to be taken off again, and what the rest
    // is then worth (rain/index.js).
    this.air = { uAir: { value: new THREE.Vector4(0, 0, 0, 1) } };
    const { material } = this.output;
    Object.assign(material.uniforms, this.mist, this.focus, this.air);
    material.fragmentShader = patch(patch(material.fragmentShader,
      'void main() {', `${FOCUS_GLSL}\n${MIST_GLSL}\n${SHUTTER_GLSL}\nuniform vec4 uAir;\nvoid main() {`),
      'gl_FragColor = texture2D( tDiffuse, vUv );', `gl_FragColor = texture2D( tDiffuse, vUv );
      float left = 1.0;
      if ( uLens.w > 0.0 ) left = leftSharp( vUv );
      if ( uStreaks > 0.5 ) gl_FragColor.rgb = throughShutter( gl_FragColor.rgb, vUv );
      if ( uMist > 0.5 && left > 0.004 ) gl_FragColor.rgb = throughMist( gl_FragColor.rgb, vUv );
      if ( uLens.w > 0.0 ) gl_FragColor.rgb = lensRest + left * gl_FragColor.rgb + ( uMist > 0.5 ? ( 1.0 - left ) * glowOf( vUv ) : vec3( 0.0 ) );
      gl_FragColor.rgb = max( gl_FragColor.rgb - uAir.rgb, 0.0 ) * uAir.a;`);
    this.weather = null;
    this.fxaa = new ShaderPass({
      ...FXAAShader,
      fragmentShader: patch(FXAAShader.fragmentShader,
        'edgeDetectionQuality = .2;', `edgeDetectionQuality = ${EDGE_STEP};`),
    });
    this.graded = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  }

  setSize(width, height) {
    this.graded.setSize(width, height);
    this.size.set(width, height); this.lens?.setSize(width, height); this.shutter?.setSize(width, height);
    this.weather?.setSize(width, height);
    this.fxaa.uniforms.resolution.value.set(1 / width, 1 / height);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.weather?.gather(renderer, readBuffer);
    const { focus = 0, pan, held, then } = this.camera?.userData ?? {};
    if (focus > 0 && !this.lens) { this.lens = new LongLens(this.focus, this.mist); this.lens.setSize(this.size.x, this.size.y); }
    if (then && !this.shutter) { this.shutter = new Shutter(this.focus); this.shutter.setSize(this.size.x, this.size.y); }
    this.lens?.render(renderer, this.camera, focus, readBuffer, pan, held);
    this.shutter?.render(renderer, this.camera, readBuffer);
    this.output.render(renderer, this.graded, readBuffer);
    this.weather?.overlay(renderer, this.graded);
    this.fxaa.renderToScreen = this.renderToScreen;
    this.fxaa.render(renderer, writeBuffer, this.graded);
  }

  dispose() {
    this.output.dispose();
    this.fxaa.dispose();
    this.graded.dispose();
    this.lens?.dispose();
    this.shutter?.dispose();
  }
}

/**
 * The 64x64 RGBA noise GTAO's poisson-denoise pass samples, built exactly the
 * way `GTAOPass.generateNoise` builds it, but from a seeded generator rather
 * than `Math.random`, so the pattern is the same on every load. Kept in step
 * with three's version: four simplex lookups per texel, offset by `size` on
 * each axis to decorrelate the channels.
 */
function makeDenoiseNoise(size = 64) {
  const simplex = new SimplexNoise({ random: makeRandom('gtao denoise') });
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const o = (i * size + j) * 4;
      data[o] = (simplex.noise(i, j) * 0.5 + 0.5) * 255;
      data[o + 1] = (simplex.noise(i + size, j) * 0.5 + 0.5) * 255;
      data[o + 2] = (simplex.noise(i, j + size) * 0.5 + 0.5) * 255;
      data[o + 3] = (simplex.noise(i + size, j + size) * 0.5 + 0.5) * 255;
    }
  }
  const tex = new THREE.DataTexture(
    data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

const AO_RADIUS = 0.6;
// Beyond this the radius is under two pixels of the half-size buffer, which
// is noise rather than shading. The effect fades out over the last third.
const AO_FAR = 150;

// Paint, kerb aprons and the road itself are layered with polygonOffset, which
// moves their depth toward the camera by up to this many pixels' worth of
// slope. Seen at a low angle that is far more than their real few millimetres:
// a white line 100 m off stands 40 cm proud in the depth buffer, and would
// shade the road beside it. Nothing nearer the surface than this occludes it.
const LAYER_PIXELS = 3.5;

const NORMAL_FROM_DEPTH = {
  uniforms: {
    tDepth: { value: null },
    cameraProjectionMatrixInverse: { value: new THREE.Matrix4() },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4( position.xy, 0.0, 1.0 );
    }`,
  // Depth is linear across the screen for any flat surface, so along each axis
  // the four steps between five neighbouring depths agree wherever they stay on
  // one. Two steps that agree are taken as the surface: the pair behind this
  // pixel, the pair ahead, or, when a line of paint one pixel wide makes this
  // pixel the odd one out, the outer two. (Three's own version has only the
  // first two choices, and draws a dotted black line along thin paint.)
  fragmentShader: /* glsl */`
    uniform highp sampler2D tDepth;
    uniform mat4 cameraProjectionMatrixInverse;
    varying vec2 vUv;

    float depthAt( const in ivec2 p ) { return texelFetch( tDepth, p, 0 ).x; }
    vec3 viewAt( const in vec2 uv, const in float depth ) {
      vec4 v = cameraProjectionMatrixInverse * vec4( vec3( uv, depth ) * 2.0 - 1.0, 1.0 );
      return v.xyz / v.w;
    }
    float slope( const in ivec2 p, const in ivec2 axis, const in float c ) {
      float l = depthAt( p - axis ), r = depthAt( p + axis );
      float a = l - depthAt( p - 2 * axis ), b = c - l, d = r - c, e = depthAt( p + 2 * axis ) - r;
      float behind = abs( a - b ), ahead = abs( d - e ), outer = 2.0 * abs( a - e );
      if ( outer < min( behind, ahead ) ) return 0.5 * ( a + e );
      return behind < ahead ? b : d;
    }
    void main() {
      vec2 texel = 1.0 / vec2( textureSize( tDepth, 0 ) );
      ivec2 p = ivec2( vUv / texel );
      float c = depthAt( p );
      if ( c >= 1.0 ) { gl_FragColor = vec4( 0.5, 0.5, 1.0, 1.0 ); return; }
      vec3 here = viewAt( vUv, c );
      vec3 dx = viewAt( vUv + vec2( texel.x, 0.0 ), c + slope( p, ivec2( 1, 0 ), c ) ) - here;
      vec3 dy = viewAt( vUv + vec2( 0.0, texel.y ), c + slope( p, ivec2( 0, 1 ), c ) ) - here;
      gl_FragColor = vec4( normalize( cross( dx, dy ) ) * 0.5 + 0.5, 1.0 );
    }`,
};

/**
 * Half-resolution ambient occlusion from the depth buffer the scene was just
 * drawn with.
 *
 * Three's pass draws every mesh a second time to collect depth and normals,
 * and each of those renders redraws the shadow map as well: over half of
 * High's draw calls went on the two repeats. The scene target already holds
 * the depth, and one small full-screen pass turns that into normals. It also
 * sees foliage as it was drawn, cut-outs included, where the redraw had to
 * leave leaves out and shaded whatever stood behind them instead.
 */
export class DepthAOPass extends GTAOPass {
  constructor(scene, camera) {
    super(scene, camera, 1, 1);
    this.needsSwap = false;
    this._renderGBuffer = false;      // never draw the scene again
    this.gtaoRenderTarget.depthBuffer = false;
    this.pdRenderTarget.depthBuffer = false;

    this.normals = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
    });
    this.normalsMaterial = new THREE.ShaderMaterial({
      ...NORMAL_FROM_DEPTH,
      uniforms: THREE.UniformsUtils.clone(NORMAL_FROM_DEPTH.uniforms),
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    this.gtaoMaterial.uniforms.tNormal.value = this.normals.texture;
    this.pdMaterial.uniforms.tNormal.value = this.normals.texture;

    this.blendIntensity = 0.65;
    this.updateGtaoMaterial({
      radius: AO_RADIUS, distanceExponent: 1, thickness: 1, scale: 1, samples: 8,
    });
    this.pdNoiseTexture.dispose();
    this.pdNoiseTexture = makeDenoiseNoise();
    this.pdMaterial.uniforms.tNoise.value = this.pdNoiseTexture;

    const far = AO_FAR.toFixed(1);
    this.gtaoMaterial.fragmentShader = [
      ['if (depth >= 1.0) {', `if (depth >= 1.0 || getViewZ(depth) < -${far}) {`],
      ['vec3 viewNormal = getViewNormal(vUv);', `vec3 viewNormal = getViewNormal(vUv);
        float layer = -viewPos.z * ${(LAYER_PIXELS * 2).toFixed(1)}
          / (cameraProjectionMatrix[1][1] * float(textureSize(tDepth, 0).y));`],
      ['if (abs(viewDelta.z) < thickness) {',
        'if (abs(viewDelta.z) < thickness && dot(viewDelta, viewNormal) > layer) {'],
      ['ao = pow(ao, scale);',
        `ao = mix(pow(ao, scale), 1., smoothstep(${(AO_FAR * 0.66).toFixed(1)}, ${far}, -viewPos.z));`],
    ].reduce((source, [from, to]) => patch(source, from, to), this.gtaoMaterial.fragmentShader);
  }

  /** Takes the scene's size; the occlusion itself is worked out at half. */
  setSize(width, height) {
    const w = Math.max(1, Math.round(width / 2)), h = Math.max(1, Math.round(height / 2));
    super.setSize(w, h);
    this.normals.setSize(w, h);
  }

  render(renderer, writeBuffer, readBuffer) {
    const { camera } = this;
    const gtao = this.gtaoMaterial.uniforms, denoise = this.pdMaterial.uniforms;
    const normals = this.normalsMaterial.uniforms;
    for (const u of [gtao, denoise, normals]) {
      u.tDepth.value = readBuffer.depthTexture;
      u.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    }
    gtao.cameraNear.value = camera.near;
    gtao.cameraFar.value = camera.far;
    gtao.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    gtao.cameraWorldMatrix.value.copy(camera.matrixWorld);

    this.renderPass(renderer, this.normalsMaterial, this.normals);
    this.renderPass(renderer, this.gtaoMaterial, this.gtaoRenderTarget, 0xffffff, 1.0);
    this.renderPass(renderer, this.pdMaterial, this.pdRenderTarget, 0xffffff, 1.0);

    // Multiplied straight onto the scene, with no copy into a second buffer.
    this.blendMaterial.uniforms.intensity.value = this.blendIntensity;
    this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture;
    this.renderPass(renderer, this.blendMaterial, readBuffer);
  }

  dispose() {
    super.dispose();
    this.gtaoMaterial.dispose();      // three's own dispose misses these two
    this.blendMaterial.dispose();
    this.normals.dispose();
    this.normalsMaterial.dispose();
  }
}
