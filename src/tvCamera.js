/**
 * Cameras beside the track, the way a race looks on television.
 *
 * Posts stand round the lap just inside the barrier, each where it can see a
 * long stretch of road with nothing in the way. The lens is long and zooms to
 * hold the car at one size, so what is far behind it comes up large. The
 * operator pans with it by hand. Before the car goes by too fast to follow,
 * the next post takes over.
 */
import * as THREE from 'three';
import { makeRandom } from './scenery/rng.js';
import { SUN_DIR } from './sun.js';
import { placeOnLap } from './surfaces.js';
import { keepsUp } from './longLens.js';

const FAR = 235, OVERLAP = 30;        // m: the longest a post watches, and what two posts share
const WIDTH = [9.6, 12.5];            // m of the scene across the picture where the car is: seen from its nose or tail, and from its side
const LONGEST = 3.2, WIDEST = 46;     // degrees, bottom to top
const LOW = 0.09;                     // how far below the middle the car is held, of the picture's height: what is behind it is worth more than the road before it
const WIDER = Math.tan(THREE.MathUtils.degToRad(LONGEST / 2)) * 1.96;      // half of what the longest lens still takes in, for a metre away
const FASTEST_PAN = 1.25;             // rad/s
const SHUTTER = 1 / 140;              // s it stays open
const HIDES = [0.50, 0.30];           // the share of the car another must hide to have the focus instead, and to lose it
const SOON = 0.22, STAYS = 0.25;      // s: how far ahead the operator reads that, and how long it has to last
const RACK = 0.12;                    // s: how fast the focus is pulled from one to the other
const SETTLES = 0.5;                  // s: how fast the blacks are set anew

/**
 * Where the posts stand: { x, y, z, from, to, away, lane }, metres round the lap.
 * In the dry every fourth sees the car off down the road. In the wet none does
 * (`wet`): it would look into the spray, with the car behind it.
 * `lane` is the ground a post looks along: a rectangle around its stretch of
 * road, `x`, `z` its middle, `dx`, `dz` the way it runs, and half its size.
 */
export function planPosts(track, wet = false) {
  const { frames } = track, n = frames.length, r = makeRandom(`tv ${track.id}`), out = track.armcoOffset - 0.8, arc = [0];
  for (let i = 1; i <= n; i++) arc.push(arc[i - 1] + frames[i % n].pos.distanceTo(frames[i - 1].pos));
  const total = arc[n], at = (i) => frames[((i % n) + n) % n], metres = (i) => arc[((i % n) + n) % n] + Math.floor(i / n) * total;
  const stand = (i, side) => { const f = at(i); return { x: f.pos.x + f.left.x * side * out, z: f.pos.z + f.left.z * side * out }; };
  // Trees, stands and buildings keep off the strip between the barriers. If the
  // line of sight stays in the strip, with room for the car's width halfway,
  // the car can be seen. From a high post it may also go over the barrier, a
  // little way.
  function sees(p, i, k, most) {
    const car = at(k).pos, a = Math.min(i, k), b = Math.max(i, k);
    for (let t = 0.125; t < 1; t += 0.125) {
      const x = p.x + (car.x - p.x) * t, z = p.z + (car.z - p.z) * t; let near = Infinity;
      for (let j = a; j <= b; j += 2) { const f = at(j).pos; near = Math.min(near, (f.x - x) ** 2 + (f.z - z) ** 2); }
      if (near > (most - 1.8 * Math.sin(t * Math.PI)) ** 2) return false;
    }
    return true;
  }
  /** How many metres of road before (-1) or after it a post can watch. */
  function watch(p, i, way, most = out + 0.3) {
    let k = i; while (Math.abs(metres(k + 2 * way) - metres(i)) < FAR && sees(p, i, k + 2 * way, most)) k += 2 * way;
    return Math.abs(metres(k) - metres(i));
  }
  /** How much a brake board stands in the picture while the car goes from `from` to `to`: 0 to 1, by its size and how long. */
  function crowded(p, from, to) {
    if (!p.boards.length) return 0;
    let shut = 0, all = 0;
    for (let s = from; s <= to; s += 8) {
      const car = at(Math.floor(s / total * n)).pos, dx = car.x - p.x, dz = car.z - p.z, d = Math.hypot(dx, dz); if (d < 12) continue;
      all++;
      let big = 0;
      for (const [x, z] of p.boards) { const bx = x - p.x, bz = z - p.z, along = (bx * dx + bz * dz) / d; if (along > 0.5 && along < 0.75 * d && Math.abs(bx * dz - bz * dx) / d < 0.8 + along * Math.max(WIDTH[1] * 0.55 / d, WIDER)) big = Math.max(big, Math.min(1, 1.6 * d / (along * WIDTH))); }
      shut += big;
    }
    return shut / Math.max(1, all);
  }
  const step = Math.max(1, Math.round(9 / (total / n))), places = [];
  for (let i = 0; i < n; i += step) for (const side of [1, -1]) { const p = stand(i, side); places.push({ ...p, i, side, s: metres(i), before: watch(p, i, -1), after: watch(p, i, 1), over: watch(p, i, -1, out + 4), boards: (track.boards ?? []).filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < 60) }); }

  const posts = []; let from = 0, last = 0;
  /** The best place for a camera that has the car from `from` on. */
  function choose(from, away, high) {
    const f = at(Math.floor(from / total * n)); let best = null, most = -Infinity;
    for (const p of places) for (const lap of [0, total]) {
      const s = p.s + lap; let seen;
      if (away) { if (s > from - 12 || s < from - 24) continue; seen = Math.min(p.after - (from - s), 130); if (seen < 70) continue; }
      else { seen = s - from; if (seen < 28 || (high ? p.over : p.before) < seen - 1) continue; }
      const sunny = (p.x - f.pos.x) * SUN_DIR.x + (p.z - f.pos.z) * SUN_DIR.z > 0, score = seen + (sunny ? 18 : 0) + (p.side !== last ? 14 : 0) - 240 * crowded(p, from, away ? from + seen : s) + r() * 26;
      if (score > most) { most = score; best = { ...p, s, seen, y: high ? 4.4 : 1.15 + r() ** 2 * 2.1 }; }
    }
    return best;
  }
  /** The least rectangle that holds the post and the road it watches, and a little beyond. */
  function laneOf(p, from, to) {
    const ground = [[p.x, p.z]], beyond = 20, half = (track.width ?? 14) / 2;
    for (let s = from - (p.away ? 0 : beyond); s <= to + (p.away ? beyond : 0); s += 6) { const f = at(Math.floor(s / total * n)); for (const side of [half, -half]) ground.push([f.pos.x + f.left.x * side, f.pos.z + f.left.z * side]); }
    let best = null;
    for (let k = 0; k < 60; k++) {
      const angle = k / 60 * Math.PI, dx = Math.sin(angle), dz = Math.cos(angle); let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of ground) { const a = x * dx + z * dz, b = x * dz - z * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const long = (a1 - a0) / 2 + 4, wide = (b1 - b0) / 2 + 4, a = (a0 + a1) / 2, b = (b0 + b1) / 2;
      if (!best || long * wide < best.long * best.wide) best = { x: a * dx + b * dz, z: a * dz - b * dx, dx, dz, long, wide };
    }
    return best;
  }
  while (from < total && posts.length < 120) {
    let away = !wet && posts.length % 4 === 3, best = away ? choose(from, true) : null;
    if (!best) {
      away = false; best = choose(from, false);
      if (!best || best.seen < 75) { const high = choose(from, false, true); if (high && high.seen > (best?.seen ?? 0) + 15) best = high; }
      best ??= { ...stand(Math.floor((from + 45) / total * n), 1), s: from + 45, y: 4.4, side: 1 };
    }
    const to = away ? from + best.seen : best.s;
    const post = { x: best.x, z: best.z, y: best.y, from, to, away };
    post.lane = laneOf(post, from, to); posts.push(post);
    last = best.side; from = Math.max(from + 24, to - OVERLAP);
  }
  return { posts, total };
}

/**
 * Moves `camera` for a car, frame by frame. What the lens and the shutter need
 * to know (longLens.js) it leaves in the camera's userData: `focus`, metres to
 * the car; `pan`, how far what stands still slides across the picture while
 * the shutter is open; `held`, where the cars are and how well each keeps up
 * with the picture; `subject`, where what is in focus is; and `settle`, how far
 * the blacks may follow this picture, 0 to 1. `wet()` says whether it rains.
 */
export function createTvCamera(camera, cars = null, wet = () => false) {
  let plan = null, planned = null, plannedWet = false, post = null, clock = 0, front = null, pull = 1;
  const look = new THREE.Vector3(), aim = new THREE.Vector3(), before = new THREE.Vector3(), moved = new THREE.Vector3();
  const pan = new THREE.Vector3(), turned = new THREE.Quaternion(), lens = new THREE.Vector2();
  /** Start again: the next frame picks a post and points straight at the car. */
  function cut() { post = null; }

  // How much of the car in the middle of the picture, `half` metres to either
  // side of it and moving at `v`, another one will hide `t` seconds from now, 0 to 1.
  function hidden({ pose: { position: p }, body: { velocity: w } }, v, half, t) {
    const dx = look.x + v.x * t - post.x, dz = look.z + v.z * t - post.z, x = p.x + w.x * t - post.x, z = p.z + w.z * t - post.z;
    const l = Math.hypot(dx, dz), along = (x * dx + z * dz) / l, aside = (x * dz - z * dx) / l;
    // Close to a high post the line of sight passes over its roof.
    if (along < 4 || along > l - 2 || post.y + (0.6 - post.y) * along / l > 1.1) return 0;
    const own = half * along / l;
    return Math.max(0, Math.min(aside + half, own) - Math.max(aside - half, -own)) / (2 * own);
  }

  function update(dt, track, body) {
    if (planned !== track || plannedWet !== wet()) { planned = track; plannedWet = wet(); plan = planPosts(track, plannedWet); post = null; }
    const { posts, total } = plan, s = placeOnLap(track, body.position) * total;
    const along = (p) => ((s - p.from) % total + total) % total, holds = (p) => along(p) <= p.to - p.from;
    clock += dt;
    if (post) {
      moved.copy(body.position).sub(before);
      const dx = body.position.x - post.x, dz = body.position.z - post.z, pan = dt > 0 ? Math.abs(dx * moved.z - dz * moved.x) / (dx * dx + dz * dz) / dt : 0;
      const next = posts[(posts.indexOf(post) + 1) % posts.length];
      if (!holds(post) || (!post.away && pan > FASTEST_PAN && holds(next))) post = null;
    }
    const fresh = !post;
    // The post whose stretch has only just begun has the longest look at the car.
    if (fresh) post = posts.filter(holds).sort((a, b) => along(a) - along(b))[0] ?? posts[0];
    before.copy(body.position);

    aim.copy(body.position); aim.y += 0.25;
    if (fresh) look.copy(aim);
    else look.add(moved).lerp(aim, 1 - Math.exp(-dt / 0.3));
    camera.position.set(post.x, post.y, post.z);
    const far = Math.max(4, camera.position.distanceTo(look));
    const { tan } = track.frames[Math.floor(s / total * track.frames.length) % track.frames.length], side = Math.abs(tan.x * (look.z - post.z) - tan.z * (look.x - post.x)) / far;
    const wide = THREE.MathUtils.lerp(...WIDTH, Math.min(1, side * 1.25)), want = Math.min(WIDEST, Math.max(LONGEST, THREE.MathUtils.radToDeg(2 * Math.atan(wide / (2 * camera.aspect * far)))));
    camera.fov = fresh ? want : camera.fov * (want / camera.fov) ** (1 - Math.exp(-dt / 0.35));
    camera.updateProjectionMatrix();
    // The focus is on the car, or on the one about to get in front of it.
    let sharp = far, by = null; const field = cars?.() ?? [], own = field.find((car) => car.pose === body), half = THREE.MathUtils.lerp(1, 2.2, side);
    for (const car of own ? field : []) {
      const off = camera.position.distanceTo(car.pose.position); if (off > sharp - 2) continue;
      const share = hidden(car, own.body.velocity, half, SOON);
      if (car === front ? share > HIDES[1] : share > HIDES[0] && hidden(car, own.body.velocity, half, SOON + STAYS) > HIDES[0]) { sharp = off; by = car; }
    }
    // Whichever has it is followed to the metre, however fast it comes; only the
    // change from one to the other takes its time.
    const { focus } = camera.userData; camera.userData.settle = fresh ? 1 : 1 - Math.exp(-dt / SETTLES);
    pull = fresh || !(focus > 0) ? 1 : (by === front ? pull : focus / sharp) ** Math.exp(-dt / RACK);
    front = by; camera.userData.subject = by ? by.pose.position : look; camera.userData.focus = sharp * pull;            // metres (longLens.js)
    camera.lookAt(look);
    camera.rotateX(LOW * THREE.MathUtils.degToRad(camera.fov));
    // A hand on the pan bar: always a little on the move, less with a long lens.
    const sway = camera.fov * 0.00009;
    camera.rotateY(sway * (Math.sin(clock * 1.7) + 0.6 * Math.sin(clock * 4.1 + 1) + 0.22 * Math.sin(clock * 11.3 + 2)));
    camera.rotateX(sway * (0.8 * Math.sin(clock * 1.3 + 4) + 0.5 * Math.sin(clock * 3.7) + 0.2 * Math.sin(clock * 9.1 + 1)));
    camera.updateMatrixWorld();

    // Where the middle of this picture was in the last one.
    const { elements: P } = camera.projectionMatrix;
    if (fresh) pan.set(0, 0, 0);
    else if (dt > 0) {
      const was = moved.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(turned.invert());
      pan.set(0.5 * lens.x * was.x / was.z, 0.5 * lens.y * was.y / was.z, P[0] / lens.x - 1).multiplyScalar(SHUTTER / dt);
    }
    turned.copy(camera.quaternion); lens.set(P[0], P[5]);
    // How far each car slides across it meanwhile: the way it drives makes up for the pan, or not.
    const whole = Math.max(0.0015, Math.hypot(pan.x, pan.y));
    camera.userData.pan = pan;
    camera.userData.held = cars?.().map(({ pose, body: { velocity: v } }) => {
      const now = moved.copy(pose.position).project(camera), x = now.x, y = now.y;
      now.copy(pose.position).addScaledVector(v, -SHUTTER).project(camera);
      return { position: pose.position, quaternion: pose.quaternion, keeps: keepsUp(Math.hypot((x - now.x) / 2 + pan.x, (y - now.y) / 2 + pan.y), whole) };
    }) ?? null;
  }
  return { update, cut, lane: () => post?.lane ?? null };
}
