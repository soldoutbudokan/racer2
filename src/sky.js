import * as THREE from 'three';
import { GROUND_ORDER, storm, STORM_SKY_GLSL } from './rain/shared.js';
import { CLOUD_LOOKUP_GLSL } from './scenery/clouds.js';

/**
 * Art-directed clear-afternoon sky, with a rain cloud to swap in (`uStorm`).
 *
 * three's Preetham `Sky` is tuned for a tone-mapping exposure near 0.5; the
 * game's lights are tuned for 1.0, and at 1.0 that sky rendered almost white
 * from the horizon to the zenith on every circuit. This dome is a gradient
 * with the parts that make a clear sky read as one:
 *
 *   - a deep blue zenith that pales on the way down, still blue a hand's
 *     breadth above the ground and a clean white only at the very bottom,
 *   - a horizon colour taken from the circuit's fog, so distant terrain
 *     melts into the sky instead of meeting it at an edge,
 *   - forward scattering round the sun (two lobes and a disc) and a warm
 *     wash along the horizon under it,
 *   - the circuit's clouds, from a picture painted once (scenery/clouds.js),
 *   - a dark ground hemisphere below the horizon, in the PMREM environment
 *     only, so car paint reflects a horizon line instead of bright sky on its
 *     flanks.
 *
 * Colours are linear and scene-referred: they go through the same ACES
 * transform as everything else.
 */
const vertexShader = /* glsl */`
  varying vec3 vWorldPosition;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPosition = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
    gl_Position.z = gl_Position.w; // on the far plane
  }
`;

/** The clear sky along a world direction, without the sun's disc. Car paint and glass mirror it too, blurred over the angle `wide`. */
export const CLEAR_SKY_GLSL = /* glsl */`
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform sampler2D tClouds;
  uniform float uClouds;
  ${CLOUD_LOOKUP_GLSL}
  vec3 clearSky(const in vec3 dir, const in float wide) {
    float t = max(dir.y, 0.0);
    vec3 col = mix(uHorizon * 1.07, uMid, 1.0 - exp(-t * 10.0));
    col = mix(col, uZenith, smoothstep(0.10, 0.95, t));

    // Away from the sun the sky deepens a touch (Rayleigh phase).
    float cosT = dot(dir, uSunDir);
    col *= 0.92 + 0.08 * (1.0 - cosT) * 0.5 + 0.08 * cosT * cosT;

    // Horizon warmth under the sun.
    vec2 flatDir = normalize(dir.xz + 1e-5);
    vec2 flatSun = normalize(uSunDir.xz + 1e-5);
    float az = max(dot(flatDir, flatSun), 0.0);
    float low = pow(1.0 - t, 6.0);
    col = mix(col, col * uSunColor * 1.25, low * az * az * 0.55);

    // Forward scattering: a broad glow and a tight aureole.
    float c = max(cosT, 0.0);
    col += uSunColor * (pow(c, 7.0) * 0.16 + pow(c, 60.0) * 0.42 + pow(c, 900.0) * 1.6);

    if (uClouds > 0.0) {
      vec4 cloud = cloudsAt(tClouds, dir, wide);
      col = col * (1.0 - cloud.a) + cloud.rgb * uClouds;
    }
    return col;
  }
  vec3 clearSky(const in vec3 dir) { return clearSky(dir, 0.0); }
`;

const fragmentShader = /* glsl */`
  uniform vec3 uGround;
  uniform float uIntensity;
  uniform float uDisc;
  uniform float uSaturation;
  uniform float uGroundMix;
  uniform float uStorm;
  varying vec3 vWorldPosition;
  ${STORM_SKY_GLSL}
  ${CLEAR_SKY_GLSL}

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec3 dir = normalize(vWorldPosition - cameraPosition);
    vec3 col = uStorm > 0.5 ? stormSky(dir, 1.0) : clearSky(dir);

    // The sun itself, behind the clouds. No lens shows its rim: the glare falls
    // off with the square of the distance from the middle, so a few degrees of
    // sky burn out and there is no edge to them.
    if (uStorm < 0.5) {
      float veil = uClouds > 0.0 ? cloudsAt(tClouds, dir, 0.0).a : 0.0;
      vec3 off = dir - uSunDir;
      col += mix(uSunColor, vec3(1.0), 0.6) * uDisc / (1.0 + dot(off, off) * 27000.0) * (1.0 - veil);
    }

    // Below the horizon: ground bounce, reached quickly so reflections get a
    // crisp horizon line. Only the environment capture uses it; the visible
    // dome keeps the haze colour there, because from a high camera the edge
    // of the world is below the horizon and would show a dark band.
    col = mix(col, uGround, smoothstep(0.0, -0.06, dir.y) * uGroundMix);

    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSaturation);
    col *= uIntensity;
    // Break up 8-bit banding in the long gradients.
    col *= 1.0 + (hash(gl_FragCoord.xy) - 0.5) * 0.012;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const SKY_DEFAULTS = {
  zenith: 0x376a9f,
  mid: 0x82aacb,
  horizon: 0xc9d3d6,
  ground: 0x6f7060,
  sun: 0xffe2bd,
};

// Drawn when all that can hide it has been. A wet road is the exception: it
// mirrors what is in the frame, and that has to hold the sky.
export const SKY_LAST = GROUND_ORDER + 1, SKY_BEFORE_ROAD = GROUND_ORDER - 2;

const col = (hex) => ({ value: new THREE.Color(hex) });
/** What the sky looks like now. One set for the dome and for everything that mirrors it. */
export const skyLook = {
  uZenith: col(SKY_DEFAULTS.zenith),
  uMid: col(SKY_DEFAULTS.mid),
  uHorizon: col(SKY_DEFAULTS.horizon),
  uSunColor: col(SKY_DEFAULTS.sun),
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uStorm: { value: 0 },
  tClouds: { value: null },
  uClouds: { value: 0 },            // how bright the clouds are; 0 for none
};

export function createSky(sunDir) {
  skyLook.uSunDir.value.copy(sunDir).normalize();
  const uniforms = {
    ...skyLook, ...storm,
    uGround: col(SKY_DEFAULTS.ground),
    uIntensity: { value: 1 },
    uDisc: { value: 26 },
    uSaturation: { value: 1 },
    uGroundMix: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'sky',
    uniforms, vertexShader, fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
  mesh.name = 'sky';
  mesh.scale.setScalar(5000);
  mesh.frustumCulled = false;
  mesh.renderOrder = SKY_LAST;

  // Per-circuit look: the horizon follows the fog so the two always match,
  // and a theme can shift the blue overhead (dustier desert, crisper alps).
  function setAtmosphere({ horizon, zenith, mid } = {}) {
    uniforms.uHorizon.value.set(horizon ?? SKY_DEFAULTS.horizon);
    uniforms.uZenith.value.set(zenith ?? SKY_DEFAULTS.zenith);
    uniforms.uMid.value.set(mid ?? SKY_DEFAULTS.mid);
  }

  return { mesh, uniforms, setAtmosphere };
}
