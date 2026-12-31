# Daily realism routine

This file is the durable memory for the scheduled "make it look more realistic"
routine. Each run starts with **no memory of previous runs**, so everything
needed lives here or in git. Read this first, then follow it.

## Goal

Make **one** focused, well-tested improvement per run to the realism of the
car, track, or environment models — small enough that a human can review it
over coffee. Rotate across the three areas; pick the highest-impact open item
from the **Backlog** below.

## Where things deploy

- **Preview (test) link:** https://soldoutbudokan.github.io/racer2/preview/
  Updated automatically by `.github/workflows/deploy-preview.yml` on any push to
  a `claude/**` branch (builds `dist/` → `gh-pages/preview/`). This is the link
  to send for the morning test. Pages CDN takes ~2–3 min to refresh.
  **ALWAYS include this preview link verbatim in your chat responses** — in the
  notification, in any status update, and whenever the owner asks what/where the
  change is. The owner should never have to ask for it or scroll to find it.
- **Production (live) link:** https://soldoutbudokan.github.io/racer2/
  Updated by `.github/workflows/deploy-prod.yml` on any push to `main`.

Both workflows already exist — do **not** recreate them. The default branch is
**`main`** (there is no `master`).

## The skip rule (read carefully — this is mechanical, not a judgement call)

The owner reviews each preview and either accepts or rejects it. Don't stack a
new update on top of one that's still being reviewed. Decide from git state:

1. `git fetch origin --prune` first — a fresh container clone can be stale about
   where `main` points.
2. **Pending** = a `claude/**` branch exists whose tip is **not** an ancestor of
   `main` (i.e. an un-merged, un-deleted preview). Check with:
   `git for-each-ref --format='%(refname:short)' refs/remotes/origin/claude | while read b; do git merge-base --is-ancestor "$b" origin/main || echo "OPEN: $b"; done`
   If anything prints `OPEN`, a preview is still under review → **skip the run**
   (make no changes, send no notification — the owner already knows it's theirs
   to action).
3. Otherwise → proceed and build one new improvement on the designated branch.

State mapping (so a memory-less run can tell them apart):
- **Accepted** → owner merges the preview branch into `main` (live site updates).
- **Rejected** → owner replies "no-go"; the run then **deletes that preview
  branch** (`git push origin --delete <branch>`) and adds a one-line "tried X,
  rejected because Y" note to the Backlog so it isn't retried.
- **Pending** → branch exists, not merged, not deleted → skip (step 2).

## How to build + verify (the harness already exists)

```bash
npm ci
npm run dev &                       # vite dev server on :5173
# Chromium ships in the web sandbox; the version dir can change, so locate it:
export CHROME_EXE=$(find /opt/pw-browsers -maxdepth 3 -name chrome -type f | head -1)

# Visual review — multi-angle driving shots + close-ups (read the PNGs back):
CHROME_EXE=$CHROME_EXE node scripts/viewshot.mjs 6 /tmp/shots/after
# Deterministic no-regression suite (must stay green; includes "no console errors"):
CHROME_EXE=$CHROME_EXE node scripts/physics-test.mjs
# AI laps on every circuit + passing/queueing/four-car scenarios, in Node,
# no browser needed (~50 s; must stay green; touch src/ai.js → run this first):
node scripts/ai-test.mjs
# Car geometry sanity (NaNs / winding):
node scripts/smoke-car.mjs
# Production build must be clean:
npm run build

# Measure a before/after pair instead of squinting at it:
node scripts/pngdiff.mjs before.png after.png [diff.png] [--box x0,y0,x1,y1]
```

The visuals render through SwiftShader here, which is representative of the
deployed build but not pixel-identical to a real GPU — judge gross issues
(blow-outs, black voids, z-fighting, floating geometry), not subtle tone.

**Whole-frame PNG comparison should now work for every shooter.** The
scenery seed was pinned on 2026-08-06 (`src/scenery/rng.js`, plus GTAO's noise
texture), and the cinematic pass that added wall-clock film grain was removed
with the 2026-09-04 graphics update, so the grain that made `startlights`,
`bodyshot`, `wheelshot`, `lineshot`, `launchshot` and `audit-shots` diffs read
a few percent of noise is gone. `viewshot` runs of identical code were already
byte-identical. Confirm a shooter once by diffing two runs of unchanged code;
if it still reads a difference, look for another time-dependent input rather
than grain, and fall back to `pngdiff --box` on the region you changed.

## Workflow each run

1. `git fetch`, apply the skip rule.
2. Capture a **baseline** screenshot set, then pick one Backlog item.
3. Make the change; keep the diff small (ideally 1–2 files).
4. Verify: screenshots before/after + `physics-test.mjs` green + build clean.
5. Commit, push to the designated `claude/**` branch, confirm the preview deploy
   **succeeds**, then notify the owner with the preview link and a go/no-go ask.
6. Only push to `main` after the owner replies "go".
7. Append what you did to the Changelog, and add/clear Backlog items.

## Owner-requested visual overhaul (2026-10-03, merged as PR #9)

PR #9, branch `claude/visual-world-audit`, was a broad owner-requested audit,
not a scheduled one-change run, and is now on `main`.

- Road-car hulls have real wheel openings with painted returns and window
  apertures that reveal the existing cabins. Rally wheels and open-wheel slicks
  now have distinct detail; collision, axle and tyre dimensions are unchanged.
- Marina Street has office, residential and masonry building forms with real
  setbacks, balconies, arcades and roof equipment, planted squares, and a
  rebuilt harbour with moored yachts and connected docks.
- All other circuits have dedicated architectural landmarks. Forest bounds now
  follow translated layouts, so Alpine and Parco retain woodland for the full
  lap. Mesa tops face upward. Braking boards face approaching drivers, and
  batched road markings conform to the crown.
- `scripts/world-audit.mjs` checks all six complete worlds, including finite
  geometry, winding, building clearances, resource budgets and disposal. CI
  captures matching before/after views of every circuit and all four cars.
- Local build, graphics, car geometry, selection units, world audit, and all-six
  AI laps/traffic pass. Browser checks and visual review run in GitHub Actions
  because this local environment cannot launch Chromium.
- See `docs/VISUAL_AUDIT.md` for circuit-specific findings. The pre-existing
  tight corner radii and flat driving terrain are recorded, not redesigned.


## Owner-requested: car judder fix and modelling overhaul (2026-10-05)

Pushed straight to `main` at the owner's request ("when done push to main"),
from branch `claude/elegant-noether-rfx3gr`; not a scheduled run.

- **Judder.** Physics stepped at a fixed 120 Hz with no interpolation, and
  the chase camera smoothed independently, so the drawn car jumped against
  the camera by up to a whole step whenever a frame carried a different
  number of steps — every frame on a 120/144 Hz display, and on any hitch at
  60 Hz. `car.js` now snapshots the chassis and wheel state on each
  `postStep`, `update(alpha)` draws between the last two snapshots at the
  accumulator's fraction, `reset()` resyncs the snapshots so a teleport is
  never interpolated, and `main.js` aims the camera and shadow frustum at the
  drawn pose (`car.pose`). `update()` with no argument still draws the exact
  physics state, so every probe script is unchanged. Measured: wheel meshes
  match cannon's own transforms to 1e-16, and under a 7–33 ms frame-time
  pattern the drawn car stays within one physics step of the body.
- **Modelling.** `loftBuilder`: section resolution doubled (43 columns, every
  landmark still on an exact column), `crown` surface field (domed hoods,
  roofs and decks), `capRoll` bumper rolls (a quarter-round into the end cap
  instead of a wall), `sampleSkin` and `buildPaneWells` (recessed housings
  behind cut-out panes). New `apertureLamps.js` furnishes lamp apertures cut
  through the shell: dark well, satin plate, DRL blade, projector buttons,
  gasket and flush lens; tail blades bake into the pulsed brake mesh. GT and
  hatch noses re-authored to fall continuously into a low bumper face with
  lamps in the fender corners; the muscle car keeps its upright classic
  fascia with a rolled edge. 12 rings per station, 48-segment tyres,
  64-segment arch cut. Parts near the cap edges re-seated inside the inset
  outlines. Road cars are ~55 k triangles each including wheels.
- Checks: smoke-car, graphics-test, world-audit (unit and full), ai-test,
  physics-test, car-selection-test, browser-check and the production build.

## Owner-requested: six-car redesign and rebalance (2026-10-18)

Branch `claude/vibrant-thompson-ujml6z`, not a scheduled run. The owner's
brief: "little difference in the handling, acceleration, etc between the
cars", and "other than the yellow car and maybe the purple car, all of these
seem horrible — from the ground up re-design and rethink these cars, and make
the 3D modelling much better."

- **Roster.** Six ids unchanged (saved choices still work), four concepts
  replaced: `gt` is a wide-body GT3 coupe, `hatch` a three-door rally hatch
  on a 2.5 m wheelbase, `muscle` a long-bonnet V8 fastback, `roadster` a
  roofless speedster with deck humps. The formula car is untouched; the
  hypercar (`supercar`) was reworked on the new builder features.
- **Balance** (`src/carSpecs.js`). Power-to-weight now 300–550 hp/t (was
  310–480), μ 1.40–1.78 (was 1.31–1.68), downforce 0.1–3.4 m², top speed
  224–325 km/h, 0–100 from 3.1 s (four-wheel-drive hatch) to 4.7 s (V8),
  100–0 from 16 m (formula) to 30 m (hatch). Measured on the balance test's
  procedures, against the old six: steering response 0.31–0.51 rad/s
  (0.33–0.43), slow-corner grip 13.2–17.1 m/s² (12.7–16.0), fast-corner
  grip 14.6–24.3 m/s² (14.4–21.1). New per-car fields the physics honours
  (`car.js`): `wheelbase` and `trackWidth` (the visual arches follow),
  `cgHeight` (centre of mass over the wheels, through `stance.js`), `frontDrive`
  (per-axle traction budgets and a centre coupling), `gripBalance` (rear μ
  relative to front), `yawInertia`, `angularDamping`, `chassisHalf`,
  `hoodForward`. The hood and chase cameras lift by each car's centre-of-mass
  difference so every car is framed from the road.
- **Why the centre of mass moved.** The chassis origin sat 0.677 m up for
  everyone (0.32 m above the hubs). Brake impulses act at the contact patch
  with that full arm, so the first draft of the quicker cars unloaded the
  rear axle under the AI's braking and spun — traced per wheel with
  `skidInfo`. Lowered to 0.40–0.58 m per car; rear brake shares resized to
  what the loaded rear axle can hold (6–30 against 44–72 at the front).
- **AI** (`src/ai.js`). The backward braking pass is friction-circle aware
  (a braking zone that would fall inside a bend is pushed back before it);
  the live pedal starts at the planned deceleration for the car's own brake
  clamps and is capped by the lateral load from the pursuit path or the yaw
  the car already carries. Laps on all six circuits are clean for all six
  cars; the GP spread is 90–99 s, the oval 30–37 s (aero decides the oval).
  The recovery's keep-clear radius behind (`BEHIND_M`) is 7 m, origin to
  origin, since the new boxes are longer and the GT3 slides further along
  the armco under its first gear before it calls itself stuck.
- **Modelling** (`carModels/`). `loftBuilder`: greenhouse fields `beltIn`,
  `beltY`, `tumbleK`, `tumbleY`, `railIn` (a shoulder ledge under convex glass
  with a rounded rail; a sill of 6 % or more becomes a tangent break);
  asymmetric `capRoll` (`{ top, bottom }`) so a bonnet curls down over a crisp
  bumper lip; raked pane edges (`zStartTop`, `zEndTop`) for leaning A- and
  C-pillars, honoured by the hull cut, the glass, the wells and the seals.
  `wheelWells.cutWheelWells` takes the axle positions, radius and inboard
  limit; `index.js` cuts each car on its own wheelbase and can lift a shell
  over its wheels (`BODY_LIFT`, the rally stance). Wheel styles per car.
  `showroomStance()` gives the garage and the shape sheet each car's height,
  wheelbase and track.
- **Checks.** `car-balance-test` asserts spreads (not just orderings), that
  every car gives up a discipline to every other, that the menu ratings agree
  with the measurements, and lap-time parity within 14 % (26 % on the oval).
- **Review follow-up (2026-10-19).** An independent review of the first
  commit found 47 issues; the confirmed ones are fixed. Physics: a soft rev
  limiter (the V8 had been reaching its top speed 630 rpm past the redline),
  the rescue respawn and the probe scripts seat each car at its own stance,
  the cameras are referenced to the 0.677 m origin their presets were tuned
  at, the top-speed solve models the automatic box and the body's damping,
  and the formula car and speedster were regeared so every gear gets used. The
  first draft had narrowed the grip spread (μ 1.40–1.56 against the old
  1.31–1.68), so steady cornering differed less than before the redraw; the
  speedster's grip, the hatch's and the formula car's wing went up and the
  hypercar's tyres down. AI: the friction-circle pass reads the next frame's
  speed, the pedal starts from the planned deceleration, and the racing-line
  aid shares the same braking pass. Modelling: raked panes are clipped
  exactly instead of leaving notched cells, folded roll rings are untangled
  (8–24 self-crossing rings per car before, none now), door decals follow
  the skin (`buildFlankDecal`), handles, gills and side intakes face outboard
  without per-body flips, the V8's stripes stop at the glass, the rally wing
  and the speedster's lip sit on their decks, arch lips sit below the
  shoulder crease so it runs straight, liners and flaps follow the spec
  wheelbase, and the shared hump geometry survives a car's disposal.
- **Second review (2026-10-19).** A review of that follow-up confirmed 17
  defects and two older ones; all are fixed but eight 12 mm T-junctions
  where a lamp edge falls inside a rolled nose or tail. The worst: an AI V8
  parked for good behind a stopped car, as the hatch always had, because it
  braked to its stand-off with the last 20 cm of the swerve undone; it now
  rolls on at walking pace once the bodies clear sideways, and backs out if
  held two seconds (324 of 324 pass, every car past every car, against 272
  before). The brake feed-forward is net of drag, rolling and engine
  braking, and the car coasts on the plan instead of blipping 35 % throttle
  between pulses (GT3: 313 brake applications a GP lap to 135, throttle
  blips 293 to 1). The automatic box kicks down and rev-matches under
  braking: the formula car had left hairpins in seventh. The balance test's
  "steering response" measured grip (the yaw rate was already saturated) and
  its fast-corner figure counted the V8's slide as grip; both are now taken
  inside the grip limit and from the turn of the velocity vector, a steady
  slow-corner measure was added, and the speedster (μ 1.78, almost no
  downforce) now leads slow corners and loses fast ones while the V8 rides
  the grass second only to the hatch, so the hypercar no longer beats it at
  everything. Loft: the untangle converges about the cap's own centre (no
  reversed cap faces), `skinTopY` follows a rolled end, pane corners get
  rows again, the gills rake back on both sides.
- **Third review (2026-10-19).** Thirteen confirmed findings; all are fixed
  but a claim in the last commit message, corrected in the next. The
  two-second back-out never freed a held car: it reversed on the inverted
  pursuit steer, undid the swerve each time and looped, and once it ended the
  car kept rolling back into whoever followed. It is gone. The stand-off
  behind a stopped car now leaves room for the swerve the car still has to
  make (an arc of about 5 m radius) and reads how far a car stopped at an
  angle reaches across the road; the car creeps past at 3 m/s once the swerve
  fits, backs straight out with the wheel centred only when it is held short
  of it, and never reverses outside a recovery. Stopped-car scenarios on
  straights, at angles, on the grid, in bends and with a car following passed,
  as did 324 of 324 package pairings (the fourth review found cases that did
  not). The brake pedal is one continuous law against the plan where the car
  is, 0.3 m/s over it: 41-51 brake applications a GP lap against 115-247 (lap
  times: see the fourth review). The automatic box kicked down only into a
  gear that put more force on the road (reworked in the fourth review). The
  speedster's rear grip went from 0.97 to 1.03 of the front: it had swung
  round more than 30° when lifting in a 160 km/h bend, and the balance test
  now measures body slip in fast bends over 3 s (under 3° for five cars, 11°
  for the V8). Loft: where a roll ring folds over the same stretch as the
  next, both are straightened over the union (444 folds across all ends to
  214; the GT3 nose's dent from 127 to 21 cm²). The rally tailgate glass ends
  below the wing posts, and the GT3 gills sit within 2.3 mm of the flank (9.6
  before). Copy: every car runs the same 0.36 m tyres, so the V8 no longer
  credits "tall tyres", and the spec header no longer claims a wider grip
  spread.
- **Fourth review (2026-10-19).** Fifteen confirmed findings. The owner asked
  for the ones the third round itself caused to be fixed, and the rest left.
  Fixed: an AI car could sit on its handbrake for good behind a stopped car,
  because its creep and back-out tests left a gap between them once its nose
  had swung away from its lane; they are now exact complements. The swerve
  model uses each car's own turning circle (3.8 m on the speedster to 7.5 m on
  the formula car, which on a fixed 5.1 m backed out and crept back to the
  same spot in a loop), and while creeping the steering holds at least the
  curvature the swerve was judged on. The back-out runs at walking pace (it
  reached 7 m/s and rolled twice its distance), and the reverse-gear guard
  only acts in reverse, wheel centred: it had given full throttle in first to
  cars sliding backwards after a spin. In the blocked queue every car now gets
  past without contact. The gearbox judges braking and low-rev downshifts
  against the grip the driven tyres will have on the exit (static loads,
  downforce and the weight the pull moves onto the rears), with a wheelspin
  penalty that starts 15 % over the grip, and judges both on-power and braking
  downshifts over the same time window: after braking, every pull measured
  matches the b1a9112 box within 0.02 s or beats it, but one (the speedster
  braked to 60 km/h takes second, not first, 0.15 s slower to 90), and an AI
  V8 no longer drops into first on the GP or downtown. Loft: only fold spans
  that mostly overlap are joined, so the cap's long chord no longer cuts a 4-5
  cm step into the bonnet (GT3 22 mm, speedster 18.5, hypercar 16; 18 at
  b1a9112). Fold edges 287 (224 before, 455 at b1a9112); the GT3 nose's inward
  faces 57 cm² (27, 176). Against b1a9112, averaged over the six circuits, the
  speedster is 1.0 s a lap quicker, the formula car 0.7, the V8 0.6, the hatch
  0.5, the GT3 0.4 and the hypercar 0.2, and no car is slower on any circuit.
  Left open: a car stopped across a 12-13 m road can leave no pass lane inside
  the road edge (downtown, parco, alpine), so cars queue behind it; a follower
  that stops close behind a car held behind a stopped car can hold both; a car
  following a slower one closes from its 6 m headway to about 2 m; the
  speedster and hypercar recover from a 20 m/s spin worse than at b1a9112; and
  the balance test's 3 s slip window ends while the V8's slide is still
  growing (it peaks near 20° at 5 s).

## Owner-requested: the ideal line and a more aggressive AI (2026-10-26)

Branch `claude/affectionate-gauss-58niyr`, not a scheduled run. The owner's
brief: "Improve the AI and ideal line in the game - there are a lot of
corners you can cut and you can be more aggressive and the perfect line
depends on the car."

What was there: the AI pure-pursued the **centreline** (its lane offset was
0 outside traffic) with a speed profile planned against the GT3 by ratio
(13 m/s² of grip, 10 m/s² of braking, scaled by μ and brake clamps, then
0.85 of that), so it braked at about half of what the cars measure (the GT3
stops from 100 km/h at 16.4 m/s²; the plan used 8.5). The aid drew a
heuristic groove (curvature × 900, capped at 3.2 m, heavily smoothed) that
was the same for every car; only its speeds changed with the car.

- **The line is solved** (`src/idealLine.js`). Coordinate descent with
  raised-cosine bumps, coarse (176 m half-width, 2 m steps) to fine (11 m,
  0.25 m), on the lateral offset at every frame, minimising the lap time of
  the point-mass model in `planSpeedProfile`, inside the road to the tyres'
  margin (`EDGE_MARGIN` 1.1 m from the kerb edge). Solved on every second
  frame and interpolated back (within 0.2 s of a full-resolution solve at a
  quarter of the cost), 150–250 ms per car and circuit in V8, cached per
  circuit and car (`idealLineFor`). The groove and skid marks are baked from
  the GT3's line at the circuit's build; `main.js` solves the other five in
  the menu's idle time (`warmIdealLines`) so a race starts without a stall.
  Predicted gains over the centreline, same model: 8–13 % on the road
  circuits, 6–10 % on the oval. The lines differ by car (formula vs V8:
  1.0–2.3 m rms on the road circuits; on the oval the flat-out formula car
  hugs the inside kerb while the road cars swing from the outside edge to
  the inside through each turn).
- **Limits from the car's own physics** (`getDrivingLimits` in
  `src/carSpecs.js`, replacing `getCarPerformance`, `getCornerSpeed`,
  `getLateralAcceleration` and `applyBrakingPasses`). Steady grip is μ less
  0.2 × load sensitivity, referenced to the weaker axle (gripBalance under
  1); downforce is counted in the corner speeds and the braking; braking is
  the lesser of the brake clamps and the tyres; the exit is the force in the
  gear the box holds (8 % off for shift cuts) inside the driven axle's share.
  Skill scales the use: lateral 0.80 + 0.15 s, braking 0.72 + 0.20 s, top
  speed 0.955 + 0.04 s (the aid is skill 1; rivals drive 0.78–0.86). The
  cornering budget inside a braking or acceleration zone is cut by the load
  sensitivity and again by front brake bias past 80 % (`combined`: GT3 0.85,
  V8 0.80, speedster 0.74), and the braking pass plans on no less than a
  fifth of the brakes, so the hard braking is done in a straight line.
- **The AI drives the line** (`src/ai.js`). The wheel gets the path's own
  curvature a column's lag ahead (0.25 s / steerRate), pure pursuit measured
  from the direction of travel when the car is moving forward (from the
  nose, a car at the limit with its nose a few degrees inside read as on
  target and never came back out; rolling backwards out of a recovery the
  nose is used again), a 0.45 s lookahead, and yaw damping (0.5 × the
  body's rotation over the path's). Traffic is a deviation from the line,
  planned on the lane's own bends, eased only on the straights and from
  lanes 2.5 m inside the edge; with the wanted lane blocked the car holds
  its place across the road rather than an offset from a line that sweeps
  across it. The pedal aims 2.5 % under the plan in braking zones, judges
  the friction circle on the current frame against the car's full grip (the
  plan keeps the margin), with the turn rate read from the direction of
  travel filtered over 0.1 s, and keeps a 45 % floor when a car ahead sets
  the speed (a quarter otherwise, so a car beside another keeps its wheel).
  Traction control from the car's own slip reading. "Pinned" for the stuck
  recovery is judged on the throttle intent before traction control.
- **The aid** (`src/racingLine.js`) lays its ribbon along the selected car's
  line and takes that line's full-skill profile; `setCarSpec` moves the
  chevrons as well as the colours.
- **Measurements** (`scripts/ai-test.mjs`, GT3 at skill 0.85, standing
  start): GP 91.7 → 84.8 s, oval 32.7 → 29.8, Marina 100.8 → 93.8, Col du
  Pin 104.1 → 93.0, Red Mesa 96.9 → 89.8, Parco 85.5 → 79.2. Flying laps
  run within 2 % of the car's own plan; tracking error 0.1–0.4 m rms for
  every car on every circuit tried, with no wheel off the road at skill 0.85
  or 1.0 (the aid's own plan is drivable). The four-car race keeps every car
  on the road and the pole-sitter untouched.
- **Review (2026-10-26).** An adversarial review of the commit confirmed
  one defect, fixed: the turn-rate filter in `ai.js` divided by `dt`, so a
  frame of no time (equal animation-frame stamps under a coarse timer, or a
  harness ticking 0) made the pedal NaN and the car read that as no brake
  until it slowed below walking pace. It also found the oval description
  wrong (corrected here and in the README) and that the menu warm-up kept
  solving lines for a circuit the player had switched away from and could
  run a solve inside a race (it now ends on a switch and pauses while a
  race runs).
- **Checks.** New `scripts/line-test.mjs` (in the Verify game physics job):
  every car's line on every circuit stays inside its margin, bends no
  tighter than full lock, crosses the road under 31°, beats the centreline
  by over 4 %, carries a profile inside the car's grip and under its top
  speed, solves identically twice, differs between the formula car and the
  V8 by over 0.5 m rms, and solves in under 1.5 s. `ai-test`,
  `car-balance-test --all-tracks` and the browser `physics-test` are green.
- **Not done / open.** The line stays on the asphalt; the kerbs are a real
  step with less grip and nothing rides them yet. The oval's standing start
  leaves the rivals a lap-and-a-bit's worth of drifting onto their line (the
  grid is on the centreline, the line 6–8 m out). The AI's own stuck and
  spin logic is as before.

## Owner-requested: menus and HUD that don't look generated, and a faster menu (2026-10-27)

Branch `claude/stoic-hypatia-3blwb3`, not a scheduled run. The owner's brief:
"The menu screens look very AI-y. Think outside the box and make it look less
so. Like the main screen is basically just the chatgpt default from the
typeface on."

- **The menu is a race programme.** Newsprint (`--paper`, an SVG-noise grain),
  black ink, one red (`--spot`) reserved for the player's picks. Type is
  Anton (display), IBM Plex Mono (labels and figures) and Newsreader (copy),
  installed from `@fontsource` and bundled by Vite. Marketing lines ("Every
  corner. All yours.") are gone; section heads are plain ("The entry", "The
  circuit", "The session").
- **The showroom is on the page.** `garage.js` paints background, floor and
  fog in the paper colour, with ink turntable rings; the page grain runs over
  the canvas. If `--paper` changes, change `PAPER` in `garage.js` with it.
- **Results and pause.** The finish card is a timing sheet (chequered band,
  "Provisional" stamp, the player's row highlighted); pause is a pit board.
- **The HUD is the programme dial.** Follow-up briefs: "Do the same type of
  thinking for the HUD", then, after a flat version and a broadcast-scorebug
  version, "start with a bunch of different options you present to me" and
  "I kinda like the HUD having the radar like you would with a car (like a
  needle)". Five needle-gauge directions were mocked up over the same race
  frame (twin road-car dials, a paper programme dial, a racing tach with the
  shift point at 12, a minimal arc, a chronograph). The owner: "2 is the
  best by far. just swap the dial and the map". So: a paper speed dial
  bottom left (hud.js draws it as SVG), red needle, revs as a red band,
  gear in the red hub, speed in a window, the ideal-speed notch on the rim
  (`#pace-pill`, red when over); the dial's scale follows the car's top
  speed (240 to 360 km/h). Paper tags top left (position with ordinal, lap,
  time and best) over a paper running-order strip; the circuit card bottom
  right. All element ids the scripts read (`#pos-current`, `#standings`,
  `#pace-pill`, `.track-card`, `button.mode[data-mode]`, `#garage-caption`,
  the four meters, `#finish-restart` …) are kept.
- **Rejected: skeuomorphic finishes.** The first HUD rendered those
  instruments as objects: brushed-aluminium pit boards (HUD and pause),
  glossy glowing LEDs, dot-matrix marshal panels, bevelled bezels. The owner:
  "these screens look a little like 2004 pc game which i dont like". Pause
  became the results sheet's paper card. A flat ink-and-paper HUD and a
  broadcast scorebug followed and were not taken up either. Do not bring
  back metal, chrome, gloss, glow or LED effects.
- **Menu speed.** Same follow-up: switching circuits and cars was "VERY slow
  and laggy". Measured in headless Chromium: a circuit switch held the page
  5.5-6.7 s, a car switch 150-720 ms, and the background line solves froze it
  for 0.15-0.2 s five times after each switch. Now about 1.5-2 s, 30-40 ms
  and none. How: `makeNoiseTexture(size, fn, key)` caches the painted canvas
  for tiles that draw nothing from `rand()` (grass, sand, city ground,
  gravel, pavement, crops, asphalt colour, verges, kerb normals, steel,
  concrete) and still returns a new texture each build; the ground tiles of
  unvisited circuits are painted ahead in idle slices (`prepaintGroundTiles`);
  the showroom keeps every built car and its shaders, and prepares the rest
  with `compileAsync`; ideal lines are solved in `idealLineWorker.js`, bit for
  bit the same as on the page; the cloud and car-texture canvases are
  `willReadFrequently` so their readbacks never wait on the GPU. Every
  circuit's vertices and every texture are unchanged against the previous
  commit except the five cloud sprites, which moved under half a level on
  average (CPU anti-aliasing). The asphalt chip maps and the kerb paint draw
  from the circuit's stream and are still painted per build.

## Owner-requested: three new circuits, one of them in Toronto (2026-12-30)

Branch `claude/project-thread-kuz46k`, not on `main` when written. The brief:
"new racing tracks - including a toronto one based on an actual location in
Toronto, ON", at "the level of quality where someone who does this for a
living would be impressed".

- **Exhibition Place, Toronto** (`toronto`, `src/scenery/toronto/`). The road
  follows the real streets of the Toronto street race, and the halls, streets,
  car parks and shore come from OpenStreetMap (`scripts/toronto-map.mjs` turns
  a saved extract into the game's data; ODbL, credited in the README and on the
  menu). Turn 1 is wider than the real one (27 m radius) because the field
  jammed there. The street's yellow centre lines and lane dashes stay on.
- **Beechwood** (`brands`) and **Noordzee** (`zee`) take the lines of Brands
  Hatch and Zandvoort from the TUMFTM database: October woods with leaves on
  the grass, and dunes with the sea beside them (`coast/`).
- **Rivals and a spun car** (`src/ai.js`): when a car sits across the road and
  the queue behind it has not moved for 4 s, the last in the queue backs off.
  Over 27 seeded Toronto races the longest stop fell from 21 s to 6 s.
- **Direct3D check** (`scripts/direct3d/`): replays the game's shaders through
  ANGLE and Microsoft's compiler under Wine. Do not edit `src/` while
  `capture.mjs` runs; the dev server reloads the page under it.
- **Traps met.** Meshes made with `mark(...)` in `track.js` get no height, and
  the asphalt is 1 cm up: a line at nought shows far away and vanishes near the
  car. Foam that belongs to a passing wave, not to a fixed place, pops at the
  crest unless each wave keeps its own seed. Leaves wound the wrong way are lit
  from beneath.
- **Known weak points.** The ground is flat, as on every circuit, so Paddock
  Hill and Zandvoort's banking are missing. Distant trees read as clumps.
  Reflections in the long glass hall are streaky, some façades are plain,
  distant crowds are confetti, and the armco's joints step slightly.
- **Rivals in `physics-test.mjs`** are drawn at random; the open-wheel and
  muscle cars fail its two recovery checks on `main` as well, so that test
  passes or fails by the draw.

## Changelog (accepted to `main`)

- **2026-12-30** (preview, pending review; branch `claude/project-thread-oqexyu`)
  — **Ten cars, modelled as solids and shaded in Blender.** The six old bodies
  are thrown out and built again, and a touring car, a Le Mans prototype, a
  flat-six coupe and a drift coupe join them. Each car is a solid
  (`tools/cars/<car>.js`: panels with creases, openings cut out and lined)
  turned into triangles along its creases, simplified, given corners back where
  light would run wrong across it (`refine.js`), shaded by Blender's Cycles
  (`bake.py`) and packed with two coarser versions and a shadow caster into
  `src/carModels/built/<car>.car`. Paint lives in `src/carModels/<car>.js` and
  needs no rebuild. The chosen car is fetched first, the rest while the menu is
  up. All ten were tuned by simulated laps of every track (`car-balance-test`);
  the garage shows them in two rows of five. Lessons: teeth along a panel's edge are
  normals stretched over long triangles, not shading; a failed bake used to pass
  unseen, so `pack.mjs` now refuses a shade file that is of another model; what
  a livery view does not reach must repeat its last row, not read the next view.
  Look at the coarser versions too (`thin.uPixel` decides): Performance
  graphics shows the first of them for the player's own car.
- **2026-12-23** (after the owner's "stuck for a couple mins" on "Booting
  renderer") — **The game says so when it cannot be drawn** (`src/trouble.js`).
  After a few crashes of its graphics process Chrome refuses WebGL until it is
  restarted; the loading screen then stayed up for good, and a context lost
  during a race left a white view behind a running clock. Both now stop on a
  page that says what to do. Checked by refusing the context and by losing it
  in a race.

- **2026-12-23** (fix to the entry below, reported by the owner: "This is what
  i see when i start a race", a white view under a working HUD) — **Races
  start again in Chrome on Windows.** The noise in `scenery/paint.js` divided
  by its repeat even when that was a constant nought (`c % n`, behind a check
  of `n`). Direct3D works out both sides of such a check and refuses the
  shader, but only at the first draw, and ANGLE then drops the whole context.
  Phones and the software renderer here never go through Direct3D.
  - **Checked** with ANGLE and Microsoft's own `d3dcompiler_47` under wine: the
    old shader for the distant woods fails there as it did for the owner, and
    all 215 different shaders of the six circuits (dry and rain, three presets,
    four cameras, split screen) now build and draw. The three painted textures
    that use this noise are the same to the byte.
  - **Lesson:** a clean run in the software renderer says nothing about
    Direct3D. No script in `scripts/` covers it yet.

- **2026-12-23** (accepted → `main` 2026-12-23, owner: "Finish the checks and
  then push"; was branch `claude/funny-clarke-8ji4yy`, cb93a67..f77d4f7;
  owner-directed, not a routine run: "the level of quality where someone who
  does this for a living would be impressed") — **Rain, television cameras,
  and a rebuild of what you see.** Torque, grip, mass, brakes, the AI and the
  collision surfaces are as they were; `carSpecs.js` only gained an onboard
  camera position (`onboard`) and a spray size.
  - **How it was judged.** 1920×1080 frames of every circuit in both weathers
    against photographs of the real thing (Open Images; for study only, none
    ship), eight frames in a row for flicker, and two rounds of critique by
    reviewers who had not seen the work before.
  - **Rain** (`src/rain/`; Dry / Rain under the circuit maps, remembered as
    `racer2.weather`; it does not change grip). A rain cloud painted from
    below; drops with depth; `wetSurface(material, kind)` for tarmac, paint,
    paving and soil; puddles in the road's own dips. In Balanced and High the
    road mirrors the scene: a half-size pass follows each road pixel's
    reflection up the finished picture, the cars are drawn once more from
    under the road, and both are smeared along the line of sight; what the
    picture does not hold comes from the skyline round the lap. Spray is torn
    sheets of water at the tyres (`torn.js`), soft puffs far off and a volume
    of 40 steps, at a third of the size, near the camera, lit by the sky and
    by the red lamps in it. Sheets, beads and runs on paint and glass, wipers,
    umbrellas, wet desert and town.
  - **Cameras.** The chase camera stands closer and lower and keeps the car
    the same size at speed; the wide view (C twice) is close to the old one.
    A fourth view, television (`tvCamera.js`), stands beside the track, zooms
    down to 3.2° and pans. Its lens (`longLens.js`) blurs what is behind the
    car and what is before it as two layers, streaks what stands still, and
    pulls focus a fifth of a second ahead to a car that comes between. The
    moving views have a shutter open for 1/100 s (`shutter.js`, after McGuire
    2012), a second pass that fills the steps in the longest streaks, and the
    cars kept sharp.
  - **Edges.** `smoothEdges.js` is Timothy Lottes' FXAA 3.11 in full. The
    version that comes with three leaves out the test for whether an end of
    the edge is a good one, which draws combs along slanted lines.
  - **Light that stands still** (`standingShade.js`): each circuit drawn once
    from the sun's side, for shade to the horizon and sky loss at the foot of
    things. `skyline.js`: what stands round the lap at each point of it, for
    the cars' paint to mirror. Reflections are filtered by the cone a pixel
    takes in.
  - **Sky and distance.** Clouds are marched on the GPU once per circuit, with
    soft undersides and a glare round the sun; everything beyond a kilometre
    is one painted ring of land. Snow lies on ledges. GP keeps its modest
    hills.
  - **Trees** (`scenery/forest/`): one crown of leaves on grown limbs, a model
    near the camera and a picture of the same model beyond, from 16 sides, lit
    by the same code. They are drawn twice: what fills most of a pixel, and
    after the sky the rest, blended (`SOLID` in `crownLight.js`).
  - **Ground and road.** A map of each circuit (`ground/map.js`): metres from
    the tarmac, wear, gravel. Turf with height, traced near the camera until
    streaks hide it, blades round the car, weeds at the foot of walls. Asphalt
    of crushed stone, the groove from the GT3's line, tyre marks, repairs,
    chips on the kerbs. The road lies on its curve instead of on chords.
  - **Trackside.** Pressed-steel barriers with real laps and posts
    (`armco.js`), debris fencing, tyre walls, marshals, tents, camps, parked
    cars, three kinds of stand, a crowd photographed from modelled people, and
    a landmark per circuit.
  - **Downtown** (`scenery/city/`) laid out building by building round a bay,
    with one shader for every window and the room behind it.
  - **Desert.** Buttes of uneven beds, talus, boulders that split like rock,
    saguaros after real ones, brush.
  - **Cars.** All six bodies rebuilt (`carModels/`): cut wheel arches, lapped
    panels, liveries with invented sponsors, cabins, helmets, lamps with
    lenses, diffusers, real exhausts, wheels whose spokes smear, one simple
    shadow caster each.
  - **Thin things** (`scenery/thin.js`): rails, posts, masts and wing edges
    are never drawn thinner than a pixel, so they hold still far away.
  - **Worth knowing next time.**
    - The composer's targets have no MSAA; only Performance and split screen
      draw straight to the canvas, which has.
    - A number that seeds chance in a fragment shader must come in a
      `flat varying` or be rounded, and a cell size of zero must not be used
      to split a surface: both read as sparkle that grows with distance.
    - Depth is 24 bits with near 0.6: two surfaces need about 1.5 cm between
      them to stay apart at 170 m and 3 cm at 300 m. Moving the camera a
      millimetre a frame and looking for pixels that flip finds every pair
      that fights.
    - A build does not compile GLSL. Load the circuit and read the console.
    - Ground is seen edge on, where an anisotropic read costs up to sixteen
      ordinary ones. `probes` in `graphics.js` caps it per preset; the ground
      alone had been half the frame.
  - **Cost** (against the base revision, in the software renderer; no GPU to
    hand):
    - GP start line, 1280×720, Balanced: 172 calls and 0.66 M triangles,
      against 346 and 1.13 M.
    - JavaScript per drawn frame: 2.5 to 3.1 ms, against 2.5 to 3.4.
    - Pixels cost more. At speed, a whole frame in the software renderer takes
      1.8 to 2.2 times as long on Balanced (GP 1286 ms against 709) and 1.4 to
      1.8 times on Performance (970 against 679). Rain adds two fifths on
      Balanced, a third on Performance. The TV view costs about twice the
      chase view. These are ratios of CPU work, not GPU timings.
    - Loading takes about twice as long there: 17 s against 9 to the menu, 13
      against 6 into a race. Most of it is painting clouds.
  - **Checks** (local): build; graphics, smoke-car, grid, race-roster, track-geometry,
    line, AI, car-balance and car-selection tests; world-audit on all six (201
    to 505 meshes, 15 to 49 MiB, nothing left behind); car-shapes and
    facing-check; browser-check against the base revision; uishots; weather,
    circuit, view and resize switching in every preset with no GL error, and
    ten circuit changes with steady memory. physics-test: 53 of 55. The two
    "recovered car" checks pass or fail by which rival is drawn, and do the
    same, to the centimetre, on the base revision (see the backlog).

- **2026-12-21** (accepted → `main` 2026-12-21, owner: "push to main"; was
  branch `claude/funny-clarke-8ji4yy`, bd56896..5fe48af; owner-directed:
  "improve graphics while maintaining the efficiency of the game", not a
  routine run) — **Lighting and ground detail without extra draws.** Every
  change is shader or texture work; no pass, mesh or draw call was added.
  - **Shadows** (`scene.js`, `main.js`): `updateShadowTarget` snaps the
    frustum in the shadow camera's own right/up axes. Snapping world x and z,
    as before, moved the map by fractions of a texel because the sun is never
    on a world axis, so every shadow edge crawled as the car drove. In solo
    modes the box is also centred 40 m ahead of the car along the camera's
    flat view direction (split-screen stays on player one), so shadows reach
    about 130 m up the road instead of 90 m. Averaged over 12 points a lap on
    GP, Downtown and Parco, shadow-pass calls are within ±4 and triangles
    within 2 % of the centred box. Scripts that pass only a position get the
    old centred box.
  - **Aerial perspective** (`scene.js`): three's fog chunks are replaced once.
    Circuit fog (far ≥ 1000 m) gains exponential haze scaled to the fog's far
    distance (about 7 % at 300 m and 20 % at 900 m on the GP), `max()`ed with
    the linear fog so the far ranges keep their tuning, and thinned with
    height (90 m scale height) so mountain crests keep their contrast; a first
    version without the height term erased the distant ranges. Its colour is
    the sky dome's horizon term for that direction, warmer toward the sun.
    The garage's paper fog is untouched. In Performance and split-screen the
    fog colour is now tone-mapped and sRGB-encoded before the mix, as
    Balanced and High effectively had through OutputPass.
  - **Foliage** (`scenery/foliage.js`): leaf cards, near trees and tufts get
    wrapped diffuse and light through the leaves, strongest at back-lit rims,
    so a canopy's shade side is green instead of near-black. Near trees are
    bark and leaves in one mesh, so they read a per-vertex `foliage` weight
    (0 bark, 1 leaves); mid-tier trunks keep the plain bark material.
  - **Tufts** (`groundcover.js`): `setHSL` works in the linear working space,
    so the palette's 0.19–0.34 lightness made instance colours that multiplied
    the painted blades about eight times darker than the grass: the rough
    drew as black spikes. Colours are now normalised to unit luminance with
    the palette's relative lightness kept (0.72–1.27).
  - **Verge** (`roadwork.js`, `noise.js`): the 512² tile spent 3 mm a texel
    across the 1.6 m strip and 88 mm along it. `makeNoiseTexture` now takes
    `[width, height]`, and the verge paints 128 × 2048 (12 × 22 mm) with its
    grit and clods round in world space instead of 7:1 streaks.
  - **Ground grain** (`scenery/groundDetail.js`, `track.js`): the terrain's
    1024² tiles are 3–4 cm a texel, magnified beside the road. A 1.2 m
    periodic grain tile (256², mean 1) multiplies the albedo, fading out from
    8 to 40 m: grass 0.8, sand 0.5, city 0.4. One extra texture fetch on
    terrain fragments.
  - **Cost**: Balanced start-line camera 330 calls / 1.12 M triangles against
    331 / 1.10 M on the base revision; one more texture per circuit; 2–4 more
    shader programs (the foliage variants and the ground grain). High and
    Performance chase views are unchanged in calls and triangles.
  - **Checks** (local): build, `graphics-test`, `smoke-car`, `grid-test`,
    `race-roster-test`, `world-audit`, `track-geometry`, `line-test`,
    `ai-test`, `car-balance-test`, `car-selection-test`, `browser-check`
    against the base revision, `car-shapes` before/after (pixel-identical)
    and `audit-shots` before/after on all six circuits, all passing.
    `physics-test` passed 53 of 55: the two barrier-recovery checks failed
    because the roster put the V8 first among the rivals, the known failure
    in the 2026-10-27 entry. Run for each rival car on the base revision and
    on this branch, that scenario gives identical numbers for all five,
    failing for the V8 and the formula car on both.

- **2026-12-19** (preview, pending review; branch `claude/ghost-car`, draft
  PR; owner-directed tracker item "Ghost car in time trial", not a routine
  run) — **Time-trial ghost and splits.** The best time-trial lap for each
  circuit and car is kept in `localStorage` (`racer2.ghost.v1.<track>.<car>`)
  as the drawn chassis pose every 100 ms of lap time from the green (float32
  position, int16 orientation, base64 in JSON: about 27 KB for a 100 s lap)
  and replayed on the next attempt with that pairing as a see-through car
  (`src/ghost.js`: the car's own model, a depth-only pass then an
  equal-depth tinted veil, no shadow, out of GTAO's prepass, fading out
  within 4 m of the player, wheels spun by distance). Its clock is the
  player's lap clock, so pause, hidden tabs and R restarts need nothing
  extra. Under the lap clock a splits strip (S1 and S2 at a third and two
  thirds of the lap by track frame, then the line) shows the ghost's times
  faint before each split and the cumulative gap after it (red slower, ink
  quicker), or the player's own times with no ghost. The finish card adds
  the ghost's time and the gap, and says when the lap was saved. Checks run
  locally: `ai-test`, `smoke-car`, build, and a Node round-trip of record,
  store, reload and playback for all six cars. `physics-test` was not run
  here (no Chromium in this environment); it runs in CI. Not looked at in a
  browser.

- **2026-10-27** (accepted → `main` 2026-10-27, owner: "2 is the best by far.
  just swap the dial and the map ... when done push to main"; was branch
  `claude/stoic-hypatia-3blwb3`, 95a708f..1aa69f0; owner-directed, not a
  routine run) — **The
  programme menus, a faster menu and the programme-dial HUD.** The full
  account is the "Owner-requested: menus and HUD that don't look generated,
  and a faster menu (2026-10-27)" section above. Known and not fixed here:
  `physics-test`'s two barrier-recovery checks fail whenever its random
  roster puts the formula car or the V8 first among the rivals (about two
  runs in five, on `main` before this work too).

- **2026-10-26** (accepted → `main` 2026-10-26, owner: "i think there is a
  branch that needs to be pushed to main"; was branch
  `claude/affectionate-gauss-58niyr`, 96c6ef4..159104a; owner-directed, not
  a routine run) — **The ideal line solved per car and circuit, and an AI
  that drives it.** The full account, with the measurements and what is
  still open, is the "Owner-requested: the ideal line and a more aggressive
  AI (2026-10-26)" section above.
- **2026-10-19** (accepted → `main` 2026-10-19, owner: "push to main"; was
  branch `claude/vibrant-thompson-ujml6z`, 97f3f42..e4ddc72; owner-directed,
  not a routine run) — **Six-car redesign and rebalance, and four review
  rounds of fixes.** The full account, with the measurements and what is
  still open, is the "Owner-requested: six-car redesign and rebalance
  (2026-10-18)" section above.
- **2026-09-24** (accepted → `main` 2026-09-24, owner: "push to main and close
  PR 7"; was PR #7 `codex/improve-ai-driving`, reviewed and merged through
  `claude/peaceful-ramanujan-eahwts`; owner-directed, not a routine run)
  — **AI passing lanes, traffic braking on the intended path, and a Node AI
  suite.**
  - `src/ai.js`: traffic is measured in track coordinates (arc length + lateral
    offset, gaps wrapped across the start line). A driver behind a slower car
    commits to a passing lane 3.3 m beside it, only if that lane is clear of
    cars alongside or closing from behind and there is lateral grip to spare,
    and holds it until 9 m ahead. Braking for traffic uses the lane the car is
    moving into, not just where it is. Speed is also capped by the curvature
    pure pursuit is actually asking for, so a lane change or a rejoin after
    contact is slowed for. A stopped queue is held on the **handbrake**, never
    the brake pedal, which the automatic box reads as reverse at a standstill;
    the recovery state is the only path to reverse. Throttle eases by lateral
    load rather than steer angle; brake gain up; `aLatMax` base 0.62 → 0.65,
    `vMax` 46+14·skill → 52+18·skill. Clear-air laps change by < 1 %.
  - Measured against `dd79e1d` with identical scenarios: pass a stopped car
    4 contacts + 2.67 s of reverse → clean; both sides blocked 3.45 s of
    reverse → holds, then goes; one side occupied 2 contacts, failed pass →
    clean on the open side; car just across the seam 2 contacts → clean;
    four-car race 110 s: 9.2 car-s off road, 9.8 s in reverse, 15 contacts →
    none of the three, ~6 % more distance.
  - `scripts/ai-test.mjs`: those scenarios plus a clear lap on all six
    circuits, through the real car, tracks, surfaces and barriers in Node with
    only canvas drawing stubbed. Wired into the `physics` CI job. `src/surfaces.js`
    now holds `wheelSurfaces` / `nearestFrameIndex` (moved out of main.js) so
    the suite runs the game's own per-wheel surface rules.
  - Still open from the 2026-08-03 findings: a car boxed in from behind never
    recovers (the handbrake hold does not touch that case).

- **2026-09-22** (accepted → `main` 2026-09-23, owner: "this looks incredible
  - push to main"; was branch `claude/vibrant-volta-i7333f`; owner-directed
  run, "spend a lot more time making this look nicer", so the one-change rule
  did not apply)
  — **A blue sky, a graded image, and a new HUD, menu and results screen.**
  - The Preetham `Sky` rendered near-white on every circuit: it is tuned for
    exposure ~0.5 and the game's lights are tuned for 1.0. `src/sky.js` is an
    art-directed dome (zenith / mid / horizon gradient, sun glow and disc,
    warm horizon under the sun) whose horizon is set from each circuit's fog
    colour by `track.js`, so distant terrain melts into it. The PMREM capture
    uses the same dome at 3.2× intensity, 0.45 saturation and with a dark
    ground hemisphere below the horizon, so IBL fill stays near the old level
    and car paint reflects a horizon line. The visible dome keeps the haze
    colour below the horizon (a ground colour there showed as an olive band
    from high cameras over the city).
  - Colour grade folded into `ACESFilmicToneMapping` via `ShaderChunk`
    (scene.js), so Performance (per-material tone mapping) and Balanced/High
    (OutputPass) get the identical grade at no cost: saturation 1.05, cool
    shadows / warm highlights, a 14 % S-curve.
  - Asphalt tint near-neutral, hemisphere fill less blue, runoff paint darker
    and less cyan, grass slightly more olive, parkland fog cooler; city
    facades show daylight glazing instead of night-time lit windows.
  - Racing-line aid: translucent chevrons (ShaderMaterial) pointing down the
    lap, drawn only ahead of the car and faded within 11 m of it, kept out of
    GTAO's prepass (High drew the chevrons dark otherwise).
  - HUD: segmented tachometer with rpm numerals and a shift light, timing
    bar, live race-order tower, HUD start lights mirroring the gantry (pace
    pill hidden during the countdown), controls card that fades 6 s after the
    green, 2× minimap with a heading arrow. Finish: a results card with stats
    and the full classification. Menu: showroom-lit garage render, circuit
    cards with start markers and difficulty pips; loading screen restyled.
  - Tried and reverted: darker alpine rock / higher snowline / thinner alpine
    fog. They moved under 2 % of the pixels; the pale front range is sunlit
    rock under ACES, not its vertex colours.
  **Verified:** `physics-test.mjs` 55/55; `browser-check.mjs` PASS (Balanced
  start line 356 calls / 1.059 M triangles vs 356 / 1.057 M on main);
  `graphics-test.mjs` and `smoke-car.mjs` pass; `npm run build` clean.
  New harness: `scripts/uishots.mjs` (menu at three sizes, race HUD, all
  cameras, a real results screen, phone landscape, split screen).

- **2026-09-04** (accepted → `main` 2026-09-04 as PR #5, owner: "make your
  best judgement and merge"; was branch `claude/racer2-visual-performance`;
  owner-directed run, so the one-change rule did not apply)
  — **Adaptive graphics, the Circuit Series menu and spatially culled forests.**
  - Circuit Series menu: real circuit silhouettes, a static rendered GT
    garage, responsive layout, clearer race HUD, remembered graphics choice.
  - Auto/Balanced/Performance/High with physical-pixel budgets; High-only AO
    and bloom allocated on demand; 1024/2048 shadow maps. SMAA and the
    cinematic vignette/grain pass are gone; Balanced uses FXAA.
  - Reflective glazing drops the full-scene transmission pass. Brighter paint,
    endurance stripes, afternoon lighting (sun 23°), painted runoff.
  - Forest spatial batches with distance LOD; sweep-and-prune broadphase;
    restarts release geometry and key listeners; hidden tabs pause the
    simulation, lap clocks and audio.
  - `verify-game` PR workflow: physics suite, graphics tests, browser checks,
    restart-memory and before/after render accounting, screenshots kept as
    Actions artifacts.
  Review measured 844 → 356 draw calls and 4.82 M → 1.06 M triangles at the
  Interlagos start line (Balanced, 1280×720); physics suite 55/55. Follow-up
  from the review (branch `claude/pr-5-review-eptx5c`): the workflow's
  triangle assertion compared against the PR base and would have failed every
  later PR, so it now uses absolute budgets; MSAA is back on the canvas for the
  paths that render directly (Performance, split-screen); Auto clamps a single
  frame's contribution to 100 ms so one shader-compile hitch cannot lower
  quality for the session; the unused cinematic shader was deleted.
- **2026-09-02** (accepted → `main` 2026-09-02, owner: "push to main when
  done"; was branch `claude/game-visuals-track-modeling-wz4n8f`; owner-directed
  run — the scheduled routine's one-change rule did not apply, the owner
  asked for the whole look: "ALL tracks look bad … the shapes are so simple.
  Use F1 tracks as inspiration.")
  — **Real F1 layouts, and a landscape to put them in.**
  **Layouts.** Every road circuit is now the real centreline of the F1 venue
  it is named for: Interlagos (`gp`, 2.69 km), Marina Bay (`downtown`,
  2.63 km), Spa-Francorchamps (`alpine`, 2.86 km), Sakhir (`dunes`, 2.71 km)
  and Monza (`parco`, 2.88 km), traced from published centrelines and scaled
  0.42-0.63 so the GT laps in ~70-80 s. Corners tighter than 20 m were
  opened with a windowed curvature limiter (the car's lock and the
  Catmull-Rom both misbehave below ~18 m), sections closer than 2 × the
  barrier offset were eased apart (damped, spread over ±18 m of arc — the
  first, undamped version turned Sakhir and Interlagos into knots), and
  control points were picked densely on corners and sparsely on straights
  with the density allowed to change 25 % per point. That uneven spacing
  is why every circuit now uses the **centripetal** Catmull-Rom
  (`curveType` in tracks.js): the uniform one kinked to R 2-7 m wherever a
  9 m corner point met a 40 m straight point. The oval is a rounder exact
  stadium (two 200 m semicircles, 104 m chutes, 52 m point spacing all the
  way round so the straights stay straight). `track-geometry.mjs` reports
  minR 13-16 m (the old hand-drawn layouts were 11-17), every gap OK, start
  drift < 1.3°. Frame count follows lap length (`segmentsForLength`) so the
  ~2.2 m spacing every per-frame curvature threshold was tuned at still
  holds; barrier physics boxes are chunked 8 to a body (NaiveBroadphase
  walks every pair — 1200 single-box bodies would have quadrupled the pair
  count); brake markers walk back by arc length instead of assuming
  "3.2 m per frame"; sponsor boards, gravel traps (6), marshal posts (8),
  brake-marked corners (5) and grandstands (6) scale up for the longer laps.
  The physics-test AI gate is now "≥ 800 m in 45 s" rather than a lap
  fraction. The tracing tool is `scripts/realtrack.mjs` (input: TUMFTM
  racetrack-database CSVs / f1-circuits GeoJSON, not in the repo); the
  points are literal data — the header in tracks.js explains the derivation.
  **Landscape.** Forests are forests: 5-20 k trees per circuit in a few
  dozen dense stands (28-110 m) with meadow between, a mild distance taper,
  and an O(1) rasterised distance-to-track so the site search is not the
  build (the far tier is two card pairs per tree, so 20 k of them cost less
  than one car).
  Near-tree clumps get a tessellation floor (9×4), two scales of
  displacement and per-vertex brightness so they stop reading as faceted
  green boulders, and each limb tip carries satellite lobes. New
  `scenery/mesas.js`: the desert's cylinder "buttes" are replaced by lathed
  mesas, buttes and hoodoos — noisy elongated plans, a flat caprock with its
  own vertices so the rim is a crease, strata keyed to absolute y with
  ledges, desert varnish, and a talus apron coloured to the sand so it
  dissolves into the ground (the first apron was pale and 2.45× wide and
  read as fried eggs from above). New `scenery/city.js`: the street circuit
  gets a district — a 48 m block / 12 m street grid over everything inside
  ext + 330 m, two to four lots a block, heights stepping down from the
  downtown core with landmark towers, podiums, setback crowns and roof
  plant, painted streets with kerb lines, and a haze-tinted low-rise fringe
  out to the skyline ring, whose towers are now facade-textured with lit
  windows and setbacks and centred on the circuit's centroid. Farmland is a
  contiguous patchwork on a jittered field grid (half the cells cropped,
  crop rows by UV transpose) instead of eighteen rectangles on a lawn.
  Terrain vertex colours get a wider dry wash plus a wet/dark wash between
  the patches; the `far` and `hills` ranges are taller with less haze and
  stronger fall-line shading (the "too soft" Backlog note); mow stripes are
  cut to 1.8 %.
  **A kerb bug the new layouts exposed.** `computeKerbActive` dilates the
  curvature seeds by ±8 frames and stops; on Interlagos two corners' zones
  stopped one frame short of each other (frame 809, and 944-945), and
  because both the drawn kerb and its collision slab ramp OUT at a run's
  ends, that 2 m hole in the mask was a 2 m break in the kerb with a
  wheel-sized gap in the physics — the "collision kerb is the kerb that is
  drawn" gate caught it as 16 raycast misses. The mask now closes any hole
  under 12 frames (~26 m): no circuit paints a 2 m break in a kerb.
  **Harness.** `scripts/trackshots.mjs` shoots every circuit (chase / high /
  trackside / aerial / oblique) through the menu like a player, and
  `scripts/svg2png.mjs` rasterises the geometry plots so they can be read
  back. Shooters should run against `vite preview` on :5173 (a `vite` dev
  server reloads the page on every source edit mid-shoot).
  **Verified:** `track-geometry.mjs` on all six; `trackshots.mjs` three
  passes (baseline / layouts / final) read back; `physics-test.mjs` 55/55
  (the first run was 54/55 — the kerb hole above); `smoke-car.mjs` OK;
  `npm run build` clean.

- **2026-08-29** (accepted → `main` 2026-08-29, owner replied "go"; was branch
  `claude/engine-audio-k7v2mq`; owner-directed local run — the scheduled routine is paused and its skip rule
  is jammed by the owner's own `claude/git-commit-author-config-opi6b7`, see
  the 2026-08-22 Backlog note)
  — **The game makes a sound.** Not a Backlog item: there was no audio anywhere
  in the codebase — no `AudioContext`, no samples, nothing — and every other
  open item is a few percent of a frame next to a racing game that is silent.
  The owner asked for "much more realistic"; this is the single largest step
  available. Procedural, per the README's "no external asset downloads":
  everything is synthesised with the Web Audio API from the driving model.
  New `src/audio.js` (one module, ~600 lines), wired into `main.js` in four
  places; `car.js` exposes the raw flywheel RPM, the applied throttle (zero
  through a shift cut), the gear and the per-wheel surfaces on `telemetry`,
  plus its `archetype`; `roadwork.js` exports `RIB_PITCH`. `M` mutes and the
  choice is remembered (`localStorage`). Started on the mode click, which is the
  user gesture the autoplay policy wants; a window listener covers the rest.
  **The engine note is the crank's harmonic stack at the real RPM**, not a
  pitch-shifted loop. One `PeriodicWave` per archetype whose fundamental is the
  *half-order* (rpm/120), so every half-order and integer order of the crank is
  in one oscillator and one frequency parameter moves the lot; two copies
  detuned 7 cents beat gently. Amplitudes are shaped around the **firing order**
  (cylinders/2 per rev — the line the ear reads as pitch): flat-plane V8 for the
  GT, cross-plane V8 with 0.55 half-order energy for the muscle car (the
  burble), a V10 for the open-wheeler. Load: throttle drives a `tanh` waveshaper
  (more harmonics) and opens a lowpass (420 → ~7000 Hz), so wide-open and
  overrun are different sounds at the same revs; bandpassed noise for intake
  roar; a faint straight-cut gear whine on load; a **shift clunk** and an
  **upshift bang** (the ignition cut's charge going off), and a 3–6 pop
  **overrun crackle** on a true lift at high revs. That last distinction matters:
  the shift cut reads as a throttle lift, and the first cut fired the crackle on
  every upshift.
  **The spectrum was wrong the first time and only a measurement said so.** A
  plain 1/k series put the crank's 1st/2nd orders above the firing line; the
  V10 rendered with its loudest partial at order 1, an octave-and-more below
  where it should scream. Reshaped relative to the firing order (its multiples
  carry the energy; other integer orders 0.2, the V8's 2nd/6th 0.4; half-orders
  per archetype). Now the loudest line is the firing order on all three.
  **Tyres** squeal from four signals, each 0..1, max taken: lateral acceleration
  against the grip *available at this speed* (μ·(g + downforce/m), from
  `car.spec`), starting at 80 % of the limit; cannon's own per-wheel `skidInfo`,
  but only a real deficit; the body slip angle; and the driven-axle slip ratio.
  The `skidInfo` threshold is the bug worth remembering: it is the ratio of the
  impulse the tyre had to the one the solver asked for, and under braking the
  ask is bounded by the brake setting, so an unloaded rear at its limit reads
  ~0.5 on *every* hard stop — at the limit, not locked — while a handbrake
  slide is a constraint solve asking for ten times the grip and reads ~0.1.
  Taken raw it had the AI field squealing on 29–45 % of frames; it now needs
  `skidInfo` < 0.5 to start. Attack 30 ms, release 180 ms; tone + noise through a
  bandpass that falls from 1500 toward 950 Hz as the slide grows, 6 Hz wobble.
  **Surface** (players): grass hiss, gravel crunch, and a kerb rumble that is
  bandpassed noise pulsed by a square LFO at **speed / RIB_PITCH** — the rib
  rate the drawn kerb has (the 2026-08-17 finding's suggestion, done: a rumble
  driven off `main.js`'s surface classification, at any frequency, for free).
  Wind is quadratic in speed (0.7 at 78 m/s), plus a road roar on asphalt.
  **Impacts**: a lowpassed noise thump on every chassis `collide` event scaled
  by `getImpactVelocityAlongNormal()`, rate-limited to 80 ms.
  **AI voices** go through a `PannerNode` at the car (inverse distance,
  refDistance 5) with a Doppler factor `(c + v_listener)/(c + v_source)` along
  the listener–source line, clamped 0.75–1.35; the listener is the primary
  camera. Players are direct, panned ±0.55 in split-screen.
  **Verification is measured, not asserted, and could not be by ear** (no one
  in the loop can listen to a headless render). New `scripts/audioprobe.mjs`:
  (1) a scripted drive — idle, launch through the gears, lift, full-brake stop,
  hard corner, handbrake, kerb / grass / gravel with the surfaces forced — with
  every computed parameter printed per quarter second; (2) 45 s of a real
  four-car race stepped like `viewshot` with per-car squeal fractions and the
  distance / Doppler range the listener saw; (3) **offline renders** on an
  `OfflineAudioContext` (`createAudio({ context, virtualClock })` builds the
  same graph) with an in-page FFT: at 4000 rpm WOT the firing line is at
  **266.6 Hz** (266.7 expected), **51 dB** above the octave median, loudest bin
  in the spectrum; 2000 rpm → 134.8; muscle 3000 → 199.2; V10 6000 → 501 Hz;
  overrun at the same revs is **5.8× quieter** (rms 0.064 vs 0.368) with the
  cutoff at 1580 vs 5780; **muted renders true silence** (rms 0.0000); an AI
  voice at 5 m vs 80 m is **12.7× quieter** (0.365 → 0.029) — the panner path
  is connected; closing at 40 m/s the line moves to 301.8 Hz (×1.132); a
  1500→7000 rpm sweep tracks within a block's lag. `AUDIO_WAV=<dir>` writes the
  renders as WAVs to listen to.
  Seven new `physics-test` gates (55 total): the note is the firing order at
  idle and WOT; throttle opens / lift closes with pops and the shift bang;
  squeal in a slide (1.00) and not on a straight (0.000); the surface — kerb
  ribs at their passing rate (32.3 Hz at 32.3 m/s), grass, wind by the v² law;
  mute remembered; AI heard from where they are (positions, distance, Doppler
  ≠ 1); and the rendered note's firing line + mute silence + near/far
  attenuation. All degrade to a reported failure if the sound is absent.
  **Visuals untouched by construction**, and proved: paired `viewshot 6` before
  (on `main`) / after — **all five angles byte-identical** (matching MD5s `e93bade…`, `500f702…`, `693cf36…`, `dc443ee…`, `4d64074…`), no console errors. The
  only pixel the change owns is the `M  Sound` line in the controls hint,
  which the shooter hides.
  Verified: `physics-test` **55/55** incl. no console errors (the render gate
  crashed the suite once on a stand-in car with no `angularVelocity` — see the
  Backlog — and two gates had wrong assumptions of their own, both fixed), smoke OK
  (no NaN, outward winding, 24880/24228/21778 unchanged), `npm run build` clean.
  Harness fix on the way: `pngdiff.mjs` was the one script whose `findChrome()`
  lacked the Mac Playwright fallback the others have.

- **2026-08-17** (accepted → `main` 2026-08-22, owner replied "go"; was branch
  `claude/epic-franklin-mrmtk5`)
  — **The kerbs are solid now.** Took the top open *env* item, new on 2026-08-12
  and the newest substantive finding in the file: **nothing on any circuit
  could launch a car**. The physics ground is a single flat `CANNON.Box`
  (2000×0.5×2000, top at y=0), so the camber, `terrain.js`'s relief, the
  sausages and the 10.5 cm kerbs were all *decoration*: over 6 s of four-car
  racing every wheel of every car was in contact on every frame. A car could
  cut an apex straight through a kerb and the suspension never knew. That item
  proposed the smallest version of the fix — give the kerbs, and only the
  kerbs, collision geometry — and that is what this is.
  **The physics kerb is built from the same runs as the drawn one.** The run
  and profile decision (where a kerb is, and whether the run is a `kerb` or a
  flat `apron`, hashed per run) came out of `buildKerb3DGeometry` into a shared
  `kerbRuns()` in `roadwork.js`; the new `buildKerbCollision()` walks the same
  spans. Two builders picking kerb positions independently would drift, and a
  physics kerb that is not the drawn kerb is an invisible step.
  Each ~3 m of run becomes four flat-topped boxes across the profile — a
  lateral staircase between the authored profile points, since a
  `RaycastVehicle` wheel is a point ray with no contact patch and cannot tell a
  21 cm chamfer ramp from two steps to the same height. The first step, **2.9 cm
  at the white line**, is the lip that does the unsettling. Ribbed bands sit at
  the **rib crest** (a rolling tyre bridges the 1 m grooves); modelling the ribs
  themselves would be false precision — at 40 m/s a 1 m pitch is 40 Hz against a
  120 Hz step.
  **Heights are the drawn kerb's world y, not a height above the physics
  ground**, and those differ: the ground is flat at 0 while the road is drawn
  with a crown, so its edge is ~1.4 cm lower. Seating the slabs on the drawn
  kerb is what puts the tyre where the kerb is seen to be.
  **The bug worth remembering, because it is invisible in every other use of
  this code:** slabs were first sized by the arc step they were cut at. That
  arc is **centreline** arc length, and a kerb sits ~8 m to the side of it — so
  round the outside of a corner 3.0 m of centreline is **3.4–3.6 m** of kerb.
  Boxes cut for 3.0 m left a **0.08–0.30 m hole at every joint**, on the outside
  of every corner, about every third metre of kerb; `kerbprobe` read the
  physics **90 mm below** the drawn kerb at every fourth sampled frame. The mesh
  never showed it because a triangle strip stretches between its samples and
  boxes do not. Each slab is now a **chord between its own two end samples at
  that band's lateral offset**, so consecutive boxes share endpoints and cannot
  gap; then the box is re-centred half a sagitta out and widened by the other
  half, because a chord cuts the corner it stands for (10 cm on a street
  hairpin — which was the last −30 mm outlier, on `downtown`, a wheel handed
  the next band down).
  **Budget**: 1496–1944 boxes per circuit, but only **42–52 new bodies** (`gp`
  602 → 644). They are grouped ~10 segments (≈30 m of one corner) to a static
  body, which is the compromise the `NaiveBroadphase` forces: ~900 individual
  bodies would triple the pair count on a circuit that already carries 600
  barrier boxes, while one body for the lot would have an AABB the size of the
  circuit and narrowphase every car against every slab. Building them is free
  at the resolution anything here can measure — track rebuild (median of 3,
  SwiftShader) `gp` **6102 → 6086 ms**, `parco` **5878 → 6023 ms**, i.e. inside
  the run-to-run noise, so the standing "track rebuild is slow" item is no
  worse. Material is `groundMat`
  — a wheel meets a kerb the way it meets the road, and the vehicle does its own
  tyre friction. `main.js` already classified a wheel out there as the `kerb`
  surface, so grip was waiting for this.
  **What it does.** Settled with the outside wheels over the line: wheel ground
  heights **0.000 / 0.096**, chassis **+47 mm**, **3.35°** of roll. Running wide
  at 6° at 90 / 150 / 220 km/h: peak chassis rise ~6 cm, peak roll
  **1.1 / 3.1 / 3.3°**, and **37 / 44 / 70 frames of 300 with a wheel off the
  ground** (down to **two** wheels at 90 km/h) — the first airtime available
  anywhere in the game, and no NaN, no launch, no roll-over. Unsettling, not a
  ramp.
  Three new `physics-test` gates: **the collision kerb is the kerb that is
  drawn** (884 samples on `gp`, cannon ray vs a three ray at the drawn mesh —
  **0 below the mesh**, −1.1..+14.7 mm, which is exactly the flat band top
  against a drawn top that falls 13 mm outward and ripples 11 mm; this is the
  gate that catches the arc-length hole), **a wheel put over the kerb line
  climbs it** (with a mid-road control on the same corner that must read
  0/0 and 0° roll, so it cannot pass by lifting everything), and **the racing
  surface stays flat** (3300 rays across the road, highest **0.00 mm** — the
  guard on the sagitta widening ever growing into a step on the racing line).
  Two things that gate caught on the way, both worth keeping: it first read
  **962 mm** because earlier scenarios park cars on the circuit and a ray drops
  onto a roof — the rays now hide the cars the way `RaycastVehicle` hides its
  own chassis; and the whole block is written to degrade rather than throw when
  the kerb data is absent, after the first control run died on `__THREE` instead
  of reporting.
  New tool: **`scripts/kerbprobe.mjs`** — per circuit, the body/box budget and
  kerbed fraction of the lap, physics-vs-drawn agreement with the outliers
  named, a settle sweep across the kerb line, a 6° run-wide strike at three
  speeds, and (with `KERB_SHOTS=<prefix>`) a low rear-3/4 pair of the same car
  mid-road and on the kerb. One product hook: `window.__THREE`, so a probe can
  raycast the built scene (cannon's classes are all reachable from `ctx.world`).
  Verified: `physics-test` **48/48** incl. no console errors, control run
  against the pre-change `src/` fails exactly the two feature gates without
  crashing, smoke OK, build clean, `kerbprobe` on all six circuits (agreement
  −3.3..+14.8 mm, 0 mesh misses, 0 holes), and paired `viewshot 6`:
  **0 changed pixels, maxDelta 0 on all five angles** — which is two proofs at
  once, that the `kerbRuns` extraction leaves the drawn kerb bit-identical, and
  that the player's line over those 6 s never touches a kerb, so nothing else
  moved either.

- **2026-08-12** (accepted → `main` 2026-08-17, owner replied "go"; was branch
  `claude/epic-franklin-jlxl9v`)
  — **A car in the air took its shadow with it.** Top open *car* item in the
  Backlog ("the contact shadow does not react to airtime"), and the first
  product change since the seed pin, so a before/after diff finally means
  something. Measured with the new `scripts/airshadow.mjs`, holding a car at a
  series of heights above the road — blob world y **before**: 0.030 on the
  ground, then **0.126 / 0.276 / 0.576 / 1.176 / 2.476** at 0.15 / 0.3 / 0.6 /
  1.2 / 2.5 m of air. It climbed with the car, at full darkness and full size:
  a launched car carried a hard black patch through the sky with it.
  Cause is the seating, not the blob. `car.js` inferred the road from the car's
  own wheels (`mean(hub.y) − WHEEL_RADIUS`), which is exact while the tyres are
  down and meaningless the moment they are not — cannon's suspension raycast
  reaches only `rest + radius` from the anchor, i.e. about **5 cm past the
  settled ride height** (the probe shows contacts 4 → 0 between 0.05 and 0.15 m
  of air), and past that the wheels hang at full droop, so the "road" they
  imply is pinned to the chassis.
  Fix, in `src/car.js`: the road height is now sampled from
  `raycastResult.hitPointWorld` of the wheels that are **actually down** and
  **remembered** for the frames when none are. Two details worth keeping:
  contact must be read *before* `updateWheelTransform` (its first line clears
  `isInContact` — the 2026-07-29 trap; `raycastResult` survives it), and
  averaging all four wheels regardless of contact is what let one drooping
  wheel drag the estimate up. The physics ground is a single flat `Box`
  (`track.js`), so a remembered reading stays true while the car is airborne;
  if the circuit ever gains real elevation this wants a downward raycast.
  Then fade and spread it, which is the other half of the item: `AIR_SPAN`
  0.8 m to fade out completely, `AIR_SPREAD` 0.6 (1.6× by then), and an
  `AIR_DEADBAND` of 2 cm because **suspension rebound is not airtime** —
  measured over 6 s of four-car racing, the worst chassis rise above static is
  **0.25 cm**, so the fade stays exactly 0 for the whole of normal driving.
  **The fade had to be a shader uniform, and that is not a style choice.**
  MULTIPLY blending is `dst * src.rgb` and ignores alpha outright, so
  `material.opacity` cannot fade this blob at all, and `material.color` only
  ever multiplies it *darker*. The one direction that lightens a multiply is
  toward white (white is the no-op), so `parts.js` mixes the sampled texel
  toward 1.0 through one uniform injected after `<map_fragment>`. At fade 0
  that is `mix(x, 1.0, 0.0)` — exactly x — which is why a grounded car is
  bit-identical to before, and it is measured, not asserted: the grounded
  before/after shot is **0 changed pixels, maxDelta 0**.
  **After**: the blob sits at 0.030 at *every* height; fade
  0 / 0.161 / 0.349 / 0.724 / 1 / 1 and scale 1 → 1.6 across the same sweep;
  and past 0.8 m it drops out of the draw entirely (`visible = false`) since a
  fully faded multiply is a no-op.
  Two new `physics-test` gates on one lift-and-hold sweep: **the contact shadow
  stays on the road when the car is airborne** (every height within a
  centimetre of the tyre-measured road, and clear of it so the depth test
  cannot bury it) and **it fades and spreads with airtime** (grounded fade 0 /
  scale 1 / drawn; a real mid-air step at 0.3 m partly faded, partly spread and
  still drawn, so a fade that only snapped 0→1 could not pass; gone at 2.5 m).
  **Control run:** both **fail** against the pre-change `src/car.js` +
  `parts.js` — the first on the climbing blob (0.126 at 0.15 m against a road
  at 0), the second on the missing uniform. The gate's fade read is
  deliberately tolerant of a missing uniform so that control *reports a
  failure* instead of throwing out of the evaluate and taking the rest of the
  suite with it.
  New tool: **`scripts/airshadow.mjs`** — the height sweep above (blob y, fade,
  scale, drawn, wheel contacts) plus, with a prefix argument, three shots of a
  car on the racing surface held grounded / 0.35 m / 1.0 m up from a low
  rear-3/4 angle where the road under the car is visible. It carries
  `viewshot`'s film-grain pin, so its PNGs are comparable between runs (see the
  standing Backlog item about lifting that pin into a shared helper).
  Verified: `physics-test` **45/45** incl. no console errors — which also
  proves the injected shader compiles under SwiftShader — smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, `airshadow` before/after (grounded **0 changed pixels**; the 0.35 m
  hop **6.03 %** with the bbox confined to the road under and behind the car,
  and the amplified diff showing *only* the blob — car, kerbs, grass, trees and
  sky all identical; the 1.0 m launch 1.02 %), and paired `viewshot` at 6 s:
  `chase` and `front34` **0 changed pixels**, `high` and `trackside` **5 pixels
  each** (maxDelta 20 and 39). Those five pixels are explained rather than
  waved at — over the same 6 s the old and new road estimates differ by at most
  **0.27 mm** (the hub sits along a suspension axis that tilts with body roll,
  so it is not exactly `hitPoint + radius`), and no car ever leaves the ground,
  so nothing fades. Worth recording that the `before` run reproduced the five
  md5s the 2026-08-11 entry wrote down, byte for byte, in a fresh container:
  the seed pin holds across machines and days.

- **2026-08-06** (accepted → `main` 2026-08-11, owner replied "You can push to
  main"; was branch `claude/epic-franklin-kx43xh`)
  — **Two screenshots of identical code differed on 56–81 % of the frame.**
  Took the item the last run flagged as "the highest-leverage open item in the
  file": **pin the scenery seed**. Re-measured the noise floor first, on
  unchanged code, with `viewshot 6` twice: **chase 63.8 %, front34 65.5 %,
  high 81.3 %, low 56.2 %, trackside 65.5 %** of pixels differing. Worse than
  the 44.7 % the 2026-08-05 note recorded. Every "verified: before/after
  viewshots on all five angles" line above this one was an eyeball comparison
  against a background re-randomising underneath it.
  **It was three causes, not one** — this matters, because pinning the seed
  alone gets you a third of the way and looks like a failure:
  (1) **the scatter.** 307 `Math.random()` calls across `track.js` and six
  `scenery/*` modules, so trees, crowd, rocks, buildings and the asphalt
  speckle were re-rolled per page load. Fixed properly, below.
  (2) **GTAO's denoise noise.** `GTAOPass` builds a 64×64 sample texture in its
  constructor from `new SimplexNoise()`, and three's `SimplexNoise` defaults to
  `Math.random` for its permutation table. That put a faint *full-frame*
  speckle over every render — on its own it left two shots differing over half
  the frame at meanDelta ~12 even after the scatter was pinned. `scene.js` now
  rebuilds that texture from a seeded stream (and reassigns
  `pdMaterial.uniforms.tNoise`, which the pass wires in its own constructor —
  replacing only `pdNoiseTexture` does nothing).
  (3) **the film grain.** `CinematicShader`'s `uGrain` term is phased on
  `uTime`, which `main.js` drives from the wall clock. A deliberate per-frame
  effect, and not something a before/after diff should be measuring — so the
  fix is in the shooter, not the product: `viewshot.mjs` pins the phase once
  after freezing the loop (`ctx.mode` is null by then, so `tick` no longer
  overwrites it). **Other shooters still need this** — see the Backlog.
  The scatter fix is `src/scenery/rng.js`: mulberry32 behind a `rand()` that is
  a drop-in for `Math.random()`. The design decision worth keeping is **named
  per-builder streams, not one sequence per circuit**. One sequence would be
  deterministic but useless: adding a draw to the tree scatter shifts every
  later draw, so a tree change would still move the grandstands and the diff
  would be the whole frame again. Each builder instead gets
  `hash(circuit id, stream name)`, so the streams are independent —
  `createTrack` calls `beginStream('trees')`, `beginStream('grandstands')` and
  so on before each builder, and builders just call `rand()` and inherit the
  current stream (sub-builders and canvas texture makers share their caller's,
  which is right — they are one visual feature).
  **Result: two runs of `viewshot 6` are now byte-identical.** 0 changed
  pixels, maxDelta 0, on all five angles. From 56–81 % to zero.
  **The isolation claim is measured, not asserted.** Control: added one
  throwaway `rand()` at the top of `scatterTrees` — i.e. perturbed exactly one
  stream — and re-shot. **3.3–5.1 %** of the frame changed, bbox confined to
  the treeline band, and the amplified diff shows *only trees and their
  shadows*: road, kerbs, armco, groundcover, mountains and the car are all
  pure black (identical). That is what the whole change is for.
  Two new `physics-test` gates. **Rebuilding a circuit reproduces it vertex for
  vertex** — builds `gp` and `sprint` twice each *interleaved* (so a pass can't
  come from the builder caching a result) through the production
  dispose+rebuild path, fingerprinting every mesh's world matrix, material
  colour and full position attribute at 0.1 mm. `gp` 223 meshes / 185 399
  verts, `sprint` 263 / 164 422. And **the fingerprint distinguishes two
  circuits**, which guards the first: a degenerate hash would pass the equality
  check for the wrong reason.
  **Control run:** with `rand()` reverted to `return Math.random()` — keeping
  every new name, hook and code path — the first gate **fails**
  (`gp f66205bf/7008920d`, and the mesh *count* moves 235→211), while the
  second correctly still passes. The numbers are load-bearing, not the plumbing.
  Two small product hooks: `track` now exposes its `group` (it always owned it;
  `dispose()` closes over the same node), and `main.js` exposes
  `__rebuildTrackById` / `__trackIds` alongside the existing dev hooks.
  Also fixed `scripts/audit-shots.mjs`, which had a hard-coded macOS Chrome
  path and ignored `CHROME_EXE`, so it could not run on this container at all.
  Verified: `physics-test` **43/43** incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, paired `viewshot` runs byte-identical on all five angles, and
  `audit-shots` on **downtown, alpine and dunes** — the city, alpine and desert
  themes all still build correctly (buildings/storefronts/streetlights, pines/
  rocks/huts, mesas/cacti/gravel), no voids, nothing floating.

- **2026-08-05** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-76ypbv`)
  — **The start lights were ten painted dots on a slab.** Top open *environment*
  item from the 2026-07-30 run, and the first non-driver-logic change in five
  runs (the rotation was overdue — 07-31, 08-03, 08-04 and 08-04b were all AI
  or HUD). The lamps were flat `CircleGeometry` discs sitting 12 mm proud of
  the housing face: nothing on the panel had any relief, so neither the sun nor
  GTAO had anything to shade, and an unlit lamp read as a dull maroon sticker
  rather than a dark lamp. The player stares at this rig for the whole 4.2 s
  countdown of every single race, which is what made it the pick.
  Fix, in `addStartGantry` (`src/track.js`), two parts:
  (1) a **cowl** around every lens — a short flared visor standing 0.10 m proud
  of the housing, which is what a gantry lamp carries in life and what gives
  the panel its relief. An unlit lens now sits in its own shade and reads
  black, which is what an unlit lamp looks like;
  (2) a **domed lens** (rim 0.20 m, 3 cm of sag, cut from a sphere of radius
  (r² + s²)/2s) instead of a flat circle, so an unlit lamp shades across its
  own face like glass.
  **The lit read at race distance is deliberately unchanged** — emissive
  ignores the surface normal, so a lit lamp is the same even red it always was.
  Confirmed on the `pole` shots: three-lit still reads as three-lit, and the
  two unlit columns are now *easier* to count because they went from dull
  maroon to genuinely dark.
  Cost, measured exactly rather than estimated (the gantry has no randomness,
  so this is a clean before/after): lamp geometry **10 meshes / 200 tris →
  6 meshes / 2020 tris**, i.e. **−4 draw calls** and +1820 triangles on scenes
  that run 191–429 k. The saving comes from merging: all ten cowls are one
  mesh, and a column's two lamps already shared a material so they merge in
  pairs. One material per column is untouched, so `startLights.set(n)` is still
  a single `emissiveIntensity` write per column.
  Two new `physics-test` gates. Every existing start-light gate is about light
  *state* — none of them can tell a lamp from a decal, which is how flat discs
  survived a full run's verification. The new ones measure the geometry, in the
  gantry group's frame where −z is the face oncoming cars see: **the start
  lamps are lenses in cowls, not discs on a panel** (5 lens meshes, lens sag
  **0.030 m**, lens recessed **0.066 m** behind the cowl mouth) and **the lamp
  cowls stay on the light panel** (worst edge clearance **0.080 m** — this one
  catches a future `COL_STEP` or radius change that would hang a cowl off the
  edge). Three meshes are `name`d for this (`startLightPanel`, `startLampLens`,
  `startLampCowls`); no new product API.
  **Both controls run.** Against the pre-change `src/track.js` the gate fails
  (`columns: 0`) — but that only proves the names are new, so a second control
  kept the new code path and names and flattened the geometry back to the old
  look (`SAG` 0.0004, `COWL_D` 0.001): the gate **still fails**, with the lens
  measuring `recessM` **−0.0034**, i.e. proud of the cowl, exactly the "disc on
  a panel" arrangement it is there to reject. The numbers are load-bearing, not
  the name lookup. The second gate correctly still passes in that control — it
  is an independent constraint.
  New tool: **`scripts/pngdiff.mjs`** — measures a before/after screenshot pair
  (changed-pixel %, bbox of what moved, an 8× amplified diff image, and
  `--box x0,y0,x1,y1` for mean RGB/luma of a region in *both* images). Built
  because this run needed to prove two things the eye cannot: see the two new
  Backlog findings below, both of which are measurements this tool produced.
  Verified: `physics-test` **41/41** incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, `startlights` before/after on all seven stages × both cameras on `gp`
  **and** on `downtown` (different lighting entirely — the city rig reads
  correctly too), and `viewshot` before/after on all five angles at 6 s plus a
  grid set at 0 s. On the rig shot the housing between the lamps measures
  luma 61.00 → 61.04, so nothing on the panel moved but the lamps.

- **2026-08-04b** (accepted → `main`, owner-requested during review of the
  above; same branch `claude/epic-franklin-93ylem`)
  — **The race clock flickered in the hundredths on the grid.** Owner's report:
  "flickering at .007 and then resetting to zero and going back and forth until
  the race starts". Not a rounding or formatting problem — the HUD was
  displaying, quite literally, **how long the current frame took**.
  The hold re-stamps every car's `lapStart` each frame so the race time starts
  at zero on the green rather than at mode load. That stamp called
  `performance.now()` at the **top** of the tick; `updateLapTiming` then called
  `performance.now()` **again** at the bottom of the same tick and displayed
  `now − lapStart`. The gap between the two readings is the frame's own
  physics and render work, so the clock showed 2–8 ms on a fast machine,
  jittering frame to frame as the cost varied. Measured here under SwiftShader
  (slower frames, bigger number): **14 distinct readings over 40 frames,
  0.011–0.085 s**. It never actually "reset" — every frame was a fresh stamp.
  Fix, in `src/main.js`: `tick(ctx, dt, now)` already receives the frame's
  timestamp, so **thread it through** instead of re-reading the clock —
  `updateLapTiming` and `updateLapTimingSilently` now take `now` as a
  parameter. Three `performance.now()` calls inside the frame become one.
  Lap times are differences against stamps taken elsewhere in the same frame,
  and mixing two readings folds the frame's execution time into the answer;
  that was true of the lap timer generally, not just the countdown — the
  countdown is simply where the stamp and the read are one frame apart and the
  error is the whole displayed value.
  New `physics-test` gate: **the race clock reads zero while the field is
  held** — 240 samples over the countdown, all exactly 0 ms, 1 distinct value.
  It captures the argument to `hud.setLapTime` rather than scraping the
  formatted text **on purpose**: `formatMs` floors to whole milliseconds, so a
  cheap frame rounds the bug away and a text-based check would score it fixed.
  Verified to **fail** against the previous `src/main.js` (240 samples, **49
  distinct** values, worst **12.2 ms**) even with the render stubbed.
  Verified: `physics-test` **39/39** incl. no console errors, smoke OK, build
  clean, and a grid screenshot showing a steady `00:00.000` through the hold.

- **2026-08-04** (accepted → `main`, owner asked for it plus the clock fix
  below; was branch `claude/epic-franklin-93ylem`)
  — **A car that backed out of the armco drove straight back into it, forever.**
  Top open item from the 2026-08-03 run, which described it as a cosmetic
  rejoin ("it tracks further into the runoff before it turns in"). Extending
  the `stuckprobe` window from 4 s to 8 s showed it is not an excursion, it is
  a **loop**: reverse at 1.75 s → released at 2.63 s out at 8.06 m from the
  centreline → drove forward, arced back out, and **hit the armco again at
  4.38 s** (speed 6.1 → 1.69 m/s on contact) → second recovery at 5.63 s → and
  round again. The 4 s trace the last run worked from ended one second before
  the second impact, which is why it read as a cosmetic problem.
  Root cause is in the pure-pursuit steering, not the recovery. Pure pursuit
  asks for κ = 2·**sin**(α)/Ld, and sin folds back past 90° — so a car pointing
  *away* from where it needs to go asks for **less** lock the more wrong it is.
  Released from the recovery 81° crossed up, the driver commanded **0.72** of
  lock instead of all of it: a 6.5 m turn radius where full lock gives 4.1 m,
  and that extra radius is exactly the 2.5 m of runoff between the release
  point and the barrier. The driver was not confused about which way to turn —
  it steered the right way the whole time and still drove into the wall.
  Fix, in `src/ai.js`: past 90° the target is behind the front axle and there
  is only one answer — **full lock**, in the direction the sign already picks.
  Below 90° the pure-pursuit maths is untouched.
  Measured **before → after**, same wedge, 8 s:
  - separate recoveries: **2 → 1** (the loop is gone),
  - furthest back out after release: 10.75 m → **10.03 m**; it wedged at
    10.42 m, so before it got back *past* its own wedge point and after it
    stays inside it (armco at 13 m),
  - end state: **9.32 m from the centreline at 19.1 km/h**, still out in the
    runoff → **0.81 m from the centreline at 94.3 km/h in 2nd gear**,
  - the nose comes all the way round: `aim` (nose · track direction) 0.11 →
    **1.00** by 5.0 s, where before it stalled at 0.78 and re-wedged.
  **Normal racing is untouched** — the >90° branch cannot fire while the
  lookahead point is up the road in front of the car. `physics-test` reports AI
  lap progress **91/90/89 %** and max centreline deviation **2.8 m**, figures
  identical to the previous run.
  Two new `physics-test` gates on a 4th `stuck` scenario (the same wedge,
  watched for 8 s instead of 4): **a recovered car does not drive back into the
  barrier** (exactly one recovery arms in the window — a car bouncing off the
  same barrier arms twice) and **a recovered car rejoins the racing line**
  (ends within 6 m of the centreline, above 40 km/h, not in R). Both were run
  against the pre-change `src/ai.js` and **fail** there, and pass after.
  A trap worth keeping. The first cut of the rejoin gate reused the probe's
  `latOf`, which measures against **one fixed frame** — that is what makes the
  runoff traces readable, but by 8 s the car has driven ~120 m past that frame
  and the projection stops meaning anything: it scored a successful rejoin
  (0.81 m from the line) as **4.15 m** off it and failed. The gate now measures
  distance to the **nearest** centreline frame, chosen because a nearest-frame
  flip (the 2026-08-03 finding) can only *inflate* that number, never shrink
  it, so a `< 6 m` assertion cannot be passed spuriously by one.
  `scripts/stuckprobe.mjs`: the wedged run is now **8 s, not 4** — backing out
  of the armco is only half a recovery — and the trace carries two new columns,
  **`str`** (the steering command) and **`aim`** (nose vs track direction).
  Those two are what make the sine fold-back visible; the old trace had
  neither, which is why the last run could see the symptom and not the cause.
  Verified: `physics-test` **38/38** incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, before/after `stuckprobe`, and before/after `viewshot` on all five
  angles. No visual change — driver logic only. Same caveat as the last run on
  reading those pairs: car pose, wheels, contact shadow, road, kerbs and racing
  line are identical frame for frame, but the **trees and billboards move
  between the two sets** because the scenery seed is still unpinned. That is
  not a regression and `src/ai.js` cannot place a tree.

- **2026-08-03** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-lkmsog`)
  — **Any AI standing still selected reverse**, whatever the reason. Top open
  item from the 2026-07-31 run: that run stopped the *grid hold* from winding
  the stuck-recovery up, but left the underlying rule in `src/ai.js` alone —
  "throttle-pinned and under 1.5 m/s for 1.2 s → reverse for 1.5 s". That rule
  cannot tell a car wedged in the armco from one bogged off the line, queueing
  behind an incident, or crawling out of a slow hairpin, and it commits to the
  full 1.5 s of reverse with no exit once the road clears.
  Measured with the new `scripts/stuckprobe.mjs` (see below), three standstills
  that look identical from outside the car, **before → after**:
  - *held on the racing line with clear road ahead* (a bogged getaway, a queue,
    a car being held): reverse at **1.208 s** → **no reverse at all** until the
    blind safety valve at 4.008 s.
  - *driven nose-first into the armco*: reverse at 1.7 s and it ran the **whole
    1.5 s**, ending 5.2 m across the circuit still in R and travelling backwards
    at 5 m/s (lat 9.8 → 4.57) → same 1.7 s trigger, but **cut short after
    0.82 s** with 0.68 s still on the clock, back in first gear and driving away.
  - *wedged with another car 5.2 m behind*: reverse at 1.7 s **into the parked
    car** (its speed drops 2.61 → 1.48 m/s on contact in the before-trace) →
    **never** reverses while that car is there.
  The new rule keeps the fast 1.2 s trigger but wants **evidence** of something
  to be stuck ON — the armco within 3 m, or the nose more than ~50° off the
  track direction — plus a measured lack of forward **progress** (under 1.2 m
  from an anchor) rather than just a low speedometer. Without evidence a
  **blind 4.0 s fallback** still fires, so a car wedged on something the driver
  cannot see recovers eventually instead of sitting at full throttle for the
  rest of the race. That fallback is load-bearing: tightening the trigger
  without it would trade an occasional wrong reverse for a permanently parked
  car, which is worse.
  Two behaviours on top of the trigger. The recovery is **cut short the moment
  the car is free** (backed 1.6 m and no longer near the wall) — a driver who
  has backed out of trouble goes forward again. And it **never reverses into a
  car within 6 m behind**, which the old rule did blindly; that also gates the
  arming, so it will not start a recovery it would immediately have to abort.
  Worth knowing: normal racing never comes near the wall test — `physics-test`
  measures max centreline deviation at **2.8 m** over 45 s of AI running, with
  the armco at 13 m, so `nearWall` (|lat| > 10 m) is genuinely an incident
  signal and lap times are untouched (AI lap progress 91/90/89 %, unchanged).
  Recovery state is now **exposed on the driver as `ai.recovery`** rather than
  living in closure variables, precisely so a gate can assert on what the
  driver *decided*. That is the 2026-07-31 harness finding ("nothing measures
  what the AI is commanded") answered: every existing gate measures positions,
  which is why a driver reversing for the wrong reason was invisible.
  New tool: **`scripts/stuckprobe.mjs`** — the three scenarios above with a
  frame-by-frame command trace (throttle / brake / gear / lateral offset /
  speed / `reverseT`). Two traps it cost to build. The recovery timers are
  **per-driver state**, so a probe running scenarios back-to-back must build a
  **fresh driver** (`window.__createAIDriver`) between them or scenario 2 starts
  mid-reverse from scenario 1. And a car placed *at* the armco spawns inside the
  barrier body; Cannon's penetration resolution fires it across the circuit at
  20 m/s. Place it ~3 m short and let it drive into the wall.
  Five new `physics-test` gates covering all three scenarios plus the blind
  fallback and the cut-short. Note the wedged gate asserts the **minimum**
  lateral offset reached, not the final one: once recovered, the AI turns round
  and drives back out toward the wall it was stuck against, so an end-state
  check scores a successful recovery as a failure (it did, first time round).
  Verified: `physics-test` **36/36** incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, before/after `stuckprobe` on all three scenarios, and before/after
  `viewshot` on all five angles. No visual change — this is driver logic only.
  **Read the `viewshot` pairs with care:** car pose, wheels, contact shadow,
  road, kerbs and racing line are identical frame for frame, but the *trees and
  billboards move between the two sets* because the scenery seed is still
  unpinned (same non-determinism the 2026-07-27 `facing-check` note describes).
  That is not a regression and `src/ai.js` cannot place a tree — but a future
  run comparing these shots should not read it as one.

- **2026-07-31** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-hkaxen`)
  — **Every AI car launched in REVERSE at the green**, and the whole field was
  released on one frame. Went looking for the top open item from the 2026-07-30
  run ("the grid is a standing start with no jump-start rule… the AI all react
  on the exact same frame") and found a hard bug sitting underneath it — a
  regression introduced by the start-lights change itself.
  Root cause is a collision between two features that never met before. The
  hold hands each car `GRID_HOLD` but still **polled `c.ai.update()` every
  frame** and threw the answer away. `ai.update`'s stuck-recovery
  (`src/ai.js`) arms whenever a car is throttle-pinned and stationary — which
  is *exactly* what being held on the grid looks like from inside the driver —
  so over the 4.2 s countdown it wound all the way up: `stuckT` > 1.2 →
  `reverseT = 1.5` → `ctrl.brake = 1`, twice over. `applyControls` reads a
  brake input at a standstill as a request for reverse gear
  (`car.js:327`, the same trap the 2026-07-30 entry warns about for
  `GRID_HOLD`), so at lights-out the entire AI field selected **R** and drove
  **4.3 m backwards** over the next two seconds before finding first gear.
  Measured before: all three AI at −0.42 m at green+0.4, −2.44 m at green+1.0,
  −4.39 m at green+2.0, while the player was 16.3 m up the road. The player won
  every standing start by default.
  Fix, in `main.js`: **a held AI is not asked for a command at all.** That is
  load-bearing, not an optimisation — a driver waiting on the lights is not
  driving, and polling a driver you intend to ignore is what wound the recovery
  up. Cheaper too.
  On top of that, the realism item itself: each driver now has their **own
  reaction to the green** (`aiReactionS`), so the field no longer launches on a
  single frame. Reaction is `lerp(0.42 s, 0.18 s)` across skill 0.70→0.95, plus
  a per-grid-slot offset so the getaway is not in tidy skill order — 0.245 /
  0.296 / 0.433 s on the default grid, a 0.183 s spread. **Authored, not
  random**, so a grid always plays out the same way and the gate can assert it.
  Players are released on the green itself: their reaction is whatever their
  hands do, and adding one on top would just read as input lag.
  Two implementation notes worth keeping. `ctx.state.startT` now **keeps
  running past the green** — it is the clock reactions are measured against,
  not just the light sequence's own timer. And the per-car hold is evaluated
  *after* the player input block, because `consumeReset` rewinds `startT` and
  the whole field has to go back on the hold in the same frame.
  Three new `physics-test` gates, all in one block that pumps the real `__tick`
  with the render stubbed: **nobody launches in reverse** (displacement along
  each car's own heading, plus a check that no car ever shows gear R — the
  older "lights out releases the field" gate measures *unsigned* distance from
  the grid slot, so it scored a 4.2 m reverse as a healthy getaway and passed
  right through this bug), **the whole field gets away from the grid**, and
  **the field does not launch on a single frame**. That last one measures the
  spread across the **AI only** — the player is released on the green, so
  including them would score an identically-programmed field as staggered.
  New tool: **`scripts/launchshot.mjs`** — the start from three cameras
  anchored to the START LINE (not to a car: the subject is the field's stagger,
  so the frame has to hold still while the cars move through it) at four
  moments, with per-car reaction / gear / heading-relative travel / speed
  printed alongside. Every other shooter frames a car and hand-drives it with
  `ctx.mode = null`, so **none of them exercise the start gate at all** — which
  is why a reversing grid survived a full run's verification.
  **Harness trap found building it:** a shooter cannot leave `ctx.mode` set the
  way `physics-test` does. physics-test gets away with it because its whole run
  is one synchronous `evaluate` that rAF cannot interleave with; a shooter has
  to return to node between shots, and the page's own rAF loop kept stepping
  the race while SwiftShader rendered and Playwright saved the PNG — the shots
  came out 2 s late each. Leave `ctx.mode = null` and pump `__tick` by hand
  (it does not consult `ctx.mode`). Camera note: `frame.left` is **positive
  into the pit lane** at the start line, where the pit wall and its sponsor
  boards block the grid outright, and past about −20 the grandstand deck does
  the same from the other side — hence the low on-surface camera behind the
  pack.
  Verified: `physics-test` **31/31** incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged at 24880/24228/21778), build
  clean, before/after `launchshot` on all three angles × four moments (the
  reversing grid is unmistakable in `before-green+1.0-low` and
  `before-green+2.0-air`), and before/after `viewshot` on all five angles.
  Note the `viewshot` pairs are **not** pixel-identical and should not be: the
  AI's wound-up recovery state differed at the moment that shooter takes over,
  so the cars are at a slightly different point of the lap. No visual change.

- **2026-07-30** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-wnn63z`)
  — **The race began before the player had seen the grid, and the gantry had no
  start lights.** Top open Backlog item from the 2026-07-29 run ("nothing gates
  the world step behind a countdown"). `tick()` started stepping the world the
  instant a mode loaded, so the AI simply drove away — and the settled spawn
  pose the 2026-07-28 and 2026-07-29 runs built was never actually on screen
  long enough to look at.
  Built as real **environment geometry**, not a HUD number: `addStartGantry`
  (`src/track.js`) now hangs a five-column F1 light rig off the truss, and
  `createTrack` returns it as **`track.startLights { set(n), litCount() }`**.
  Two lamps per column share ONE material, so a stage change is a single
  `emissiveIntensity` write per column — no per-frame material churn.
  Geometry notes worth keeping: the rig hangs at **z −0.42**, on the front
  chord, because the checkered banner is a plane at z 0 and a rig on the centre
  line would pass straight through it; and it sits at y 5.5–6.9, under the
  banner's 7.05–8.15 band. Both droppers are on the same z for the same reason.
  `main.js` runs the sequence in `tick()` *before* the driving loop so
  `started` is settled for the frame: 0.5 s dark → five columns at 0.6 s
  intervals → 0.7 s all-red → lights out, whole field released on the same
  frame (**4.2 s**, `START_SEQUENCE_S`, exposed as `window.__startSequenceS`).
  **Trap worth remembering:** the held command is `handbrake: true` and
  deliberately **not** `brake: 1`. `applyControls` reads a brake input at a
  standstill as a request for reverse (`drive.mode = 'R'`), so braking to hold
  the grid would put the entire field in reverse gear. The handbrake locks the
  rear axle without touching the direction logic — and it lights the brake
  lights, which is what a car actually held on the grid looks like.
  Lap and race clocks are re-stamped every held frame, so timing starts on the
  green rather than at mode load; lap *detection* is left running (a held car
  cannot reach the line, and gating it would only add a way for the timing to
  get stuck — and it would have broken the existing time-trial gate, which
  pumps 3 s and would then never see a lap).
  **Second trap, found by the new shooter:** the camera looks down +Z at the
  rig's −Z face, which mirrors local x — laying the columns out in +x order lit
  them right-to-left from the grid. Column 0 is now the driver's left.
  Three new `physics-test` gates: the field does not move while the lights are
  on, all five columns are lit before the green, and lights-out releases it.
  They drive the REAL `__tick` pump (not a hand-rolled step loop) with
  `ctx.composer.render` stubbed for the duration — the gate is about physics and
  light state, and ~340 SwiftShader composer passes took **minutes**. If a
  future gate needs to pump the game loop, stub the render the same way.
  New tool: **`scripts/startlights.mjs`** — the rig at all seven stages
  (dark → 1..5 → green) from the pole-sitter's view and as a telephoto
  close-up, on any circuit. Every other shooter frames the CAR, so none of them
  can judge the gantry.
  Verified: `physics-test` 28/28 incl. no console errors, smoke OK (no NaN,
  outward winding, car triangle budget unchanged at 24228/21778), build clean,
  before/after `viewshot` on all five angles at both 0 s (grid) and 6 s
  (driving), `startlights` on `gp` and on `downtown`.

- **2026-07-29** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-kydyn7`)
  — **The whole field fell 36 cm onto the grid at the start of every race.**
  Top open Backlog item from the 2026-07-28 run, measured rather than eyeballed.
  Both spawn paths in `main.js` — `gridSpawn` and `rescueCar` — placed the
  chassis at `frames[i].pos.y + 1.0`. A settled chassis stands
  **0.6766** above the road (`STATIC_CHASSIS_HEIGHT`, derived from the spring in
  `src/stance.js`), so +1.0 is 32 cm high with the suspension hanging at full
  droop. New probe **`scripts/spawn-settle.mjs`** stepped the world by hand with
  no driver input at all and caught the transient: chassis 1.000 → worst 0.637
  (**−36.3 cm**, overshooting equilibrium), back up to 0.687, still ringing
  ±1 cm at 0.9 s. Nothing gates the world step behind a countdown, so the field
  visibly dropped and bounced on its springs for the first third of a second of
  every race, and a rescued car did the same mid-lap.
  Fix: one `chassisSpawnY(roadY)` helper used by both paths, returning
  `roadY + STATIC_CHASSIS_HEIGHT`. Deliberately **no clearance margin** — the
  suspension raycast measures its compression fresh every step, so placing the
  car at the derived static height means step 1 already computes exactly the
  compression that balances the weight. Measured after: worst movement **0.0 cm**
  on all four cars, tyre contact patch dead on 0.000, in equilibrium from the
  first step. A margin would only have reintroduced a smaller drop.
  New gate in `physics-test.mjs` — "the field is placed on the grid, not dropped
  onto it" — resets the field through the real `gridSpawn`, steps 0.75 s undriven
  and requires < 1 cm of movement with 4/4 wheels in contact.
  **Harness trap worth remembering** (it made that gate fail while the car was
  provably sitting still): `car.update()` — the visual sync — calls cannon's
  `updateWheelTransform`, whose *first line* is `wheel.isInContact = false`.
  Only the suspension raycast on the next `world.step` sets it true again. Read
  `isInContact` **before** any `update()` or every wheel reads as airborne no
  matter what the car is doing. The older "car settles on its wheels" check is
  correct only by luck of ordering.
  `viewshot.mjs` now re-seats the field through `gridSpawn` when asked for `0`
  seconds of driving — the page has already had a second of rAF by then, so a
  grid shot was previously of wherever the cars had drifted to, not of the pose a
  race starts in. `main.js` exposes `window.__gridSpawn` for this.
  Verified: `physics-test` 24/24 incl. no console errors, smoke OK (no NaN,
  outward winding, 21778 tris/car unchanged), build clean, `spawn-settle`
  before/after, and before/after `viewshot` grid shots on all five angles (the
  floating cars and their detached shadows are plainly visible in `before-grid-
  low` and `before-grid-trackside`) plus a 6 s driving set for regressions.

- **2026-07-28** (accepted → `main`, owner replied "go"; was branch
  `claude/epic-franklin-beii9b`)
  — **The cars spent every race 5.7 cm too low on their own wheels.** Top open
  Backlog item ("`BODY_DROP` is measured in the wrong pose"), confirmed with a
  runtime probe rather than by eye. `carModels/index.js` drops the painted shell
  a constant −0.37 below the chassis, and the shell is authored in an
  axle-centred frame (wheel centre y 0, ground −0.36) — so −0.37 has to be the
  hub's height in chassis space. It is not. −0.37 is the hub at **full droop**
  (anchor −0.05 minus the whole 0.32 spring), the pose a car holds only while it
  is falling onto the grid. Settled, the spring is 53 mm compressed and the hub
  sits at **−0.3166**. Measured on all four cars: the body-frame ground plane
  ended up at world y **−0.057** with the tyre contact patch at **0.000**, i.e.
  the rockers, splitter and undertray ran 5.7 cm *below the asphalt* for the
  whole race, and the arch liners (crest radius 0.41, authored 5 cm clear of a
  0.36 tyre) came down to 0.353 — **under** the tyre radius, which is why the
  front tyre visibly cut through the fender in `wheelshot`.
  Fix: new **`src/stance.js`**, one module owning the ride-height geometry that
  the physics vehicle (`car.js`) and the visual body placement
  (`carModels/index.js`) must agree on, with `HUB_LOCAL_Y` **derived** from the
  spring instead of eyeballed. Worth knowing for any future spring change:
  cannon-es scales its suspension force by the chassis mass
  (`force = stiffness · compression · mass`), so the static compression is
  **mass-independent** — g / (4 · stiffness), 9.82/184 = 53.4 mm here. `car.js`
  now takes `WHEEL_RADIUS`, `SUSPENSION_REST`, `SUSPENSION_STIFFNESS` and the
  anchor height from the same module, so the two halves cannot drift apart
  again. Deliberately anchored to the **static** height, not the driving one:
  the residual 4 mm at speed is real aero squat (`clA` 2.1) and the body
  *should* sink into it.
  New gate in `physics-test.mjs` — "painted shell sits at the settled ride
  height, not the droop pose" — measures the settled hub from
  `chassisConnectionPointLocal.y − suspensionLength` and compares it with where
  the body group was actually dropped (±1 cm). That is the check that would
  have caught this in 2026-07-02 when the ride height last moved.
  New tool: **`scripts/rideheight.mjs`** — prints, per car, hub offset, body
  drop, tyre contact plane, the authored ground plane and the lowest painted
  geometry, in both the grid and the settled pose. Use it after ANY change to
  the suspension or the body frame.
  Verified: `physics-test` 24/24 incl. no console errors, smoke OK (no NaN,
  outward winding, triangle budget unchanged), build clean, before/after
  `viewshot` (all five angles), `wheelshot` (both sides) and `lineshot`
  (six low angles × both aid colours) on the GT, plus low passes over the
  open-wheel and muscle cars.

- **2026-07-27** (accepted → `main`, owner replied "go"; was branch
  `claude/stoic-thompson-1zx3tr`) — **The cars had no contact shadow at all**,
  and that was the real cause of the top open Backlog item ("racing-line aid
  bleeds under the cars"). Chased it with a runtime probe rather than by eye:
  `buildContactShadow` parents the multiply blob to the *sprung body* group at
  local y −0.355, i.e. 5 mm over the body frame's authored ground plane. But
  the body frame is pinned to the chassis, and the chassis moves: measured
  world y of the blob is **+0.222 on the grid** (suspension hanging at full
  rest length, `chassisY` 0.947) and **−0.056 while driving** (`chassisY`
  0.669). So it floats 22 cm in the air before the start and is 5.6 cm *under*
  the asphalt for the whole race, where the depth test hides it outright. Every
  car has been sitting on the track with nothing grounding it since the ride
  height last moved.
  Fix, in three parts:
  (1) the blob is now **ground furniture** — still a child of `visual.root` so
  `main.js`'s existing add/remove carries it, but `car.js`'s `update()`
  re-seats it every frame: undo the chassis rotation (keep the *heading* only,
  so it stops pitching and rolling with the body), and drop it to the road
  plane inferred from the four wheel hubs (`mean(hub.y) − WHEEL_RADIUS`) plus a
  3 cm lift that clears the asphalt and its cambered crown. Verified at 0.030
  world y against a measured ground of 0.000 on all four cars.
  (2) `renderOrder −1 → 4`. The aid "glowing at the tyre contact patches" was
  an ordering bug: road decals (`roadwork`, 2) and the perfect-line aid
  (`racingLine`, 3) both draw with `depthWrite` off, so a multiply at −1 went
  FIRST and the unlit green ribbon painted straight back over it at full
  brightness. Drawn last, the shadow darkens the markings under the car too, so
  the aid now dims as it passes beneath the bodywork and brightens as it comes
  out — which is the whole of the Backlog item, with no change to
  `racingLine.js` and no change to the aid's colours.
  (3) the blob is sized and centred off the finished body bbox instead of one
  hard-coded 2.3 × 4.8 rectangle (measured 2.51 GT / 2.56 muscle / 1.98
  open-wheel), and `hideFromOverridePasses` keeps it out of GTAO's prepass.
  Ruled out on evidence, worth remembering: the reported "z-bleed beneath the
  rear bumper" is **not** a depth bug. An isolation run with the aid's
  `polygonOffset -4/-4` disabled at runtime was pixel-identical, so the offset
  is not pulling the ribbon through the bodywork — the green under the valance
  is the real ribbon seen through the real gap, and it read as bleed only
  because an unlit `MeshBasicMaterial` in an unshadowed gap is the brightest
  thing in frame. It stops reading that way once the shadow exists, so the
  offset is left alone.
  New tool: **`scripts/lineshot.mjs`** — low, tight shots at the car's
  footprint (rear / rear-ground / rear-3/4 / side / front / over), each taken
  twice with the aid forced fully green and fully red; the other shooters are
  all too far out to judge the road-to-car interface. Also fixed
  `scripts/perf.mjs`, which had a hard-coded mac Chrome path and so could not
  run in the routine's container at all; it now uses the same `CHROME_EXE`
  discovery as the other shooters.
  Verified: `physics-test` 23/23 incl. no console errors, smoke OK (no NaN,
  outward winding), build clean, `track-geometry` all OK, `facing-check` clean
  on all six, `perf` on `gp` 698 → 680 draw calls (no cost — the mesh already
  existed, it was just invisible), before/after `lineshot` on all six angles ×
  both colour states and all five `viewshot` angles.

- **2026-07-26** (accepted → `main`, owner replied "merge to main"; was
  branch `claude/scenery-and-car-detail`; owner-directed interactive
  session, multi-agent) — **Environment + car detail overhaul.** Owner asked for "the mountains, cars, track,
  barriers, trees, etc." to be significantly better detailed while keeping the
  game reasonably efficient. `src/track.js` went from a 3.5 k-line monolith to
  a ~2.3 k-line assembler over new modules in **`src/scenery/`**:
  - **`terrain.js` (new)** — the circuit no longer sits on a flat 4 km plane.
    A displaced sheet that is **dead flat inside the corridor** (`flatR` =
    armco + 46 m, ramping to full relief by +130 m) and rolls outside it, on a
    tensor-product grid with non-uniform axis spacing (fine over the track
    bbox, geometrically growing to the fog wall — no clipmap T-junction
    cracks). Exports `height(x, z)` / `slope(x, z)`; **every scenery placer
    must seat on it** or it floats. Split into a near shell that receives
    shadows and a far shell that does not — the sun's 180 m shadow box is
    ~1500 m deep along an 11° ray, so its footprint printed a hard grey band
    across the whole map on the coarse far cells.
  - **`mountains.js`** — ridgelines, not a cone scatter. Three concentric ring
    skirts, each ONE mesh, crest line from an authored massif table softly
    unioned and cut by authored cols, swept by a hand-authored down-slope
    profile. Only the inward face exists. 63 meshes → **1 draw call**, and
    50–75 % fewer triangles.
  - **`trees.js`** — 3-tier distance LOD: real branched geometry within 90 m,
    tilted multi-card canopies to 250 m, crossed cards beyond. Conifers are a
    bare spar with drooping tiers and a leader spire.
  - **`barriers.js`** — real corrugated **W-beam** Armco (the old rail was a
    flat 2-vertex strip with a faked normal — that is why it read as white
    tape), profiled posts, reflectors, tyre walls with cover straps, modular
    concrete blocks for the street circuit.
  - **`roadwork.js`** — the road has **camber** for the first time (see the
    vertical-budget note at the top of that file — the whole crown has to fit
    in 3 cm between the terrain and the tyre contact patch). Plus authored
    paving-lane joints, cold joints and resurfacing patches cut into the mesh
    as real sections, and proper ribbed racing kerbs (~11 cm, cast ribs, not a
    sine on a 5 cm lip).
  - **`groundcover.js` (new)** — the layer that did not exist: tufts, shrubs,
    flower drifts, hedgerows, post-and-wire fences, telegraph routes, farm
    tracks between the road edge and the treeline.
  - **`stands.js`** — grandstands as raked decks under a visible roof truss,
    and a pit complex with garage bays, awning, pit wall and marked lane.
  Cost: scene triangles 65–229 k → 190–427 k, but **draw calls DOWN** (gp
  1011 → 654, parco 1179 → 806, sprint 1065 → 759). Track rebuild 1.2 s →
  ~1.8 s (menu-time only).
  Bugs found and fixed while integrating, all worth remembering:
  (1) the new edge-line/verge strips were wound face-DOWN, so every white line
  was backface-culled and simply did not draw — same class as the 2026-07-24
  gravel-trap normals and the 2026-07-25 seam ribbons, so this run added
  **`scripts/facing-check.mjs`**, which measures the down-facing share of every
  single-sided mesh's flat area on all six circuits; it immediately found three
  of parco's four gravel traps still inverted, now fixed by `ensureFaceUp()`
  in track.js, which flips the index order if it measures the strip facing
  down instead of hand-authoring a per-side rule;
  (2) sponsor boards were yawed to the direction of travel, so an 8 m hoarding
  ran ACROSS the track and aimed its logo down the road at nobody;
  (3) the start gantry banner faced forward, i.e. every driver read
  "XIRP DNARG RECAR" through the back of the cloth;
  (4) desert buttes cast shadows: 60–150 m of rock under an 11° sun throws a
  300–760 m shadow, which the car-following shadow box clipped into a grey
  slab — they are backdrop, so `castShadow = false`.
  New tools: `scripts/perf.mjs` (per-track draw calls / triangles / programs)
  and `scripts/facing-check.mjs`. Verified: build clean, `physics-test` 23/23
  incl. no console errors, `track-geometry` all OK, facing-check clean on all
  six, audit + viewshots on all six circuits.

  **Cars, same session.** `loftBuilder.js`, `parts.js` and `texgen.js` were
  rebuilt and all three archetypes re-authored against them:
  - **The panoramic glass roof is gone** (top Backlog item). `halfProfile` is
    now a surfaced profile — key stations can declare a rocker **sill**, an
    arch **flare** and a character **crease**, each of which is also a TANGENT
    BREAK (the profile starts a new spline run there AND `buildLoftHull`
    duplicates the vertex column, so `computeVertexNormals` cannot smooth over
    the crease — with only the first half you get the shape and none of the
    read). `buildGreenhouseShell` takes a **`panes`** array with a `topFrac`,
    so the cars now have a windshield, a side window per flank and a backlight
    with a PAINTED crown between the roof rails, plus `buildWindowSeals`.
    Author seam paths against `profileFractions(keys)`, never against literal
    fractions — the landmark indices move when a car declares surface features.
  - **The drooping nose is gone** (the rest of that Backlog item): the forward
    stations end in a real fascia with a defined leading edge.
  - New parts: `buildInterior` (the cabin was empty glass over nothing),
    `buildDoorFurniture`, `buildBodyVents`, `buildWipers`, `buildTowEye`,
    `buildAerial`; every existing builder upgraded in place (recessed light
    clusters, a duct-mouth grille with depth, wheel wells with an arch lip).
  - `makePaint`: `clearcoatRoughness` 0.085 → **0.135** and `envMapIntensity`
    1.12 → **0.82**. The old values were tuned when the hood and roof were
    curved; against the re-authored FLAT hood/roof/deck planes a near-mirror
    clear coat aimed at the sky clipped to a solid white slab under ACES.
  - `buildMirrors` housing moved to `makeTrim`: a 16 cm convex box aimed
    up-and-outboard is the worst possible shape for a clear coat under this
    sky, and it clipped to a white sticker on the A-pillar. Both cars also had
    the pod ON the beltline crease (`hip` now runs y 0.44-0.50), poking into
    the glass line — a door mirror mounts on the door skin just BELOW the belt.
  - Cost: ~18 k → ~24-25 k triangles per car.
  Verified: smoke OK (no NaN, outward winding), physics-test 23/23, build
  clean, inspect + viewshots on all angles.

  Two harness notes for the next run: `scripts/smoke-car.mjs`'s `findHull` now
  requires an INDEXED geometry (mergeByMaterial's baked meshes are bigger than
  the hull but non-indexed, and the winding check crashed on them); and
  `physics-test.mjs` will die with "Execution context was destroyed" if the
  machine is loaded — that is the renderer being OOM-killed, not a product
  regression. Re-run it on a quiet machine before believing it.

- **2026-07-25** (accepted → `main`, owner replied "go"; was branch
  `claude/stoic-thompson-aw10sy`) —
  Panel structure on the GT and muscle cars: the *cutlines and pillar breaks*
  half of the top Backlog item ("GT body still soft in profile"). New
  `buildPanelSeams` in `src/carModels/loftBuilder.js` builds thin ribbons that
  ride the hull skin along authored `(z, profile-fraction)` paths — sampled off
  the SAME N-point polyline the hull mesh is built from, so they sit on the
  skin instead of sinking under the chords on convex sections, and offset a
  real distance along the surface normal (the standoff trick from the
  2026-07-22 canopy fix) rather than leaning on a depth bias. Each car authors
  two sets: near-black shut lines (`makeShutline`, new) around hood, doors and
  boot lid, and a body-coloured window surround (A-pillar → roof-side rail →
  C-pillar) standing proud of the glass canopy — previously the greenhouse was
  one unbroken tinted band from cowl to tail with nothing to read the cabin by.
  Three bugs found and fixed while building it, all worth remembering:
  (1) interpolating the signed side-fraction across the centre line dives
  through f=0 — down one flank to the FLOOR and back up the other — so paths
  now interpolate in a continuous ring coordinate c∈[0,2] that walks over the
  crown; (2) the ribbon quads were wound inward, so every seam was
  backface-culled and the only thing visible was the far-side seam showing
  THROUGH the glass (looked like a wide stripe on the roof — if a decal ever
  seems to render "on the wrong side", check winding before anything else);
  (3) at a corner the ribbon's width direction swings ~90° in one step and the
  band flares into a flag — fixed with a miter widen plus `roundCorners`, which
  chamfers path corners over 9 cm (also gives the door loop a realistic
  radius). New tool: `scripts/bodyshot.mjs` — tight orbit close-ups of one
  chosen car (side/flank/quarter/front34/rear34/cabin/hood/top); the routine's
  other shooters are all too far out to judge panel work. Verified:
  physics-test 23/23 incl. no console errors, smoke OK (no NaN, outward
  winding, +1.2k tris/car), build clean, before/after bodyshots on both cars +
  all five viewshot angles at race distance.
- **2026-07-24** (accepted → `main`, owner replied "go"; was branch
  `claude/f1-inspired-layouts`) —
  Owner-directed: every track's layout re-authored. Five circuits now model
  real F1 venues (owner: "inspired by actual F1 tracks"): `gp` → Interlagos
  (Senna S, Curva do Sol, back straight, infield horseshoe, climb to the
  line), `downtown` → Marina Bay (T1 flick complex, 90° blocks stepping to a
  waterfront run, Sling chicane), `alpine` → Spa (Eau Rouge/Raidillon,
  Kemmel, Les Combes, Pouhon, La Source), `dunes` → Bahrain (heavy T1 stop,
  esses, low-road complex, west climb), `parco` → Monza (Rettifilo, Curva
  Grande, Roggia, Lesmos, Ascari, Parabolica). `sprint` is now a LITERAL
  perfect oval (owner-requested exception to the no-generated-shapes rule):
  points lie on an exact stadium — two 260 m straights + two R115 semis at
  15° steps; do NOT hand-wobble it. Design lesson recorded: Catmull kinks
  come from uneven control-point spacing (keep neighbours comparable) and
  descents must not cross other legs at grade — `track-geometry.mjs` catches
  both (minGap FAIL / tiny minR). Verified: geometry all OK, physics-test
  23/23 on the new default layout, build clean, SVG plots + full
  audit-shots pass on all six.
- **2026-07-24** (accepted → `main`, owner replied "go") —
  Owner-directed interactive session: full detail/realism pass over all six
  circuits after a screenshot audit of each (new tool:
  `scripts/audit-shots.mjs` — per-track overview/oblique/on-course shots).
  Obstruction-class fixes: buttes and boulders on `dunes` were placed with no
  clearance against the circuit (one butte stood at the guardrail) — all
  scenery now uses `distToTrack`/`rectClearOfTrack` whole-circuit tests
  (buttes, rocks, buildings, grandstands, marshals, fields, huts); the pit
  complex was hard-coded for the GP circuit's dimensions and its pit wall sat
  INSIDE Sunset Speedway's wider run-off (now slides outward with `D.armco`);
  gravel-trap winding flipped normals down on one side (charcoal slabs).
  City overhaul (`downtown`): buildings rebuilt as axis-aligned merged blocks
  (podium + tower, 3 facade styles, real 3 m floor scale — the old UV mapping
  gave 0.5 m doll-house windows), storefront podiums, sidewalks + kerbs,
  instanced streetlights, zebra crossings, hazed skyline ring (sea sector
  open), and a marina: water plane, quay + railing, palm promenade, boats.
  De-mountaining: GP far ranges pushed out/lowered; sprint got warm golden
  hills + farmland (crop fields, barns, silos, hay bales); parco got a real
  forest (1300 trees banded near the circuit); dunes got scrub + saguaros and
  strata-banded buttes; alpine peaks narrower/craggier + timber chalets.
  Marshal posts at heavy corners on race circuits. Grass/sand/city ground
  noise now wrapped in `makeTileable` (kills the overhead plaid); mow bands
  softened; pit apron concrete lightened (read as a black slab); catch fence
  is arc-based (parco now gets one). Verified: track-geometry all OK,
  physics-test 23/23 incl. no console errors, build clean, before/after
  audit shots on all six tracks.

- **2026-07-22** (accepted → `main` 2026-07-24, owner replied "go"; was branch
  `claude/dazzling-albattani-ldg9cy`) — Killed the "pinched mesh fold in the
  roof just above the windshield" (a sub-item of the top Backlog entry, *GT
  body still soft in profile*). Root cause was NOT the loft geometry: hiding
  the greenhouse glass made the serrated welt vanish, proving it was the
  tinted glass canopy z-fighting THROUGH the painted roof. `buildGreenhouseShell`
  (`src/carModels/loftBuilder.js`) placed the glass *inset* 0.012 **below** the
  paint, then `makeGlass` (`src/carModels/carMaterials.js`) forced it forward
  with a strong `polygonOffset -4/-4`; on the near-flat roof crown that depth
  bias punched the inset canopy back through the paint in a zippered line. Fix:
  stand the glazing a real 0.012 **proud** of the paint along the surface
  normal (outboard in x, up over the crown) so it genuinely draws in front as a
  canopy, and drop the bias to a gentle `-1/-1` (just seals the beltline seam).
  Both directions now push the same way, so it is strictly more robust against
  the old "paint streaks bleed through the canopy" failure too. Bonus: the side
  greenhouse now reads as a distinct dark glazed volume instead of a faint tint.
  Applies to BOTH the GT and muscle cars (shared code) — verified both. The
  drooping nose and missing cutlines/pillar breaks are still open under that
  Backlog item. Verified: physics-test 23/23 (incl. no console errors), smoke OK
  (outward winding, no NaN), build clean; before/after multi-angle + glass-on/off
  isolation shots show the welt gone and a clean canopy on both cars.
- **2026-07-19** (accepted → `main`, owner replied "go ahead and push") —
  Interactive session, not a routine run: full track-catalogue overhaul.
  Every circuit is now hand-authored F1-style data (the stadium()/wavyLoop()
  generators are deleted — do not reintroduce them): the oval became a
  flowing national circuit, the street circuit a Baku-style layout, the
  sine-flower alpine loop a real pass with two switchback hairpins, the
  desert blob a Sakhir-style speedway, plus a NEW sixth track (`parco`,
  Monza-style parkland). Horizons diversified: new low `hills` preset in
  `addDistantMountains` (track.js); peaks only where thematic. New
  `scripts/track-geometry.mjs` validates layouts (corner radii, barrier
  gaps, start straightness) — run it after any tracks.js edit.
- **2026-07-16** (accepted → `main` 2026-07-19: adopted into the
  `claude/track-variety-audit` preview at the owner's direction and merged
  with it) — Tyres no longer read hollow in
  side/oblique views (top Backlog item). Root cause in `buildTemplateRaw`
  (`src/carModels/wheels.js`): the dark rim well (`barrel`) was only radius
  0.208 and 0.10 wide, so it covered just the middle 0.10 of the 0.28-wide
  tyre and stopped 0.035 short of the bead (0.243) — leaving an unbacked
  annular gap. From the `trackside`/`low` angles the upper wheel opening showed
  a thin bright rim hoop with daylight/body paint behind it instead of a
  shadowed well. Fix: widened the barrel to 0.230 × 0.18 (fills nearly
  bead-to-bead, radius tucked just inside the bead and behind the dish) and
  enlarged the mid-well back plug 0.209→0.230 to seal the annulus between the
  rotor edge and the bore. The plug's thin disc sits inside the rotor's axial
  span (±0.016) at small radii, so it never z-fights the brake face nor hides
  the caliper/rotor detail that stays proud of it. Physics stance untouched
  (`RADIUS`/`WIDTH` unchanged). Verified: smoke OK (no NaN, outward winding,
  6086→ unchanged tri budget), physics-test 23/23 (incl. "no console errors"),
  build clean, viewshots + new `scripts/wheelshot.mjs` before/after showed the
  hollow ring gone and interior solidly dark on BOTH sides with brakes still
  visible; no see-through at the front-3/4 oblique.
- **2026-07-15** (accepted → `main`, owner replied "go") —
  Wheel-arch liners no longer read as black crescents pasted on the fenders
  (top Backlog item). Root cause in `buildArchLiners` (`src/carModels/parts.js`):
  the dark half-tube's OUTER edge (x = `x` + `width`/2 = 0.86+0.18 = 1.04 for the
  GT, 0.88+0.18 = 1.06 for the muscle) landed exactly on the body skin, which
  flares to hw ~1.04–1.09 at the arches — so the near-black tube was drawn flush
  on the outer painted surface, reading as a horseshoe pasted onto the fender in
  the `trackside`/`front34`/`low` shots. Fix: narrowed `width` 0.36→0.30 so the
  outer rim sits ~1.01–1.03 — tucked a few cm INSIDE the fender lip, so the liner
  recedes into shadow as a proper wheel well; and trimmed `r` 0.42→0.41 to thin
  the crescent over the tyre while keeping 0.05 clearance over the 0.36 tyre for
  suspension travel (wheels bob relative to the body; `maxSuspensionTravel` 0.3,
  so the tread must not poke through the liner crest). Verified: physics-test
  23/23, smoke OK (no NaN, outward winding), build clean, viewshots zero console
  errors; crescents gone across all 5 angles with no see-through through the
  openings.
- **2026-07-02** (accepted → `main`, owner-directed interactive session) — Big
  model-realism overhaul across cars, wheels and environment (multi-agent).
  Cars (`src/carModels/*`): the bright-grey underbody tray/splitter/diffuser
  planks are now a chamfered near-black undertray tucked inside the rockers;
  badges/plate/grille/lights re-seated ON the fascia surfaces (they floated or
  were buried); mirrors rebuilt as angular pods (were blown-out spheres);
  loft profile gained a real shoulder crease, flat hood/roof/deck planes and
  arch blisters; paint bug fixed (base roughness 0.30 multiplied the roughness
  map into a near-mirror — now 0.85). Wheels (`wheels.js`): dished faces,
  profiled tires, rotor/caliper depth. Environment (`track.js`): black monolith
  was the catch-fence strip stitching one backwards quad across the lap seam
  (now contiguous runs + analytic normals); grey sky slabs were cloud sprites
  drawn un-billboarded by GTAO's override-material prepass (clouds are now
  static quads + `hideFromOverridePasses()` helper); treeline reworked into
  clustered copses with lumpy multi-lobe canopies + instanced pines; mountains
  got leaning summits, dithered snow lines, gullies; armco/fence/boards
  darkened to weathered steel. Verified: physics-test 23/23, smoke OK, build
  clean, viewshots at 6s/9s with zero console errors.
- **2026-07-01** (preview, pending review) — Fake contact shadow fixed: every
  car was sitting on a bright light-grey **rectangular tray** at ground level
  (glaring from low/side/front angles — the `trackside`, `low`, `front34`
  viewshots). Root cause in `buildContactShadow` (`src/carModels/parts.js`): the
  blob used a straight-alpha black canvas texture on a white `MeshBasicMaterial`
  with normal blending; the premultiplied-canvas-alpha path on this GL backend
  dropped the darkening, leaving the plane's opaque white base as a solid slab.
  Rebuilt it as a **MULTIPLY-blended** plane over an *opaque* grey→white radial
  texture (falloff encoded in RGB, not alpha): the rim is pure white (a multiply
  no-op, so the plane edges vanish into the road) and the core is dark grey (so
  it multiplies the asphalt down into a soft shadow). Verified: white tray gone
  and a subtle grounded shadow present across all 5 angles + a shadow-on/off
  isolation shot; `physics-test.mjs` 23/23, smoke OK, build clean.
- **2026-06-30** (accepted → `b67eeb3`) — Sky slabs fixed: the cloud
  billboards were `THREE.Sprite`s (already camera-facing) but the cloud texture
  never feathered to the quad edges, so densely-packed puffs filled most of the
  rectangle and a backlit cloud read as a hard grey slab over the mountains
  (`front34` viewshot). In `makeCloudTexture` (`src/track.js`): (1) lightened the
  shadow-base puffs (grey ~165 → pale ~208, lower alpha) so backlit clouds stay
  luminous, (2) added an elliptical smoothstep alpha feather over the whole
  texture so the quad edge can never show, and in `addClouds` (3) dropped sprite
  opacity, raised altitude (280→420 base) and slightly shrank/pushed clouds out
  so big ones don't clip the top of frame as a band. Verified across 3 random
  cloud layouts + all 5 angles; `physics-test.mjs` 23/23, smoke OK, build clean.
- **2026-06-29** (`1579f92`) — Car paint: tamed the clear-coat sky reflection
  (`envMapIntensity` 1.55→1.12, `clearcoatRoughness` 0.04→0.085 in
  `src/carModels/carMaterials.js`) so up-facing panels keep their colour instead
  of blowing out to a white cap. Pit garages: the 12 bays were flat near-black
  void planes; rebuilt as ribbed roller-shutter doors in proud frames
  (`src/track.js`, new `makeRollerDoorTexture`), fixing a coplanar z-fight with
  the building face.
- Earlier visual work up to `ee5fa2a` (themed circuits, GTAO, paint/glass,
  mountains, asphalt/foliage) was accepted before this routine started logging.

## Backlog (open realism items — pick the highest impact)

Open items below are the un-fixed findings from the 2026-07-02 overhaul's
critique panel (its fix round was cut short by session limits — these are
confirmed against the `after-*` shots, highest impact first):

- ~~**Arch liners read as black crescents pasted on the fenders**~~ (car,
  high) — DONE 2026-07-15, accepted → `main` (see Changelog): narrowed the liner
  width so its outer edge tucks inside the fender lip (was flush with the body
  skin) + a small radius trim.
- ~~**Tires read hollow in side views**~~ (wheels, high) — DONE 2026-07-16,
  accepted → `main` 2026-07-19 (see Changelog): widened the dark rim well to back the
  full tyre bore bead-to-bead + enlarged the mid-well back plug so nothing
  shows through the opening from either side. (No sign of far-side spokes
  poking past the tyre face in the after shots.)
- ~~**GT body still soft in profile**~~ (car, high) — DONE. Cutlines and
  pillar breaks 2026-07-25 via `buildPanelSeams`; the roof "fold" 2026-07-22
  (it was the glass canopy z-fighting through the paint); the **drooping nose**
  and the soft flank 2026-07-26, by giving `halfProfile` authored sill / flare
  / crease features that are also tangent breaks. See the Changelog.
- ~~**Open-wheel car flanks still read as white planks**~~ (car, medium) —
  DONE 2026-07-26: lofted sidepods with a real undercut, multi-element wings,
  bargeboards, and exposed suspension between the tub and the wheels.
- ~~**The GT/muscle roof is entirely glass**~~ (car) — DONE 2026-07-26:
  `buildGreenhouseShell` takes a `panes` array with `topFrac`, so the glazing
  stops at the roof rail and the crown between the rails stays painted.
- ~~**Racing-line aid bleeds under the cars**~~ (env/aid, medium) — DONE
  2026-07-27, accepted to `main` (see Changelog). Root cause was not the aid: the
  car's multiply contact shadow was parented to the sprung body and spent the
  whole race buried under the asphalt, so nothing was darkening the road (or
  the aid) beneath the car. Shadow re-seated on the ground and moved to
  `renderOrder` 4; the aid itself is untouched. The "z-bleed" half was
  disproved — see the Changelog note on `polygonOffset`.
- ~~**Trackside billboards**~~ (env, medium) — DONE 2026-07-26: the boards were
  yawed to the direction of travel, so an 8 m hoarding ran ACROSS the track and
  aimed its logo down the road at nobody. Now faces the racing surface.
- ~~**Misc polish**~~ (low) — touched 2026-09-02 (pending review): mow banding
  cut from 5 % to 1.8 %; `far`/`hills` ranges taller with less haze and
  stronger fall-line shading. Original note: grass mow banding is still
  visible as diagonal stripes from high cameras; the `far`/`hills` mountain
  presets are deliberately modest (de-mountaining, 2026-07-24) but read a
  little too soft.
- **Track rebuild is ~1.8 s** (perf, low — new 2026-07-26): was ~1.2 s before
  the scenery overhaul. Menu-time only, no effect on frame rate (draw calls
  went DOWN), but a slow phone will feel it on a circuit switch. `perf.mjs`
  measures the frame side; nothing measures build time yet.
- **Cars cost 27-33 k triangles each** (perf, low — new 2026-07-26), up from
  ~18 k, and up to 5 are on screen. Fine on the current budget; revisit with an
  LOD if the car count ever rises.
- ~~**Distant trees look like cardboard**~~ / ~~**Mountains CGI-smooth**~~ /
  ~~**Wheels toy-like**~~ / ~~**Sky slabs**~~ / ~~**White tray under every
  car**~~ — all addressed by the 2026-07-02 overhaul (see Changelog).

New findings from the 2026-07-27 run (not acted on — one change per run):

- ~~**`BODY_DROP` is measured in the wrong pose**~~ (car, medium) — DONE
  2026-07-28, accepted → `main` (see Changelog): the shell now hangs at the
  derived settled hub height from `src/stance.js`, gated by a new
  `physics-test` check and measurable with `scripts/rideheight.mjs`.
- ~~**The contact shadow does not react to airtime**~~ (car, low) — DONE
  2026-08-12 (see Changelog), pending review. It was worse than the note: the
  blob did not merely stay hard, it **climbed with the car** (world y 1.176
  with the car 1.2 m up), because the wheels it was seated from lose contact
  5 cm past the settled ride height and then hang at full droop. Now seated
  from the wheels that are actually down, remembered while airborne, and faded
  and spread with the gap through a shader uniform (MULTIPLY blending ignores
  `opacity`).
  Original note:
  it is seated
  from `mean(hub.y) − WHEEL_RADIUS`, which follows the wheels off a kerb, so a
  car launching over a sausage keeps a hard shadow directly beneath it. Fade
  and spread it with the chassis-to-ground gap.
- **`facing-check.mjs` is not deterministic** (harness, medium): mesh counts
  swing ±30 per circuit between runs on an unchanged tree, and one run flagged
  a 3648-triangle `#24272c` mesh on `downtown` as 100 % face-down that three
  other runs did not see. It cannot be trusted as a gate until the scenery seed
  is pinned — chase that intermittent `downtown` mesh once it is reproducible.
- **The 2026-07-26 golden-hour cloudscape commit (`486cfa9`) is on `main` but
  is not in this Changelog** — it landed straight on the default branch, so a
  memory-less run has no record of `src/scenery/clouds.js` or why the sky is
  authored per circuit. Worth a retrospective entry from the commit message.

New findings from the 2026-07-28 run (not acted on — one change per run):

- ~~**Every car is dropped 21.7 cm onto the grid**~~ (car/env, medium) — DONE
  2026-07-29, accepted to `main` (see Changelog): both spawn paths now place the
  chassis at `STATIC_CHASSIS_HEIGHT`, gated by a new `physics-test` check and
  measurable with `scripts/spawn-settle.mjs`. The tyre figure in the note below
  was measured 1.5 s into the fall; from the spawn frame itself it is 27 cm of
  air and 36.3 cm of drop.
  Original note:
  `gridSpawn` in `main.js` places the chassis at `frames[0].pos.y + 1.0`, but a
  settled chassis stands only **0.677** above the road
  (`stance.js` now exports this as `STATIC_CHASSIS_HEIGHT`). Measured with
  `rideheight.mjs`: on the spawn frame the tyres are 0.217 above the asphalt and
  the suspension is at full droop, so the field visibly falls onto the circuit
  at the start of every race and bounces on its springs. Nothing gates the world
  step behind a countdown, so it takes about a third of a second — enough to
  see. Spawn at `STATIC_CHASSIS_HEIGHT` plus a couple of centimetres of margin.
- **The lowest painted geometry is authored ~3 mm below the body-frame ground
  plane** (car, low): with the ride height fixed, the GT's undertray sits at
  world y −0.007 against a tyre contact patch at 0.000, and the road has a
  cambered crown (~3 cm at the centreline, `roadwork.js`), so the undertray
  still runs a little inside the asphalt between the wheels. It is hidden by an
  opaque road and far too separated to z-fight, but the underbody is authored
  as if the ground were flat. Worth trimming the tray by a centimetre if the
  car is ever seen from below (kerb launches, replays).
- **`stance.js` duplicates gravity** (harness, low): the static compression is
  derived from a local `GRAVITY = 9.82` that must match `physics.js`, which
  builds the `CANNON.World` inline. Neither imports the other. Hoist the number
  if `physics.js` ever grows a constants export.

New findings from the 2026-07-29 run (not acted on — one change per run):

- **`track.js` still carries a dead `+1.0` spawn** (harness, low): `createTrack`
  returns a `spawn` field built the old way (`frames[0].pos + tan·−6 + y 1.0`).
  Nothing reads it — `main.js` uses its own `gridSpawn` — but it is the same
  magic number this run just removed from the two live paths, so it is a trap
  for whoever wires it up next. Delete it, or point it at
  `STATIC_CHASSIS_HEIGHT`; `track.js` does not import `stance.js` today.
- ~~**Nothing gates the world step behind a countdown**~~ (game, medium) — DONE
  2026-07-30, accepted → `main` (see Changelog): a real five-column start-light
  rig on the gantry plus a 4.2 s hold.
- **`isInContact` is cleared by the visual sync** (harness, medium): see the
  Changelog note. Any probe or gate that reads wheel contact must sample it
  before calling `car.update()`. `w.raycastResult.body` survives `update()` and
  is the safer thing to test if the ordering cannot be controlled.

New findings from the 2026-07-30 run (not acted on — one change per run):

- ~~**The AI all react on the exact same frame**~~ (game) — DONE 2026-07-31
  (see Changelog): per-driver reaction to the green, plus the reverse-launch bug
  that was hiding under this item. The note below about `ai.update()` running
  during the hold turned out to be the *cause* of that bug, not a convenience.
  **Still open, the other half of this item — no jump-start rule** (game, low):
  a player already on full throttle when the lights go out gets a 0.000 s
  launch, which no human achieves and which the AI (0.245–0.433 s) never can.
  A "JUMP START" banner or a penalty for loading the throttle before the green
  would close it. Note this needs more than a check: the field is *physically*
  held by `GRID_HOLD`, so nobody can currently jump the start at all — the
  player would have to be released and then penalised.
- ~~**The start lights have no bezel or lens depth**~~ (env, low — new
  2026-07-30) — DONE 2026-08-05 (see Changelog): a flared cowl per lamp with
  the lens domed and set 0.066 m back inside it, gated by two new
  `physics-test` checks that measure the geometry rather than the light state.
  The note's "cheap: 10 short cylinders" was right, and merging them made the
  panel four draw calls *cheaper* than the flat discs it replaced.
  Original note:
  the lamps are flat `CircleGeometry` discs sitting 12 mm proud of the housing
  face. They read correctly at race distance and in the telephoto shot, but
  they are painted dots, not lamps — a shallow recessed cowl per lamp would
  catch a shadow and give them some form. Cheap: 10 short cylinders.
- **`viewshot.mjs`'s driving shots start further back than they used to**
  (harness, low — new 2026-07-30): the shooter clicks a mode, lets rAF run
  1.5 s, then hand-drives N seconds. The cars are now held for the first part
  of that rAF window, so a `6` shot frames an earlier part of the lap than the
  same command did last week. Nothing is broken and before/after pairs taken in
  the same run are still comparable, but do NOT compare a fresh `after` shot
  against a `before` PNG captured before this change and read the different
  corner as a regression.
- **`physics-test.mjs` is slow enough to matter** (harness, medium — new
  2026-07-30): the full suite takes ~8-10 minutes under SwiftShader on the
  routine's container, and node block-buffers its stdout, so a run looks
  completely dead until it finishes. Nothing to fix in the product; just do not
  assume a silent run has hung. The expensive parts are the two `__tick` pumps
  that render — see the render-stub note in the Changelog.

New findings from the 2026-07-31 run (not acted on — one change per run):

- ~~**The AI's stuck-recovery is armed by any legitimate standstill**~~ (game,
  medium) — DONE 2026-08-03, accepted → `main` (see Changelog): the fast trigger
  now wants evidence (armco within 3 m or a nose >50° off the road) plus a
  measured lack of forward progress, a blind 4 s fallback keeps a genuinely
  wedged car recoverable, the recovery is cut short once the car is free, and
  it never reverses into a car within 6 m behind.
- ~~**Nothing measures what the AI is commanded during a hold**~~ (harness,
  low) — DONE 2026-08-03, accepted → `main`: `scripts/stuckprobe.mjs` traces the
  command stream frame by frame, `ai.recovery` exposes the driver's decision
  state, and five `physics-test` gates assert on commands rather than
  positions. Only the *standstill* half is covered — a command-level trace
  **through a start** (the original wording) is still worth adding, and
  `scripts/launchshot.mjs` is the natural place for it.
- **`ai.update()`'s cost is paid for every held car anyway** (perf, negligible
  — new 2026-07-31): now skipped during the hold, which is a small free saving
  on the 4.2 s countdown. Noted only so nobody "restores" the poll for symmetry.
- **The start-line cameras are hemmed in on both sides** (harness, low — new
  2026-07-31): see the Changelog camera note. If a future run wants a real
  trackside shot of the grid, it needs a gap in the pit wall or a camera above
  the grandstand — there is no clean eye-level lateral view of the start line.

New findings from the 2026-08-03 run (not acted on — one change per run):

- ~~**A recovered car rejoins by driving back out at the wall**~~ (game,
  medium) — DONE 2026-08-04, accepted → `main` (see Changelog). It was worse than
  this note: with an 8 s window the car hits the armco *again* at 4.38 s and
  loops. The cause was not the lookahead distance but pure pursuit's `sin(α)`
  folding back past 90°, which had a crossed-up driver asking for two thirds
  of a turn. Note for the record that this item's own diagnosis ("it does not
  re-arm") was an artefact of the 4 s trace — it re-arms at 5.63 s.
  Original note:
  once the stuck-recovery releases, the car is pointing
  outward and pure-pursuit takes a moment to swing it back, so it tracks
  *further into the runoff* before it turns in. In the `stuckprobe` after-trace
  it backed clear to 8.06 m from the centreline and was at 9.85 m a second
  later, heading back toward the barrier it had just escaped.
- **A car boxed in from behind never recovers at all** (game, low — new
  2026-08-03): `carBehind` gates *both* triggers, including the blind 4 s
  fallback, so a car wedged in the armco with a stationary car inside 6 m
  behind sits at full throttle indefinitely — `physics-test` scenario 3 shows
  exactly that for its whole 3 s. In a real race the car behind moves and the
  situation clears itself, but a permanent double-wedge has no exit. A "wait
  for a gap, then go" timer would close it without re-opening the reverse-into-
  traffic hole.
- **`nearestFrameIndex` flips to a distant part of the circuit off-track**
  (game/harness, low — new 2026-08-03): the new evidence test measures lateral
  offset and heading against the *nearest centreline frame*, and where a
  circuit doubles back on itself the nearest frame can belong to another
  straight — the lateral trace jumps by ~20 m in one step. Seen repeatedly
  while building `stuckprobe`, and it is why that probe measures against a
  fixed frame instead. It only bites well outside the barriers, where the
  containment failsafe already acts, but `nearWall` / `misaligned` are not
  trustworthy out there. Tracking the last known frame index and searching
  locally around it would fix this everywhere it is used.
- **`physics-test.mjs` runtime has grown again** (harness, medium — new
  2026-08-03): the 2026-07-30 note said ~8-10 min; the stuck-recovery block
  adds three more scenarios of stepped physics on top. Still the two rendering
  `__tick` pumps that dominate. Do not run a shooter at the same time as the
  suite on this container — two SwiftShader Chromiums contend badly enough that
  `viewshot` timed out at its 30 s navigation budget during this run.

(When an item is rejected, note "tried X — rejected: Y" here so it isn't retried.)

New findings from the 2026-08-04 run (not acted on — one change per run):

- **The rejoin still costs ~2 m of outward drift** (game, low — new
  2026-08-04): the car is released at 8.05 m and swings out to 10.03 m before
  the nose comes round. Some of that is unavoidable — you cannot turn without
  a radius — but the driver is on **0.69 throttle while still 60° crossed up**
  and reaches 7.3 m/s before it is pointing down the road, which widens the
  arc. A "get it pointed before you use the power" throttle trim would tighten
  it further. **Trap if you try it:** the stuck trigger tests
  `pinned = speed < STUCK_SPEED && ctrl.throttle > 0.5`, and the only reason a
  wedged car still arms today is that the existing steer-load easing bottoms
  out at 0.69. Any deeper trim has to be applied *after* the throttle figure
  `pinned` reads, or a car nose-first in the armco stops arming a recovery at
  all — which is a far worse bug than the one being fixed.
- **Full lock past 90° is not what a driver does in a high-speed spin** (game,
  low — new 2026-08-04): the new branch is right for a low-speed recovery, but
  a car spinning at 200 km/h has its target behind the front axle too, and it
  will now ask for full lock where a driver would be counter-steering. Nothing
  in the suite covers a spin at speed — the barrier-containment gate launches
  the car at the wall but never asks what the driver does on the way. Worth a
  scenario before anyone leans on this branch harder.
- **`physics-test.mjs` is now 38 gates and ~10-12 min** (harness, medium —
  running total): the rejoin scenario adds 8 s of stepped physics, which is
  cheap next to the two rendering `__tick` pumps that still dominate. The
  2026-08-03 warning stands — do not run a shooter at the same time as the
  suite on this container, and note that `viewshot.mjs`'s third argument is a
  file **prefix**, not a directory: it will not create the parent, and fails
  with a bare exit code 2 if it does not exist.
- **Two `performance.now()` readings per frame was a general pattern, not one
  bug** (harness/game, low — new 2026-08-04): the clock fix threaded the
  frame's timestamp into the lap timer, but `tick` still re-reads the wall
  clock in `window.__tick` (fine — once per tick) and mode setup takes its own
  reading (also fine). Worth a glance if any other subsystem grows a
  "difference between two stamps" measurement: take the frame's `now`, never a
  fresh one, or the answer silently includes however long the frame took.

New findings from the 2026-08-05 run (not acted on — one change per run):

- ~~**PIN THE SCENERY SEED**~~ (harness, **high**) — DONE 2026-08-06, accepted
  → `main` 2026-08-11 (see Changelog). It was three causes, not one: the scatter, GTAO's
  denoise noise texture, and the wall-clock-phased film grain. Paired
  `viewshot` runs are now byte-identical, and perturbing one builder's stream
  moves only that builder's pixels (3.3–5.1 %, trees only). The note below was
  right that it was the highest-leverage item and roughly right about the fix
  ("a one-line seeded PRNG threaded through `src/scenery/*`") — but a single
  global stream would NOT have delivered it; see the Changelog on why the
  streams are named per builder.
  Original note:
  **PIN THE SCENERY SEED** (harness, **high** — measured 2026-08-05). This has
  been carried as a soft caveat since 2026-07-27 ("the trees move between the
  two sets, read the pairs with care"). It is much worse than a caveat.
  Measured with the new `pngdiff.mjs`: two `startlights` runs of **byte-identical
  code** differ on **44.7 %** of the rig frame and **42.6 %** of the pole frame.
  The genuine before/after pair for this run's change differs on 45.3 % and
  43.4 % — i.e. **the noise floor is the same size as the signal**, and a
  whole-frame comparison of any two shooter runs currently carries no
  information at all. Every "verified: before/after viewshots on all five
  angles" line in this Changelog is an eyeball comparison against a background
  that re-randomised underneath it. Until the seed is pinned, judge a visual
  change only inside a `--box` on the thing that changed (the housing between
  the lamps measured luma 61.00 → 61.04 here, which is what let this run claim
  nothing else on the panel moved). Pinning it is probably a one-line seeded
  PRNG threaded through `src/scenery/*`, and it would make every future run's
  verification mean something. This is the highest-leverage open item in the
  file.
- ~~**A car's shadow on the asphalt measures 21 % and is still invisible**~~
  (env/car, medium) — DONE 2026-12-23: the sun stands at 23° and is three
  times as strong as the sky's fill, the road is a mid grey, and one simple
  caster per car covers the whole outline. The shadow reads in every dry view.
  Original note (new 2026-08-05): Chased because the `high` and `front34`
  viewshots look like the cars are not casting at all while every armco post
  and tree beside them throws a 6 m golden-hour shadow across the grass. They
  *are* casting: an isolation run with the fake contact blob hidden and the
  cars' `castShadow` toggled changes **2.57 %** of the frame, and the shadowed
  asphalt measures luma **29.8 → 23.6**, a 21 % darkening in the right place
  and the right shape (the amplified diff shows a clean car-shaped shadow
  stretching off to the side). It simply does not read, because asphalt is dark
  enough that removing a sun which strikes it at 11° costs almost nothing a
  viewer can see, while the same shadow on bright grass is unmistakable. So the
  net effect is that every car in the game carries a soft blob directly beneath
  it — a noon shadow — under a golden-hour sun. **Do not chase this by eye
  under SwiftShader** (the harness note at the top of this file is explicit
  that tone is not representative here); it needs either a real-GPU check or a
  deliberate decision about the sun/ambient balance on the road material. Worth
  knowing before touching it: `road.receiveShadow` is set and works, the sun's
  90 m shadow box follows the player, and all five car meshes that should cast,
  do. Nothing is broken — the question is only whether the balance is right.
- ~~**`castShadow` is off on most of the car**~~ (car, low) — DONE
  2026-12-23: `carModels/shadowCaster.js` closes the finished bodywork and
  glass into one shape of two or three thousand triangles and adds four solid
  wheels; nothing else on the car casts. Original note (new 2026-08-05): of a
  GT's 20 meshes only 5 cast (11810 of 15072 triangles). The hull and one
  merged decoration batch cast; glass, lights, trim, the wing and the wheels do
  not. That is a defensible budget choice, but it means the shadow silhouette
  is missing the rear wing entirely — the most distinctive part of the
  car's outline. Cheap to reconsider if the shadow finding above ever gets
  acted on; pointless before then, since nothing reads on the road anyway.

New findings from the 2026-08-06 run (not acted on — one change per run):

- ~~**Only `viewshot.mjs` pins the film grain**~~ (harness, medium — new
  2026-08-06; **moot 2026-09-04**: the cinematic grain pass was removed with
  the graphics update, so no shooter carries a wall-clock phase any more; the
  `uTime` lines in the shooters' freeze blocks are now no-ops and can go
  whenever a shooter is next touched). Still open from the same note: lift
  `findChrome()` into a shared helper — it is copy-pasted into nine shooters
  with three different bodies (that is how `audit-shots.mjs` ended up
  macOS-only, fixed 2026-08-06).
- **`facing-check.mjs` should be re-tested as a gate** (harness, medium —
  updated 2026-08-06): the 2026-07-27 note parked it because "mesh counts swing
  ±30 per circuit between runs on an unchanged tree" and blamed the unpinned
  seed. That is now fixed — `physics-test` measures `gp` at exactly 223 meshes
  across rebuilds — so the swing should be gone and the intermittent
  100 %-face-down `downtown` mesh should either reproduce every run or not at
  all. Worth 20 minutes to find out; it would give the suite a real
  winding/normals gate.
- **The scenery is now reproducible but still unauthored** (env, low — new
  2026-08-06): pinning the seed means each circuit's scatter is *a* fixed
  arrangement, not a *good* one — `gp`'s tree stand happens to sit further from
  the main straight than it did before, which is neither better nor worse. Now
  that a change to one builder provably moves only that builder's pixels, it is
  finally cheap to iterate on a scatter and see the result. Composing the
  treeline against the horizon on `gp` is a reasonable first target.
- **`strSeed` and `rng.js` are two seed systems** (harness, low — new
  2026-08-06): `track.js` keeps its own `strSeed(def.id)` for the terrain
  displacement, which predates `rng.js` and does not go through it. Harmless —
  both are deterministic per circuit — but there is no reason for two. Fold
  `strSeed` into `rng.js` next time either is touched.

New findings from the 2026-08-12 run (not acted on — one change per run):

- ~~**Nothing on any circuit can launch a car**~~ (game/env, medium) — DONE
  2026-08-17 (see Changelog), pending review: the kerbs, and only the kerbs,
  now have collision geometry, built from the same runs the mesh is. A car run
  wide over one at 90 km/h gets down to **two** wheels on the ground. The
  note's other half — the camber and `terrain.js` — is still true and is
  carried forward as its own item below.
  Original note:
  measured while checking the airtime fade, over 6 s of four-car
  racing on `gp`, **every wheel of every car is in contact on every single
  frame** (`minContacts` 4, zero frames with a wheel up). The physics ground is
  one flat `CANNON.Box` — kerbs, the road's camber, the sausages and all of
  `terrain.js`'s relief are **visual only** — so the only airtime in the game
  comes from car-to-car contact or a barrier hit. That is why this run's probe
  has to hold the car at a height by hand rather than jump it off something.
  It also means anything that models suspension travel, kerb strikes or airtime
  has almost no opportunity to show itself. Giving the kerbs (and only the
  kerbs) collision geometry would be the smallest version of this: ~11 cm of
  ribbed lip is enough to unsettle a car that runs wide, and it would make
  riding the kerb a decision instead of a free line.
- ~~**The contact blob is still a noon shadow under an 11° golden-hour sun**~~
  (env/car, medium) — DONE 2026-12-23: `contactShadow.js` is only what the
  sky cannot reach, deepest under the floor and at each tyre and gone half a
  metre beyond the sills; the sun's shadow is the real one. Original note
  (new 2026-08-12): it now leaves the ground correctly, but
  while the car is *on* the ground the blob is centred directly beneath it,
  where the real sun would throw the shadow several metres to the side. This is
  the same balance question as the 2026-08-05 finding above (a car's real
  shadow measures a 21 % darkening on asphalt and still does not read), and the
  two should be decided together — the blob exists to stand in for a shadow
  that does not read. Now cheaper to experiment with than it was: the fade
  uniform and the ground seating are both in one place in `car.js`, and
  skewing/offsetting the blob along the sun direction is a couple of lines.
- **`raycastResult.hitPointWorld` is the ground, and nothing else used it**
  (harness, low — new 2026-08-12): every probe and gate in the suite infers the
  road from hub heights or from `frames[i].pos.y`. The suspension raycast has
  already measured it exactly, per wheel, and its result survives
  `updateWheelTransform` (unlike `isInContact`). Worth reaching for the next
  time something needs to know where the road is under a car.

New findings from the 2026-08-11 run (accept-and-merge only — no product change):

- **The routine skipped four consecutive days waiting on one review**
  (process, medium — new 2026-08-11): the 2026-08-06 preview sat un-merged
  until 2026-08-11, and the skip rule is deliberately silent, so the runs of
  08-07 through 08-10 each fetched, saw `OPEN: claude/epic-franklin-kx43xh`,
  and stopped without a word. That is the rule working as written — but the
  cost is four idle days that look identical to four healthy ones from the
  owner's side. Worth considering a **one-time** nudge (not a daily one) if a
  preview goes unreviewed for, say, three days: enough to distinguish "you have
  something waiting" from "nothing to report", without turning the skip into a
  daily nag. Do not make this a per-run notification.
- **Nothing in the harness verifies a merge** (harness, low — new 2026-08-11):
  this run re-ran the full suite on the branch tip before merging
  (physics-test 43/43, smoke, build, paired viewshot) because pushing to `main`
  is the one irreversible step, and none of that is scripted — it was assembled
  by hand from the notes at the top of this file. A `scripts/preflight.mjs`
  that runs build + smoke + physics-test + a paired-viewshot determinism check
  and prints one verdict would make the accept step a single command.
- **The paired-viewshot determinism check is now a two-line proof and should be
  used** (harness, low — new 2026-08-11): `viewshot 6 <prefix>` twice, then
  `md5sum` the pairs. Confirmed here independently of the run that built it —
  all five angles identical (`chase 9fbe73c8…`, `front34 970cff9f…`,
  `high 373cb9d3…`, `low 075d9e63…`, `trackside 7db2c822…`), `pngdiff` 0
  changed pixels on every one. Note the second argument to `viewshot.mjs` is a
  filename **prefix**, not a directory — `…/shots/a` writes `…/shots/a-chase.png`.

New findings from the 2026-08-17 run (accept-and-merge only — no product change):

- **The 2026-08-12 preview sat five days, and the run that built it never got
  to say so** (process, medium — new 2026-08-17): pushed 08-12, accepted 08-17.
  The runs of 08-13 through 08-16 each fetched, saw
  `OPEN: claude/epic-franklin-jlxl9v` and stopped silently — the same pattern
  the 2026-08-11 finding describes, second time in two reviews, so the
  **one-time nudge that finding proposed is no longer hypothetical and should
  be built**. Concretely: on a skip, if the open branch's tip commit is older
  than 3 days *and* no nudge has been sent for that branch, send exactly one
  notification naming the branch and the preview link, then record it (a line
  in this file under the Changelog entry is enough state — the branch name is
  the key, and it is already unique per preview). Still no daily nag: one
  notification per preview, ever.
- **`airshadow.mjs`'s first shot renders black** (harness, low — new
  2026-08-17): re-running the probe on the branch tip, `air-grounded.png` came
  out a uniform near-black frame while `air-hop` and `air-launched` — same run,
  same code — are both correct. It is the shooter warming up, not the product:
  the script calls `page.setViewportSize(1100×800)` and then renders
  immediately, so the first `composer.render()` goes through render targets
  that are still the old 640×480 size. The grounded case is independently
  proven fine by the physics-test gate (fade 0, scale 1, blob y 0.030, drawn)
  and by the paired viewshot against `main`, so nothing about the accept turns
  on it. Fix when next in that file: one `waitForTimeout` (or a throwaway
  render) after the resize, before the shot loop. Worth checking whether
  `bodyshot`/`lineshot`/`wheelshot` resize the same way — if they do, their
  first frame is suspect too, and that would explain any past "the first angle
  looked wrong" note.
- **`airshadow.mjs` silently does nothing if you pass the shot prefix first**
  (harness, low — new 2026-08-17): its signature is
  `airshadow.mjs [heights,csv] [shotPrefix]`, and `scripts/viewshot.mjs` takes
  `[seconds] [prefix]` — so the natural `airshadow.mjs <prefix>` parses the
  path as the heights CSV, `Number()`s it to NaN, filters it out, and prints a
  bare header with **no rows, no shots and exit 0**. It reads as a broken probe.
  Any script that filters its parsed arguments should fail loudly when the
  filter empties the list.

New findings from the 2026-08-17 kerb run (not acted on — one change per run):

- **Everything except the kerbs is still decoration** (env, medium — new
  2026-08-17): the kerbs are now the *only* relief the physics can feel. The
  road is still dead flat to a tyre while it is drawn with a 2.4 cm crown, and
  all of `terrain.js`'s rolling ground outside the circuit is still fiction — a
  car on the grass is on a billiard table. The 2026-08-12 note's headline ("the
  physics ground is one flat `CANNON.Box`") is only half-retired. The honest
  next step is a real ground surface: a per-frame road plane (the centreline
  frames already carry everything needed) or a cannon `Heightfield` for the
  terrain. Note the kerb slabs would then need to sit on the road's height
  rather than assuming y=0, which is one line in `buildKerbCollision`
  (`baseY`).
- **Nothing knows whether the AI ever uses a kerb** (game, medium — new
  2026-08-17): riding a kerb now has a cost, and the paired `viewshot` over 6 s
  came back 0 changed pixels, which means the *player's* line never touched
  one. Whether any AI does is unmeasured — it follows `racingLineOffset`, which
  may or may not reach the kerb at an apex. If it never does, this change only
  ever shows itself when a human runs wide, which is worth knowing before
  anyone builds on it. A `stuckprobe`-style trace of each car's lateral offset
  against `track.kerbActive` over a lap would settle it.
- **`sprint` has no kerbs at all** (env, low — new 2026-08-17): it is the one
  circuit with `theme.kerbs === false`, so it gained nothing here — 0 collision
  boxes, and no kerb drawn at any corner either. That is pre-existing and may
  well be deliberate, but it now also means `sprint` is the only circuit where
  running wide costs a driver nothing at all.
- **A dropped ray reads a parked car as ground** (harness, low — new
  2026-08-17): the new "racing surface stays flat" gate went red at **962 mm**
  on its first run — a car left on the circuit by an earlier scenario, measured
  at the roof. Any probe that drops a ray to find the road needs
  `body.collisionResponse = false` on the cars first; that is exactly how
  `RaycastVehicle` hides its own chassis from its own suspension ray. Same trap
  as the 2026-07-29 `isInContact` one: the suite's scenarios leave state behind.
- **The kerb is a step, not a rumble** (env/car, low — new 2026-08-17):
  deliberate — a 1 m rib pitch at 40 m/s is 40 Hz against a 120 Hz step, so
  simulating the ribs would alias into noise rather than model anything. But it
  does mean riding a kerb is felt as one smooth 10.5 cm platform where a driver
  feels the vibration first. The right home for that is probably not the
  collision at all: `main.js` already classifies the wheel as being on the
  `kerb` surface, so a rumble could be driven off that as a camera/audio
  effect, for free and at any frequency.

Re-verified on the branch tip before merging to `main` (nothing is scripted yet
— this is the `scripts/preflight.mjs` the 2026-08-11 finding asks for, still
assembled by hand): `physics-test` **45/45** incl. no console errors, smoke OK
(no NaN, outward winding, 24880/24228/21778), `npm run build` clean, two
`viewshot 6` runs **byte-identical** on all five angles (0 changed pixels,
maxDelta 0), `main` vs branch at 6 s `chase`/`front34`/`low` **0 changed
pixels** and `high`/`trackside` **5 pixels** (maxDelta 20 / 39) — reproducing
the branch's own figures exactly, in a fresh container, which is a second
independent confirmation of both the seed pin and that 0.27 mm explanation —
and `airshadow`'s sweep: blob world y **0.030 at every height from 0 to 2.5 m**,
contacts 4 → 0 between 0.05 and 0.15 m, fade 0 → 1, scale 1 → 1.6, drawn until
0.8 m.

New findings from the 2026-08-22 run (accept-and-merge only — no product change):

- **The preview link served *production*, not the branch under review, for four
  days** (process, HIGH — new 2026-08-22). This is why the kerbs preview sat
  unreviewed from 08-17 to 08-22, and it will happen again unless the workflow
  changes. `deploy-preview.yml` fires on a push to **any** `claude/**` branch
  and publishes every one of them to the **same** `preview/` directory. On
  2026-08-18 01:40 UTC a push to `claude/git-commit-author-config-opi6b7` — the
  owner's own git-identity commit, branched off `main`, with no product change
  in it — rebuilt `main` and overwrote the kerbs preview from 08-17 09:30.
  Measured on the `gh-pages` branch, which is literally what Pages serves:
  `preview/index.html` loaded `assets/index-Bgun-15k.js`, **the same entry
  chunk `index.html` at the repo root (production) loads**, while the kerbs
  build was `assets/index-CDSbzh1u.js`. Independently confirmed this run by
  building the branch tip: `npm run build` emits `index-CDSbzh1u.js`, so the
  chunk that was missing from the preview is provably this branch's.
  **The fix is one line and should be the next process item:** give the
  workflow `destination_dir: preview/${{ github.ref_name }}` (or a slug of it)
  so each preview branch owns its own URL, and have the run send *that* URL
  rather than the shared one. Until then, know the failure mode: **any push to
  any `claude/**` branch destroys the preview currently under review**, which
  also means a run that is skipping must not push anything at all — the skip
  run of 08-21 deliberately committed nothing for exactly this reason, and that
  is why its two findings had to wait for this entry to be written down.
  Worth noting the routine cannot repair this itself: re-running the older
  deploy needs `actions: write`, and the API returned
  **403 Resource not accessible by integration** to this session.
- **The one-time nudge was sent for `claude/epic-franklin-mrmtk5` on
  2026-08-21** (process — new 2026-08-22, closing the 2026-08-11 and 2026-08-17
  findings). This is the durable record those findings asked for, keyed by
  branch name: **no further nudge for that branch, ever.** The mechanism now
  has one run of evidence behind it and it worked — the nudge is what surfaced
  the clobbered preview above, four days into a stall that would otherwise have
  looked identical to a healthy day from the owner's side. But note the gap it
  exposed: **a skip run has nowhere to write this record.** It cannot push to a
  `claude/**` branch (that clobbers the preview, per the finding above) and it
  must not push to `main`, so the nudge state lived only in the notification
  until this accept run could commit it. If a second preview goes quiet before
  the next accept, the routine will have no way to tell whether it already
  nudged. Fixing the preview directory fixes this too, since a skip run could
  then commit a one-line record to its own branch harmlessly.
- **`pngdiff`'s "0 changed pixels" and "byte-identical" are NOT the same
  claim, and this file has been using them interchangeably** (harness, medium —
  new 2026-08-22). `pngdiff.mjs` counts a pixel as changed only when it differs
  by **more than 6 summed over RGB** (its own header says so, line 15). So a
  frame can read `changed: 0, pct: 0` and still have a different md5. Measured
  here: pre-airshadow `main` (`2d05525`) against current `main` reads
  **`chase` 0 changed pixels — but `maxDelta` 2**, and the two md5s differ
  (`9fbe73c8…` → `a0e0a598…`). Same for `front34`. The 2026-08-17 entry's
  "`chase`/`front34`/`low` **0 changed pixels**" reproduced exactly this run and
  was correct as written; what it was not is a byte-identity claim, and the
  2026-08-11 md5 method is the stricter of the two. **Read `maxDelta`, not just
  `changed`** — a maxDelta of 0 is the only real "nothing moved".
- **The seed pin holds across six weeks and three containers** (harness,
  positive — new 2026-08-22). All five md5s the 2026-08-11 entry wrote down
  reproduced **exactly** at `2d05525` in this container today —
  `chase 9fbe73c8… front34 970cff9f… high 373cb9d3… low 075d9e63…
  trackside 7db2c822…`. That is a third independent confirmation, and it means
  a recorded md5 in this file is a usable long-lived baseline, not just a
  within-run one. Worth re-shooting an old commit rather than assuming, though:
  it took one `viewshot` run to settle a question the md5s alone made look like
  a regression.
- **`viewshot` cannot see the kerb change at all, and that is the correct
  result** (harness — new 2026-08-22). `main` vs the branch tip at 6 s is **0
  changed pixels and maxDelta 0 on all five angles**, and the two sets of md5s
  are equal. Nothing is wrong: `physics-test` measures max centreline deviation
  at **2.8 m** over 45 s of AI running and the kerbs sit ~8 m out, so no car in
  a normal 6 s run gets within 5 m of a kerb. **A future run must not read this
  as "the change did nothing"** — the feature only appears when a car is put
  over the kerb line deliberately, which is what `kerbprobe.mjs` does. The
  general lesson for the rotation: a physics-only change has no `viewshot`
  evidence, so the routine's standing "verify with multi-angle screenshots"
  step needs a purpose-built shooter for those, exactly as `stuckprobe` and
  `airshadow` were built for theirs.
- **`sprint` reports `kerbBoxes 0` and that is correct, not a gap** (harness —
  new 2026-08-22). Checked because it looks alarming next to gp's 1504 and
  because all six themes carry `kerbs: true`. Measured drawn kerb vertices
  against collision shapes on every circuit: gp 22420/1504, **sprint 0/0**,
  downtown 25300/1680, alpine 22380/1496, dunes 22600/1504, parco 29280/1944.
  `sprint` draws **no kerbs at all** — `computeKerbActive(curvature, 0.00045, 8)`
  finds no corner tight enough — so drawn and collision agree there too. Every
  circuit that draws a kerb has collision for it.
  **The gap that is real: nothing in the suite checks that agreement anywhere
  but `gp`.** The "collision kerb is the kerb that is drawn" gate runs on one
  circuit (884 samples, idx 86). A cheap and worthwhile next gate is the
  drawn-verts-vs-`kerbShapes` pairing above across all six — it is one
  `traverse` and it would catch a theme or threshold change that silently
  leaves a circuit with kerbs you can see and drive through.

Re-verified on the branch tip before merging to `main` (still assembled by hand
— `scripts/preflight.mjs` remains unbuilt): `physics-test` **48/48** incl. no
console errors, `smoke-car` OK (no NaN, outward winding, 24880/24228/21778
unchanged), `npm run build` clean, two `viewshot 6` runs **byte-identical** on
all five angles, `main` vs branch **0 changed pixels / maxDelta 0** on all five,
and `kerbprobe` on **all six circuits**: agreement **−3.3 … +14.8 mm** with
**0 samples below the drawn mesh** anywhere (that is the fault that matters — a
hole a wheel drops through), 602–654 bodies, 42–57 % of the lap kerbed on the
five kerbed circuits. Running wide at 6°: 23–51 frames of 300 with a wheel off
the ground at 90/150/220 km/h, peak roll 3.0–3.5°, no launch and no roll-over.

Post-merge state check (2026-08-22, after pushing the merge to `main`):

- **The routine is now jammed: the skip rule will fire every run until
  `claude/git-commit-author-config-opi6b7` is merged or deleted** (process,
  HIGH — new 2026-08-22). With the kerbs preview merged, the open-branch check
  still prints one line:
  `OPEN: origin/claude/git-commit-author-config-opi6b7`. That branch is the
  **owner's own** git-identity commit from 08-18 (a SessionStart hook in
  `.claude/settings.json` plus `CLAUDE.md`), not a preview this routine built —
  but the skip rule is deliberately mechanical and cannot tell the difference,
  so **every future run will skip and build nothing**, silently, exactly the
  failure the 08-11 and 08-17 findings describe.
  Two ways out, and the first is better:
  (1) **Owner merges or deletes `claude/git-commit-author-config-opi6b7`.** It
      is a two-file config change that has been sitting since 08-18; merging it
      also settles the commit-identity question the branch was opened for.
  (2) Narrow the skip check so it only counts previews *this routine* created.
      The naming is not a reliable key on its own (the branch family has changed
      across runs — `stoic-thompson`, `epic-franklin`, …), so the sound version
      is to skip only on branches whose tip is authored by the routine, or to
      have each run record its own preview branch name in this file when it
      pushes one and match against that. Option (2) is worth doing anyway,
      because option (1) fixes today and not the next time the owner pushes a
      branch of their own.
  Note this interacts with the shared-`preview/` finding above: while that
  branch is open, it is *also* the branch whose build the preview link serves.

New findings from the 2026-08-29 sound run (not acted on — one change per run):

- **Nobody in the loop has heard it** (audio, HIGH — new 2026-08-29): every
  number in the 2026-08-29 Changelog entry is a measurement of a render, and
  the levels (engine 0.16 idle → 0.9 WOT, squeal 0.5, wind 0.7, master 0.7
  into a 4:1 compressor) are a first guess at a mix. The preview review IS
  the listening test. Things most likely to want a turn of the knob: the
  squeal is probably still the thing to tame (AI field ≥0.3 on 15–32 %
  of race frames, concentrated at the apexes); the shift bang (0.55) may be too
  much on a GT; the V10's brightness (1.3× cutoff) may be harsh. All are one
  constant each in `ENGINES` / `makeTyres` / `makeEngine`, and
  `AUDIO_WAV=<dir> node scripts/audioprobe.mjs` writes WAVs of the fixed-RPM
  renders to A/B a change without a browser.
- **The engine has no idle character** (audio, medium — new 2026-08-29): at
  1100 rpm the note is a steady 73 Hz stack at gain 0.16. A real race engine
  idles lumpy — a slow amplitude wobble at the half-order and a slight RPM
  hunt. `car.js` holds `idleRpm` exactly; a ±40 rpm authored wobble in the
  sound (not the physics) would do it, a few lines in `makeEngine.set`.
- **No crowd, no ambience, no start-light tone** (audio, low — new
  2026-08-29): the only sources are the cars. A faint wind bed on the grid, a
  grandstand murmur that swells past the pit straight (`track.js` knows where
  the stands are), and nothing for the lights (F1 has no tone; correct as is).
- **Hood camera hears the same mix as the chase camera** (audio, low — new
  2026-08-29): `camera.js`'s modes are not fed to the sound. Inside the car the
  wind and tyre roar should drop and the engine should gain a low body boom.
  `createChaseCamera().getMode()` is already there to read.
- **The listener is always the primary camera** (audio, low — new
  2026-08-29): in split-screen both players are direct and panned ±0.55 and
  there are no AI, so nothing is wrong today — but the moment an AI joins a
  two-player race its panner will be placed relative to P1's camera only.
- **Wheel-lock is not a sound the physics can make** (audio/harness, low —
  new 2026-08-29): a `RaycastVehicle` wheel has no rotation state, so a locked
  tyre and a tyre at its braking limit are the same `skidInfo`; the squeal
  under full braking is deliberately a whisper (0.07) because the two cannot
  be told apart. If wheel rotation ever becomes a state (it would fix the
  visual too — wheels roll while "sliding"), a lock-up screech is one line.
- **`physics-test` gained ~40 s** (harness, low — new 2026-08-29): the seven
  sound gates step ~40 s of physics and render five 3 s offline clips. Cheap
  next to the rest, but the standing "suite is slow" item grows.
- **The probe's fake car is a second definition of a car** (harness, low —
  new 2026-08-29): `audioprobe.mjs` and the render gate hand `createAudio` a
  stand-in `{ telemetry, body, vehicle, spec, archetype }`. It is what let
  `body.angularVelocity` be missing and crash the suite once. If the shape
  `audio.js` reads grows, that stand-in must grow with it — or the render
  should drive a real `createCar` on a throwaway world.
- **Time-trial ghost: open ends** (feature, low — new 2026-12-19): the ghost
  is not on the minimap; its front wheels never steer (only the chassis pose
  is stored); a lap that uses B (back to track) is kept like any other, as
  the lap timing already counts it; nothing clears a stored ghost but the
  browser's own site-data reset. The ghost adds one depth and one colour
  draw per car mesh (60-92 draws) while it is on screen.
- ~~**Mid-tier card trees fray at the edges**~~ (env, medium) — DONE
  2026-12-23: the middle tier is gone. A tree is a model near the camera and
  a picture of that model beyond, and both blend their edges into what is
  behind them (`scenery/forest/crownLight.js`). Original note (new
  2026-12-21): from low side cameras (`viewshot` side, 0.9 m up) the card canopies show
  ragged alpha outlines and the odd leaf clump floating clear of its crown.
  Alpha-to-coverage would need MSAA in the composer's target, which Balanced
  does not have; a softer alpha ramp in the card texture, or cards that
  overlap their crown, is the cheaper fix.
- **Aerial haze greys the overhead shots a little** (env, low — new
  2026-12-21): `audit-shots`' overview and oblique cameras sit hundreds of
  metres up, where the height-thinned haze still crosses a long slant path,
  so forest clumps lose some contrast from above. Physically right and never
  seen in play; fade `airHaze` out above about 150 m of camera height if the
  owner wants crisper aerial shots.

New findings from the 2026-12-23 rebuild (owner-directed; not acted on):
- **Two cars need two tries to get off a barrier** (game, medium): the
  recovery scenario in `physics-test.mjs` drives whichever rival is drawn
  first. The hatch, roadster and hypercar rejoin at the first try; the classic
  V8 and the single-seater drive back into the armco once, so the two
  "recovered car" checks fail for them. Same on aaabe8f. Fix the driver in
  `ai.js`, then run the scenario for every car instead of a random one.
- **A rival can stall at GP's first corner** (game, medium): from about 16 s
  the speedster sticks near (−89, 215) at 2 to 4 km/h. Same on aaabe8f.
- **No numbers from a real GPU** (env, high): everything above was measured in
  a software renderer. What to watch on a weak one: the rain volume and the
  road mirror, tree edges, the TV lens, and the clouds painted at load.
- **Small things still off** (env, low): kerb stripes turn pink far away
  through the TV lens; rail posts on the far GP stand twinkle; ledge lines on
  the Dunes buttes shimmer a little; Parco's far hills are plain; GP's far
  meadows smear through the TV lens; the green racing-line aid lies opaque on
  a wet road; people look padded at the shoulders within three metres.
- **Rain has no sound of its own** (audio, medium), and the TV view still
  hears the car from the driver's seat.
