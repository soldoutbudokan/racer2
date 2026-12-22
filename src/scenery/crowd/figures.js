/**
 * People, modelled only to be photographed (index.js): eleven who sit and
 * five who stand. Nobody meets one of these meshes in the game, so they can
 * afford round limbs, and need no face.
 *
 * What carries over is what tells a crowd from a row of pegs at forty metres:
 * bare forearms, short sleeves, caps and long hair, people leaning on their
 * knees or turned to a neighbour, a phone held up. When it rains the same people
 * sit there in ponchos and hoods. Metres; y 0 is the seat for the seated and the
 * ground for the rest; they look toward +z.
 */
import * as THREE from 'three';

/** Which of a person's own colours a surface takes. */
export const SHIRT = 0, SKIN = 1, LEGS = 2, HAIR = 3;

const SIDES = 12;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class Clay {
  constructor() { this.at = []; this.what = []; this.idx = []; this.move = (p) => p; }

  point(p, what, dark) { this.at.push(...this.move(p)); this.what.push(what, dark); return this.at.length / 3 - 1; }

  /** A skin over rings [centre, half across, half through], closed at both ends; folds deepen toward the last. */
  loft(rings, what, dark = 1, folds = 0) {
    const rows = rings.map(([c, u, v], i) => Array.from({ length: SIDES }, (_, k) => { const a = k / SIDES * Math.PI * 2, deep = 1 + folds * i / rings.length * (k % 2 ? -1 : 0.6); return this.point(add(add(c, u, Math.cos(a) * deep), v, Math.sin(a) * deep), what, dark * (k % 2 ? 1 - folds * 3 * i / rings.length : 1)); }));
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < SIDES; k++) { const l = (k + 1) % SIDES; this.idx.push(rows[i][k], rows[i + 1][k], rows[i][l], rows[i][l], rows[i + 1][k], rows[i + 1][l]); }
    for (const [row, c, flip] of [[rows[0], rings[0][0], false], [rows[rows.length - 1], rings[rings.length - 1][0], true]]) { const m = this.point(c, what, dark); for (let k = 0; k < SIDES; k++) { const l = (k + 1) % SIDES; this.idx.push(m, ...(flip ? [row[l], row[k]] : [row[k], row[l]])); } }
  }

  limb(a, b, ra, rb, what, { swell = 1, dark = 1 } = {}) {
    const d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1])), v = cross(d, u), ring = (c, r) => [c, u.map((x) => x * r), v.map((x) => x * r)];
    this.loft([ring(add(a, d, -ra * 0.7), ra * 0.62), ring(a, ra), ring(mix(a, b, 0.4), (ra * 0.6 + rb * 0.4) * swell), ring(b, rb), ring(add(b, d, rb * 0.7), rb * 0.62)], what, dark);
  }

  /** An egg; `keep` cuts it, by the place on it in half sizes. */
  ball(c, [rx, ry, rz], what, { keep = null, dark = 1, turn = (p) => p } = {}) {
    const ROWS = 9, row = [];
    for (let j = 0; j <= ROWS; j++) { const b = j / ROWS * Math.PI; row.push(Array.from({ length: SIDES }, (_, k) => { const a = k / SIDES * Math.PI * 2, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return { n, i: this.point(add(c, turn([n[0] * rx, n[1] * ry, n[2] * rz])), what, dark) }; })); }
    for (let j = 0; j < ROWS; j++) for (let k = 0; k < SIDES; k++) {
      const l = (k + 1) % SIDES, p = row[j][k], q = row[j][l], r = row[j + 1][k], s = row[j + 1][l];
      for (const t of [[p, q, r], [q, s, r]]) if (!keep || keep(...[0, 1, 2].map((e) => (t[0].n[e] + t[1].n[e] + t[2].n[e]) / 3))) this.idx.push(t[0].i, t[1].i, t[2].i);
    }
  }

  geometry(shade) {
    const g = new THREE.BufferGeometry(), n = this.at.length / 3; for (let i = 0; i < n; i++) this.what[i * 2 + 1] *= shade(this.at[i * 3], this.at[i * 3 + 1], this.at[i * 3 + 2]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('what', new THREE.Float32BufferAttribute(this.what, 2)); g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}

/**
 * @param {object} o  lean, twist (the trunk), nod, look (the head), elbows and
 *   hands (left first; [across, up, ahead], from the seat or for the standing
 *   from the hip), hair, glasses, slim, stout, shorts, sleeves, holds; for the
 *   rain a hood, and a poncho over everything
 */
function person(o) {
  const c = new Clay(), up = o.standing ? 0.9 : 0, wide = o.slim ? 0.86 : o.stout ? 1.14 : 1, deep = o.slim ? 0.9 : o.stout ? 1.34 : 1;
  const lean = o.lean ?? 0, twist = o.twist ?? 0, cl = Math.cos(lean), sl = Math.sin(lean), ct = Math.cos(twist), st = Math.sin(twist);
  // The trunk bends at the hip and turns at the waist.
  const trunk = ([x, y, z]) => { const t = smooth(0.05, 0.35, y), a = x * (1 + (ct - 1) * t) + z * st * t, b = z * (1 + (ct - 1) * t) - x * st * t; return [a, 0.08 + (y - 0.08) * cl - b * sl + up, (y - 0.08) * sl + b * cl]; };
  c.move = trunk;
  const ring = (y, w, d, z = 0) => [[0, y, z], [w * wide, 0, 0], [0, 0, d * deep]];
  c.loft([ring(-0.02, 0.12, 0.1), ring(0.03, 0.168, 0.125), ring(0.12, 0.16, 0.122), ring(0.24, 0.146, 0.112, 0.004), ring(0.36, 0.166, 0.118, 0.008), ring(0.46, 0.176, 0.102, 0.002), ring(0.52, 0.142, 0.08, -0.006), ring(0.56, 0.07, 0.062, -0.006)], SHIRT);
  c.loft([ring(-0.05, 0.13, 0.12), ring(0.02, 0.174, 0.134), ring(0.1, 0.168, 0.128)], LEGS);

  // Head and hair, turned about the top of the neck.
  const n = o.nod ?? 0, l = o.look ?? 0, turn = ([x, y, z]) => { const y1 = y * Math.cos(n) - z * Math.sin(n), z1 = y * Math.sin(n) + z * Math.cos(n); return [x * Math.cos(l) + z1 * Math.sin(l), y1, z1 * Math.cos(l) - x * Math.sin(l)]; };
  const neck = trunk([0, 0.572, 0.006]); c.move = (p) => p;
  const head = add(neck, turn([0, 0.148, 0.022])), on = (p) => add(head, turn(p));
  c.limb(trunk([0, 0.53, -0.004]), add(neck, [0, 0.04, 0.004]), 0.056, 0.052, SKIN, { dark: 0.72 });
  c.ball(head, [0.076, 0.112, 0.094], SKIN, { turn }); c.ball(on([0, -0.055, 0.025]), [0.055, 0.052, 0.062], SKIN, { turn }); c.ball(on([0, -0.012, 0.096]), [0.014, 0.022, 0.018], SKIN, { turn });
  if (o.hair === 'cap' || o.hair === 'hat') {
    c.ball(on([0, 0.024, -0.006]), [0.086, 0.108, 0.106], HAIR, { turn, keep: (x, y) => y > 0.02 });
    c.ball(on(o.hair === 'cap' ? [0, 0.036, 0.13] : [0, 0.026, 0]), o.hair === 'cap' ? [0.07, 0.009, 0.07] : [0.15, 0.012, 0.16], HAIR, { turn, dark: 0.86 });
  } else if (o.hair !== 'bald') c.ball(on([0, 0.014, -0.01]), [0.086, 0.12, 0.106], HAIR, { turn, keep: (x, y, z) => y > 0.12 + 0.72 * z });
  if (o.hair === 'long') { c.limb(on([0, 0.0, -0.06]), on([0, -0.23, -0.055]), 0.08, 0.06, HAIR); for (const s of [-1, 1]) c.limb(on([s * 0.07, 0.03, -0.02]), on([s * 0.083, -0.2, 0.0]), 0.03, 0.026, HAIR); }
  if (o.hair === 'tail') c.limb(on([0, 0.03, -0.1]), on([0, -0.15, -0.13]), 0.035, 0.022, HAIR);
  if (o.glasses) c.ball(on([0, 0.018, 0.074]), [0.07, 0.019, 0.026], HAIR, { turn, dark: 0.12 });
  if (o.hood) { c.ball(on([0, 0.006, -0.014]), [0.112, 0.146, 0.134], SHIRT, { turn, keep: (x, y, z) => z < 0.56 - 0.2 * Math.abs(y) || y > 0.72 }); c.limb(on([0, -0.06, -0.05]), trunk([0, 0.52, -0.03]), 0.1, 0.12, SHIRT, { dark: 0.9 }); }
  if (o.beard) c.ball(on([0, -0.062, 0.03]), [0.06, 0.05, 0.066], HAIR, { turn, keep: (x, y, z) => z > -0.1 });

  if (o.poncho) {
    const at = (y, w, d, z = 0) => [trunk([0, y, z]), [w * wide, 0, 0], [0, 0, d * deep]], hang = (y, w, d, z) => [[0, up + y, z], [w * wide, 0, 0], [0, 0, d * deep]];
    c.loft([at(0.59, 0.08, 0.075), at(0.535, 0.17, 0.11), at(0.46, 0.25, 0.14), at(0.3, 0.32, 0.2, 0.03), ...(o.standing ? [hang(-0.02, 0.345, 0.24, 0.02), hang(-0.36, 0.38, 0.27, 0.02)] : [hang(0.17, 0.345, 0.34, 0.2), hang(0.03, 0.35, 0.37, 0.24), hang(-0.17, 0.345, 0.37, 0.25)])], SHIRT, 1, 0.09);
  }

  // Arms, with sleeves to the elbow or to the wrist.
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const shoulder = trunk([s * 0.178 * wide, 0.478, 0]), elbow = add(o.elbows[i], [0, up, 0]), hand = add(o.hands[i], [0, up, 0]), fat = o.slim ? 0.82 : o.stout ? 1.14 : 1, forward = unit(sub(hand, elbow));
    c.limb(shoulder, elbow, 0.05 * fat, 0.039 * fat, o.sleeves === 'long' ? SHIRT : SKIN); c.limb(elbow, hand, 0.039 * fat, 0.027 * fat, o.sleeves === 'long' ? SHIRT : SKIN, { swell: 1.08 });
    if (o.sleeves !== 'none') c.limb(shoulder, mix(shoulder, elbow, o.sleeves === 'long' ? 0.96 : 0.56), 0.066 * fat, 0.06 * fat, SHIRT);
    c.ball(add(hand, forward, 0.055), [0.034, 0.04, 0.034], SKIN);
  }
  // Legs, in shorts or not.
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const hip = [s * 0.09 * wide, up + (o.standing ? 0 : 0.075), o.standing ? 0 : 0.02], knee = o.knees?.[i] ?? (o.standing ? [s * 0.1, 0.49, 0.03] : [s * (o.slim ? 0.08 : 0.13), 0.095, 0.44]), foot = o.feet?.[i] ?? (o.standing ? [s * 0.12, 0.08, -0.02] : [s * (o.slim ? 0.07 : 0.14), -0.35, 0.4]), fat = o.slim ? 0.86 : o.stout ? 1.15 : 1;
    c.limb(hip, knee, 0.082 * fat, 0.056 * fat, SKIN); c.limb(knee, foot, 0.056 * fat, 0.036 * fat, o.shorts ? SKIN : LEGS, { swell: 1.06 });
    if (!o.shorts) c.limb(knee, foot, 0.064 * fat, 0.05 * fat, LEGS);
    c.limb(hip, mix(hip, knee, o.shorts ? 0.72 : 1), 0.096 * fat, (o.shorts ? 0.084 : 0.068) * fat, LEGS);
    c.ball(add(foot, [s * 0.012, -0.035, 0.05]), [0.046, 0.045, 0.125], HAIR, { dark: 0.8 });
  }
  if (o.holds === 'phone') c.ball(add(mix(add(o.hands[0], [0, up, 0]), add(o.hands[1], [0, up, 0]), 0.5), [0, 0.06, 0.05]), [0.085, 0.045, 0.012], HAIR, { dark: 0.15 });
  if (o.holds === 'cup') c.limb(add(o.hands[1], [-0.02, up + 0.03, 0.05]), add(o.hands[1], [-0.02, up + 0.14, 0.05]), 0.032, 0.04, SHIRT, { dark: 1.2 });

  // The lower, the less sky: whoever sits in front stands in its way.
  return c.geometry(o.standing ? (x, y) => 0.72 + 0.28 * smooth(0.1, 1.2, y) : (x, y) => 0.36 + 0.64 * smooth(-0.3, 0.42, y));
}

const REST = { elbows: [[-0.245, 0.24, 0.08], [0.245, 0.24, 0.08]], hands: [[-0.115, 0.185, 0.32], [0.115, 0.185, 0.32]] };
const KNEES = { elbows: [[-0.18, 0.2, 0.36], [0.18, 0.2, 0.36]], hands: [[-0.04, 0.2, 0.55], [0.04, 0.2, 0.55]] };
const FOLDED = { elbows: [[-0.24, 0.25, 0.09], [0.24, 0.25, 0.09]], hands: [[0.09, 0.27, 0.2], [-0.1, 0.3, 0.22]] };
const PHONE = { elbows: [[-0.2, 0.36, 0.24], [0.2, 0.36, 0.24]], hands: [[-0.07, 0.6, 0.36], [0.07, 0.6, 0.36]], holds: 'phone' };
const CLAP = { elbows: [[-0.27, 0.3, 0.12], [0.27, 0.3, 0.12]] };

/** The seated first. Whoever claps is two figures, hands apart and together. */
export const FIGURES = [
  { ...REST, lean: 0.06, look: 0.35, hair: 'short', shorts: true },
  { ...KNEES, lean: 0.52, nod: -0.3, look: -0.3, hair: 'cap', glasses: true },
  { ...KNEES, lean: 0.4, twist: 0.12, nod: -0.22, look: 0.6, hair: 'short', shorts: true, stout: true, glasses: true },
  { ...FOLDED, lean: -0.04, look: -0.45, hair: 'long', slim: true, shorts: true, sleeves: 'none' },
  { ...PHONE, lean: 0.02, hair: 'cap', shorts: true },
  { elbows: [[-0.245, 0.24, 0.08], [0.36, 0.5, 0.18]], hands: [[-0.115, 0.185, 0.32], [0.46, 0.64, 0.36]], lean: 0.12, twist: -0.2, look: 0.7, hair: 'short', glasses: true, sleeves: 'long' },
  { ...CLAP, hands: [[-0.16, 0.42, 0.3], [0.16, 0.42, 0.3]], lean: 0.1, look: 0.2, hair: 'tail', slim: true },
  { ...CLAP, hands: [[-0.035, 0.44, 0.32], [0.035, 0.44, 0.32]], lean: 0.1, look: 0.2, hair: 'tail', slim: true },
  { elbows: [[-0.27, 0.68, 0.06], [0.28, 0.66, 0.06]], hands: [[-0.23, 0.93, 0.12], [0.26, 0.9, 0.1]], lean: 0.02, nod: -0.1, look: 0.3, hair: 'short', beard: true, shorts: true },
  { ...REST, lean: 0.2, twist: 0.35, look: 0.75, hair: 'long', slim: true, glasses: true },
  { elbows: [[-0.25, 0.23, 0.08], [0.25, 0.26, 0.12]], hands: [[-0.115, 0.185, 0.32], [0.12, 0.34, 0.3]], holds: 'cup', lean: 0.0, look: -0.6, hair: 'hat', stout: true, shorts: true },
  // On their feet.
  { standing: true, ...FOLDED, look: 0.4, hair: 'short', shorts: true, glasses: true },
  { standing: true, ...PHONE, look: 0, hair: 'cap' },
  { standing: true, elbows: [[-0.25, 0.2, -0.04], [0.3, 0.66, 0.05]], hands: [[-0.22, -0.04, 0.06], [0.33, 0.92, 0.12]], look: 0.25, hair: 'long', slim: true, shorts: true },
  { standing: true, elbows: [[-0.25, 0.21, -0.05], [0.25, 0.21, -0.05]], hands: [[-0.2, -0.02, 0.05], [0.2, -0.02, 0.05]], look: -0.4, hair: 'short', stout: true, sleeves: 'long' },
  { standing: true, lean: 0.22, elbows: [[-0.24, 0.22, 0.2], [0.24, 0.22, 0.2]], hands: [[-0.08, 0.2, 0.42], [0.08, 0.2, 0.42]], look: 0.5, hair: 'hat', shorts: true },
];
export const SEATED = 11, CLAPS = 6;


/** What each of them puts on for the rain, over what they wear above. */
const COAT = { sleeves: 'long', shorts: false, stout: true, slim: false, glasses: false }, HOOD = { ...COAT, hood: true }, PONCHO = { ...HOOD, poncho: true };
// The one with an arm up in the dry holds an umbrella (index.js).
const UMBRELLA = { ...HOOD, elbows: [[-0.25, 0.2, -0.04], [0.27, 0.25, 0.09]], hands: [[-0.22, -0.04, 0.06], [0.1, 0.42, 0.24]] };
const RAINWEAR = [PONCHO, { ...HOOD, hair: 'cap' }, PONCHO, HOOD, { ...COAT }, HOOD, HOOD, HOOD, HOOD, PONCHO, COAT, PONCHO, COAT, UMBRELLA, COAT, HOOD];

export const makeFigure = (i, rain = false) => person(rain ? { ...FIGURES[i], ...RAINWEAR[i] } : FIGURES[i]);
