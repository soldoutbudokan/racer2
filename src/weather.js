/**
 * Race weather: what the menu offers and what a wet track does to the tyres.
 *
 * Dry is the default and changes nothing: `specForWeather(spec, 'dry')` hands
 * back the very same frozen spec, so a dry race drives exactly as before.
 *
 * Wet scales each surface's tyre μ. Everything that plans against grip reads
 * the car's spec (car.js's tyres and traction, getSteerCap's speed-sensitive
 * lock, getDrivingLimits for the AI's speed plan and the line aid's speeds),
 * so one scaled `mu` slows the whole field consistently: the AI brakes
 * earlier and corners slower in the wet rather than sliding off at its dry
 * pace. The line itself stays the dry solve (idealLine.js keys on `dry`), as
 * a racing line barely moves in the rain; only the speeds over it change.
 *
 * Shared by the game and the Node suites (scripts/weather-test.mjs).
 */

export const WEATHERS = Object.freeze(['dry', 'wet']);
export const DEFAULT_WEATHER = 'dry';

// Fraction of dry μ left on a wet surface. Wet asphalt on a treaded tyre keeps
// about seven tenths of its dry grip; painted kerbs are the slipperiest thing
// on a wet circuit; wet grass is greasier than dry, and gravel barely changes.
export const WET_GRIP = Object.freeze({ road: 0.72, kerb: 0.55, grass: 0.8, gravel: 0.92 });

// cannon's RaycastVehicle limits a braking tyre by its grip only when the tyre
// is also cornering: it scales the impulses back into the friction circle only
// where there is a side force, so in a straight line the brake clamp itself is
// the limit (the dry cars stop at their clamps, ~1.7 g in the GT3). The wet
// spec scales the clamps by the wet road's grip as well, so a straight-line
// stop lengthens in the rain as much as a corner slows; the AI's braking plan
// (getDrivingLimits) reads the same clamps.
export const WET_BRAKE = WET_GRIP.road;

export function normaliseWeather(value) {
  return WEATHERS.includes(value) ? value : DEFAULT_WEATHER;
}

const wetSpecs = new WeakMap();

/**
 * The car's specification for a weather. Dry returns `spec` itself; wet
 * returns a frozen copy (one per spec, so identity checks such as the AI's
 * `car.spec !== spec` stay cheap) with μ scaled per surface and the brake
 * clamps scaled to the wet road, `weather: 'wet'`
 * and `dry` pointing back at the original.
 */
export function specForWeather(spec, weather = DEFAULT_WEATHER) {
  if (normaliseWeather(weather) !== 'wet') return spec;
  if (spec.weather === 'wet') return spec;
  let wet = wetSpecs.get(spec);
  if (!wet) {
    const mu = {};
    for (const [surface, value] of Object.entries(spec.mu)) mu[surface] = value * (WET_GRIP[surface] ?? WET_GRIP.road);
    wet = Object.freeze({
      ...spec,
      mu: Object.freeze(mu),
      brakeFront: spec.brakeFront * WET_BRAKE,
      brakeRear: spec.brakeRear * WET_BRAKE,
      weather: 'wet',
      dry: spec,
    });
    wetSpecs.set(spec, wet);
  }
  return wet;
}

// Time-trial ghosts are kept per weather: a wet lap is never measured against
// a dry one. Dry keeps the key ghosts were always stored under.
export function ghostCarKey(carId, weather = DEFAULT_WEATHER) {
  return normaliseWeather(weather) === 'wet' ? `${carId}.wet` : carId;
}
