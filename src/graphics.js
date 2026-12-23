// Budgets are in physical pixels, so a 4K display cannot silently multiply
// the GPU workload. Automatic quality starts modestly and steps down only
// after sustained slow frames; a tab switch or shader compilation is ignored.
// `trees` is how far from the camera, in metres, they are drawn as models,
// `grass` how far its blades stand up, `turf` how the lawn is looked into
// (scenery/ground/land.js), `probes` how finely ground seen edge on
// is filtered, and `clouds` how many pixels wide the picture of the sky is.
export const GRAPHICS = {
  performance: { label: 'Performance', pixelRatio: 0.85, pixels: 1280 * 720, shadow: 1024, trees: 38, grass: 26, turf: [0, 0, 0], probes: 2, clouds: 2048 },
  balanced: { label: 'Balanced', pixelRatio: 1, pixels: 1600 * 900, shadow: 1024, trees: 56, grass: 42, turf: [6, 24, 1], probes: 2, clouds: 3072 },
  high: { label: 'High', pixelRatio: 1.5, pixels: 1920 * 1080, shadow: 2048, trees: 72, grass: 58, turf: [8, 32, 1], probes: 4, clouds: 4096 },
};

export function renderPixelRatio(width, height, dpr, preset, scale = 1) {
  const budget = GRAPHICS[preset] || GRAPHICS.balanced;
  return Math.min(dpr, budget.pixelRatio, Math.sqrt(budget.pixels / (width * height))) * scale;
}

export function createGraphicsController(apply, saved = 'auto') {
  let choice, preset, scale, warmup, elapsed, samples;
  function resetSamples() { warmup = 1800; elapsed = 0; samples = 0; }
  function select(value) {
    choice = value === 'auto' || Object.hasOwn(GRAPHICS, value) ? value : 'auto';
    preset = choice === 'auto' ? 'balanced' : choice;
    scale = 1;
    resetSamples();
    apply(preset, scale);
  }
  function sample(ms) {
    if (choice !== 'auto' || !Number.isFinite(ms) || ms <= 0 || ms > 1000) return;
    if (warmup > 0) { warmup -= ms; return; }
    // One shader compile or GC pause is not a slow machine: a single frame
    // counts for at most 100 ms, so only a run of slow frames moves the average.
    elapsed += Math.min(ms, 100); samples++;
    if (elapsed < 1800 || samples < 12) return;
    if (elapsed / samples > 23) {
      const previous = `${preset}:${scale}`;
      if (preset === 'balanced') preset = 'performance';
      else scale = Math.max(0.65, scale - 0.1);
      if (`${preset}:${scale}` !== previous) apply(preset, scale);
      resetSamples();
    } else { elapsed = 0; samples = 0; }
  }
  select(saved);
  return { select, sample, resetSamples,
    get choice() { return choice; }, get preset() { return preset; },
    get scale() { return scale; } };
}
