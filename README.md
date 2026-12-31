# Racer2

A 3D racing game built with Three.js + Cannon-es, aiming for the most realistic
look and drive achievable in a browser without external asset downloads.
Inspired by the look of GT Racing 2: warm afternoon light, rubbered-in racing
groove, kerbs and gravel traps, a pit complex and grandstands, glossy
clear-coated bodywork.

Pick from **nine circuits** — seven of them the real layouts of F1 venues
(Interlagos, Marina Bay, Spa-Francorchamps, Sakhir, Monza, Brands Hatch and
Zandvoort) brought down to a scale the GT car laps in about 70-90 s, the street
circuit at Exhibition Place in Toronto at its full size, and a near-circular
speedway oval — then choose a mode. Each circuit has its own layout, surfaces and scenery.

**Play it:** <https://soldoutbudokan.github.io/racer2/>

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (defaults to <http://localhost:5173>).

## Graphics

No outside assets: every tree, cloud, shop sign and texture is worked out in
code when the page loads. The ten car bodies are modelled by code too, ahead of
time, and come with the game as files of 130 to 420 kB each (`tools/cars`).

**Weather**, dry or rain, is a choice under the circuit maps in the menu and is
remembered. Rain changes what you see, not how the cars grip.

**Graphics** starts on Auto: Balanced detail, lowered after sustained slow
frames. Performance, Balanced and High can also be picked, and the choice is
remembered. Every setting keeps the same cars, layouts, collision surfaces and
driving physics.

|                                 | Performance   | Balanced       | High           |
| ------------------------------- | ------------- | -------------- | -------------- |
| Pixels, at most                 | 0.92 million  | 1.44 million   | 2.07 million   |
| Edges                           | hardware MSAA | smoothing pass | smoothing pass |
| Shadow map that follows the car | 1024          | 1024           | 2048           |
| Trees are models within         | 38 m          | 56 m           | 72 m           |
| Blades of grass within          | 26 m          | 42 m           | 58 m           |
| Turf has depth                  | no            | when slow      | when slow      |
| Motion streaks, television lens | no            | yes            | yes            |
| A wet road mirrors              | the sky       | the scene      | the scene      |
| Ambient occlusion, bloom        | no            | no             | yes            |

The pixel budgets are physical pixels, on Retina and 4K displays too. Split
screen draws the way Performance does.

What keeps this cheap is that most of the work is done once, when a circuit is
first shown, and kept as pictures: the clouds, the mountains, every tree and
spectator from several sides, the shade under everything that stands still, and
the skyline a car's paint mirrors at each point of the lap. A frame then looks
them up. Only what is close to the camera is geometry: trees change from
picture to model as you near them, and grass has blades only around the car.
Painting those pictures is most of a circuit's loading time, and it falls to
the graphics card.

Static menu previews render only when needed. Race restarts release their
geometry and keyboard listeners. Hidden tabs stop advancing the simulation.

The menu keeps switching cheap. What does not depend on the circuit (the
ground's texture tiles, the noise, the rain cloud) is painted once per page.
The car previews are built once and kept with their compiled shaders, and the
cars not yet shown are prepared in idle time. Every car's ideal line is solved
in a worker instead of on the page.

## Controls

| Key                     | Action            |
| ----------------------- | ----------------- |
| `W` / `↑`               | Throttle          |
| `S` / `↓`               | Brake / reverse   |
| `A` `D` / `←` `→`       | Steer             |
| `Space`                 | Handbrake         |
| `C`                     | Next camera       |
| `L`                     | Racing-line aid   |
| `M`                     | Sound on / off    |
| `R`                     | Reset to start    |
| `B`                     | Back to track     |
| `F`                     | Full screen       |
| `P`                     | Pause / resume    |
| `Esc`                   | Main menu         |

`P` holds the whole race: physics, rivals, start lights and the lap clock all
wait, and the sound goes quiet. The time spent paused is not counted against
the lap.

`C` goes through four views: behind the car, on board, farther back, and
television cameras that stand beside the track and follow it round the lap.

## Modes & driving aids

Choose from **ten cars**, each with its own body, colour, sound and driving
setup. The showroom compares acceleration, top speed, handling and braking,
and explains both the strength and the cost of each choice. Your selection is
remembered and used in time trials, races, restarts and Player 1 in split screen.
Player 2 uses the rally hatch. Saved choices still work: the ids are stable, so
an old "gt" or "hatch" preference selects the GT3 Coupe or the Rally Hatch.

| Car | Package | Best at | Trade-off |
| --- | --- | --- | --- |
| **GT3 Coupe** | 555 hp V8, 1,300 kg, slicks, real wing, 2.75 m wheelbase | Dependable everywhere; strong brakes and downforce | Neither the best launch nor the highest top speed |
| **Rally Hatch** | 367 hp turbo four, four-wheel drive, 1,230 kg, 2.5 m wheelbase, gravel tyres | The best launch in the field, darts into corners, barely slowed by grass | 230 km/h ceiling, small brakes, pushes when hurried |
| **Formula** | 440 hp V10 to 11,500 rpm, 800 kg, the most wing | Fast-corner speeds and braking nothing else can touch | A brick through the air; helpless off the asphalt |
| **Classic V8** | 7-litre big block, 1,600 kg, four long gears, 2.95 m wheelbase | Second-highest top speed; on grass its street tyres trail only the rally car | Slow steering, the least grip, the tail steps out under power |
| **Speedster** | 265 hp flat four, 820 kg, no roof, 2.4 m wheelbase | The quickest steering and the most grip in slow corners | No power to spare on straights; no wing, so the GT3 and formula car out-corner it in fast bends |
| **Hypercar** | 780 hp twin-turbo V12, 1,480 kg, seven-speed, slipperiest body | The only car past 300 km/h | Wheelspin in the low gears; mass tells on brakes and direction changes |
| **Touring Car** | 380 hp four to 9,500 rpm, 1,040 kg, box arches, tall wing | Rides the kerbs like road, forgives nearly everything | Down on power, square to the wind |
| **Prototype** | 570 hp V8, 1,030 kg, flat floor and fin, 3.1 m wheelbase | The faster the corner, the better it holds; big brakes | Long in hairpins, lost on grass |
| **Flat-Six Coupe** | 362 hp behind the rear axle, 960 kg, 2.36 m wheelbase | Digs in out of slow corners, stops shorter than the GT3 | Five gears, hardly any wing |
| **Drift Coupe** | 550 hp turbo six, 1,250 kg, far more steering lock than the rest | Holds a slide for as long as you dare | The rear lets go first; sliding is not the quick way round |

The ten are original designs and game-balanced setups, not manufacturer
replicas. They differ in wheelbase, track, centre-of-mass height, drive layout
and grip balance as well as power, weight, aero, tyres and brakes.
`node scripts/car-balance-test.mjs` prints the measured differences.

- **Time trial** — a single flying lap against the clock on an empty track.
  Your best lap for each circuit and car is saved in the browser and replayed
  as a see-through ghost on your next attempt with that pairing, with splits at
  a third and two thirds of the lap and at the line showing the gap to it.
- **Quick race** — you vs. three AI over 3 laps. Each new race and finish-screen
  restart draws three different opponent cars from the other nine models, each
  in its garage color. The
  starting grid is shuffled independently, giving you an equal chance of P1,
  P2, P3 or P4. Pressing R resets the current field and reshuffles its positions.
- **Two player** — split-screen, WASD vs. arrows.

Single-screen modes show the **perfect-line aid** (toggle with `L`): painted
chevrons along the ideal racing line for the car you are in, drawn only
ahead of your car and recoloured live against your current speed —
red where the ideal lap is slower than you're going (brake!), white where
you're on pace, green where it carries more speed than you have (push on).
The HUD pill shows the ideal speed for where you are plus a verdict
(`TOO FAST` / `ON PACE` / `COULD GO FASTER`).

The line is solved, not drawn: `src/idealLine.js` searches the lateral
offset at every frame of the circuit for the lap-time minimum of the same
point-mass model the AI plans with, using the whole road to the tyres'
margin from the kerb. It is the car's own, because the model carries that
car's grip, wing, brakes and gearing: the formula car turns in later and
carries more speed where its wing works, the V8 brakes earlier and squares
off its exits to get its torque down, the speedster leans on mechanical
grip through the slow corners, and on the oval the flat-out formula car
hugs the inside kerb while the road cars, held by corner speed, swing from
the outside edge to the inside through each turn. The ideal-speed profile over that line is the AI's plan at full
skill: corner speeds from the line's curvature with the aero load counted,
anticipatory braking inside the friction circle, and an acceleration pass so
it never demands speed the car can't actually build. Changing cars moves the
chevrons as well as the speeds.

## Circuits

Choose a circuit from the menu before picking a mode. Switching circuits rebuilds
the track, scenery and minimap on the fly.

| Circuit | Layout | Difficulty | Notes |
| ------- | ------ | ---------- | ----- |
| **Autodromo** | Interlagos, 2.7 km | Medium | The Senna S, Curva do Sol, the back straight, the twisting infield climb; grandstands, gravel traps, a pit complex. |
| **Sunset Speedway** | Oval, 1.5 km | Easy | A near-circular stadium oval — two 200 m turns, two short chutes — in a patchwork of farmland. |
| **Marina Street** | Marina Bay, 2.6 km | Hard | 23 corners of street circuit: the T1-2-3 flick, the Sling, the hairpin, walls at the kerb, a city of blocks and towers around it. |
| **Col du Pin** | Spa-Francorchamps, 2.9 km | Medium-Hard | La Source, Eau Rouge, Kemmel, Pouhon, Blanchimont and the Bus Stop, through dense pine forest under near peaks. |
| **Red Mesa** | Sakhir, 2.7 km | Medium | The T1 hard stop, the esses, the double-left and long straights, among mesas, buttes and hoodoos. |
| **Parco Veloce** | Monza, 2.9 km | Medium | The Rettifilo, Curva Grande, both Lesmos, Ascari and the Parabolica, in a park of dense woodland. |
| **Exhibition Place** | Toronto street circuit, 2.8 km | Medium-Hard | The Indy cars' lap at full size on its real roads: from under the Princes' Gates with the CN Tower ahead, down Lake Shore Boulevard beside Lake Ontario, and back round BMO Field. |
| **Beechwood** | Brands Hatch, 2.6 km | Medium | Paddock Hill, Druids, Surtees and out into the woods in October, with the leaves turning, lying and coming down. |
| **Noordzee** | Zandvoort, 2.8 km | Medium | Tarzan, the Hugenholtz and the Scheivlak among dunes of marram grass, with the North Sea beside the straight. |

Each circuit is pure data in `src/tracks.js` — a centreline plus a `theme` that
selects the surface, barrier style and scenery — so new tracks are easy to add.
Exhibition Place is built from the map: its roads, buildings, trees and shore are
**© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors**, under the
Open Database Licence, picked out by `scripts/toronto-map.mjs` into
`src/scenery/toronto/map.js`, which is available under the same licence. Beechwood
and Noordzee follow centrelines from TUM's
[racetrack-database](https://github.com/TUMFTM/racetrack-database).
The other road circuits were traced from the real centrelines (scaled, with any
corner tighter than 20 m opened out for the car's steering lock, and sections
eased apart where barriers would otherwise overlap); `scripts/track-geometry.mjs`
validates a layout's corner radii, section gaps and start straight.

## Driving model

Each car uses a Cannon `RaycastVehicle` with its own immutable specification in
`src/carSpecs.js`. The GT3 is the reference setup; the other five change
weight, wheelbase, track, centre-of-mass height, drive layout, torque, gearing,
drag, downforce, tyre grip, grip balance, yaw inertia, steering response and
brakes:

- **Engine & flywheel** — a real torque curve through an automatic gearbox
  (four speeds in the V8, seven in the formula car and the hypercar) with
  shift cuts, kick-down, rev-matched downshifts under braking, engine braking
  and reverse. The engine has rotating inertia, so
  RPM is a genuine state, not a readout of road speed: when the driven tyres
  can't put all the torque down the surplus spins them up and the tach flares —
  wheelspin — and when grip is in hand the wheels just roll and RPM tracks the
  road. The tachometer shows that real flywheel speed.
- **Aerodynamics** — quadratic drag (top speeds run from about 225 km/h in
  the formula car to 325 km/h in the hypercar) plus downforce that loads the
  tyres at speed: 0.1 m² of it on the speedster, 3.4 m² on the formula car.
- **Tyres** — finite grip (μ 1.40 in the V8 to 1.78 in the speedster on the
  racing surface) with a true combined-slip friction circle: cornering at the
  limit leaves nothing for throttle, hard cornering scrubs off speed, and the
  handbrake breaks the rears loose. Grip is **load-sensitive** — a tyre carrying more than its
  share makes less grip per newton — so weight transfer matters: braking dives
  onto (and works) the fronts, power squats and hooks up the rears, and an
  overloaded outside tyre gives up grip mid-corner. Once a driven tyre is
  spinning, grip eases toward a kinetic floor, so lighting up the rears out of
  a slow corner actually costs you drive.
- **Surfaces** — per-wheel detection of road / kerb / grass / gravel. Grass
  is slippery and draggy; the gravel traps at the heavy corners will genuinely
  ruin your lap.
- **Brakes** — front-biased, about 1.7 g on average in the GT3 (100 km/h stops
  in 23 m; the formula car in 16, the rally hatch in 30). Rear shares are sized
  to what the rear axle still carries under full dive, so a stamped pedal
  understeers rather than spins.
- **Weight transfer** — each car's centre of mass sits at its own height over
  the same wheels (`cgHeight`, 0.40 m in the formula car to 0.58 m in the V8),
  which sets how hard it dives, squats and rolls onto its outside tyre.
- **Drive layout and balance** — the rally hatch sends 40 % of its torque to
  the front axle and gets four tyres' worth of traction out of a hairpin; the
  V8's rears hold 6 % less than its fronts, so it oversteers on power.
- **Steering** — traction-limited and speed-sensitive with a rate-limited
  column, so turn-in has weight and full lock at speed means understeer, not
  a magic pivot.

The AI drives its own car's ideal line (above) with a speed profile planned
from that car's limits, scaled by the driver's skill: corner speeds from the
line's curvature and the car's grip with the aero load at that speed,
braking from the lesser of its brake clamps and its tyres inside a friction
circle (so a braking zone that would fall inside a bend is pushed back before
it; the hard braking is done in a straight line and the pedal eases as the
wheel turns), and exits from the gear the box holds. The planner used to
reference every car to the GT3 at about half its braking, down the middle of
the road; the field now laps 6-10 % quicker and uses the kerb-to-kerb width.
The wheel is fed the line's own curvature a column's lag ahead, with pure
pursuit (measured from the direction of travel, not the nose) for the error
only, and yaw damping for a heavy nose that keeps rotating; the pedal starts
at the planned deceleration for its own brakes, aims a little under the plan
through braking zones, and tapers as the corner takes the tyre; traction
control eases the throttle from the driven wheels' measured slip. In traffic a
driver picks a clear lane past a slower car, checks it for cars alongside or
closing from behind, and holds it until it is clear ahead; the lane is a
deviation from the line, planned on its own bends, and it is only moved on
the straights. Gaps are measured along the track, so a car just over the
start line is not mistaken for one a lap behind. The driver waits behind
stopped traffic on the handbrake: the automatic gearbox reads the brake at a
standstill as a request for reverse.

## Sound

Everything you hear is synthesised live with the Web Audio API — there are no
samples to download. The engine note is the harmonic stack of a crankshaft
turning at the flywheel's real RPM, so it flares with wheelspin, collapses
through a shift cut and pops on the overrun; the throttle opens a filter the
way a throttle opens an exhaust. Each body shape has its own character (a
flat-plane V8 for the GT3, a turbo four for the rally hatch, a cross-plane
burble for the classic V8, a V10 for the formula car, a flat four for the
speedster and a smooth V12 for the hypercar), and the HUD's rev band is
drawn for the car on the grid. Tyres squeal from
the physics' own per-wheel slide, the
surface under the car hisses (grass), crunches (gravel) or rumbles at the
rib rate (kerbs), wind builds with speed, and the chassis thumps on contact.
AI cars are positioned in 3D around the camera and Doppler-shifted as they
pass. `M` mutes; the choice is remembered.

## What's under the hood

- **Renderer**: Three.js with adaptive resolution, ACES tone mapping with a
  light colour grade folded into it (so every quality preset gets it for free)
  and sRGB output. The shadow map that moves with the car leads it along the
  view and is snapped to whole texels in the light's axes, so shadow edges
  hold still.
- **Shade that stands still** (`standingShade.js`): each circuit is drawn once
  from the sun's side and the picture kept. It shades the whole circuit to the
  horizon, without crawling, and says how much sky the ground loses under a
  bush or along the foot of a wall.
- **Sky and distance**: clouds are marched through on the GPU once, into a
  picture of the whole sky, and every circuit has its own. The country beyond
  a kilometre is one ring of land with spurs, cliffs, woods and snow on its
  ledges, also painted once. Haze thins with height and warms toward the sun.
- **Rain** (`src/rain/`): a rain cloud painted from below, falling drops, and
  ground that gets wet: tarmac with a film of water and puddles in its dips,
  paint, paving and soil, each in its own way. The road mirrors the scene: a
  half-size pass follows each road pixel's reflection up the finished picture,
  the cars are drawn once more from under the road, and the result is smeared
  along the line of sight as rippled water does. Tyres tear up sheets of water
  and throw spray: puffs far off, a marched volume near the camera, lit by the
  sky and by the red lamps inside it. Water beads and runs on paint and glass,
  and wipers work.
- **Post-processing**: none in Performance. Balanced draws motion streaks (a
  shutter open for a hundredth of a second, with the cars kept sharp) and
  smooths edges. High adds half-resolution ambient occlusion and restrained
  bloom. Edges follow Timothy Lottes' FXAA 3.11 in full (`smoothEdges.js`);
  the version that comes with three leaves out one of its tests, which shows
  as combs along slanted edges.
- **Cameras**: behind the car, on board, wide, and television. The television
  posts stand just inside the barrier, zoom to keep the car's size and pan
  with it. Their long lens blurs what is well before and behind the car and
  streaks what stands still, and the focus is pulled to a car that comes
  between, a fifth of a second ahead of it.
- **Tracks**: Catmull-Rom circuits, with every road, kerb and line laid on the
  curve. The asphalt is crushed stone in bitumen, with a groove along the
  GT3's solved line, tyre marks where cars brake, slide and spin their
  wheels, paving seams and repairs. Kerbs, painted run-off, gravel traps wired
  into the physics, barriers of pressed steel beams, tyre walls and debris
  fencing.
- **Ground**: a map of each circuit at about a metre to a texel says how far
  it is to the tarmac, where wheels and feet have worn the turf and where
  gravel lies; the ground, the grass blades and the rain all read it. Turf and
  stones have height, traced in the shader near the camera.
- **Trees** (`scenery/forest/`): grown, not drawn. An outline is filled with
  masses of leaves and limbs that carry them, and the light in a crown is
  worked out from its own leaves. A tree near the camera is that model;
  farther off it is a picture of the same model from the nearest of several
  sides, lit by the same code, so one becomes the other unseen. Edges are
  drawn again after the sky and blended, so a crown ends in leaves and not in
  a cut line.
- **At the trackside** (`scenery/trackside/`): a pit building, stands of three
  kinds with a crowd photographed from modelled people, marshals' posts, TV
  towers, a footbridge, tents, camps and parked vehicles. Each circuit has its
  own landmark: an inn on the pass, a desert station, a villa in the park, a
  clubhouse, the tower that keeps the score.
- **Downtown** (`scenery/city/`): the streets the race runs through are laid
  out building by building, with shops, awnings, terraces, painted gable
  walls, lamps, planters, poster columns and parked cars, and a bay with a
  quay, boats and an observation wheel. Walls carry only metres, and one
  shader works out each window, its frame and the room behind it.
- **Cars** (`tools/cars/`, `src/carModels/`): ten bodies, each one solid with
  real thickness: windows, ducts, lamp bowls and wheel wells are cut into it
  and lined. Blender's Cycles works out how much sky reaches every corner.
  Each wears a painted livery with invented sponsors, and its paint
  mirrors the clouds, the skyline at that point of the lap, and the road.
  Wheels turn, spokes smear with speed and brake discs show behind them. A car
  is a handful of draws.
- **Menu**: set like a printed race programme: newsprint, black ink and one
  red for whatever you have picked, with Anton headings, IBM Plex Mono figures
  and Newsreader copy (bundled through `@fontsource`, not fetched from a font
  service). The selected car is shot on a floor painted the page's paper colour,
  so it stands on the page; circuit maps carry location, start marker and
  difficulty, and the picked one is ringed in red marker. Race modes are
  tickets. Results print as a timing sheet with your line highlighted; pause
  is a pit board. The preview keeps correct proportions at every screen size,
  and nothing animates in 3D while choosing a race.
- **HUD**: the menu's programme carried onto the track. A paper speed dial,
  bottom left, with a red needle, the revs as a red band that fills inside
  the numerals (blinking at the change-up), the gear in a red race-number
  hub and the speed in figures in a window beneath. Its scale is the car's:
  the formula car's dial reads to 240 km/h, the hypercar's to 360. With the
  racing-line aid on, a notch on the rim marks the ideal speed and turns red
  when you are over it. Position ("2ND / 4"), lap and times sit on paper
  tags top left over the running order; the circuit card, bottom right, shows
  every car and your heading. The start gantry's five columns of lights,
  headline tags and a red wrong-way tag complete it. Pause is a paper card
  that matches the results sheet.
- **Frame pacing**: the simulation steps at a fixed 120 Hz; every car is drawn
  interpolated between its last two steps, and the chase camera and shadow
  frustum follow that drawn pose, so a 60, 120 or 144 Hz display all see
  continuous motion instead of a car that lurches against the camera.

Each circuit is a data definition with a fixed random seed, so its trees and
hills are the same on every visit. Everything is parented to a disposable
group, so switching circuits tears down and rebuilds cleanly.

## Project layout

```
src/
  main.js       game loop, lap timing, race state
  surfaces.js   per-wheel road / kerb / grass / gravel detection
  scene.js      renderer, colour grade, haze, moving shadow map, order of passes
  graphics.js   the quality presets, and Auto's stepping down
  sun.js        where the sun stands
  sky.js        sky dome: gradient, sun glow, per-circuit horizon, rain cloud
  standingShade.js  shade of everything that stands still, drawn once
  skyline.js    what stands round the lap, as a car's paint mirrors it
  postfx.js     ambient occlusion, bloom and the final colour pass
  shutter.js    motion streaks for the cameras that travel with a car
  longLens.js   depth of field and shutter of the television camera
  smoothEdges.js  edge smoothing in the finished picture
  camera.js     chase, on-board and wide cameras, and the switch to television
  tvCamera.js   the cameras beside the track: posts, pan, zoom, focus
  rain/         the weather switch, rain cloud, drops, wet ground, mirror,
                torn water, spray, plumes and lamps
  garage.js     menu showroom render
  car.js        visual + physics car: engine, gearbox, aero, tyres, render interpolation
  carModels/    the ten cars and what they share: clay, parts, livery, paint,
                wheels, shadow caster, contact shadow, rain on a car
    built/        the bodies, ready made by tools/cars
  ghost.js      time-trial ghost
  ai.js         drives the car's ideal line: speed plan, feed-forward steering, traffic, recovery
  idealLine.js  lap-time-optimal line per car and circuit (the aid, the AI and the groove share it)
  tracks.js     circuit catalogue: centrelines + per-circuit themes
  track.js      puts a circuit together from src/scenery
  scenery/      roadwork, terrain, clouds, mountains, mesas, rock, armco, fence,
                signs, groundcover, trees (where they stand), desert
    ground/       land, asphalt, lines, rubber, repairs, painted strips, grass, circuit map
    forest/       how trees grow, their light, and their pictures from afar
    stands/       grandstands
    crowd/        spectators
    trackside/    pits, posts, bridges, landmarks, tents, vehicles, tyre walls, flags
    city/         Downtown: plan, buildings, facades, streets, bay, boats, wheel
    toronto/      Exhibition Place: the map, the Gates, the halls, the stadium, the tower, the lake
    coast/        Noordzee: dunes, sea and surf, marram, beach, town, wind farm
  scenery/autumn.js  Beechwood's turned leaves, on the trees, the ground and in the air
  racingLine.js perfect-line aid: the car's line as chevrons, speed profile, live colours
  physics.js    Cannon world & contact materials
  controls.js   keyboard input with smoothing
  hud.js        tachometer, timing, race order, start lights, pace, minimap
  audio.js      procedural engine / tyre / surface / wind / impact sound
scripts/
  physics-test.mjs  deterministic driving-model assertions (55 checks)
  ai-test.mjs       AI laps on every circuit plus traffic scenarios, in Node
  line-test.mjs     every car's ideal line on every circuit: on the road, drivable, deterministic, quick
  viewshot.mjs      deterministic drive + multi-angle screenshots
  trackshots.mjs    every circuit: chase / high / trackside / aerial / oblique
  uishots.mjs       menu, HUD, cameras, split screen and results screen
  track-geometry.mjs layout validator + SVG plots (svg2png.mjs rasterises them)
  realtrack.mjs     traces a real circuit centreline into game-scale control points
  smoke-car.mjs     car-builder geometry sanity
  audioprobe.mjs    renders the engine note offline and measures its pitch
```

Headless scripts resolve Chrome from `$CHROME_EXE`, the Puppeteer cache, or
the local Playwright install, and need `npm run dev` running first.

## Rebuilding a car

A body is a script in `tools/cars`; its paintwork is in `src/carModels`, and
needs no rebuild. After changing a body, with Node and a Python that has
Blender's module (`pip install bpy`):

```bash
node tools/cars/make.mjs gt                       # the solid, its parts, triangles
python tools/cars/bake.py /tmp/cars/gt.json 64    # shading, in Cycles
node tools/cars/pack.mjs gt                       # src/carModels/built/gt.car
```

`CELL=0.007` in front of the first line gives a quick draft; the cars in the
game were made with `CELL=0.0055`.

## Verification

`node scripts/world-audit.mjs` builds every world and checks road winding,
finite geometry, scenery clearance, resource budgets and complete disposal.
The visual CI job captures every circuit before and after the change, plus
all ten car bodies from matching cameras. See `docs/VISUAL_AUDIT.md` for
the per-circuit findings and remaining limitations.

`node scripts/graphics-test.mjs` checks render budgets, adaptation and tree
batch transforms. `scripts/browser-check.mjs` exercises all circuits, quality
presets, menu sizes, split-screen and restart memory in Chromium. Set
`BASELINE_URL` to another served revision to compare completed render time,
draw calls and triangles from an identical 1280×720 start-line camera. The
pass/fail budgets are absolute; the baseline comparison is logged for reference.
Timing uses software rendering in CI and is not a hardware FPS promise.

`node scripts/car-selection-test.mjs` checks car previews, saved choices,
keyboard selection, all race modes and restarts in Chromium. Use `--unit`
to check choice validation and storage fallbacks without a browser.
`node scripts/race-roster-test.mjs` exhaustively checks equally likely rival
lineups, distinct opponent models and independence from the starting grid.
`node scripts/car-shapes.mjs` renders all registered cars in identical paint
from the side, front and rear so shape differences can be reviewed directly.

`node scripts/line-test.mjs` solves every car's ideal line on every circuit
and checks it stays inside the tyres' margin, bends no tighter than full lock,
beats the centreline by a clear margin, differs between cars, carries a
profile inside the car's grip, solves identically twice and in well under a
second. `node scripts/ai-test.mjs` laps every circuit and runs the passing,
queueing and four-car scenarios through the real car, tracks, surfaces and
barriers in Node. Nothing is rendered; only canvas drawing is stubbed. Pass a circuit ID
to run one, for example `node scripts/ai-test.mjs gp`.

The **Verify game** pull-request workflow runs these checks, the driving-model
suite, the AI traffic suite, car geometry checks and a production build.
Screenshots and render measurements are attached as a workflow artifact.

## Car balance checks

Run `node scripts/car-balance-test.mjs` (or add `--all-tracks` to cover every
circuit) to measure the actual simulation on
a flat road: 0–100 km/h, 80–160 km/h, terminal speed, 100–0 km/h stopping
distance, steering response, slow- and fast-corner grip and rough-surface pace. The
suite checks meaningful differences and rejects a car that beats another in
every measured discipline. It also exercises each setup on a full circuit and
checks that the driving aid changes its recommendations with the selected car.
The comparison ratings describe relative strengths within this field; they are
not manufacturer performance claims.
