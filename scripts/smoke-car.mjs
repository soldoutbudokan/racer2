// Headless smoke test for the procedural car builder.
// Stubs the canvas 2D context so the texture generators run, then builds each
// archetype and checks the geometry for NaNs and sane bounds.
import * as THREE from 'three';

// --- minimal DOM canvas stub ---
function ctxStub() {
  return new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createImageData') {
        return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      }
      if (prop === 'getImageData') {
        return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      }
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
        return () => ({ addColorStop() {} });
      }
      if (prop === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set() { return true; },
  });
}
globalThis.document = {
  createElement(tag) {
    if (tag === 'canvas') {
      return { width: 0, height: 0, getContext: () => ctxStub() };
    }
    return {};
  },
};

const { buildVisualCar, ARCHETYPE_KEYS, loadCars } = await import('../src/carModels/index.js');
await loadCars();

function checkGeom(label, geo) {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  let nan = 0, badNormal = 0;
  for (let i = 0; i < pos.count; i++) {
    if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) nan++;
    if (nor) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 0.5) badNormal++;
    }
  }
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  console.log(`  [${label}] verts=${pos.count} tris=${geo.index ? geo.index.count / 3 : '?'} nan=${nan} badNormal=${badNormal}`);
  console.log(`     bbox x[${b.min.x.toFixed(2)},${b.max.x.toFixed(2)}] y[${b.min.y.toFixed(2)},${b.max.y.toFixed(2)}] z[${b.min.z.toFixed(2)},${b.max.z.toFixed(2)}]`);
  return nan === 0;
}

function countMeshes(obj) {
  let n = 0, tris = 0;
  obj.traverse((o) => {
    if (o.isMesh) {
      n++;
      const g = o.geometry;
      if (g && g.index) tris += Math.min(g.index.count, g.drawRange.count) / 3;
      else if (g && g.getAttribute('position')) tris += g.getAttribute('position').count / 3;
    }
  });
  return { n, tris: Math.round(tris) };
}

// The painted bodywork. What else a body has, such as the linings of its
// openings, may face inward.
const findHull = (root) => root.getObjectByName('car-paint');

let ok = true;
for (const key of ARCHETYPE_KEYS) {
  console.log(`\n=== archetype: ${key} ===`);
  const v = buildVisualCar(key, 0xc8161d);
  console.log(`  root children=${v.root.children.length} wheels=${v.wheels.length} brakeLights=${!!v.brakeLights}`);
  // hull is the first Mesh child
  const hull = findHull(v.root);
  if (hull) ok = checkGeom('hull', hull.geometry) && ok;
  const rootStats = countMeshes(v.root);
  const wheelStats = v.wheels.reduce((a, w) => {
    const s = countMeshes(w); return { n: a.n + s.n, tris: a.tris + s.tris };
  }, { n: 0, tris: 0 });
  console.log(`  root meshes=${rootStats.n} tris=${rootStats.tris} | 4 wheels meshes=${wheelStats.n} tris=${wheelStats.tris}`);
  console.log(`  TOTAL tris/car ≈ ${rootStats.tris + wheelStats.tris}`);
  // contract check
  if (v.wheels.length !== 4) { console.log('  !! expected 4 wheels'); ok = false; }
  if (!v.brakeLights || !v.brakeLights.material) { console.log('  !! brakeLights missing/invalid'); ok = false; }
  else if (!('emissiveIntensity' in v.brakeLights.material)) { console.log('  !! brakeLights material has no emissiveIntensity'); ok = false; }
}

// --- winding check via signed volume (positive => outward CCW) ---
{
  for (const key of ARCHETYPE_KEYS) {
  const v = buildVisualCar(key, 0xc8161d);
  const hull = findHull(v.root);
  if (!hull) { console.log('\n!! no indexed hull mesh found — cannot check winding'); ok = false; }
  const pos = hull && hull.geometry.getAttribute('position');
  const idx = hull && hull.geometry.index;
  if (idx) {
  let vol = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < Math.min(idx.count, hull.geometry.drawRange.count); i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    vol += a.dot(b.clone().cross(c)) / 6;
  }
  console.log(`${key}: HULL signed volume = ${vol.toFixed(3)} (${vol > 0 ? 'OUTWARD ok' : 'INSIDE-OUT — flip winding'})`);
  if (vol <= 0) ok = false;
  }
  }
}

console.log(ok ? '\nSMOKE OK' : '\nSMOKE FAILED');
process.exit(ok ? 0 : 1);
