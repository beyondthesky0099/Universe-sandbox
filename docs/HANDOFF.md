# Handoff: status and next steps

This file lets a new Claude session (or a person) pick up the work. Update it at the end of
every working session: tick boxes, add notes, and move finished items to "Done".

**How to continue in Claude:** open this repository in Claude Code (claude.ai/code or the CLI)
and say something like *"Read CLAUDE.md and docs/HANDOFF.md, then continue with the next
unchecked item."*

- Working branch: `ccr-a8929248-o9c40s`, restarted from `main` after PR #13 merged. `main` is the
  default branch and deploys to Pages.
- Project conventions and commands are in `CLAUDE.md`.

## Done so far

- MVP: N-body sandbox, procedural galaxy, physics playground, Web Worker physics,
  Barnes–Hut, collisions, shattering, tides, supernovae, climate, and 17 scenarios.
- Round 2: undo/rewind, share links, sound, tutorial, mobile, GitHub Pages deploy.
- Round 3:
  - challenges, the daily puzzle and missions
  - JPL ephemerides, NASA exoplanets and nearby stars
  - lessons and live graphs
  - relativity, gravitational waves and stellar aging
  - lensing, bloom, WebGPU and VR
  - the scripting console and plugins
  - replays, video, embeds, the gallery, multiplayer, and the Claude scene builder
    (companion server)
- Docs: README, Dockerfile, and CI for the app and server.

## Current goal: use real astronomical data everywhere

The user asked for *"all real astronomical data"*.

**Status (2026-11-01):** A, B and C are mostly done and pushed. Real data now covers:
- the Solar System: planets, dwarf planets, asteroids, comets, 4,000 small bodies, and all 460
  known moons in true-scale moon systems (section BQ)
- the black holes: the famous ones from their papers, plus all 26 of Gaia DR4's (section BR)
- the nearby stars and the night sky (HYG)
- exoplanets (NASA)
- the Milky Way's structure and its named clusters and nebulae

Still procedural:
- the 30,000 explorable stars on the galaxy map
- every other seeded galaxy
- the made-up scenarios (Giant Impact, Ring Maker, …), which are deliberately fictional

**Suggested next steps:**
- a global colour map of Saturn, if one turns up (Photojournal has none);
- exoplanet hosts in the galaxy search and filters;
- the pulsar wind nebula on the Galaxy Map up close (Sandbox only so far).

Plan, in priority order:

### A. The real Solar System (source: JPL Horizons API + JPL SBDB API; both reachable)
- [x] A1. `scripts/build-solar-system.mjs` → `public/data/solar-system.json`: osculating
      elements at a fixed epoch (2026-11-01) from Horizons (`EPHEM_TYPE=ELEMENTS`, ecliptic
      J2000):
      - planets, Pluto, and the dwarf planets Ceres, Eris, Haumea and Makemake
      - large asteroids (Vesta, Pallas, Hygiea) and famous comets (Halley, Encke,
        Hale–Bopp, 67P)
      - major moons, with elements relative to their planet (`CENTER=500@<planet>`)
      - real GM, mean radius, rotation period and axial tilt
- [x] A2. `src/sim/solarSystemData.ts`: load the JSON and propagate elements from the epoch
      to any date with two-body Kepler. Planets keep the Standish tables, which are valid for
      3000 BC – 3000 AD.
- [x] A3. Presets: "Solar System (real)" with real dwarf planets, asteroids and comets
      instead of the illustrative belt. Add per-planet moon systems (Earth–Moon, Mars, Jupiter,
      Saturn, Uranus, Neptune, Pluto–Charon). The moons aren't added to the whole-system
      preset because their short periods would force tiny timesteps.
- [x] A4. Tests: compare positions with Horizons vectors at a second date (to within about
      0.01 AU for heliocentric bodies, and a few percent of the orbit for moons).
- [x] A5. "Real sizes" toggle (`src/sim/trueScale.ts`, `Simulation.trueScale` and
      `bodyRadius`, `physicalRadius` in `body.ts`). It's saved in state, undoable and shared in
      multiplayer. Real sizes also set softening to 1e-8.
- [x] A6. Saturn's rings: the ring mesh follows Saturn's IAU pole, and real ring particles
      come from `scripts/build-saturn-rings.mjs` (the NASA ring fact sheet), added by
      `addSaturnRings` in `presets.ts`. There are 6,000 in the Saturn scene and 3,000 in the
      true-scale Solar System. The 14 named gaps (Encke, Keeler, …) come from the IAU/USGS ring
      table and are kept clear (section AG).
- [x] A7. "Solar System (true scale)" preset with the 12 largest moons (Phobos, Deimos and the
      small moons are left out to keep the timestep reasonable). It runs at about 26% of a core
      at its default 0.73 days/s.

### B. Real stars (source: HYG database v4.1, CC BY-SA 4.0)
- URL: `https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv`
  (the repo moved to codeberg.org/astronexus/hyg, but the raw GitHub file still works).
- [x] B1. `scripts/build-stars.mjs` → `public/data/stars-near.json` (all stars within 20 pc, with
      name, xyz, spectral type, magnitude and colour index) and `public/data/stars-bright.json`
      (stars of naked-eye magnitude, mag < 6.5).
- [x] B2. "Nearby stars" uses every real star, not just planet hosts. Mark planet hosts and
      give masses and colours from spectral type and B–V.
- [x] B3. The Solar System view's background sky uses the real bright stars, in the correct
      ecliptic orientation, so real constellations appear. This replaces the procedural
      `starfield.ts` there.
- [x] B4. README credit: "HYG database by David Nash (astronexus), CC BY-SA 4.0". The derived
      JSON files must keep that licence.

### C. The real Milky Way on the galaxy map
- [x] C1. A "Milky Way" galaxy option using real structure: the Sun at about 8.2 kpc from the
      centre and about 20 pc above the plane, a 4-arm model plus the Local (Orion) Spur, a
      bar, and Sgr A* at 4.3 × 10⁶ M☉. Procedural stars fill the rest and are labelled as
      procedural.
- [x] C2. Real named objects at their real positions: 12 clusters and 10 nebulae (Pleiades,
      Omega Centauri, Orion Nebula, Crab, Carina, …). The l/b/d values were entered by hand
      and are approximate. Next: verify them, or extend to the full Messier list, from a
      reachable source (VizieR was blocked by the proxy on 2026-11-01).
- [x] C3. NASA exoplanet hosts on the Milky Way map (`showExoHostsOnMap` in `app.ts`,
      `setExoHosts` in `galaxyView.ts`, `equatorialToGalactic` in `galaxy.ts`). Galaxy targets
      can now be `{ exo: index }`. Not yet in the galaxy search box or filters.

### D. Real looks
- [x] D1. (spin axes from IAU poles in `scripts/build-solar-system.mjs`, applied in
      `bodyVisual.ts`; retrograde spin for Venus, Uranus and Pluto. Visual spin *rate* is still
      cosmetic, because real rates strobe at yr/s speeds.) Real planet colours, axial tilts and rotation periods from A1's data in
      `bodyVisual.ts`.
- [~] D2. Real maps for 20 bodies (`scripts/build-planet-textures.mjs` and
      `scripts/build-planet-relief.py`, section CC; `REAL_MAPS` in `realMaps.ts`):
      - Earth with clouds, the Moon and Jupiter come from NASA.
      - Mercury (desaturated: the USGS "colour" mosaic is tinted), Mars, Phobos, Europa,
        Ganymede, Rhea, Iapetus and Vesta come from USGS Astrogeology browse JPEGs, found by
        filtering https://astrogeology.usgs.gov/search/results.
      Rejected after viewing: Callisto (missing-data stripe), Io (polar gores, not
      cylindrical), Enceladus and Triton (printed map sheets), the Venus radar maps (not what
      the eye sees) and Titan (near-infrared). Io now uses the USGS colour-merged mosaic, which is
      simple cylindrical (section AG). Callisto, Enceladus and Triton now come from the full USGS
      GeoTIFF global mosaics instead (section CC). Still procedural: Venus, Saturn, Uranus,
      Neptune, Callisto, Titan and the smaller moons. Solar System Scope serves an HTML
      page to scripted downloads, so don't automate it.

### E. Beyond the Milky Way
- [x] E1. Universe map (`src/render/cosmosView.ts`, `src/sim/galaxies.ts`, the `cosmos` view in
      `app.ts`): 869 Local Volume galaxies (Karachentsev 2013) and 38k 2MRS galaxies, from
      `scripts/build-galaxies.mjs` via the Harvard VizieR mirror. The CDS main site was
      blocked by the proxy, and big responses sometimes drop, so the script retries and caches.
- [x] E2. Visiting a galaxy builds a procedural stand-in of its real form (`GalaxyOptions` in
      `procgen/galaxy.ts`). "You are here" is hidden in stand-ins.
- [ ] E3. The real Milky Way–Andromeda collision scenario (M31 is 0.77 Mpc away and
      approaching at about 110 km/s relative to the Milky Way). It needs a galaxy-scale preset.
- [ ] E4. Galaxies in the Virgo cluster and beyond (beyond the Local Volume) aren't clickable;
      only the 2MRS points exist for them.

### F. More real data (all done, pending merge in PR #2)
- [x] F1. Real spacecraft (JPL Horizons, 17 missions, `scripts/build-spacecraft.mjs`)
- [x] F2. Milky Way meets Andromeda (`src/sim/localGroup.ts`, kpc/Myr unit system)
- [x] F3. Real gravitational-wave events (`scripts/build-gw-events.mjs`, arXiv-verified)
- [x] F4. Moving stars (HYG velocities, `upcomingEncounters`)
- [x] F5. Clickable named galaxies beyond the Local Volume (2MRS)
- [x] F6. Real asteroid flybys (JPL CAD + Horizons, `scripts/build-flybys.mjs`)
- [x] F7. Black holes and pulsars on the Milky Way map (SIMBAD + arXiv)
- [x] F8. The CMB (WMAP 9-year ILC, `scripts/build-cmb.py`)

### G. Next round
- [x] G1. Voyager Grand Tour (`scripts/build-voyager.mjs`, `src/sim/voyager.ts`)
- [x] G2. Planetarium: Sky tab (`src/sim/sky.ts`, `src/render/skyView.ts`)
- [x] G3. Solar eclipses (`scripts/build-eclipses.mjs`, `src/sim/eclipse.ts`)
- [x] G4. Gaia DR3 distances and velocities for nearby stars (in `scripts/build-stars.mjs`)
- [x] G5. Gravitational-wave chirps as sound (`src/sim/gwChirp.ts`, button in the GW row)
- [x] G6. Halley's 2061 return (`scripts/build-halley.mjs`, `src/sim/halley.ts`) and comet tails (`bodyVisual.ts`)
- [x] G7. Phone pass: lighter defaults on low-power devices (`LOW_POWER` in `app.ts`), pinch zoom in the Sky tab

### J. Next round (clusters, reflection-nebula distances, 100 pc stars, multi-core physics)
- [x] J1. Star clusters: Hunt & Reffert 2023 (Gaia DR3) and Harris globulars (`scripts/build-clusters.mjs`,
  `src/sim/clusters.ts`), on the galaxy map and the Sky tab. Westerlund 1 isn't labelled: the Gaia
  census doesn't seem to contain it, and the only shared alias was on an unrelated cluster.
- [x] J4. Reflection-nebula distances from their illuminating stars (SIMBAD TAP parallaxes, 140 of 158)
- [x] J5. Stars within 100 pc from Gaia (`scripts/build-stars-100pc.mjs`, `src/sim/gaia100.ts`): 44,529
  stars as particles (45,481 since the DR4 refresh, section BV). Particles now have per-scene `particleCullDistance` and `absorbParticles`
  settings (saved with the scene), since the old fixed 5,000 AU cull deleted distant stars.
- [x] J6. Multi-core particle forces (`src/sim/particleKernel.ts`, `parallel.ts`, `forceWorker.ts`): the
  physics worker splits the particle–body loop with helper workers over SharedArrayBuffer +
  Atomics when the page is cross-origin isolated (desktop app; dev/preview servers; not GitHub
  Pages). Identical results (tests). Node benchmark of the same kernel: 2.4× on 3 threads of a
  4-core VM; the in-browser benchmark in this container showed no gain because SwiftShader
  software rendering saturates its 4 cores, so measure on a real machine. The Barnes–Hut
  tree path is threaded too now (section AG).

### J. Real supernovae
- [x] `src/sim/supernovaPhysics.ts` (tests in `tests/supernova-physics.test.ts`): ejecta speeds,
  ⁵⁶Ni/⁵⁶Co light curves (Arnett; Type II-P plateau from Kasen & Woosley 2009), blast-wave radius
  (free expansion → Sedov–Taylor → snowplow), body destruction by energy vs binding energy,
  neutron-star kicks. Shockwaves carry `t0` and `explosion` (protocol SHOCK_STRIDE = 15, saved in
  state); `systemView` draws the light from the light curve with the photosphere's colour. The
  Supernova scenario is a 15 M☉ red supergiant at about two days per second.
- [x] Layered, clumpy ejecta (`ejectaLayers`): particles and a seeded puff cloud
  (`remnantClouds` in systemView, scaled to the ejecta edge each frame) coloured by element;
  ejecta are capped at the decelerating shock's speed (reverse shock).

### Q. Real atmospheres
- [x] `src/render/atmosphere.ts`: ATMOSPHERES (Earth, Mars, Venus, Titan, giants), atmosphereFor
  (named or by procedural rim colour), shellScale, scatteringMaterial (single scattering, 14 view
  × 5 light samples, Rayleigh + Henyey–Greenstein-like Mie phase, premultiplied blending,
  logarithmic depth chunks — the sandbox renderer uses a log depth buffer), insideAware (front
  faces from outside, back faces from inside), aimSun (per frame from the heaviest star). Wired in
  BodyVisual.applyDetail/update. Tests: tests/atmosphere.test.ts.

### R. Auroras
- [x] `src/render/aurora.ts`. AURORAS holds the data:
  - Earth, Jupiter, Saturn, Uranus and Neptune;
  - magnetic tilt, oval colatitude, night-side shift and width;
  - emission altitudes, as fractions of the radius;
  - up to three emission layers (colour, height, width, weight).
- auroraFor: named bodies use the table; real bodies missing from it get none; procedural giants
  and rocky worlds with air of ≥ 0.3 M⊕ get one.
- auroraActivity: (d₀/d)² wind times a substorm flicker. ovalColatitude widens with activity.
- auroraMesh: 7 curtains plus a flat diffuse ribbon per hemisphere, positioned in the vertex
  shader.
  - Optically thin, so the light is brightened by path length (up to 6×) when seen edge-on.
  - The fragment shader needs `#include <logdepthbuf_fragment>`, or it fails the planet's depth
    test.
- BodyVisual adds it in applyDetail and updates it only when the planet is more than 14 px across
  and a star is present. Tests: tests/aurora.test.ts.

### CC. Real planets: relief, sharper maps, regolith light
The user asked "Let's work on making everything that we build to realistic as possible using
what ever library or what ever is required?" and later "Don't worry about the size". A survey
found the weakest spots: small (1024-wide) flat planet maps with no relief, no tone mapping
(the lens pass clamps at 1.0 before the bloom), and Lambert shading on airless worlds. This
section does the planets; HDR tone mapping is next.
- `scripts/build-planet-relief.py` (numpy, Pillow, rasterio; ~8 GB of sources cached in
  `node_modules/.cache/planets`) writes `<body>.jpg` 4096 × 2048 and `<body>-2k.jpg`, and for
  bodies with an elevation model `<body>-normal.jpg` (+ `-2k`): Moon (SVS CGI Moon Kit LROC colour,
  LOLA `ldem_16.tif` in km), Mars (Viking colour, MOLA 463 m), Mercury (MESSENGER colour at 30%
  saturation, USGS DEM 665 m), Vesta, Ceres (Dawn), Pluto, Charon (New Horizons), and surfaces only
  for Callisto, Enceladus, Tethys, Dione, Triton (Voyager colour in grey: its filters give a green
  cast).
  - USGS files sit in the `asc-pds-services` S3 bucket (`mosaic/`, list with `?list-type=2`).
    The ckan "browse" JPEGs are 1024 wide; the full GeoTIFFs are read with average resampling.
  - Maps are rolled to longitude −180° at the left from the GeoTIFF bounds (Enceladus is 0–360°);
    the SVS files have no georeference and are already −180–180.
  - Normals: slopes east = ∂h/∂λ/(R cos φ) over k ≈ 1/cos φ pixels (no streaks at the poles), north
    = ∂h/∂φ/R; (east, north, up) as RGB. three.js's derivative-based tangent frame on
    SphereGeometry is east = +u, north = +v, so they need no tangents. Relief is exaggerated 1–2×
    (`relief`) on small bodies, whose averaged slopes are gentle. Quality 95 (small slopes are a
    few levels from flat). Unmapped ground (Pluto's, Charon's south) is flat, feathered in.
  - Greyscale maps are stretched so the 99.5th percentile is ~240 (Callisto's source is dark) and
    tinted in the app with `REAL_COLORS`.
  - It writes its own section of `public/textures/CREDITS.md` between `<!-- RELIEF -->` markers;
    `build-planet-textures.mjs` keeps that section and no longer builds Moon, Mercury, Mars, Vesta.
- `src/render/realMaps.ts`: the `REAL_MAPS` table (moved out of bodyVisual.ts so tests can read
  it). `hd` maps load their `-2k` copies when `useSmallMaps(LOW_POWER)` (app.ts) is on.
- `planetLighting.ts` `hookPlanet(…, { regolith })`, for rocky bodies without air: McEwen's
  lunar–Lambert law on the direct light, and a horizon cut from the sphere's own normal so
  normal-mapped slopes past the terminator stay dark.
  - Gotcha: at Pluto (35 AU) 32-bit world positions are good to ~10⁻⁶ AU, half of Charon's
    radius; `vWorldPl − uCenter` gave black speckles. The shader now uses `vUpW`, the mesh normal in
    world space, and view-space angles. Night lights use it too.
- The sandbox's ambient fill went from 0.12 to 0.04: night sides were grey.
- `SPHERE` is 128 × 64 segments, so a world filling the screen stays round.
- Tests: `tests/real-maps.test.ts` (files exist at 4096/2048, credited, normals point out and
  carry relief, phone copies). Headless check: `check-planets.cjs` in the scratchpad (PHASE, DIST,
  PHONE env).
- Not done: Earth. eoimages.gsfc.nasa.gov dropped every connection from the session, so Earth
  keeps its 2048 Blue Marble with shading baked in. Next: Blue Marble Next Generation (no
  shading) + a GEBCO/ETOPO relief map and an ocean mask from the elevation.

### CB. Point-cloud nebulae
The user sent a second video (the Helix, L483 and the Sombrero "in real 3D volume") and asked "Can
we make nebula this realistic and 3d". Branch `claude/nebula-points`.
- [x] `src/render/photoPoints.ts` (pure, tested in tests/photo-points.test.ts): a square picture →
  about 1.5 million points (500,000 on phones), each with its pixel's colour, in local coordinates
  (x right, y up as seen from Earth, z away from Earth; the picture spans ±1).
  - Gas: the picture itself, star-free only around the stars found (so filaments keep their
    sharpness and light), minus the sky (10th percentile, at most 0.06), with a soft round edge
    (r 0.8–1). Points per pixel ∝ light^0.75, rounded with error diffusion plus a random offset
    (no grain, no pattern); each carries light/expected, so their sum is the picture.
  - Shape: brightness moments (`fitShape`): centre, long axis, half-lengths holding 95% of the light.
  - Depth by `DepthModel`:
    - `shell` (PNe, SNRs): onion peeling (`peel`) of the mean brightness in elliptical rings gives
      the light of nested shells; each point takes the median shell of its line of sight ±0.175 in
      quantile, front or back at random. A shell longer than 1.45× its width becomes `bipolar`.
    - `bipolar`: the same about the long axis, per slice along it (48 slices, dithered).
    - `filled` (the Crab): inside the ellipsoid, brighter gas in front; no front/back copies.
    - `cloud` (HII, reflection): a noise-warped layer, brighter gas nearer Earth (a blister), with
      a small spread.
    - Tried and dropped: depth drawn afresh per point (filaments smear into haze off-axis); depth
      from smooth noise (its contour lines show as a cellular web); coherent front/back (holes).
  - Stars: compact residual peaks (over half the light within 3×3 of the 7×7), up to 4,000,
    20% in front, 35% among the gas, the rest behind; a PN's central star at z = 0.
  - A close-up (`frame`, the Pillars in the Eagle): points in the parent's coordinates, weighted by
    the footprint, the parent's fit and depth scale, colours scaled per channel to the photograph's
    mean over the same square.
- [x] `src/render/photoPointsWorker.ts` builds them off the main thread (about 1–1.7 s each).
- [x] `src/render/nebulaPoints.ts` `NebulaPoints`: THREE.Points (additive, no depth test, render
  order 3.5), the same interface as NebulaRaymarch plus `ready`.
  - Each point is a Gaussian spot 4/√π picture pixels wide (so it spreads one pixel's light),
    drawn 2–16 px with the colour scaled to keep its light (up to 4×); ×1.3 brightness.
  - The atlas tile first (a quarter of the points), then the sharp picture; the flat cloud stays
    until it is `ready`. Arrays are freed after upload (a fixed bounding sphere; no raycast).
  - The parent's points fade out inside the close-up's footprint in the vertex shader.
  - Fix after the user's phone screenshots (white static over the Eagle, the Red Spider, the
    Helix): with fewer points than pixels (phones, faint gas) each point carried several pixels'
    light in a one-pixel spot, so it burnt out to white with gaps between. Now each point is
    √(1/expected) pixels wide (`SPREAD`, up to 8, in the colour's alpha) and that much dimmer.
    Close to the camera points stop at 24 px (no extra light) and fade out by 96 px and within a
    quarter radius; from 1.6 radii in, the cloud dims to 30% at the centre (from inside every
    sightline runs along the gas). `flyToPoint` stops at least 2.8 radii from a point cloud's
    centre (labels and search went by the catalogue size, inside the picture's cloud).
- [x] Used for every volume with its own sharp picture (`VolumeItem.depth`): the 33 observatory
  photographs, the named nebulae's 512-px pictures (when not "tiny") and the five Webb views
  (webb-views.json `depth`: Crab filled, Cas A shell, L483 and Red Spider bipolar, PMR 1 shell).
  Dark clouds (the Horsehead) and the modelled ones stay ray-marched. `sheet` mode is gone.
- [x] Webb flight: stops now 4.2 → 2.6 radii with a ±29° swing (closer, the depth streaks).
- `starlessGas`/`centralGlow` moved to `src/render/photoGas.ts` (re-exported by nebulaRaymarch).
- Checked headless (SwiftShader): the five Webb stops and the Helix, Ring, Orion, Eagle (with the
  Pillars), Carina and the Veil, face-on and 35° round; no console errors.
- Ideas: the Helix and other showpieces as a second flight; real 3D models where they exist (Cas A,
  Milisavljevic & Fesen 2013; the Crab, Martin et al. 2021); dust absorption for points.

### CA. The Webb flight
The user sent an Instagram video that flies one shot through five Webb pictures (the Crab,
Cassiopeia A, Lynds 483, the Red Spider, PMR 1) and asked "Can't we do this ??".
- [x] `scripts/build-webb-views.mjs` → `public/data/webb-views.json` + `public/data/webb-views/*.jpg`.
  - ESA/Webb pictures with AVM coordinates (the WWT link on each image page): weic2417a (Crab,
    NIRCam + MIRI), weic2624a (Cas A, MIRI, Nov 2026), weic2503a (L483), potm2510a (Red Spider),
    weic2605c (PMR 1, NIRCam; weic2605d is its MIRI picture).
  - Avoid weic2326a, weic2330a and weic2605a: they have no coordinates.
  - Each is reprojected into a 2048-px galactic square (lib/sky-photo.mjs `mapping`), black outside
    the picture. The Crab is checked against its Hubble photo (r 0.60, as given). Cas A's match is
    flat (0.15), so the archive placement is kept.
  - Views in the catalogue (Crab, Cas A, NGC 6537) take its position key and distance.
    - The Crab's catalogue distance is 3.37 kpc (Ranasinghe & Leahy 2023, from the pulsar's Gaia
      parallax). NASA says 6,500 ly; the card says both.
    - The Red Spider's is 3.8 kpc (statistical); the card flags that it is poorly known.
  - L483 (650 ly) and PMR 1 (5,000 ly, NASA) are not in the catalogue and take the release's distance.
- [x] Map: `showNebulaeOnMap` swaps the matched nebula's volume for the Webb one, and adds the other
  two with a glow puff and a label. `GalaxyMapUI.webbStops` lists them in flight order.
- [x] `NebulaVolumeSpec.sheet` (since replaced by point clouds, CB): the picture as one thin sheet,
  crossed once per ray (fixed-point hit on a noise-warped surface), instead of the ray-marched
  thick layer.
  - The thick layer smeared sharp pictures radially, since every step samples the picture at its
    own xy.
  - `'shell'`: front and back of a sphere (r 0.85), half the light each (Cas A).
  - The photo's atlas tile is optional: a Webb view arrives only with its sharp picture (setPhoto).
- [x] `sim/flightPath.ts`: the shot. Legs use van Wijk & Nuij's zoom-and-pan (`zoomPan`), then 10 s
  at each stop from the Sun's side, pushing in 3.4 → 1.8 radii and swinging ±20° (now 4.2 → 2.6
  and ±29°: CB).
  - The first version, a log-distance bump, spent about a second zoomed out and lurched.
- [x] `app/webbFlight.ts`: drives the camera with `GalaxyView.drive()` (the controls are off).
  - `galaxy.cinematic` hides the labels, catalogue points, exoplanet rings and extras.
  - It shows name cards (`webbCard`); Esc, a click or Stop ends it; `seek(t)` exists for checks.
  - Record: each frame is drawn after render into a fixed-size 2D canvas with the card and credit,
    captured with `VideoRecorder`, and saved as astrarium-webb-flight.webm.
- [x] Search: "<name> (Webb)" with aliases (PMR 1, Green Monster, L483, NGC 6537), and "Webb flight"
  (action `webbFlight`). Tests: tests/webb-flight.test.ts.
- Checked headless: every stop shows its picture, card and credit; recording saves a video; no
  console errors.
- Ideas: PMR 1's MIRI picture as a second layer; more Webb views (Southern Ring, Butterfly, NGC
  1514, Ring); the measured 3D model of Cas A (Milisavljevic & Fesen 2013) in place of a sphere.

### BZ. Gaia DR4's planet candidates
Item 3 of the user's Gaia DR4 list. Branch `claude/gaia-planets`.
- [x] `scripts/build-gaia-planets.mjs` → `public/data/gaia-planets.json` (compact rows: `fields` +
  `rows`). Source: `gaiadr4.gaia_exoplanet_candidates` (9,595 rows; ids Gaia-ASOI = astrometry,
  Gaia-TROI = transit, Gaia-RVOI = radial velocity), minus REJECTED/SPURIOUS, one entry per star
  (9,482 stars, 9,413 with a distance: 3,614 planets, 5,514 brown dwarfs, 285 heavier or unmeasured;
  14 stars list the same planet twice).
  - Joins by source_id, 300 ids per query (`gaiaRowsFor` in gaia-tap.mjs). Joining the tables in one
    ADQL query times out.
  - Orbits come from `nss_two_body_orbit`, `nss_two_body_orbit_supp` and `nss_multiple_orbits` (two-orbit
    fits and orbit + acceleration fits; Gaia-9 and Gaia-14 are there) and, for candidates whose row
    names a DR3 solution ("DR3 Orbital", "DR3 SB1"; about 60, Gaia-5b among them), `gaiadr3.nss_two_body_orbit`.
    DR3 gives Thiele–Innes constants: α and i come from k₁ = α(1 + cos i), k₂ = α(1 − cos i). The orbit
    used is the solution type the candidate row names; of a two-orbit fit, the lighter companion.
    (DR4's own two-orbit fit for Gaia-5 has 76- and 96-day orbits, not the published 359 days.)
  - **`solution_id` is not unique per orbit in DR4**: it names a whole family of solutions (one value
    for every Orbital solution). Masses (`nss_masses`) are matched to the orbit by
    `combination_method` and by the mass nearest the one worked out from the orbit.
  - Companion mass: Gaia's `m2` where given; otherwise the dark-companion mass from the photocentre
    orbit (α / ϖ = the star's own orbit, with the star's mass and the period), which is the low end of
    Gaia's range. SB1 orbits give m sin i. Transits give the radius from the depth and the star's
    radius.
  - The star's mass and radius are in `ap_xp` (`mass_flame`, `radius_flame`, else `radius_gspphot`),
    not in gaia_source.
  - Planet below 13 M_J, brown dwarf 13–80, "star" above, "unknown" without an orbit (most of the
    acceleration and jerk solutions).
  - Checked: Gaia-4b 581 days and 11.2 M_J (Stefansson et al. 2025: 571 days, 11.8 M_J); Gaia-5b
    358 days, i 129.7°, 22.5 M_J (paper: 358.6 days, 129.7°, 20.9 M_J); Gaia-1b and Gaia-2b come out at
    1.2–1.3 R_J from their transits. The dark-companion masses are typically 1.2× Gaia's m2_lower.
- [x] `src/sim/gaiaPlanets.ts`: `loadGaiaPlanets`, `candidateFacts` (the card), `describeCandidate`,
  `loadCandidateSystem` (the star and its companion on Gaia's period, eccentricity and tilt).
- [x] Galaxy Map: layer `candidates` (`showGaiaPlanetsOnMap`; planets green, brown dwarfs amber, the
  rest grey; confirmed planets and the 40 nearest candidate planets labelled), checkbox
  `opt-real-candidates` (Layers → Stars), target `{ cand }` (pick, card, Enter, back from the Sandbox,
  travel names). Hidden in the non-visible wavelengths.
- [x] Search: `candidateEntries` (Gaia's ids, the confirmed name, "<known system> (Gaia)",
  "Gaia DR4 <source id>"); action `candidate` selects the card.
- Tests: tests/gaia-planets.test.ts.
- Gotcha: `npm ci` deletes `node_modules/.cache/gaia/`. Don't run it while a build script is using
  the cache.
- Next on the user's Gaia DR4 list: RR Lyrae and Miras (`vari_rrlyrae`, `vari_long_period_variable`),
  then binaries, flares and alerts, M31/M33/LMC/SMC members (`m31_m33_members`, `lmc_smc_members`),
  quasars (`qso_candidates`, `gaia_crf4`), lenses (`grav_lens_*`) and microlensing
  (`vari_microlensing`).
- Asked next (2026-12-15): a "Webb flight" through JWST pictures of the Crab, Cassiopeia A, Lynds 483,
  the Red Spider (NGC 6537) and PMR 1. Done: see CA.

### BY. The sky in other wavelengths (Sky tab)
The user asked "Can we see everything in diff em spectra". First step: the Sky tab.
- [x] `scripts/build-sky-bands.mjs` builds 10 maps of 2048 × 1024 into `public/data/sky-bands/`
  and `public/data/sky-bands.json`. The microwave band reuses `textures/cmb.jpg`. Every map is
  galactic equirectangular: u = l / 360°, b = +90° at the top, the same as cmb.jpg.
  - Source: the CDS hips2fits service. It takes the map's centre in ICRS, so the Galactic Centre's
    RA/Dec is passed. Its maps have l increasing to the left, and `sourceColumn` converts them.
  - Colour surveys (IRIS, unWISE, Fermi) are used as the archive's own JPEG. Single-band FITS maps
    (408 MHz, HI4PI, CO, WSSA 12 µm, Hα, GALEX NUV) get an asinh stretch through a colour ramp.
  - X-rays: Snowden's ROSAT diffuse maps from SkyView (R1+R2, R4+R5, R6+R7 as RGB). Rejected:
    CDS's RASS FITS (photon counts, almost all 0) and the IRAP count-rate map (ROSAT's scan circles
    dominate).
  - Left out:
    - the Mellinger optical mosaic and ESA's Planck HiPS ("all rights reserved");
    - 2MASS and AllWISE colour (too dim at this scale), replaced by unWISE and WSSA;
    - GALEX's colour map (a patchwork where one detector was off), replaced by its NUV band.
- [x] `SkyView.setBand(texture | undefined)`: a sphere at R_BAND = 4.6, between the dome and the
  stars.
  - The shader turns each scene direction into l, b with uToGal = (M · G)ᵀ. M is skyMatrix; G's
    columns are galactic basis vectors in ecliptic (galacticToEcliptic).
  - The texture has no mipmaps, or the seam at l = 0 would show.
  - While a band shows: daylight is ignored, stars dim to 15%, nebula photographs, catalogue
    outlines and labels hide. Thousands of faint outlines and labels along the plane added up to a
    white stripe.
- [x] UI: `#sky-band` select and `#sky-band-info` in the Layers pane; `SkyUI.showBand`.
- Tests: tests/skyBands.test.ts covers:
  - the files and credits;
  - the plane brighter than the poles in six bands;
  - the LMC in hydrogen and infrared, Vela in X-rays, and Orion in Hα.
- [x] Then "Put it in Galaxy Map and Universe views also":
  - `src/sim/bandLayers.ts`: per band, `GALAXY_BANDS` (layers kept; stars, glow and dust
    brightness and tint; `dustGlow` where the dust emits; which pair of giant `bubbles`) and
    `COSMOS_BANDS` (layers kept; galaxy brightness; `cmb` boost). Each has a note.
  - `src/app/wavelength.ts` (`WavelengthUI`): the `#galaxy-band` and `#cosmos-band` selects.
    - A layer shows when its checkbox is on AND the band keeps it.
    - It reapplies after each checkbox's own listener (input.ts). While a band is on, it also
      reapplies every 0.5 s from the frame loop, so layers that load later obey it. Not during
      cosmic history's before-the-first-stars hiding.
  - GalaxyView:
    - `bandLook` is applied in `updateVolumes`.
    - The point shaders gained `uTint`. The dust shader's `uTint` is its colour: near-black, or
      the glow colour in the infrared.
    - `GalacticBubbles.only` shows just the Fermi or the eROSITA pair.
  - CosmosView:
    - `setGalaxyBrightness(k)` scales the galaxy points, the web points and `GalaxyShapes` gain.
    - `cmbGlow` multiplies the afterglow's opacity from inside it.
  - Tests: tests/bandLayers.test.ts.
- [x] Then "I can't switch between diff EM spectra in Universe and Galaxy?": on a phone the menu
  sat in a closed pane under a long paragraph.
  - Added an on-screen switch, `#band-chip`, under the view tabs. It shows in the Galaxy Map and
    the Universe only (App.setView), and is outlined while a band other than visible light is on.
  - The band's note shows under the switch (`#band-chip-note`) for 12 s; tap it to hide it.
  - One band now applies to both maps (`WavelengthUI.setBand`), from the switch or either pane.

### BX. What Webb (JWST) adds
The user asked "Did we use JWST?" and then listed what was missing. Done on branch `claude/jwst`:
- [x] Record holder: MoM-z14 (z 14.44, Naidu et al. 2025) is in `RECORDS` of
  `scripts/build-deep-universe.mjs`. JADES-GS-z14-0's note now says it held the record until 2025,
  and its redshift is the ALMA [O III] one (14.1796).
- [x] Galaxy catalogues: `scripts/build-jwst-galaxies.mjs` turns the DAWN JWST Archive NIRSpec table
  (v4.4, CC BY 4.0) into `public/data/jwst-galaxies.json`.
  - It keeps grade-3 redshifts only (19,159 galaxies) in 39 fields; the well-known ones are named
    (NAMED).
  - Drawn by `cosmicShapes.setJwstGalaxies`, coloured with `redshiftColour`.
  - It fades in from 150 Mpc out. Toggle: `opt-cosmos-jwst`.
- [x] Little red dots: `scripts/build-little-red-dots.mjs` builds `public/data/little-red-dots.json`
  from Kocevski et al. 2024, Table 3 (341 dots, 39 of them with spectroscopic redshifts).
  - Drawn as larger red points with one label per survey. Toggle: `opt-cosmos-lrd`.
- [x] Exoplanet atmospheres: `src/sim/jwstAtmospheres.ts` (18 planets, each with its papers).
  `bodyPanel.updateBodyWiki` adds rows for "Webb (JWST) found", "What it means" and "Source".
- [x] Webb photos: the Pillars of Creation (ESA/Webb weic2216a) are laid into the Eagle Nebula's
  volume.
  - Build: `scripts/build-webb-insets.mjs` reprojects the picture into a 4.2′ galactic square. It
    fills the area outside Webb's footprint from the ESO photo. The entry gets `inset` = { name, file,
    rect (in the parent photo), cover (Webb's footprint: a centre and two half-axes), credit }.
  - Helpers shared with build-nebula-photos now live in `scripts/lib/sky-photo.mjs`.
  - Render (`nebulaRaymarch.ts`): the close-up is a sheet at local z = 0 (`insetSheet`). Each ray
    adds it once, where it crosses the sheet.
    - The volume's own gas is removed under the footprint (`insetWeight`).
    - `gInsetFade`: it shows within about 50° of face-on and fades in from 16 to 8 times its width
      away. The user couldn't find it with a 3–6× distance fade: zooming in on the Eagle moves the
      camera towards the centre, which is in the sheet's plane, so it was seen edge-on.
    - Search: "Pillars of Creation" is its own result (`NEBULA_FEATURES` in `searchSources.ts`),
      flying to the close-up from Earth's side (`flyToPoint` already looks from the Sun at
      photographed nebulae).
  - Lesson: a close-up drawn as part of the volume blurs completely, from parallax. Up close the
    rays slant through the volume's depth, which is far larger than the inset. A thin volume needs
    more steps than the 72 budgeted, and turning off mipmaps didn't help.
  - [ ] Not possible yet: the Carina "Cosmic Cliffs" (NGC 3324 has no nebula volume, and Carina's
    photo stops about 1.2° short of it) and the Tarantula (the LMC has no nebula volumes). They
    need a nebula entry each first (build-nebula-images / build-nebula-photos).
- Tests: tests/jwst.test.ts (galaxy data, record holder, colours, atmospheres, little red dots,
  the Pillars footprint); tests/galaxies.test.ts (MoM-z14 is farther than JADES-GS-z14-0);
  tests/cosmology.test.ts (ages at z 14.44 and 14.18).

### BW. Checking the Milky Way's surroundings (Sagittarius Stream, distant outlines)
The user sent a phone screenshot of the Universe view around the Milky Way and asked whether it
is correct. Checked against the papers and in a headless render:
- [x] Correct: the Magellanic Stream's great circle (Nidever et al. 2008 pole; it crosses the south
  Galactic pole, trails 140°, with the Leading Arm 60° ahead) and Gaia–Enceladus (8–11 Gyr, about
  30 kpc; its shape is illustrative and labelled so). The long pale trail that seems to run past the
  halo toward Andromeda is the Sagittarius trailing arm (all within 117 kpc of the Sun), drawn in
  perspective.
- [x] Fixed, the Sagittarius Stream (`localStructures.ts`, `SGR_APOCENTRES`): the trailing
  apocentre was at stream longitude −170°, but Belokurov et al. (2014) measure it at Λ̃ = 170.5°,
  which is −189.5° going backwards along the trailing arm. The two apocentre distances (47.8 and
  102.5 kpc) are measured from the Galactic Centre, but they had been used as distances from the
  Sun. `sagittariusHeliocentric` converts them along each line of sight (R0 = 8.2 kpc).
  - Result: 51.9 and 95.0 kpc from the Sun. The apocentres are 99.2° apart seen from the Sun (the
    paper gives 99.3°) and 92.9° seen from the Centre (93.2 ± 3.5°). Both lie in the northern sky.
- [x] Fixed, stray lines: the outlines of the Quipu (orange), the Big Ring and the Giant Arc (blue)
  and the Hercules–Corona Borealis region lie hundreds of Mpc away or more. They used to show,
  unlabelled, while the camera sat by the Milky Way. They now fade out within about 3–12 Mpc of
  the Sun (`cosmicShapes.ts` update).
- Tests: tests/structures.test.ts (apocentre distances, the angles between them, north, each the
  farthest point of its arm).

### BV. Gaia DR4: the star data refreshed
Item 2 of the user's Gaia DR4 list. Every star dataset that came from Gaia DR3 now comes from DR4.
- [x] `scripts/gaia-tap.mjs`, the archive helper shared by the star scripts.
  - `gaiaQuery` runs each query in 32 slices of source_id (slices of sky). It checks every slice
    against a `COUNT(*)`, because a synchronous query can stop early without an error.
  - A slice that times out or comes back short is halved, down to depth 7. Finished slices are
    cached in `node_modules/.cache/gaia/<name>.parts/`, so a stopped run carries on.
  - Anonymous async jobs are cut off at 60 s, so they're no use for these queries.
  - `gaiaBinaryAstrometry` / `missingBinaries`: binaries whose fit comes from DR4's non-single-star
    tables (`astrometry_origin` = nss_acceleration_astro, nss_two_body_orbit, nss_multiple_orbits,
    nss_vim_fl) have a NULL parallax in gaia_source, so they are joined in. A star with several
    solutions keeps the most precise one.
  - Most orbit solutions are also copied into gaia_source, so the joined stars are deduplicated
    against the main rows.
- Distances are 1 / (parallax − `tentative_parallax_bias`), DR4's per-star bias (median −0.057
  mas). Stars with `unreliable_astrometry` = true are left out (mostly crowded-field junk).
  Temperatures come from `teff`. The epoch is J2017.5.
- [x] Stars within 100 pc (`build-stars-100pc.mjs`): 45,481 (was 44,529).
  - 3,338 of them are binaries from the NSS tables; 607 unreliable stars were dropped.
- [x] Nearby stars (`build-stars.mjs`): 1,438 of the 1,900 within 20 pc take DR4 distances and
  motions (1,434 from DR3 before).
  - Stars fitted as single stars with RUWE > 10 keep their catalogue values (274). Those are
    mostly hidden companions, where DR4 and DR3 can disagree by 6–26%.
  - Checked against DR3: parallaxes agree within 5% except for 9 stars. Alula Australis moved
    from 34.0 to 28.1 ly.
- [x] Galaxy Map stars (`build-gaia-bright.mjs`): 61,033 (was 61,673), 5,261 of them binaries from
  the NSS tables, 294 unreliable stars dropped.
  - Of these, 59,008 match a DR3 star: the median distance ratio is 1.000, with 90% within about
    6%. The median temperature fell from 5,011 K to 4,900 K (DR4's teff).
- Credits now say DR4 (README, `STAR_CREDIT`, gaia100, the Galaxy Map, notices). The other
  DR3 credits are third-party catalogues built on DR3 (Hunt & Reffert, Canbay et al.) and stay.
- Next on the list: planet candidates, RR Lyrae and Miras, binaries and flares, M31/M33/LMC/SMC
  stars, quasars and lenses.

### BU. Empty space, real bodies to place, launch at them
- [x] Presets `void` ("Empty space (nothing)", no bodies at all) and `impact-lab` (Earth alone,
  focused). The "loads every preset" test allows the empty one.
- [x] `src/sim/realBodies.ts`: `REAL_SPAWN_BODIES` (Sun at 4.6 Gyr, the planets, the Moon, Pluto;
  mass, kind, colour) and `freeRealName` ("Earth", then "Earth 2"). `SPAWN_TYPES` (shared.ts)
  gains them with `real` and a `heading` ("Real bodies", drawn as `.palette-heading` in the
  Add palette). `commitSpawn` names them with `spawnName` and uses the real colour and age.
- [x] `realBaseName` (solarSystemData.ts) strips " 2" and " (copy)", and `BodyVisual.lookName`
  uses it for the NASA maps, night lights, air and Saturn's rings, so copies look real.
- [x] Launch: a `moon` launchable (0.0123 M⊕, 5 km/s). The direction names follow the target's
  parent (the scene's ±x/±z for a body alone, updated when a Sun appears). The impact report
  gives one energy (the plan's), not the merge event's slightly different one as well.
- Tests: `tests/empty-space.test.ts` (both presets, names, kinds, look names, hits on a lone
  Earth from three directions, the Moon thrown at Earth at the real touching distance).
- Ideas: save a built scene as a named preset; a "place at real distance" option (Moon 384,400
  km from Earth) for the real bodies.

### BT. Launch something at any body
- [x] `src/sim/launch.ts` (pure): `planLaunch(sim, target, projectile, {speedKms, from, aim,
  leadYears, movingId})`.
  - Frame (`targetFrame`): forward along the target's motion about its parent (`parentOf`), toward
    the parent, and the orbit normal on the +y side; scene axes for a body that orbits nothing.
  - The start is `distance = speed × lead + contact` out along the approach direction, moving at
    the target's velocity minus `speed`. Lead time counts to the surface (drawn sizes are big).
  - Shooting: a ghost `Simulation` with the target and its 16 strongest pulls (collisions off),
    500 slices. Closest approach is the two-body periapsis about the target when it falls inside a
    slice (straight-line sampling missed by 5–15%). Newton on the two sideways offsets
    (finite-difference Jacobian, then Broyden), at most 10 flights; about 5–40 ms.
  - The miss is measured at closest approach: its sideways direction and its full length (the
    target's pull bends it, so the plane square to the approach is the wrong one).
  - Contact uses `contactDistance`: asteroids and comets meet planets at real sizes. Tides use the
    new `Simulation.tearsApart` (the `resolveTides` rule), so a copy of Jupiter thrown at Earth is
    forecast as Earth torn apart (7.95 days planned, 7.93 flown).
  - `LAUNCHABLES`: real-size impactors (rock at 3–3.3 g/cm³, comet at 0.6) and kinds of body.
  - `describeImpact`: nearest yardstick (Hiroshima … Chicxulub ≈ 10⁸ Mt) and the share of the
    target's binding energy (3GM²/5R at its real radius). `formatEnergy`, `bigNumber`.
- [x] `src/app/launch.ts` (LaunchUI): the `<details id="launch-panel">` in the body panel. Replans on
  change and once a second while time runs; draws the course relative to the target, where the
  target is now (the spawn preview line). Launch: `mutate`, follow the target, time scale so it
  arrives in ~12 s, then reports the merge/shatter/disrupt event. Hidden in kpc–Myr scenes and in
  challenges.
- Tests: `tests/launch.test.ts` (every approach hits Earth when planned, a real-size near miss
  over a month at 5 radii, the Sun, a moon, the real Mars, the Jupiter tidal disruption, the words).
- Ideas: pick the impact site (latitude/longitude) on the target; a crater and global-effects
  summary for Earth; launch a swarm (a rubble pile or a comet's fragments, like Shoemaker–Levy 9).

### BS. Phoenix A
- [x] `build-famous-objects.mjs` adds the Phoenix Cluster's central galaxy as "Phoenix A" (position
  from SIMBAD, `2MASX J23444387-4243124`, 0.002° from the cluster), with its black hole
  (`bh: { mass: 1e11, estimate: true }`, Brockamp et al. 2016, A&A 585, A153, whose abstract says
  "it might have a mass of the order of 10¹¹ M☉") and a type 2 quasar nucleus (`cl: 'Q'`,
  `sp: 'Q2'`, Ueda et al. 2013, ApJ 778, 33).
- [x] `BlackHoleMass.estimate`: such a mass is never called measured. The card says "perhaps",
  as does search; the nucleus tip says it is a model estimate.
- [x] `agnParams`: a type 2 quasar (class Q) without a magnitude gets quasar brightness (10⁴⁶
  erg/s), not a Seyfert's, so its broad-line clouds sit well outside a 10¹¹ M☉ horizon. It is
  described as "a type 2 quasar".
- Tests: `tests/phoenix-a.test.ts`.

### BR. Gaia DR4's black holes
Gaia DR4 came out on 2026-12-02; the archive's TAP service has the `gaiadr4` schema. (The tables
named `gum_*` and `gaia_source_simulation` are simulations: don't use them.)
- [x] `scripts/build-gaia-black-holes.mjs` → `public/data/gaia-black-holes.json`: the 26 rows of
  `gaiadr4.bh_two_body_orbit` that Gaia named (Gaia-BH1 … BH26) and didn't refute.
  - Distance: 1 / (parallax − `tentative_parallax_bias`); the bias is about −0.05 mas.
  - `m2` is the black hole (with `m2_lower`/`m2_upper`), `m1` the star.
  - `t_periastron` is in days from **J2017.5** (JD 2457936.875), DR4's reference epoch, not
    J2016.0 as in DR3. Gaia BH2 confirms it: DR3 and DR4 then agree within 4 days.
  - The star's type: the table's notes say "White Dwarf" (BH21) or "sdB" (BH6, BH10). Otherwise
    the dereddened colour and absolute magnitude decide: a red giant when BP−RP > 0.7 and M_G < 3
    (BH2, BH3, BH15), else A/F/G/K from BP−RP.
  - The descriptions' superlatives (nearest, heaviest, tightest, widest, most eccentric) are
    computed from the data.
- [x] `mergeCompactObjects`: the papers' Gaia BH1–3 keep their values (their radial velocities pin
  the masses better) and gain DR4's periastron time, tilt, source id and mass (`gaiaMass`).
- [x] `loadBlackHoleSystem(sim, o, date)` puts the star on its orbit for the date
  (`companionTrueAnomaly`). White dwarfs are white dwarfs; a hot subdwarf is a blue-white
  0.45 M☉ star.
- [x] Galaxy Map card (`blackHoleFacts`): mass range, the star's type, orbit, tilt, source id and
  earlier publication. Search adds "Gaia-BH21" and "Gaia DR4 <source id>".
- Tests: `tests/gaia-black-holes.test.ts`.
- Next Gaia DR4 items (in the user's order): refresh the star data to DR4, Gaia's planet
  candidates (`gaia_exoplanet_candidates`, 9,595), RR Lyrae and Mira variables, then binaries,
  flaring stars, alerts, M31/M33 and Magellanic Cloud stars, quasars and lenses.

### BQ. Every known moon
- [x] `scripts/build-moons.mjs` → `public/data/moons.json`: the 432 moons in JPL Horizons that aren't
  in `solar-system.json` (460 in all: Jupiter 115, Saturn 292, Uranus 29, Neptune 16, Pluto 5).
  - List: Horizons `COMMAND='MB'`, satellite ids 301–998 plus the provisional 5xxxx–9xxxx ids that a
    numbered moon doesn't alias. "S2023_S60" becomes "S/2023 S 60" (zero padding dropped).
  - Orbits: mean elements fitted as in `build-solar-system.mjs`. Two fixes were needed:
    - On near-circular orbits (e < 0.05) the periapsis can soak up the whole orbital motion
      (S/2009 S 2 came out with n ≈ 0). If its rate exceeds 5% of the mean longitude's, it is
      held fixed. Eccentric irregulars really do precess fast under the Sun, so they keep theirs.
    - Daphnis's Horizons ephemeris ends on 2018-01-17: elements from the last covered day, with
      a `note` shown in the body panel. Neptune's three ~25-year moons keep osculating elements.
  - Kerberos and Styx are relative to the Pluto–Charon barycentre (`500@9`, `barycentric`), like
    Nix and Hydra.
  - Sizes: JPL's satellite physical-parameter table (46 measured moons), otherwise Wikipedia's
    "Moons of …" tables (diameter, group, discovery year; `radiusEstimated` unless the cell shows
    ± or ×). Names match on a normalised key (footnote marks, zero padding, split words).
    S/2009 S 2 has no size. Masses are estimated at 1.3 g/cm³.
  - Horizons responses are cached in `node_modules/.cache/horizons`. A cold run takes about an
    hour (the 20-year sample queries are slow).
- [x] `parseSolarData(…, moons)` merges them into `SolarData.bodies`, so `loadMoonSystem` gets every
  moon. Unlisted colours: light grey for measured moons, dark for brightness-sized ones.
- [x] `Simulation.testMass` (saved with the scene): lighter bodies are test bodies. They feel heavy
  bodies but pull on nothing, not on each other, and not on particles. The tree/direct choice
  counts heavy bodies only.
  - Moon systems use 1e-12 M☉, which keeps every large moon plus Himalia, Puck, Sycorax, Proteus,
    Larissa and Galatea.
  - Without it, Saturn's 294 bodies switched to the tree code, whose step (radius ÷ acceleration)
    crawled with kilometre-sized moons: 0.25 days took 55 s. With it, about 1.4 simulated days per
    second, against the 0.08 the scene needs.
- [x] Search (`moonEntries`): every moon by name, designation or IAU label ("JLVII"), "moons of
  Uranus" lists them biggest first. It opens the planet's system following the moon.
- [x] Body panel:
  - "Radius (from brightness)", group, discovery year, and the orbit note.
  - Real moons are labelled "Moon", not "Asteroid" (`isRealMoon`).
  - Provisional moons link to the Wikipedia list.
- Tests: `tests/moons.test.ts`.
- Still to do for the Solar System: every numbered asteroid above 10 km.

### BP. Licence, copyright and legal
- [x] `LICENSE`: © 2026 Bhanu Prakash, all rights reserved. Free personal, educational and
  non-commercial use of the published app; anything else needs written permission. No warranty,
  limitation of liability, Indian law. Third-party material keeps its own licences, and
  ShareAlike-derived datasets stay ShareAlike.
- [x] `scripts/build-notices.mjs` writes `public/THIRD-PARTY-NOTICES.txt` (package licence texts,
  README data credits, texture credits) and copies LICENSE to `public/LICENSE.txt`.
  `tests/legal.test.ts` fails if either is stale.
- [x] ⋯ → ⚖️ Legal (`app/legal.ts`): copyright, disclaimer, privacy (what stays on the device,
  what the optional online features send), credits, and the full licence and notices on demand.
- [x] package.json files: author Bhanu Prakash, license UNLICENSED; the desktop build sets the
  copyright. The website has a matching legal page (bhanuastro.in/legal/).

### BO. Fly through a wormhole
- [x] `sim/wormhole.ts`: the Interstellar ("Dneg") wormhole of James, von Tunzelmann, Franklin & Thorne
  2015 (Am. J. Phys. 83, 486): r(ℓ) with throat radius 1, half-length a and lensing width M.
  `traceRay` integrates the null geodesics (RK4) and `rayTable` gives, for each angle ψ from the
  outward axis, the side a ray ends on and its angle φ. Tests in `tests/wormhole.test.ts`.
- [x] `sim/wormholeWorker.ts` computes the tables off the main thread (35–60 ms each at 1,024 rays).
- [x] `render/wormholeView.ts`: a full-screen shader bends each pixel by the table between two cube
  maps. The home sky is the real bright stars plus a soft Milky Way band; the far sky is
  `CosmosView.captureSky` from beside the galaxy, with labels and drawn outlines hidden.
- [x] `app/wormhole.ts`:
  - "🕳️ Wormhole here" on any galaxy card; search "wormhole" goes to Andromeda.
  - The camera stays on the axis. Crossing the throat swaps the skies and turns the camera half
    around, so forward stays forward.
  - Sliders for position, lensing width and throat length; "Step out" puts the Universe camera
    beside the galaxy.

### BN. Visit everything, part 1: stars up close
- [x] `sim/starSize.ts`: `estimateStar(V, B−V, pc)` gives temperature (Ballesteros), luminosity
  (Flower 1996 bolometric correction with the Torres 2010 coefficients), radius (Stefan–Boltzmann),
  a typical mass and a type. Checked against published radii in `tests/star-size.test.ts`.
- [x] Every named bright and nearby star found by search opens a card (`showStarCard`): its
  estimated type, temperature, size and luminosity, and "See it up close".
- [x] Famous stars:
  - Estimated from SIMBAD V and B (`star: true` in `build-famous-objects.mjs`).
  - Published values where dust spoils the estimate: Eta Carinae, the Pistol Star, the Garnet
    Star, Rho Cas, plus RR Lyrae, which has no V in SIMBAD.
- [x] `loadStarToScale`:
  - Giant or star by radius.
  - The Sun on a circle clear of both surfaces.
  - Wording that fits small stars.
- [x] Part 2, star clusters:
  - Every catalogued cluster found by search opens a card (`showClusterCard`) with "Enter the
    cluster". It runs `loadRealCluster`: a Plummer sphere with the real half-member radius, Gaia's
    member count (up to 2,000) and the real age, so dead stars are already giants or white dwarfs.
  - Globulars draw 2,000 stars, with `gravityScale` raised to their mass (M/L ≈ 2).
  - `cardAction` replaces `upClose` and is shared by all card buttons.
- [x] Part 4, galaxy clusters:
  - Every Universe-tab cluster now has "Enter the cluster" (`enterGalaxyCluster`).
  - `sim/galaxyCluster.ts` picks catalogued members within 2 Mpc and ±3,000 km/s, with 3σ velocity
    clipping. It places them at their real sky positions and line-of-sight speeds (depth drawn).
    The virial mass comes from the Heisler–Tremaine–Bahcall projected estimator, split by K light.
  - Clusters beyond the catalogues get an illustrative swarm. Coma checks out: σ ≈ 1,000 km/s,
    M ≈ 10¹⁵ M☉.
- [x] Part 3, the label-only structures (`sim/structures.ts`, `render/cosmicShapes.ts`,
  `render/localStructures.ts`):
  - Every structure found by search or by its label opens a card (`selectStructure`): type,
    distance, size, what it is and how it is drawn (`STRUCTURE_SHAPES` in `app/cosmos.ts`).
  - Huge-LQG: `scripts/build-huge-lqg.mjs` links SDSS DR7 quasars (VII/260; 1.0 ≤ z ≤ 1.8,
    i ≤ 19.1) at 100 Mpc from the paper's first quasar and gets exactly Clowes et al.'s 73.
    VizieR reads a centre like `162 +15` as sexagesimal: write `162.0 +15.0`.
  - Sloan Great Wall, Horologium–Reticulum, South Pole Wall: the Abell clusters with redshifts
    in each one's published region, drawn like Saraswati (`addMembers`: spanning tree, hull, dots).
  - Dipole Repeller, KBC Void, Eridanus Supervoid: bubbles (`voidBubble`, shared with Boötes).
    The KBC bubble is drawn fainter so it doesn't drown what is inside it.
  - CMB Cold Spot: a ring 10° across on the last-scattering sphere (it lands on the cold patch).
  - Sagittarius Stream (Majewski 2003 frame, Belokurov 2014 apocentres) and Gaia–Enceladus
    (an illustrative flattened r⁻³ cloud) are point clouds near the Milky Way.
  - R136a1 and WOH G64 have "See it up close" (`loadStarToScale`). The Tarantula has "Enter its
    cluster R136": `loadRealCluster` now takes `totalMass`, `maxStarMass` and `about`. Its mass
    function stops at 30 M☉, because the app's lifetimes (∝ M^−2.5) would already have killed
    heavier stars at 1.5 million years. Back returns to the LMC in the Universe tab.

### BM. Visit the Saraswati Supercluster
- [x] `scripts/build-saraswati.mjs` → `public/data/saraswati.json`:
  - The paper's selection: WHL clusters, z_sp (else z_phot), |Dec| < 1.26°, within 90 Mpc of Abell
    2631, using the paper's H0 = 70. That gives 49 clusters: all 48 of Table 1 plus one at the
    edge. The core is the 5 within 20 Mpc.
  - `CosmicShapes.setSaraswati` draws the clusters (core in gold), their spanning tree and a hull
    skin. `spanningTree` and `hullSkin` are now shared with the HCB wall.
  - Flying there stops 400 Mpc away.
- Next for "visit everything": the other label-only structures (South Pole Wall, Huge-LQG, the
  voids, the Sagittarius Stream, Gaia–Enceladus) could get the same treatment from their papers'
  member lists, and the famous stars could all get "See it up close".

### BL. What we missed, second pass (stars, nebulae, clusters, galaxies, structures)
- [x] `build-famous-objects.mjs`:
  - 13 more map objects (Eta Carinae, Rho Cas, the Pistol Star, WR 104, Zeta Oph, RR Lyrae, Chi
    Cyg, Hind's Crimson Star, the Garnet Star, Epsilon Lyrae, Arches, Quintuplet, Westerlund 1).
  - 18 more standalone nebulae.
  - `nebulaNames`: 9 catalogue rows named by SIMBAD position. Run after `build-nebulae.mjs`; the
    app applies them with `nameNebulae`.
  - `sky`: asterisms, searchable to the Sky tab (`famousSkyEntries`).
  - 10 more Universe objects.
- [x] `build-clusters.mjs` names the Christmas Tree, the Owl and Caroline's Rose. Westerlund 1 and
  the Coathanger matched the wrong Gaia clusters, so they are in the famous list instead.
- [x] `COMMON`: the Hamburger, Fireworks, Mice, Tadpole, Rubin's, Condor, Arp 273, Seyfert's
  Sextet, and the Cloverleaf and Twin quasars.
- [x] `COSMIC_STRUCTURES`: Saraswati, the Dipole Repeller, the KBC Void, the South Pole Wall,
  Eridanus, the Huge-LQG and R136a1, with positions from the papers (arXiv is reachable).
- Not done:
  - The Fox Fur Nebula (no reliable position).
  - The search-name gap: objects stored as "eps Eri", "51 Peg", "T CrB", pulsar numbers, "Fornax"
    and so on aren't found by their usual names. Fix it with Bayer and constellation abbreviation
    expansion in `ui/search.ts`, plus searchable scene bodies (moons, KBOs, interstellar objects,
    spacecraft) and Galaxy-map features.
  - The Solar System list (Chandrayaan-3, Aditya-L1, Mangalyaan, KBOs, comets).
  - Thor's Helmet shows the WISE catalogue's kinematic distance (6.2 kpc), not WR 7's (~3.7 kpc).

### BK. Famous stars up close
- [x] Famous map objects can have a `visit` block (`radiusSun`, `temperature`, `mass`, `ref`), set in
  `build-famous-objects.mjs`. So far: Stephenson 2-18 (2,150 R☉) and UY Scuti (1,140 R☉, at the
  Gaia distance).
- [x] Their card shows "See it up close →" (`btn-star-enter`, renamed while `famousShown` is set).
  It runs `visitFamous` → `loadStarToScale` in `presets.ts`: the giant at its real radius with
  real sizes on, and the Sun to scale orbiting at 1.6 R. The radius is set explicitly and is kept
  unless the viewer toggles Real sizes.
- [x] `kindLabel`: giants of 8 M☉ and more read "Red supergiant", and Cepheids read "Yellow
  supergiant (Cepheid)".

### BJ. What we missed: Messier, galaxies, deep universe, around the Milky Way, stars, nebulae
- [x] All 110 Messier objects can be found by M number (test in `tests/search.test.ts`):
  - `build-clusters.mjs` names the 17 missing open clusters. It now asks SIMBAD one object at a
    time and falls back to name and position when SIMBAD can't print an identifier list (M36).
  - `build-galaxies.mjs` names anonymous or non-NGC 2MRS rows after an OpenNGC galaxy within 1′
    (4,284 galaxies: the Antennae, NGC 4889/4874, …), keeps the survey name as a 10th field
    (`surveyName`, so AGN hosts still match), and labels Messier galaxies with their M number.
    When HyperLEDA is unreachable (it was, all day on 2026-11-24) it keeps the last build's
    position angles.
  - `COMMON` in `sim/galaxies.ts` is keyed by NGC number for Local Volume Messier galaxies.
- [x] `scripts/build-famous-objects.mjs` → `public/data/famous-objects.json`, loaded by
  `sim/famous.ts`:
  - `map`: stars and objects, a labelled layer on the Galaxy Map (`showFamousOnMap`) with a card
    (`showFamousCard`).
  - `nebulae`: appended to `loadNebulae()`.
  - `cosmos`: galaxies, clusters, the Einstein Cross and Earendel in the Universe tab, with
    `label`, `aliases` and `noVisit` on `LocalGalaxy`.
  - The low-velocity Virgo Messier galaxies (M59, M85, M86, M89, M90, M91, M98) sit at the
    cluster's 16.5 Mpc.
- [x] `COSMIC_STRUCTURES` gained `kind` and `note`: Sagittarius Stream, Gaia–Enceladus, Tarantula
  Nebula, WOH G64, CMB Cold Spot.
- [x] Search fixes:
  - A catalogue number that is a whole word ("M1") beats prefixes (M10, M100).
  - "M 2" reads as m2, but Minkowski's "M 1-4" stays as it is.
  - Short kind words ("a") no longer match any query.
  - Search closes stale cards.
- [x] Retried once VizieR was back:
  - `build-galaxies.mjs` ran with live HyperLEDA, and every angle matched the fallback.
  - `build-deep-universe.mjs` attached 250 more AGN to their (newly named) host galaxies.
- [x] Solar System, from Horizons in `build-solar-system.mjs`:
  - Ryugu, Kamoʻoalewa, 2010 TK7, 2020 XL5, NEOWISE and Tsuchinshan–ATLAS.
  - The last is hyperbolic (e = 1.0002): `stateFromElements`, `elementsFromState` and
    `relativeState` now handle e > 1.
  - Checked against Horizons vectors on 2027-03-15 (`tests/solarsystem.test.ts`).
  - Named small bodies are searchable from anywhere (`smallBodyEntries`). The preset action's
    `focus` selects and follows the body.

### BI. Close buttons, Sky-tab star search, the hidden star (Easter egg)
- [x] ✕ on the Universe galaxy card (`cosmos-galaxy-close`) and the Galaxy map star card (`star-close`).
- [x] Search from the Sky tab turns the sky to the object (`inSkyAction` in `ui/searchSources.ts`)
      and rings it (`SkyView.markTarget`); from other tabs it still flies to the Galaxy map.
- [x] Easter egg: a hidden star named "Bhanu Prakash" ("light of the Sun"), named for the app's
      maker. `BHANU_PRAKASH_SEED` (14802, a 5,901 K G star with 7 planets, 2 temperate, a belt) in
      `procgen/starSystem.ts`; `BHANU_PRAKASH_STAR` in `procgen/galaxy.ts` puts it in the Milky Way
      map's last star slot, 108 ly from the Sun at l 45°, b +10°. It is found only by a search that
      starts with "bhanu" or "prakash" (`secretStarEntry`). Tests: `tests/easter-egg.test.ts`.

### BH. The rest of "what did we miss" (except the Sky view)
- [x] scripts/build-galactic-extras.py → galactic-extras.json (33 kB): S-stars (VizieR
  J/ApJ/837/30 table3), HVS (J/ApJ/751/55 table1, classes HVSs/pBHVSs/pHVSs; S5-HVS1 by hand),
  Radcliffe Wave (Dataverse F98QHY, every 5th point), Local Bubble (Dataverse RHPVNC, HEALPix ring
  nside 128, r_in_lmax-10, on a 72 × 37 grid; ang2pix ring written out). sim/galacticExtras.ts
  (+ NANOGRAV_15YR, 68 names), loaded at start (main.ts) for the scene.
- [x] sim/sStars.ts + preset `sgr-a-stars` (Milky Way core target now opens it; the old
  `core` preset is "Galactic Core (illustrative)"). a(AU) = a″ × R0(pc). Test flies S2 through
  periapse: 105–135 AU, 7,000–8,300 km/s.
- [x] render/galaxyExtras.ts (Galaxy map, MW only): Local Bubble mesh, Radcliffe Wave line coloured
  by vz, HVS with outward arrows (1,000 km/s = 10 kpc), S5-HVS1's dashed path from Sgr A*, NANOGrav
  rings (66 of 68 found in the ATNF list). Checkboxes opt-real-neighbourhood / -hvs / -nanograv.
  "Pillars of Creation" alias on M16 (searchSources NEBULA_NICKNAMES).
- [x] cosmology.ts: ageAtScale, scaleFactorAtAge, hubbleAt, compositionAt, decelerationAt,
  ACCELERATION_START_A (z ≈ 0.63, 7.7 Gyr). app/cosmicTime.ts (History pane): log slider afterglow →
  today, linear → 30 Gyr; cosmosView.setScaleFactor scales the scene, hides labels when crowded and
  everything but the CMB before the first stars (0.18 Gyr).
- [x] Deep fields: HUDF sightline (cosmicShapes) + COSMIC_STRUCTURES entries (HUDF, SMACS 0723).
  FRBs: scripts/build-frbs.mjs → frbs.json (32), sim/frbs.ts, cosmicShapes.setFrbs, opt-cosmos-frbs.
- [x] outerSolarSystem.ts: Planet Nine's orbit (a 380, q 300, i 16°, Ω 100°, ω 150°; dashed,
  "hypothetical") and the zodiacal cloud (12,000 points, n ∝ r^−1.3, fan).
- [x] sim/impacts.ts: Chicxulub and Shoemaker–Levy 9 presets (true scale). simulation.ts: merges
  of a small body (< 10⁻³ of the other) report megatons (`impactMegatons`, `formatMegatons`);
  `plungesIn`: bodies under 10⁻¹² M☉ already on a collision course aren't tidally disrupted
  (SL9's fragments would otherwise break up at 118,000 km).
- Tests: tests/missed-features.test.ts.

### BG. Stars go to the galaxy map; real double stars
- [x] scripts/build-stars.mjs: named bright stars get their HYG distance (pc) as a 7th field (357
  of 358; stars-near.json byte-identical after the rebuild). BrightStar type extended.
- [x] nebulae.ts `eclipticToGalactic` (inverse of galacticToEcliptic). searchSources.starEntries:
  stars → `map` action (l, b, dKpc, sizePc 1) instead of `sky`; only a star without a distance
  still turns the Sky tab. app/search.ts pins a found star (`galaxy.pin`: ring marker scaled up,
  a label with priority 1e6, cleared by `select`).
- [x] galaxyMap.showNamedStarsOnMap: the 357 named stars as a real layer, labelled with light-years.
- [x] sim/realBinaries.ts: Sirius AB, Alpha Cen AB (+ Proxima at 8,700 AU), Procyon AB, from
  published orbits, started at today's orbital phase (periastron epochs); REAL_BINARY_PRESETS are
  appended to PRESETS (Scenes pane and search). tests/real-stars.test.ts.

### BF. The Boötes Void; typo-tolerant search
- [x] sim/voids.ts: BOOTES_VOID (RA 222.5°, Dec +46°, cz 15,500, radius 3,100 km/s; Kirshner et al.
  1981, Wegner et al. 2019), `bootesVoid(H0)`, `voidCensus`: 2MRS galaxies in the void's part of the
  shell cz 12,400–15,000 (|b| > 10°) against the shell's density elsewhere, volumes by seeded
  sampling: 8 against ~33 (24%). cosmicShapes.setVoid (called from setWeb): rim-lit bubble, the
  survey galaxies inside picked out, the census label. The far half is beyond the survey.
- [x] ui/search.ts `nearWord` (Damerau–Levenshtein, same first letter, ≤1 edit, ≤2 for 8+
  letters, words of 4+): when a query has fewer than 3 matches, each word may be a near miss of a
  name or kind word (score 120). COSMIC_STRUCTURES aliases for the void (Great Void, the Great Nothing).

### BE. Gamma-ray bursts and the Hercules–Corona Borealis Great Wall
- [x] scripts/build-grbs.mjs → public/data/grbs.json: Greiner's GRB table (HTML rows split on
  `<TR VALIGN="TOP">`, 10th cell the redshift; uncertain ones dropped): 620 bursts [name, RA, Dec, z].
- [x] sim/grbs.ts: `HCB` (RA 255°, Dec +27.75°, 45°, z 1.6–2.1), `inGreatWall`, `greatWallCount`
  (by year; 14 of 44 by 2012 against 6.4 by chance, 20 of 83 today against 12.2), `loadGrbs`.
- [x] cosmicShapes: all bursts at their comoving distances (orange; the Wall's gold), the region's
  outline (45° rims at z 1.6 and 2.1, radial edges), two lines of counts; `opt-cosmos-grbs`.
- [x] cosmosView.flyToPoint: when the end point would be beyond 70% of the CMB radius, the camera
  comes round to our side, 35° off the line to us (so far structures appear as seen from Earth,
  not against the CMB from outside). The Great Wall's view is 11,000 Mpc.
- [x] The Wall's shape from its 20 bursts (`addWallShape`): Prim's minimum spanning tree (links),
  ConvexGeometry hull (rim-lit gold skin), and the largest member-to-member distance (6.4 Gpc,
  21 billion ly: the 45° region is wide; the papers' densest part is 2–3 Gpc). The region outline
  is now faint.
- [x] Search: a query whose words each match the name or the kind ("hercules structure") scores 300;
  structure kinds answer to "structure / superstructure / large scale"; COSMIC_STRUCTURES `aliases`
  (HCB). `lightYears` gives billions past 10⁹ ly ("16.6 billion ly").

### BD. Interstellar visitors, dark matter, the Milky Way's surroundings, giant structures
- [x] Interstellar objects: scripts/build-interstellar.mjs → public/data/interstellar.json (JPL SBDB,
  full precision; needs NODE_USE_ENV_PROXY=1 behind the sandbox proxy). sim/interstellar.ts
  `hyperbolicState` (hyperbolic Kepler, e sinh H − H = M). Loaded with the Solar System data;
  loadSolarSystemOnDate adds any within 130 AU (magenta; Borisov and 3I as comets). Events pane:
  "Watch it pass" loads 90 days before perihelion and follows it. Tests: perihelion dates, the
  discovery distances (1.22, 3.0, 4.5 AU) and v∞ (26.4, 32.3, 58.0 km/s). The body panel's
  forecast finds 3I/ATLAS's real 0.36 AU pass of Jupiter in March 2026.
- [x] render/cosmicShapes.ts (Universe): Zone of Avoidance (cones at b = ±10°, `opt-cosmos-zoa`),
  Quipu's run (means of its northern/southern clusters), the Big Ring (200 Mpc radius, face-on)
  and Giant Arc (1 Gpc, bowed), positions read off Lopez et al.'s figures (12.4° apart, as stated).
- [x] render/localStructures.ts: the Milky Way's NFW halo (billboard of the projected density,
  r200 217 kpc, c = 10) and the Magellanic Stream (7,000 points along Magellanic longitude 0 to
  −140°, Leading Arm to +60°, distance 50→100 kpc from models). render/bulletCluster.ts: mass (blue)
  and gas (pink) sprites after Clowe et al. 2006. `opt-cosmos-dark` toggles halo and Bullet Cluster.
- [x] render/galacticBubbles.ts (Galaxy view, Milky Way only): Fermi (7.7 kpc) and eROSITA (14 kpc)
  bubbles as pinched rim-lit ellipsoids; `opt-real-bubbles`.
- [x] COSMIC_STRUCTURES: new labels with `viewMpc` (label range viewMpc/4 … 10 × viewMpc); search
  kinds Supercluster, Large-scale structure, Dark matter, Gas stream. tests/cosmic-structures.test.ts.
- Note: the renderer uses a logarithmic depth buffer; new ShaderMaterials include the logdepthbuf
  chunks (each `#include` on its own line).

### BC. Laniakea from the CosmicFlows-4 velocity field
- [x] scripts/build-laniakea.py → public/data/laniakea.bin (0.8 MB): CosmicFlows-4 grids
  (Courtois et al. 2023, Zenodo 20653238, CC BY 4.0, md5-checked), 128³ over 1000 h⁻¹ Mpc,
  numpy axes (SGX, SGY, SGZ), velocity components (vSGX, vSGY, vSGZ) × 52 km/s. Both checked in
  the data: −∇·v tracks δ with r = 1.000 only in that order; the velocity at the centre matches the
  Local Group's CMB motion.
  - Attractor: pointer-following (26 neighbours) from the Milky Way's voxel to its loop.
  - Basin: RK4 streamlines (600 half-voxel steps) from every voxel within 250 h⁻¹ Mpc; those ending
    within 15 h⁻¹ Mpc of the attractor (pointer-following alone left flat faces along grid planes).
    1.95 × 10⁶ (h⁻¹ Mpc)³ vs Dupuy & Courtois 2023's 1.9 × 10⁶; attractor SG (−47, 8, 47) vs their
    (−62, −8, 39). The full field is used (their method); smoothing it, or a local/tidal split,
    gave other answers (everything drains into Shapley, or Ophiuchus becomes the attractor).
  - 3,000 flow lines (1,600 seeded in Laniakea, ∝ (1 + δ)^1.5), surface nets of the basin
    (Gaussian σ 1.1 voxel, two Laplacian passes), and the basin as a bit mask.
  - h⁻¹ Mpc → Mpc with h = 0.6766 (the map's H0), supergalactic → galactic → Universe frame.
- [x] sim/laniakea.ts (decode, load, `inLaniakea`), render/laniakeaView.ts (additive gold/blue
  flow lines brightening along their length, rim-lit golden skin, red "you are here" with label
  priority 1e6; fades in with distance). Layer checkbox `opt-cosmos-laniakea`. The structure label
  sits at Dupuy & Courtois's attractor (l 350.0°, b −2.8°, 109 Mpc), flies out 520 Mpc.
- [x] Tests (galaxies.test.ts) read the real file: volume, attractor, membership (Virgo, Fornax,
  Centaurus, Hydra, Norma, Pavo II in; Coma, Perseus, Shapley, Hercules out), search entry.
- The main CosmicFlows site (edd.ifa.hawaii.edu) fails TLS verification from the cloud sandbox,
  and projets.ip2i.in2p3.fr dropped connections; Zenodo worked. The published watershed grid
  (on the IP2I site) was not used: the basin is recomputed from the velocity field instead.

### BB. Radio lobes face the camera
- [x] render/radioLobes.ts: each radio-survey picture was a fixed square facing the Milky Way, so
  orbiting a radio galaxy (Centaurus A) turned it edge-on into a thin streak. The vertex shader now
  turns each square by the smallest rotation from "facing the Milky Way" to "facing the camera"
  (Rodrigues; half a turn about its up axis when exactly opposite). From our direction it is
  unchanged; elsewhere it stays whole, its axis as near as possible to the true one. Only our
  projection of the lobes is known, so this is a stand-in, not a 3D model.

### BA. The edge of the Solar System; small bodies touch real surfaces
- [x] src/render/outerSolarSystem.ts (render only): the heliopause (a rim-lit stretched shell,
  nose at 120 AU towards ecliptic longitude 255.4°, latitude 5.2° (IBEX), tail 3× longer) and the
  Oort cloud (18,000 points, seed 1950: Hills cloud 2,000–20,000 AU with n ∝ r^−2.5, squashed
  towards the ecliptic; outer cloud 20,000–100,000 AU, n ∝ r^−3.5, spherical), with labels.
  Each fades in with the camera's distance from the Sun. systemView shows it when the scene is
  au-yr with a Sun and a Neptune (`showsOortCloud`), raises `controls.maxDistance` to 3 × 10⁵, and
  the app's `exitDistance` to 250,000 AU so the whole cloud can be seen before the Galaxy map.
- [x] body.ts `contactDistance`: comets and rocky bodies under `SMALL_BODY_MASS` (10⁻⁹ M☉, about
  Ceres) meet others at real radii, like spacecraft. Apophis "collided with Earth" in April 2029
  in the Solar System scene (Earth is drawn 0.02 AU wide); now it passes (about 290,000 km here,
  from catalogue elements; the Events flyby follows JPL's path to 38,000 km). Test in
  spacecraft.test.ts.

### AZ. AGN torus without box edges; labels that don't pile up
- [x] agn.ts: the torus is ray-marched inside a bounding box, but its density (exp(−(r−1)/2.2),
  flared upward) never reached zero before the box's walls, so the dust stopped there and the box
  showed: a square from above, a rectangle side on (phone screenshots of TON 618). The density
  now fades out over an ellipsoid at 55–92% of the box's half-sizes.
- [x] systemView.ts `declutterLabels`: labels whose (estimated) screen rectangles overlap keep
  only the most important one (selected or followed, then by mass): 16 "Nuclear star" names no
  longer pile up on TON 618.

### AY. Black-hole shadows stay black (phones)
- [x] postfx.ts: the bloom ran after the lens pass, so the disc's glow (the brightest thing on
  screen, right at the shadow's edge) filled the shadow with grey. On phones (smaller render, wider
  glow) TON 618 looked like a grey, half-lit moon. A SavePass keeps the image before the bloom and
  `shadowKeepShader` puts each shadow back after it (same edge as the lens pass, uniforms shared).
  Centre of the shadow at 10 r_s: (35, 34, 30) before, (0, 0, 0) now.
- [x] The tracer is Schwarzschild, so no disc light from inside 3 M (a = 0.9 put the inner edge at
  2.3 M); the g³ intensity and the redshift factor lost their floors (0.02 and 0.05), so deeply
  redshifted gas fades to black instead of glowing grey.

### AX. Point your phone at the sky
- [x] src/render/devicePointing.ts: `deviceQuaternion(alpha, beta, gamma, screenAngle)` turns
  W3C DeviceOrientation angles into the Sky camera's orientation (Euler YXZ of beta, alpha,
  −gamma; −90° about x; the screen's rotation about the view axis). `lookOf`, `trueAlpha`
  (absolute events as they are; iOS `webkitCompassHeading` → 360 − heading), `angleDiff`.
  tests/device-pointing.test.ts: upright phone facing N/E/S/W, tilt to altitude, screen rotation.
- [x] skyView.ts: `setPointing(q)` drives the camera from a quaternion (yaw/pitch follow it so
  `look` stays right); `headingOffset` turns the view about the vertical, and a sideways drag
  changes it while pointing (compass correction). The Moon-limb code is `updateMoonLimb()`.
- [x] src/app/pointSky.ts (PointSkyUI): the floating `#btn-sky-point` (only on `body.can-point`:
  coarse pointer and DeviceOrientationEvent). Asks `DeviceOrientationEvent.requestPermission()`
  where it exists (iOS, and newer Chrome), listens to `deviceorientationabsolute` (preferred) and
  `deviceorientation`; on iOS keeps a smoothed offset between the compass and the relative alpha.
  Slerp 0.25 against jitter. Sets now / real time / geolocation and holds a screen Wake Lock.
  Stops when the view changes or no reading arrives within 2 s.
- [x] Pointing mode is a clean, full-screen sky (first phone test: the outlines buried the stars
  and the About pane covered half the screen): it collapses the pane, hides the nebula and
  cluster outlines (restored from their checkboxes on stop), draws labels 1.6× (`setLabelBoost`),
  sets a 60° field, and shows `#sky-aim`: a crosshair plus a card naming what is under it
  (`SkyView.aimed(7°)`: Sun, Moon with % lit, planets with a faintness note for Uranus and
  Neptune, named bright stars when the sky is dark) and the facing direction (16-point compass,
  altitude).
- Checked headlessly with synthetic events (Pixel 7 and iPhone 13 emulation): N, E, S at 45°,
  W at 80°, and the iOS compass path all land within 0.05°. Not yet tried on a real phone.

### AW. Planck 2018 cosmology, spacecraft contact, publishing to stargazinghyderabad.com
- [x] cosmology.ts: Planck 2018 (H0 = 67.66, Ωm = 0.3111) plus radiation (Ωr = 9.1 × 10⁻⁵);
  integrals over the scale factor (finite at a = 0), so z = 10⁶ converges (it gave 1,168 Gly
  before). Age 13.79 Gyr; CMB_DISTANCE_MPC 13,880 (45.3 Gly, Planck's χ* ≈ 13,870);
  OBSERVABLE_RADIUS_MPC 14,161 (46.2 Gly). cosmosView draws the CMB at CMB_DISTANCE_MPC
  (was a hard-coded 14,000) and labels both distances; the 2MRS web and named galaxies use the
  same H0 instead of the catalogue file's 70.
- [x] body.ts `contactDistance`: ships and spacecraft (`probe`) meet a body's real surface, not
  its enlarged drawing, in collisions and in the forecast. JUICE's January 2029 Earth flyby
  (closest about 250,000 km here; Earth is drawn 1.8 million km wide) no longer counts as a
  crash (tests/spacecraft.test.ts).
- [x] .github/workflows/website.yml: copies each build into the website repository's
  astrarium/app/ (needs the WEBSITE_TOKEN secret).

### AV. Outbursts, nova eruptions and eclipses
- [x] src/sim/binaryCycles.ts:
  - dwarfNovaKind(types, period): WZ / ER / SU only below 3.2 h; U Gem (flagged SU) is UG.
  - dwarfNovaCycle: typical Tₙ (UG 50 d, ZC 20, SU 20 with 250-d supercycles, ER 4 / 45, WZ
    11,000), amplitude 0.7 + 1.9 log Tₙ, rise 1 d, plateau 2 d (super 12, WZ 20, fading 0.1 mag/d),
    decline 1 mag/d. peakRate is set so the disc's mean rate over a (super)cycle equals the
    transfer rate. magnitudeBelowPeak, discRate.
  - novaEruption: catalogue vmag / t3 / fwhm (ejecta = FWHM/2; typical −7.5, 30 d, 1,000 km/s
    otherwise), ignitionMass = 4πR⁴P/(GM) with P = 2 × 10¹⁹ and nauenbergRadius; classical:
    recurrence = ΔM/Ṁ; recurrent: the Ṁ needed for ~30 years. novaMagnitude (rise 1 d, 3 mag per
    t₃, gone 6 mag down), novaLuminosity, shellRadius, discSurvival (e-folds back in 20 days,
    illustrative).
- [x] presets.loadWhiteDwarfBinary: the dwarf-nova cycle starts one orbit in, a nova erupts half
  an orbit in; inclination from the catalogue (82° if eclipsing without one) sets the camera
  elevation (π/2 − i). TransferParams gains dwarfNova, nova, inclination.
- [x] render/massTransfer.ts: the disc re-tints with its current rate (colour and brightness
  against the outburst peak); the nova's flash sprite and a clumpy shell (1,400 points, white →
  Hα pink) scaled by shellRadius; `measure` gives the V-band brightness seen from the camera
  (planckV on each disc cell, white dwarf, landing spot, 12,000 K hot spot, donor, nova), with a
  spherical donor occulting along the view and a flared rim (H/R 0.06) that shows edge-on and hides
  the white dwarf. `root` holds the corotating frame and the shell.
- [x] Live graph: metric `brightness` (magnitudes above the Sun in V, x in days, sampled every
  0.05 s), from SystemView.binaryLuminosity().
- Checked in the browser: SS Cyg rises 2.4 mag in V (the disc 3.9), Z Cha / IP Peg / DQ Her
  eclipses 2.2–3.3 mag (real: 1.5–2.5; spherical donor and blackbodies).
- Tests: tests/binary-cycles.test.ts.
- Ideas: ellipsoidal variation and irradiation of the donor; X-ray transient outbursts of LMXBs
  (V404 Cyg 2015); Z Cam standstills; superhumps.

### AU. Mass transfer in close binaries
The user asked whether the CV/nova/X-ray binary scenes had mass transfer: they didn't (a disc
of fixed size, 30 white-dwarf radii, tilted off the orbit; donors at main-sequence or generic
giant sizes, V404 Cyg's 7.4× its Roche lobe).
- [x] src/sim/massTransfer.ts (headless, corotating frame in units of a, accretor at the origin,
  donor at +x, Ω along +z):
  - rocheLobeRadius (Eggleton), l1Distance, rochePotential, rocheShape (front/back/side/pole;
    march to the first crossing, else the root past L2), discTidalRadius (0.9 of the accretor's
    lobe), circularizationRadius.
  - ballisticStream: RK4 from L1 at 0.02 aΩ with Coriolis, until the disc rim (hot spot), the star,
    or (polars) half-way from L1, then fieldLinePath along r = L sin²θ to the surface near the pole
    (axis tilted 25°, illustrative).
  - windPaths: β = 1 wind (v∞ = 2.6 v_esc) with the compact object's gravity and Coriolis; 48
    paths all round plus a fan of 24 towards the compact object; capture inside 2GM/v_rel².
  - Rates: rocheTransferRate (GW + RVJ magnetic braking for 0.35–1.5 M☉ donors, ζ = 0.8, or −1/3
    for white-dwarf donors; thermal timescale when ζ/2 + 5/6 − q ≤ 0; 10⁻⁸ for giant and subgiant
    donors), windCaptureRate (Bondi–Hoyle on a 10⁻⁶ M☉/yr wind), accretionLuminosity (Eddington cap).
  - binaryTransfer assembles TransferParams; rememberTransfer / transferForAccretor /
    transferForDonor (by body name, for the renderer); describeTransfer for the tip.
- [x] presets: loadWhiteDwarfBinary and loadXrayBinary size the donor from the model (its lobe, or
  0.9 / 0.7 of it for sg / SFXT supergiants, else its own radius inside the lobe at periastron) and
  register it. Magnetic CVs without the AM type but with disc subtypes (DN, AC, SU, UG) count as
  intermediate polars.
- [x] galacticObjects.ts: `xrayFeed` (roche / wind / be from the Fortin class, else the spectral
  type); HMXBs gain `sptype` and `cls` (build-galactic-objects.mjs, cache key hmxb-class).
- [x] render/massTransfer.ts: MassTransferVisual in BodyVisual (accretors), turned and scaled with
  the orbit each frame: Shakura–Sunyaev disc coloured by temperature with Keplerian streaks,
  stream line with flowing dots, hot spot, polar column and spot, wind paths, Be disc.
  BodyVisual.shapeDonor stretches a lobe-filling donor into the lobe's ellipsoid (normalized to
  its volume) facing its companion. SystemView passes the partner (`transferPartner`).
- Tests: tests/mass-transfer.test.ts (Eggleton and Kopal values, L1 saddle, stream bends +y onto
  the rim, rates below and above the gap and thermal, Cyg X-1 L ~10³⁷, polar column to the pole,
  V404 Cyg donor inside the binary, Be disc inside the lobe at periastron).
- Ideas: nova eruptions blowing the disc away; dwarf-nova outbursts brightening the disc;
  eclipses for the eclipsing systems; superhumps (precessing eccentric discs) in SU UMa stars.

### AT. AGN extras: radio lobes and the NGC 4258 maser disc
- [x] Radio lobes in the Universe view (`node scripts/build-radio-lobes.mjs`, cached in
  node_modules/.cache/radio-lobes):
  - Sources: the 3CRR galaxies (Laing, Riley & Longair 1983, VizieR J/MNRAS/204/151, optical
    type G, z < 0.1) less 3C 231 (M82, a starburst), plus Cygnus A, Centaurus A, Fornax A,
    Pictor A, Hydra A and Hercules A resolved through SIMBAD.
  - Pictures: NASA SkyView FITS cutouts in galactic coordinates (`Sampler=LI`): NVSS 1.4 GHz,
    SUMSS 843 MHz south of −39.5°, and for the giants GLEAM 170–231 MHz (south of +25°) or WENSS.
  - Size: emission above 3σ, 8-connected to the brightest pixel near the centre; the field
    doubles until it stops touching the edge; size = the principal-axis length holding 99% of the
    flux, less one 45″ beam. Under 3 beams counts as unresolved (3C 84, 3C 305, 3C 388).
  - GIANTS: published sizes for DA 240, 3C 236, NGC 6251, Fornax A and Centaurus A, whose
    detached lobes the threshold can't connect; shown with the reference.
  - Output: public/data/radio-lobes.jpg (8 × 5 tiles of 256 px, false colour) and
    radio-lobes.json (38 galaxies). Cygnus A comes out 2.7′ at galactic PA 168° (the jet's 105°
    east of north is 163.8° from galactic north there).
  - src/sim/radioLobes.ts: lobeBasis (galactic north up, longitude increasing to the left),
    lobeSizeKpc (angular-diameter distance, new in cosmology.ts), lobeHost (map entry within 2′).
    src/render/radioLobes.ts: one additive quad per galaxy, facing the Milky Way, fading in at
    24–80 px. CosmosView.setRadioLobes places them at the host (its distance), else by redshift,
    and sets `LocalGalaxy.radioLobes` for the panel ("Radio lobes" row) and the nucleus tip.
  - "Radio lobes" checkbox (`opt-cosmos-radio`) in the Universe pane.
- [x] NGC 4258's warped maser disc (src/sim/maserDisc.ts), from Humphreys et al. 2013 Table 3
  (D 7.6 Mpc, 4.0 × 10⁷ M☉, i = 71.74° + 2.49°/mas · r, Ω = 65.46° + 5.23°/mas · r − 0.24°/mas² ·
  r²) and their Appendix A sky frame. High-velocity maser radii come from the observed velocity
  ranges (Table 1); systemic masers at 0.14 pc (Herrnstein et al. 2005), which also gives
  L_bol ≈ 10⁴² erg/s.
  - agnParams: `maser` replaces the torus (torusInner/Outer = the disc's edges, 0.10–0.31 pc;
    jets 2.4 × the inner edge) and viewAngle is the true one (98.7°). `agnLocalToScene` maps the
    nucleus frame to scene axes.
  - loadActiveNucleus adds 1,600 gas particles on circular orbits, each in its ring's plane, and
    starts the camera from Earth (`viewFrom`); north is down on screen there (checked).
  - AgnVisual draws the warped sheet and 150 maser spots (red, blue, gold systemic) that are
    bright only within ~6–30° of Earth's direction (masers are beamed).
- Tests: tests/radio-lobes.test.ts, tests/maser-disc.test.ts.
- Next ideas: other maser discs (NGC 1068, Circinus, UGC 3789 from the Megamaser Cosmology
  Project); a live redshift colour for the maser spots; lobes for the 3CRR quasars.

### AR. Nebulae, realism pass
Audit with Playwright screenshots of ten famous nebulae up close found: Orion a pink haze, Carina a
red blob with streaks, the Crab a white blob, the Veil faint, the Horsehead invisible; 16 of the
55 named nebulae with no distance (so not on the map: Lagoon, Eagle, Rosette…); search stopping
0.05 units away, far outside small nebulae's volumes (the Ring showed a neighbour's).
- [x] Distances (scripts/build-nebulae.mjs, after the names are attached): a named HII region,
  reflection or dark nebula without one takes it from a non-evolved maser inside its radius
  (galactic-objects.json), else the largest young (log age < 7.3) Hunt & Reffert cluster whose
  centre is inside it (clusters.json), else its ionizing star's Gaia parallax (SIMBAD TAP), else
  (dark) the nearest Zucker sightline within 3°. `ASSOCIATIONS` names the cases the automatic
  match misses (Lagoon → NGC 6530, W51 → W51 Main, Cat's Paw → NGC 6334 maser, Flaming Star →
  V* AE Aur, Trifid → HD 164492, B68 and B72 → Pipe B59). Rows get a trailing distance source
  (`Nebula.distanceNote`), shown in search. 15 filled; Barnard's E stays without.
- [x] Images (scripts/build-nebula-images.mjs): green = min(R, B) + 0.6 · max(0, B − R) for emission
  kinds ([O III] 501 nm is teal; measured first: PNe are blue-dominant on the plates, HII regions
  red-dominant), reflection and dark unchanged. Each named nebula also gets
  `public/data/nebula-hd/<name>.jpg`, 512 px (`NebulaImage.hd`).
- [x] Render (nebulaRaymarch.ts): hue-preserving tone curve (×1.3, then L·(1 − e^−peak)/peak);
  photo volumes keep the photograph from Earth: uv warp 0.16 → 0.04, depth-only clump noise
  (slow across the sky, fast along the line of sight); mipmapped gas texture; `setPhoto` swaps
  in the HD picture (GalaxyView loads it once per URL when the volume is built; `hdPhotos` false
  on phones); `backlitOnly` dark clouds use their photo only when `centralGlow` ≥ 0.1 (the
  Horsehead); `centralStar` for every PN. galaxyMap: "tiny" now means under 80 pixels across in
  the best picture available (HD on desktop), or a PN under 1.5′ in radius (the Ring and the
  Cat's Eye saturate the plates to white discs; their modelled shell is truer). The Helix and the
  Dumbbell are photographed volumes.
- [x] GalaxyView.flyToPoint arrives at a photographed nebula from the Sun's side (the volume
  reproduces the photograph from Earth), and updateVolumes fades the procedural star layer
  (`STAR_OPACITY` × (1 − 0.85 · focus)) while a volume fills the view: near the plane those
  minimum-size stand-ins piled into a white wall in front of the Eagle and the Lagoon.
- [x] search.ts: fly to max(0.003, 3 × size) units (was max(0.05, 4 × size)).
- Tests: tests/nebulae.test.ts (filled distances), tests/nebula-raymarch.test.ts (backlit rule).

### AQ. Black-hole spacetime, step 1: the shadow at real sizes
Review of the curvature physics (orbits: 1PN + Peters damping, tested; Kerr shadow: Bardeen,
tested; lensing: screen-space point lens; disc: not lensed; no frame dragging) found the shadow
2.6× too small in Real-sizes mode: the lens and BodyVisual took `body.radius` as the shadow radius,
but with real sizes a black hole's radius is its Schwarzschild radius 2GM/c² (body.ts), and the
shadow is √27 GM/c².
- [x] kerr.ts: `SHADOW_PER_SCHWARZSCHILD` (√27/2) and `drawnShadowRadius(bodyRadius, trueScale)`.
  `blackHoleView.trueScale` (accretionDisk.ts) is set by SystemView each frame; BodyVisual draws
  the shadow sphere, the horizon (× r₊/√27, back to 2GM/c²), the disc and the glow from it, and
  `lensesOnScreen` sizes the lens and the spin axis tip from it. `body.radius` itself stays the
  horizon, so collisions, facts and the ship's autopilot are unchanged.
- Tests: tests/kerr.test.ts (a 10 M☉ hole: 29.5 km horizon, 76.7 km shadow).
- [x] **Step 2: the Einstein radius follows the camera distance.** It was fixed at 2.2 shadow
  radii, right only 17 Schwarzschild radii out. kerr.ts `einsteinRadius(shadow, distance)` =
  √(2 R_s / D) (held at D ≥ 3.5 R_s); `lensesOnScreen` converts it to screen heights with the
  camera's field of view and passes it per lens (`LensInfo.thetaE`, uniform `uThetaE`); the
  shader keeps it at least 1.2 shadow radii. Tests in tests/kerr.test.ts.
- [x] **Step 3: the disc is lensed.** src/sim/geodesic.ts (headless): Schwarzschild null
  geodesics, u'' = 3u² − u in M units, leapfrog with PHI_STEP 0.03 and MAX_STEPS 260;
  `tracePhoton(b)` (deflection, capture) and `traceDisc(hole, dir, normal, m1, rIn, rOut)` (first
  crossing of the disc plane, with the Doppler/gravitational g for prograde circular gas). The lens
  shader (postfx.ts `traceDisc`) runs the same integrator per pixel for each black hole whose ray's
  impact parameter is under the disc's outer radius: positions in M relative to the camera
  (`LensInfo.disc`: inner = ISCO, outer 36, normal, m1, holeRel; uniforms uHoleRel/uDiscN/uDiscM1/
  uDisc, the camera frame uCamRight/Up/Forward + uTanHalf), shading shared with the flat disc via
  `DISC_GLSL` (accretionDisk.ts `discShade`). The flat disc mesh is hidden while the lens pass is
  on (BodyVisual); white dwarfs' discs keep the flat layer pass. Kerr: the shadow outline stays
  Bardeen's; the disc's geodesics are Schwarzschild.
  - Tests: tests/geodesic.test.ts (4M/b deflection to 3%, capture at √27 M, a ray aimed 7 M above
    an edge-on disc lands on its far side at r < 12 M, opposite Doppler shifts on the two sides).
- [x] **Step 4: frame dragging.** kerr.ts: `DISC_TILT` and `SPIN_AXIS` (0, cos 0.25, sin 0.25)
  now live here (agn.ts re-exports the tilt), `spinAngularMomentum` (J = a* G M²/c) and
  `lenseThirringNodeRate`. simulation.ts `relativisticPair` adds the spin–orbit term in the
  test-body limit (Kidder 1995), a = 2G/(c² r³) [3 n̂ ((n̂ × v)·J) − 2 v × J + 3 ṙ n̂ × J], from each
  spinning body of the pair, before the 25% cap. Only black holes have `spin`. No spin–spin term,
  and the spin axis is the one fixed axis every hole's disc is drawn on.
  - Test: tests/kerr.test.ts, a circular orbit tilted 60° round a 10 M☉, a* = 0.9 hole at c/50:
    the node turns prograde at 2GJ/(c² a³) within 15% over 170 orbits, and stays circular.
  - At the real speed of light the effect is tiny (S2 round Sgr A*: 10⁻⁷ rad/yr); the light-speed
    slider shows it.

### AP. Search by kind
The three search boxes matched names only, so "pulsars" or "agn" found nothing.
- [x] src/ui/search.ts: each indexed entry also carries `kinds`, the words of its kind label plus
  synonyms (KIND_SYNONYMS: "agn" for quasars/Seyferts/blazars/nuclei, "neutron star" for pulsars,
  "cataclysmic variable" for novae and polars, plurals…). A query whose words all name a kind
  scores 180, below any name match, so the entries' ranks order the famous ones first; "crab"
  still gives the Crab Nebula, not a list of pulsars. `sameWord` accepts plurals both ways.
- [x] Galaxy Map star search (galaxyMap.search): after the procedural star names, up to ten real
  objects from the global index whose action is 'map' (Milky Way only), as `li[data-global]`;
  input.ts sends those through `searchUI.goToSearchResult`. `mapSearchHits` keeps them.
- [x] Universe Find box (cosmos.ts): `cosmosKindText` adds the kind, the AGN type, "agn", "black
  hole" and "record" to what the substring match sees; famous and measured-black-hole entries first.
- Tests: tests/search.test.ts ("search by kind"), which now indexes the pulsars, galactic objects
  and universe objects too.

### AO. Active galactic nuclei in the Universe view (step 1 of the AGN work)
The "quasars" layer was really all of Véron's bright objects: 55% were Seyferts. Now split.
- [x] scripts/build-deep-universe.mjs: `agn` rows carry Véron's class (Q quasar, A Seyfert/LINER,
  B BL Lac), spectrum code and 5 GHz flux. 3,049 quasars, 3,493 Seyferts/LINERs, 151 BL Lacs.
  - `hosts`: a nucleus within 1.5′ of a galaxy in galaxies-local/named.json (z ≤ 0.2) becomes that
    galaxy's nucleus (467, M77/NGC 1068, M87, Cen A, Circinus, M81…) and is dropped from the
    points. Nuclei with z ≤ 0 (M81 approaches) can only be hosts.
  - `blackHoles`: 22 hand-entered masses with method and paper (BLACK_HOLES). Véron names are
    exact: 'Circinus', 'MARK 509', '3C 273.0', '3C 405.0' (Cyg A), 'NGC 4486' (M87).
- [x] src/sim/galaxies.ts: CosmosKind 'seyfert' | 'blazar'; AgnClass, ActiveNucleus, BlackHoleMass;
  `agnTypeLabel`, `agnNucleusLabel`, `agnDescription` (SPECTRA decodes the ReadMe's note 3);
  `agnKind`; `markActiveHosts(galaxies, raw)`; `loadUniverseRaw()` shared by the Universe view and
  the search index. `isFamous` is true for anything with a measured black hole.
- [x] CosmosView: point layers and KIND_COLOR for both kinds (Seyferts magenta, blazars mint;
  points with a black-hole mass draw bigger). Checkboxes #opt-cosmos-seyferts, #opt-cosmos-blazars.
- [x] cosmosFacts: Type from the class, an "Active nucleus" explanation, "Central black hole" with
  method and paper (formatBlackHoleMass), "Radio (5 GHz)"; hosts say "Spiral galaxy with a Seyfert
  2 nucleus" and "Catalogued as NGC 1068". Search: kinds Quasar/Seyfert…/Galaxy (LINER nucleus),
  the deep objects are now in the global index, Véron names are aliases.
- Tests: tests/galaxies.test.ts ("active galactic nuclei").
- [x] **Step 2: the nucleus up close.** src/sim/agn.ts (headless): `agnParams(g, name)` from a
  LocalGalaxy: type by the unified model (`agnType`: quasar / seyfert1 / seyfert2 / liner / blazar /
  radio), mass (measured `bh`, else L / (ε L_Edd) with ε by type, one significant figure), L_bol from
  V and distance (×5 for obscured type 2s; capped at Eddington), R_BLR (Bentz 2013), R_sub (Nenkova
  2008) with the torus out to 5 R_sub, jet length and β (0.98 radio-loud, 0.3 else), `viewAngleFor`.
  `rememberAgn`/`agnFor` register the scene's nucleus by body name for the renderer. `DISC_TILT`
  (0.25) is the disc tilt BodyVisual gives every black hole; the torus, jets and clouds share it.
  - presets.ts `loadActiveNucleus`: the hole (spin 0.9), 16 nuclear stars between 3 R_BLR and
    1.6 R_sub (seeded by name), 700 broad-line particles (addParticleDisk, tilt DISC_TILT;
    `particleCullDistance` raised, the default 5,000 AU would cull them), true scale; camera at
    2.4 R_out with elevation π/2 − DISC_TILT − viewAngle; timeScale from the BLR orbital period.
  - src/render/agn.ts `AgnVisual`: torus ray-marched in a box (44 steps, slab test from the camera,
    premultiplied alpha, absorption κ = 1.6 per R_sub so it is opaque edge-on; inner face heated
    ∝ 1/r², funnel walls scatter blue); jets as analytic Gaussian tubes in a cylinder hull
    (BackSide, additive, beamed by δ^2.7 with the catalogue's β, knots drifting outwards); a glare
    sprite for the nucleus, dimmed outside the torus's clear cone and faded out when the disc is
    big enough to see. Hidden when the torus is under 1.5 px. BodyVisual attaches it for black
    holes with registered parameters (`agnFor(body.name)`).
  - Entry: Universe panel button #btn-cosmos-nucleus (`cosmosUI.visitNucleus`, Origin kind 'agn',
    back button reads "← Universe" and exitToGalaxy returns to the Universe view and the galaxy);
    the Galaxy Map 'core' of a stand-in galaxy whose Universe entry `isActiveGalaxy` opens the
    nucleus instead of Sgr A*'s scene.
  - Tests: tests/agn.test.ts (3C 273's sizes, M77 as a Seyfert 2, assumed masses, the scene).
  - Checked with Playwright: M77 (through the torus), 3C 273, BL Lac (down the jet), M87's core.

### AN. Novae, cataclysmic variables, Cepheids and masers on the Galaxy Map
Continues the "every object" rounds (AL, AM): four more real layers, all in galactic-objects.json
and the same pipeline (GalacticObject kinds 'nova' | 'cv' | 'cep' | 'maser').
- [x] scripts/build-galactic-objects.mjs now also writes:
  - `nova`: all 402 Galactic novae from Schaefer 2022 (J/MNRAS/517/6150 table 6: best distance
    with range, year, light-curve class, t₃, peak and absolute magnitude, spectral class, ejecta
    speed, orbital period, bulge/disc population, property flags, Gaia flag), joined by name or
    position (20″) to Ritter & Kolb (B/cb) for subtype codes, M₁, M₂, donor type and eclipses.
  - `cv`: 1,601 cataclysmic variables from Canbay et al. 2023 (J/AJ/165/163; Gaia DR3 distances
    in pc, magnetic flag, period), minus the novae above, joined to Ritter & Kolb the same way.
    Only 243 match by name, so the position match matters. Names are tidied ("V* ", "V0592").
  - `cep`: 2,205 classical Cepheids from Skowron et al. 2019 (J/other/Sci/365.478; GCVS names
    are padded with underscores and use three-letter Greek, converted to "δ Cep"). 218 rows have
    no distance and are skipped; Polaris is hand-entered at 137 pc (Bond et al. 2018).
  - `maser`: 199 VLBI parallaxes from Reid et al. 2019 (J/ApJ/885/131): d = 1/plx, spiral arm
    code, V_LSR; seven are red supergiants (`evolved`). Repeated region names get their G-name.
- [x] src/sim/galacticObjects.ts: types, CV_TYPES and ARMS dictionaries, `whiteDwarfMasses`
  (Knigge 2011 donor sequence, 1.35 M☉ white dwarfs for recurrent novae, giants for long periods),
  `cvTypeLabel`, `novaSpeedClass`, `cepheidLuminosity` (Benedict 2007), `cepheidRadius` (Gieren
  1998), `cepheidMass` (inverse of the sandbox's lifetime law at the catalogue age), and
  describeObject/objectFacts/objectKindLabel for each kind.
- [x] presets.ts: `loadWhiteDwarfBinary` (white dwarf tagged 'accreting' or 'magnetic' + donor,
  real sizes), `loadCepheid` (a 'giant' tagged `cepheid:<days>`; one pulse ≈ 4 s), `loadMaser`
  (20 M☉ protostar with `sim.formation` for its gas disc and six seeded young stars, or a red
  supergiant), and `loadGalacticObject` which app.ts now calls for every kind.
- [x] Render: BodyVisual pulses a Cepheid (7% in radius, ~1 mag via the new StarSurface `uBright`
  uniform and the glow) from the simulation time, now passed to `update()`; a white dwarf tagged
  'accreting' gets `accretionDiskMesh({ whiteDwarf: true })`: 1.6–30 dwarf radii, no beaming
  (`uBeaming`), ~17,000 K inner edge.
- [x] Galaxy Map layers 'novae' (novae orange-red, recurrent deeper red; CVs rose, magnetic pink),
  'cepheids' (yellow), 'masers' (green): checkboxes #opt-real-novae, #opt-real-cepheids,
  #opt-real-masers; helper functions objectLayer/objectColor/isFamousObject in galaxyMap.ts.
  Search kinds: Nova, Recurrent nova, the CV subtype, Cepheid, Maser.
- Tests: tests/galactic-objects.test.ts (T CrB, GK Per, SS Cyg, AM Her, δ Cep, Polaris, W49 N,
  Orion KL, the builders and the dispatcher).
- Checked with Playwright (scratch script): the map text and panel, SS Cyg (disc + red dwarf),
  T CrB (disc + red giant), δ Cep pulsing, W49 N with its disc.

### AM. Every X-ray binary and Wolf–Rayet star on the Galaxy Map
- [x] scripts/build-galactic-objects.mjs → public/data/galactic-objects.json: 107 HMXBs (Fortin+
      2023, Gaia EDR3 distances; 4 black holes), 207 LMXBs (Fortin+ 2024; 44 black holes), 217 WR
      stars (van der Hucht 2001, photometric distances). Milky Way only (≤ 35 kpc).
  - Units caught in the data: LMXB GaiaDist is in pc, OtherDist in kpc; the LMXB Period column
    says days but holds hours (Sco X-1 = 18.9). HMXB Dist is in pc, Per in days.
  - Famous LMXBs keep their X-ray names: XRAY_NAMES maps SIMBAD variable-star names (V818 Sco →
    Sco X-1). HMXB compact object: Mx > 3 → BH, a spin period → NS, else '?'.
- [x] src/sim/galacticObjects.ts (headless): types, loader, xrayMasses/xrayPeriodDays defaults
      (NS 1.4, BH 8; HMXB donor 18, LMXB donor 0.5 M☉; periods 10 d / 0.4 d, marked assumed),
      describeObject, objectFacts, objectKindLabel.
- [x] presets.ts: loadXrayBinary (compact object + donor on the catalogued orbit; relativity on
      for neutron stars; the tip lists what was assumed) and loadWolfRayet (a massive evolved
      star, mass by subtype).
- [x] Galaxy Map: real layers 'xray' and 'wr' (#opt-real-xray, #opt-real-wr), target `{ obj }`
      (GalaxyTarget, App.galacticObjectList, GalaxyView.objectPositions/objectLayers), pick, the
      star panel, Enter → the Sandbox, origin kind 'object', search entries (ui/searchSources.ts).
  - Systems within 0.05° of a famous black hole from compact-objects.json are skipped: those keep
    their own markers with the papers' companion data (Cyg X-1, V404 Cyg, A0620-00).
- Tests: tests/galactic-objects.test.ts (Cyg X-1 at 2.2 kpc with its 5.6-day orbit rebuilt by
  Kepler's law; Sco X-1's 18.9-hour period; assumed values in the tip).
- Checked in the browser: Vela X-1's panel and its neutron star orbiting the supergiant.

### AL. Every catalogued object in the Universe view
The user asked for *"every celestial object discovered"* in the galaxy and universe views. This
round covers the Universe view; the Galaxy Map already carries the HII regions, planetary nebulae,
supernova remnants, dark and reflection nebulae, clusters, pulsars, black holes, exoplanet hosts
and the 62,000 Gaia stars (sections F–J). Ideas for the next rounds are at the end.
- [x] Named galaxies: every 2MRS galaxy beyond 11 Mpc with a catalogue name (10,629, was 647):
      NGC, IC, UGC, ESO, MCG, Markarian, CGCG…; anonymous "g…"/"A…" entries stay in the web.
  - OpenNGC (scripts/build-galaxies.mjs `openNgc()`, cached as node_modules/.cache/galaxies/
    openngc.csv) gives NGC/IC position angles (3,338), optical axis ratios and common names;
    HyperLEDA cone searches only for the bright rest (Kt < 8.5). Rows end in PA, b/a, common.
  - galaxies-named.json is 10,629 rows (~500 KB). `isFamous` now includes catalogue common names
    (Needle Galaxy, Fornax A…) and record holders.
- [x] scripts/lib/vizier.mjs: the shared VizieR fetch/cache/retry, TSV parser and coordinate
      helpers (used by build-galaxies.mjs and build-deep-universe.mjs).
- [x] scripts/build-deep-universe.mjs → public/data/universe-objects.json: 683 Abell clusters
      with redshifts (VII/110A tables 3–4), 7,160 Véron quasars (V < 17.5 or z ≥ 5), 6 hand-entered
      record holders with notes and references.
- [x] src/sim/cosmology.ts: comoving/luminosity distance, lookback time, age (flat ΛCDM, H0 70,
      Ωm 0.3). Lookback integrates in the scale factor so the age converges. tests/cosmology.test.ts.
- [x] src/sim/galaxies.ts: `kind` ('galaxy' | 'cluster' | 'quasar'), `common`, `z`, cluster and
      quasar facts, `universeEntries()` / `loadUniverseObjects()`, ABELL_NAMES, catalogueName().
      COSMIC_STRUCTURES: the five clusters that are Abell clusters became real entries; added the
      Local Void, Perseus–Pisces, CfA2 Great Wall, Hercules, Shapley, Boötes Void,
      Horologium–Reticulum and the Sloan Great Wall (approximate hand-entered positions).
- [x] CosmosView: one Points layer per kind (clusters are orange rings 4 Mpc across, quasars
      violet points, record holders brighter), `setKindVisible`, labels with priorities (the
      brighter galaxy keeps its label where two collide), pick() skips hidden layers.
  - Checkboxes #opt-cosmos-clusters and #opt-cosmos-quasars (Find pane).
  - A cluster has no Visit button and auto-visit skips it; a quasar visits its host (an
    elliptical stand-in).
- Tests: tests/galaxies.test.ts (named count, Needle Galaxy PA 135°, Coma at ~100 Mpc, 3C 273
  dedupe, JADES-GS-z14-0 inside the CMB sphere).

**Next rounds for "every object":**
- Galaxy Map: X-ray binaries, Wolf–Rayet stars (AM), novae, cataclysmic variables, Cepheids and
  masers (AN) are done. Still to do: RR Lyrae and Mira variables (Gaia DR3), symbiotic stars,
  Be stars, more Gaia stars (mag < 10 would be about 300,000: needs a binary format and a budget).
- Up close: black holes and nebulae at real scale; moon and asteroid surfaces. AGN ideas: radio
  lobes beyond the jets, a warped maser disc for NGC 4258, the lensed disc image when zoomed in.
- Universe: the 2MRS galaxies without names could still be clickable (type and redshift only);
  galaxy groups (Tully 2015); SDSS large-scale structure beyond 2MRS is too big for the repo.
- Solar System: every numbered asteroid above 10 km. (All the known moons: done, section BQ.)

### AK. Realism pass: galaxies drawn in the Universe view
- [x] HyperLEDA position angles (scripts/build-galaxies.mjs, VizieR VII/237 via the Harvard
      mirror): a cone search per galaxy, scored by separation over catalogued size. `pa` on 435
      of 869 Local Volume galaxies (the rest are faint dwarfs or have no PA in LEDA) and on 593
      of 647 named distant galaxies (galaxies-named.json rows now end in PA, b/a).
  - The mirror sometimes answers 200 with an empty, nameless `#RESOURCE=`: that is a failure to
    retry, not an empty cone. `vizier()` checks for it.
- [x] src/sim/galaxyLook.ts (headless): `galaxyOrientation` (disc axis and major axis in map
      coordinates from inclination + PA; sky basis north/east from the NCP in galactic
      coordinates; unknowns seeded by name), `galaxyLook` (bulge, arms, dust, colour and surface
      brightness by Hubble type and gas fraction; LOOK_OVERRIDES for Cen A, the Sombrero, M82…),
      `galaxyCentre` (the Milky Way's centre is 8.2 kpc from the origin).
- [x] src/render/galaxyShapes.ts: one instanced billboard per galaxy, ray-marched in the galaxy's
      frame: exponential disc with an exact per-step vertical integral (thin discs never fall
      between samples), log-spiral arms with young blue stars and H II knots, Hernquist-like bulge
      or spheroid, mid-plane dust that reddens and darkens what lies behind it, clumps for
      irregulars. Interleaved-gradient jitter; Reinhard-style tonemap keeping the hue.
  - The point sprite fades out as the shape fades in (uPxPerUnit on both materials).
  - The CMB backdrop fades from 15% to 4% within 25 Mpc of the target so galaxies stand out.
- Tests: tests/galaxy-look.test.ts (M31's axis at 78° to the line of sight and 35° from north).
- Checked with Playwright screenshots (scratch script, not in the repo): M31 inclined with dust
  lanes, NGC 253 edge-on with a lane, Cen A's spheroid, the LMC's clumps, the Milky Way's four
  arms from above.

### AJ. Zoom in to arrive at black holes and pulsars
- [x] compact-objects.json: black holes carry `companion` (mass, periodDays, ecc, kind,
  dormant, note).
  - BH1 and BH2 are verified against their abstracts; BH3's period too. The rest are noted from
    the papers.
  - Loader: src/sim/compactObjects.ts.
- [x] Galaxy Map target `{ bh: index }` (App.blackHoleList, GalaxyView.blackHolePositions), with
  pick, the panel and travel.
  - enterTarget → loadBlackHoleSystem (presets.ts). Origin kind 'blackhole'.
  - The companion's age is half its lifetime, so Cygnus X-1's supergiant doesn't explode on
    load.
- [x] tag 'dormant' → BodyVisual draws no disc or glow (the lensing still shows).
- [x] Vela and J0437−4715 are labelled in the pulsar layer (targets), not the famous-objects
  layer.
  - Pulsar and black-hole labels and search fly to 1 unit, outside AUTO_ENTER_DISTANCE (0.6):
    zooming in or Enter opens them.
- Tests: tests/black-hole-systems.test.ts.

### AI. Desktop: any laptop's graphics, higher resolution, speed
- [x] Quality 'ultra' (QUALITY_PRESETS): 1.5× supersampling (pixelRatio cap 3), 1024-wide planet
  textures, 500 full bodies. It is the desktop default; 'high' on low-power machines.
  - The default applies unless the user picked a quality (pref 'qualityChosen').
- [x] AdaptiveResolution (src/app/resolution.ts): scales the pixel ratio 0.5–1× of the preset to
  hold ~55 fps (#opt-autores, pref 'autoResolution'). The fps readout shows "% res" when lowered.
- [x] Settings shows the GPU (WEBGL_debug_renderer_info, #gpu-info).
- [x] desktop/main.cjs adds ignore-gpu-blocklist and js-flags --max-old-space-size=4096 to
  force_high_performance_gpu.
- [x] Windows builds: x64 and arm64, as separate installer and portable builds (dist:win runs
  electron-builder twice; artifact names carry ${arch}). Desktop version 0.3.0 (release v0.3.0: AGN, nebula realism, black-hole spacetime).
- [x] Bug: connecting to the desktop's local server saved its URL, so the next launch (new port)
  tried a dead address. connectServer(url, announce, remember) now skips that, and startup falls
  back to the local server when a chosen one fails.

### AH. Realism pass (stars, giants, planets)
- [x] Stars: src/render/starSurface.ts (StarSurface; starLook by kind/temperature).
  - Voronoi granulation with domain warp and per-cell brightness, faded by on-screen cell size.
  - Per-channel limb darkening, sunspots with penumbrae, and faculae.
  - A handful of giant cells on red giants; smooth hot stars and white dwarfs.
  - coronaMesh: a billboard of streamers.
- [x] Lighting: star PointLight intensity ≈ π (three.js divides diffuse by π). Before this,
  planets showed at about 40% of their albedo.
- [x] Jupiter's and Saturn's atmospheres: less Rayleigh, blue absorption (warm limbs).
- [x] gasTextures: uneven zonal bands, shear turbulence, wavy edges, spiralling storms, ice-giant
  methane streaks, and Saturn's hexagon (PlanetLook.name).
- [x] planetLighting.ts (onBeforeCompile on MeshStandardMaterial).
  - Ring shadow on the globe, and the globe's shadow on the rings (ShadowUniforms updated in
    BodyVisual.update).
  - Earth's city lights: the Black Marble 2016 map. Only the warm pixels are kept, on the night
    side.
  - Ocean glint via a roughness map read from the day map.
- [x] build-planet-textures.mjs: earth-night.jpg, and the assets.science.nasa.gov mirror for
  eoimages (eoimages returned 503).
- Galaxies in the Universe view: section AK. Not done yet: black-hole discs compared against reference renders.

### AG. Pulsars in depth, and the backlog
- [x] Beams as glowing gas (render/neutronStar.ts BEAM_FRAGMENT).
  - Each pixel is the line-of-sight integral through a Gaussian tube around the axis, evaluated
    analytically at the point of closest approach, with a white core and a blue halo.
  - It is drawn on the back faces of a closed hull, once per pixel.
- [x] The wound field (striped wind): a spiral-streak disc in the spin equator (WIND_FRAGMENT).
  Its pitch is a clamped multiple of the light cylinder.
- [x] Pulsar wind nebula (PWN_FRAGMENT), ray-marched in a sphere of 45 drawn radii.
  - It has a torus, an inner ring and kinked jets, Doppler-boosted with flow β = 0.5.
  - Only when Ė > 10²⁹ W. Counter-rotated so it doesn't spin with the star.
- [x] pulsars.json carries pb_days, ecc and companion_msun (ATNF PB, ECC, MedMass).
- [x] The Galaxy Map pulsar target `{ psr: index }` (GalaxyTarget). App.pulsarMapList is in the
  order of GalaxyView.pulsarPositions.
  - The star panel shows a pulsar's facts. Enter calls loadPulsarSystem in presets.ts.
  - B1257+12 and B1913+16 open their own presets. Origin kind 'pulsar'.
  - rememberPulsar(name, P, Ṗ) registers catalogue spins for pulsarParams.
- [x] Pulsar sound (src/sim/pulsarSound.ts): playSamples. Buttons #btn-pulsar-hear (body panel)
  and #btn-star-hear (Galaxy Map).
- [x] Hulse–Taylor (src/sim/binaryPulsar.ts, preset 'hulse-taylor', src/ui/hulseTaylorChart.ts
  into #preset-extra).
  - Covers Ṗb, ω̇ and the time to merge (Peters' equations integrated, 300 Myr).
  - A test checks that the scene precesses at the GR rate.
- [x] Saturn: the named gaps (14, from the IAU/USGS table) are in saturn-rings.json.
  - sampleRingRadii skips them.
  - Saturn's ring mesh uses the real radii and realRingTexture (τ → opacity, albedo →
    brightness).
- [x] Io's real map (USGS colour-merged mosaic, desaturated). No NASA global cylindrical colour
  map of Saturn was found, so Saturn stays procedural.
- [x] Multi-core Barnes–Hut: treeKernel.ts and Octree.pack.
  - ParallelForces.runTree uses CTRL.MODE 1/2 and shares 32,768 bodies and 131,072 nodes
    (about 16 MB).
  - Results are identical (tests/parallel.test.ts). Node benchmark: 3.2× on 4 threads.
- [x] Desktop server: desktop/build-server.mjs bundles server/src/embedded.ts into
  desktop/server.cjs. main.cjs starts it on 127.0.0.1 and passes `#localserver=`. The CI job
  installs server deps.
- Tests: tests/neutron-star.test.ts, tests/saturn-rings.test.ts, tests/parallel.test.ts.

### AF. Pulsars and neutron stars; zooming in on small nebulae
- [x] Galaxy Map zoom goes down to 0.0004 units (about 0.2 light-years; it stopped at 0.2 units,
  about 100 ly).
  - The near plane follows the camera in (GalaxyView.update).
  - Label "go to" distances scale with the object's true size, from 0.003 units.
- [x] Small photographed nebulae (galaxyMap.showNebulaeOnMap).
  - The survey picture is never less than 3′ across, so a planetary nebula fills only its middle.
    The flat picture is now drawn at its true field.
  - Up close, a nebula whose picture is much bigger than it becomes its modelled ray-marched
    shape, not the burnt-out photo.
  - Planetary nebulae get their central star (nebulaRaymarch, uShape 2).
- [x] Real pulsars: `scripts/build-pulsars.mjs` writes `public/data/pulsars.json` from the ATNF
  Pulsar Catalogue v2.6.1.
  - 3,632 Milky Way pulsars with a period, distance and position, plus flags (magnetar, binary,
    high-energy, globular, RRAT) and the supernova remnant each sits in.
  - `src/sim/pulsars.ts` loads it.
  - It is a Galaxy Map real layer (#opt-real-pulsars) and a search source.
- [x] `src/sim/neutronStar.ts` (headless): compactness, Beloborodov light bending, the visible
  fraction, redshift, gravity, density, light cylinder, polar cap, Rankin beam width, spin-down
  (B, age, Ė), and a rough cooling curve.
  - `pulsarParams(name, id)`: catalogued values for known pulsars (KNOWN_PULSARS; a test keeps
    them in step with pulsars.json), else a newborn pulsar from Faucher-Giguère & Kaspi 2006,
    seeded by the body id.
  - `neutronFacts()` feeds the body panel.
- [x] `src/render/neutronStar.ts` (NeutronStarVisual, used by BodyVisual for kind 'neutron').
  - A surface shader that bends light: each pixel's true surface point comes from Beloborodov.
  - Warm magnetic poles (flux ∝ cos²θ + 0.25 sin²θ) and hot polar caps.
  - Dipole field lines and hollow-cone beams, all on a magnetic axis tilted by the obliquity.
  - It turns at the real period, slowed to at most 4 turns a second (displayPeriod).
  - The glow flashes when a beam points at the camera. BodyVisual.update now takes the camera
    position.
- [x] Preset 'pulsar-planets': PSR B1257+12 (Lich) with Draugr, Poltergeist and Phobetor. Orbits
  are from the ATNF timing solution.
- [x] Bug fix: tidal disruption of planets by compact stars used the planet's game radius, so a
  neutron star tore planets apart 0.7 AU away.
  - It now uses (3M / 4πρ)^⅓ with the nominal density.
  - Stars still use the old formula, so black holes shred them before contact.
- Tests: tests/neutron-star.test.ts.

### AE. Fixes from phone testing
- [x] Travel controls fold into a 🚀 button (#travel-toggle and #travel-close; the state is
  kept in prefs 'travelOpen').
- Trails at high speed: when a frame covers more than 1/40 of a body's period around its parent
  (SystemView.fastOrbit, parents cached for 30 frames), BodyVisual.orbitTrail draws the two-body
  conic (orbitPath), rotated to end at the body. Before, chords made star polygons.
- Fragment names: Simulation.fragmentName numbers pieces of pieces from the root name ("Theia
  fragment 7"). Tested in tests/physics-features.test.ts.
- Phone: in the Sandbox the inspector sheet sits above the dock.
- Notifications: SimEvent gets an optional `title` (one-line headline; supernova events set it,
  e.g. "💥 Rich: Type Ib supernova → a 1.8 M☉ neutron star").
  - toast(message, kind, title) shows the title, or the first two lines of a long message.
    Tapping toggles the full text; an opened toast stays until tapped again.
  - Phones: toasts sit at the top, at most 2 at a time.

### AS. Logo removed from the app
- [x] The user asked to remove the Beyond The Sky logo from the app and from startup: the top bar
  now shows only the name (`.brand .brand-app`, display face), the #splash is gone, and
  src/ui/wordmark.ts (the animated wordmark, AD) is deleted with its styles. The favicon and the
  desktop icon (public/brand-mark.svg, desktop/icon.svg) still use the eclipse-ring mark; the
  brand kit's colours and fonts (AC) are unchanged.

### AD. Animated wordmark and label declutter (wordmark removed in AS)
- [x] `src/ui/wordmark.ts`: the brand site's BrandWordmark.jsx ported to plain DOM.
  - DEFS and ARTWORK are copied verbatim (by script) from the JSX; the motion is the same.
  - mountWordmark(container, segments) returns a stop function. It pauses off screen and when
    the tab is hidden, and slows for prefers-reduced-motion.
  - Mounted in the top bar (40 segments) and on #splash, which fades after 2.5 s or on any
    input and is skipped in embeds.
- `src/render/labelDeclutter.ts`: every 3 frames, label rects are placed greedily by priority
  (userData.priority, then size, then non-catalogue names, then depth), on a grid hash. Labels
  that overlap fade out by opacity (baseOpacity is kept).
  - Used by GalaxyView.update and CosmosView.update.
  - pickLabel ignores labels below 0.3 opacity. "You are here" has priority 1000.
- Tests: tests/label-declutter.test.ts.

### AC. Beyond The Sky brand kit
- [x] Brand kit from beyondthesky0099/beyondthesky_new (horizons-export/apps/web:
  tailwind.config.js, src/index.css, public/favicon.svg).
- `public/brand-mark.svg` (the favicon mark) is the favicon (it was in the top bar until AS);
  desktop/icon.svg is the same mark at 512 px (icon.png regenerated with make-icon.mjs).
- Fonts are Space Grotesk, Inter and IBM Plex Mono, loaded from Google Fonts in index.html with
  system fallbacks.
- style.css: the old cyan and blue literals are mapped onto the brand palette. A closing
  "brand kit" block sets the tokens (--accent-strong is Eclipse Red, --accent Cosmic Blue),
  type, corners and primary states.
- In the 3D scene, the selection ring, orbit line and predicted path are Cosmic Blue.

### AB. Interface frame
- [x] `src/app/layout.ts` (LayoutUI):
  - Builds the icon rail from the current view's `.panel.left section[data-pane]` (data-icon,
    data-title). One pane at a time; each view's last pane is kept in prefs. Clicking the open
    pane folds the panel (`body.rail-collapsed`).
  - The ⋯ menu (#more-menu). Items are the old top-bar buttons with the same IDs, labelled via
    CSS `attr(data-label)` so code that rewrites their text keeps the label. `data-proxy` items
    press another button.
  - The dock toggles mirror the Display checkboxes. #body-close deselects.
  - Sets `body[data-screen]` for CSS. It must not be `data-view`: App.setView hides every
    [data-view] that isn't current.
- index.html:
  - The Sandbox panel is split into panes. All old element IDs are kept (checked by diffing
    them), and the tutorial targets still resolve; Tutorial now reveals the pane holding a
    target.
  - The clock, the speed slider and the tools moved into #dock.
- style.css "Interface frame" block: rail, panes, dock, menu. Phones get a bottom tab bar, sheet
  panes, a compact dock, and Places and Photo moved into the menu.

### AA. Planet formation
- [x] `src/sim/planetFormation.ts`:
  - Disc: MMSN densities (solid/ice/gas) and the snow line at 2.7 AU; solidMass, gasMass,
    isolationMass (Kokubo & Ida, b = 10), planetesimals (equal √r steps, so each body carries its
    annulus).
  - Gas: gasAccretionTime (KH, 10⁸ (M/M⊕)^−2.5 yr), gasSupply (min of the gas within ±30% and the
    gap-opening mass 3(h/r)³ M*), accreteGas.
- Simulation.formation ({starId, enhancement, speedup, gasUntil, dispersed}) is saved in
  state.ts.
  - growPlanets: cores ≥ 10 M⊕ grow in gas while the disc lasts; an event fires at 95 M⊕.
  - Dispersal: an event, and the particles are cleared.
- Preset 'proto' (Planet Formation):
  - Seeded with mulberry32(2026): 80 embryos, 6× MMSN, 0.4–8 AU, e ≤ 0.05.
  - Speedup 3000, so the gas lasts 1,000 simulated years. Debris and shatter are off (perfect
    merging).
  - No dust particles: 2,500 made each step ~18× slower. The view draws the gas disc and the
    snow line instead.
- Tuned headlessly. A 4× disc stalled at 9.3 M⊕ cores. With 6×, giants were born at ~4–5 AU
  after ~350 years, ending near 1.3 MJ (the gap limit); later scattering can push them in or
  out.
- Tests: tests/planet-formation.test.ts.

### Z. App split into feature controllers
- [x] App went from about 4,900 lines to about 1,200 in `src/app.ts`, plus 22 controllers in
  `src/app/` (classes taking `app: App`) and `src/app/shared.ts` (types, constants, helpers).
  The App's members became public so the controllers can use them.
- Done mechanically with the TypeScript compiler API:
  - Methods were moved by name.
  - `this.x` became `this.app.x`, or `this.app.<area>UI.x` for a method that moved elsewhere.
  - Unused imports were pruned.
- Behaviour is unchanged: tests, typecheck, build, and browser smoke runs of tabs, landing,
  places, photo, the body wiki, travel, the ship autopilot and search.

### Y. VR everywhere
- [x] `src/render/vr.ts`:
  - deadZone, flyStep, scaleStep, SnapTurn, readSticks (xr-standard axes 2/3).
  - offsetTransform / VrRig: moves the viewer by an offset XR reference space, re-derived from
    the base space each frame, so the camera stays in world coordinates and views work unchanged.
  - tabletopStep.
- App: btn-vr moved to the top bar. enterVR: tabletop for the Sandbox, enterImmersiveVR for the
  others (controls disabled). tickVR runs before frame() each animation frame.
- Untested on a real headset (no WebXR device here). Tests: tests/vr.test.ts.

### X. Land on planets
- [x] `src/render/lander.ts` Lander:
  - The camera rides the planet mesh's frame at EYE_HEIGHT.
  - The planet spins at its real rate (rotationAngle from the JPL rotationHours) while landed.
  - The terrain patch is a polar grid of radius PATCH_RADIUS around the site: fbm/ridged relief,
    craters (many if airless), uv matching SphereGeometry (sphereUv, unwrapped at the seam), and
    an edge fade into the sphere. It is rebuilt when you walk away from the centre.
  - Look, walk and zoom controls; localSolarTime; sunElevation.
- SystemView.land/takeOff:
  - Skips follow and OrbitControls while landed; hides the orbit line, marker and HZ rings.
  - Fades the starfield, body dots and particles by Sun elevation if the world has air.
- Atmosphere: the ground sphere is at 0.996 so hollows stay above it; groundExposure is used from
  inside (Mars 4).
- App: the Land button (rocky bodies), #land-hud, keys (WASD/arrows, Esc). Time is 10 min/s
  while landed and is restored on take-off.
- Tests: tests/lander.test.ts.

### W. More Gaia stars
- [x] `scripts/build-gaia-bright.mjs` writes public/data/gaia-bright.bin (602 KB).
  - Query: Gaia DR3, G < 8, parallax_over_error > 5; MAXREC raised past the 50,000 default.
    Now DR4 (section BV).
  - Binary struct of arrays: l, b, d (pc), Teff, G.
- `src/sim/gaiaBright.ts`: decode/encode, loadGaiaBright, gaiaPoints.
- Wiring: GalaxyView.setGaiaStars / setGaiaVisible, App.showGaiaOnMap (Milky Way only), checkbox
  opt-gaia-stars.
- Tests: tests/gaia-bright.test.ts, including the Pleiades at l 166.6°, b −23.5°, ~135 pc.

### V. Spinning (Kerr) black holes
- [x] `src/sim/kerr.ts`:
  - horizonRadius, iscoRadius (BPT 1972), photonOrbits, radiativeEfficiency.
  - shadowOutline / shadowProfile: Bardeen 1973, 32 bins relative to √27 M, +x = approaching
    side.
  - mergerSpin: Rezzolla+ 2008, aligned spins.
- Body field `spin` added to body.ts, protocol (BODY_STRIDE 15) and state.ts.
  Simulation.merge sets the remnant's spin.
- Rendering:
  - `render/accretionDisk.ts`: ShaderMaterial disc on DISK_LAYER (2). Unit = √27 M. It has the
    ISCO inner edge, a thin-disc T profile, Doppler D³ beaming and gravitational redshift, and
    hides far-side light directly behind the hole.
  - postfx: LensInfo, with the D-shaped shadow from the uShadow table, a beamed photon ring, and
    an Einstein ring that takes light from just outside the hole. A LayerPass draws the discs
    after the lens; it must null scene.background.
  - BodyVisual: with the lens on, the sphere shrinks to the horizon and the glow is hidden.
- UI: spin slider and facts (horizon, ISCO, efficiency). Tests: tests/kerr.test.ts.

### U. Planet "More about" section
- [x] `src/sim/planetFacts.ts`:
  - planetFacts: gravity, escape velocity, density, insolation, equilibrium T and Hill radius.
    The radius is measured where known, otherwise from physicalRadius.
  - earthSimilarity: ESI with weights 0.57, 1.07, 0.70 and 5.58 (n = 4; Earth 288 K). esiLabel.
  - wikipediaUrl (disambiguation table) and exoplanetArchiveUrl.
- App.updateBodyWiki fills `<details id="body-wiki">`, only while it is open.
  - It uses real data when the mass still matches the catalogue to within 1%.
  - Exoplanets use the scenario's ExoHost.
- Tests: tests/planet-facts.test.ts.

### T. Places
- [x] `src/ui/places.ts`:
  - Place / PlaceView: system, galaxy, cosmos, sky, or a built-in "search" query.
  - BUILT_IN_PLACES. Two optional fields: `lookAt` (camera behind the followed body, tilted so
    the other shows above its limb; the sim pauses) and `poleFrame` (offsets in the body's spin
    frame).
  - validPlace: places from storage and links are untrusted.
  - encodePlace / decodePlace: base64url JSON. PlaceStore: localStorage, newest first, max 200.
- App: capturePlace / goToPlace / renderPlaces / bindPlaces. Key L. `#place=` is read at startup.
  SkyView.look gives alt, az and fov. Tests: tests/places.test.ts.

### S. Photo mode
- [x] `src/ui/photo.ts` PhotoMode:
  - enter/exit toggles `body.photo-mode`, which hides everything but the canvas, labels and
    #photo-bar.
  - The grade is a CSS filter on the canvas, and the same filter goes through ctx.filter on
    capture.
  - The FOV is applied per camera in beforeRender, called from App.renderView, and restored on
    exit.
  - Hiding labels hides in-scene text sprites (userData.labelText) and the CSS2D layer.
  - capture(scale) sets the pixel ratio, resizes, calls frame(0), copies to a 2D canvas in the same
    task, restores, then downloads the PNG.
- captureRatio caps the long side at 8192 or the GPU limit, and the size at 16 MP.
- Key P; Esc leaves. Tests: tests/photo.test.ts.

### P. Spaceships
- [x] `src/sim/spaceship.ts` (ENGINES, autopilotAccel: brachistochrone approach, then steer to
  the local circular orbit; settles when near-circular within 20% of the radius; orbitAround).
  `Simulation.thrust/autopilot/appliedThrust`, applied in computeForces, fuel burned per step,
  `thrustStepLimit` caps the step by fuel and by 2% of the manoeuvre's speed scale. Protocol
  messages `thrust` and `autopilot` (SimHost.setThrust/setAutopilot); events of type 'ship'.
  Ships (tag 'ship') collide with real radii (overlaps()). App: spawnShip, hold-to-thrust
  buttons and WASDQE, ship panel readout; autopilot raises the time scale so the flight takes
  about 25 s and lowers it on arrival. Tests: tests/spaceship.test.ts (incl. Earth → Mars).

### O. Travel at any speed
- [x] `src/sim/travel.ts` (SPEEDS, Trip with Earth/ship clocks, autoWarp, formatting),
  `src/render/relativity.ts` (shared `uBeta` uniform, GLSL aberration + Doppler + beaming in
  every galaxy/cosmos point, cloud, volume, starfield and label material),
  `App.startTrip/tickTrip` (go* helpers route label clicks, double-clicks, star/galaxy lists and
  search through travel when "Travel at this speed" is ticked). Auto-enter/exit transitions
  pause during a trip. Tests: tests/travel.test.ts.

### N. Search everything
- [x] `src/ui/search.ts` (SearchIndex, normalize, ranking: exact 650 / prefix / word starts /
  substring, + 1.5 × rank), `src/ui/searchSources.ts` (entries per catalogue, each with an
  action), `App.goToSearchResult` (map / sky / galaxy / cosmos / body / exo / preset / lesson /
  challenge / gw / flyby / voyager / eclipse). Built lazily on first open. Tests:
  tests/search.test.ts on the real data files. `isTyping` now covers search inputs.

### M. Supernovae by mass and metallicity
- [x] `src/sim/stellarFate.ts`: winds (Z^0.85), stripping mass 25 M☉·Z^−1.2, helium core
  0.1 M^1.32, fates ECSN / II-P / II-L / IIb / Ib / Ic / Ic-BL / PPISN / PISN / failed, progenitor
  T, R, L, explosion and remnant. `Body.metallicity` (Z/Z☉; protocol BODY_STRIDE 14, state,
  shock frames carry subtype, envelope, interaction: SHOCK_STRIDE 19). Light curves: plateau from
  the hydrogen envelope only; Arnett otherwise. Tests: tests/stellar-fate.test.ts. Body panel:
  metallicity slider and fate line. Preset `supernova-zoo`.

### L. Ray-marched nebulae
- [x] `src/render/nebulaRaymarch.ts`: `makeNoiseVolume` (tileable 64³ RG noise: fBm + ridged,
  a Data3DTexture), `starlessGas` (star clipping + blur of a photo tile), `NebulaRaymarch`
  (BackSide sphere, front-to-back emission/absorption, premultiplied blending, per-type fields:
  photo / HII / PN / SNR / dark / refl). `GalaxyView.setCloudLayer(..., volumes)` takes
  `VolumeItem`s (centre, radius, shape, photo set + rect, axes, the billboard clouds to fade);
  `updateVolumes` picks those nearest the camera's aim within 10 radii (`volumeBudget`:
  2 × 72 steps desktop, 1 × 32 phone). Tests: tests/nebula-raymarch.test.ts.

### K. Click a label to go there
- [x] `labelHitDepth` (galaxyView.ts) hit-tests textSprite labels; `userData.goto` on a label
  makes it a destination (GalaxyView.pickLabel / flyToPoint, SkyView.pickLabel / goToLabel,
  SystemView.pickLabel for the CSS2D body labels).
- [x] Clusters as Plummer-sphere star swarms at their catalogue radii
  (`src/procgen/clusterStars.ts`): all 145 globulars with distances, open clusters with ≥ 300
  Gaia members or a name. MW_CLUSTERS now uses the catalogue positions so labels sit on them.

### I. Real nebulae
- [x] 5,676 nebulae from VizieR catalogues (`scripts/build-nebulae.mjs`, `src/sim/nebulae.ts`):
  HII regions, planetary nebulae and supernova remnants (with Ranasinghe & Leahy 2023
  distances) in 3D where distances exist; dark (Lynds, Barnard) and reflection (van den Bergh)
  nebulae on the Sky tab. The Harvard VizieR mirror drops connections often: the script retries
  and caches in `node_modules/.cache/nebulae/`.

- [x] Real-colour 3D clouds (`src/render/nebulaClouds.ts`, instanced camera-facing quads at true
  size with a minimum pixel size): emission-line colours per kind, and the 55 named nebulae as
  DSS photographs (`scripts/build-nebula-images.mjs` → `public/data/nebula-images.{jpg,json}`,
  `src/sim/nebulaImages.ts`). The images are in galactic orientation; the Sky tab pins them to
  the sphere (`SkyView.setImages`). DSS2 Blue has gaps: the script falls back to DSS1 Blue, then
  the SERC-J plates (first-generation DSS south of −17.5°), then the Mellinger mosaic.
- [x] Photographs for 3D nebulae ≥ 1.2′ in radius whose plates show diffuse light
  (`nebulosity()`: 20th-percentile brightness of 8×8 blocks; plate-edge fields dropped; dark
  clouds always kept), 128-px tiles on atlas pages 1–3; phones load page 0 only. Images match
  catalogue rows by `nebulaKey` (kind, id and position: WISE reuses ids within complexes). Dark nebulae at Zucker et al. 2020 cloud distances, drawn as absorbing
  puffs (`NebulaClouds` with `absorb`).

### H. Desktop app (Windows)
- [x] Electron shell in `desktop/`, Windows installer and portable .exe built by
  `.github/workflows/desktop.yml` on windows-latest (unsigned). Tags `v*` attach them to a
  release.
- [ ] Run the companion server inside the desktop app (Electron's Node can run `server/`).
- [ ] Code signing (needs a certificate) to remove the SmartScreen warning.

Ideas for later: pulsars from the ATNF catalogue when reachable;
dynamical friction for galaxy mergers; Virgo-cluster distances from redshift-independent
measurements.

## Notes and lessons learned
- Unreachable sources: the GWOSC catalogue (gwosc.org) fails with a TLS chain error, and CDS
  (Strasbourg) and ATNF are blocked by the proxy. The Harvard VizieR mirror sometimes returns
  empty bodies for a while. Workarounds used: arXiv abstracts to verify hand-transcribed
  values, and the Harvard SIMBAD mirror (simbad.cfa.harvard.edu) for positions.
- Site deployment: GitHub Pages is live at https://beyondthesky0099.github.io/Universe-sandbox/
  and deploys from `main`. The `github-pages` environment's branch rule must say `main`
  (lowercase). A capitalised `Main` silently blocked deploys.
- Close-ups at real size: the camera's near plane is 1e-8 AU, and `controls.minDistance`
  follows the followed body's radius. The old 0.002 AU minimum stopped you zooming in to any
  real-sized planet. Background stars are depth-tested, otherwise they draw over close
  planets.
- Moon-system scenes include the real Sun (the planet's heliocentric state, reversed) for
  light, temperature and solar perturbation, and focus the planet with `follow(id, distance)`.
- Labels: in scenes with 31–300 bodies, the 30 most massive are labelled
  (`shouldLabel` in `systemView.ts`). Before this, only stars were labelled.
- IAU poles are hand-entered in `POLES` in `scripts/build-solar-system.mjs`. The test in
  `tests/solarsystem.test.ts` checks each planet's pole against Horizons' obliquity (±0.5°);
  that test caught a wrong Mars value. For retrograde rotators the IAU "north" pole is the
  one on the north side of the invariable plane, so the spin vector is the opposite of it.
- `Simulation.parentOf` falls back only to *heavier* bodies, so the heaviest body orbits
  nothing. Before this, Saturn showed "Orbiting Titan".
- Milky Way: `MILKY_WAY_SEED = 1` in `src/procgen/galaxy.ts` switches `samplePosition` to
  `sampleMilkyWay`. Map scale is 100 units = 15 kpc. Use `galacticToMap(l, b, dKpc)` to place
  real objects. Labels come from `labelGroup` in `galaxyView.ts`.
- Stars: `src/sim/stars.ts` (`loadStarNeighbourhood`, `starPhysics`, `skyPoints`) and
  `createRealSky` in `src/render/starfield.ts`. The near file covers 20 pc and the scene shows
  10 pc (319 stars). Showing 15 pc would mean about 940 bodies, which is heavy with labels.
- `hostPosition` (exoplanets) now converts equatorial → ecliptic, matching HYG and the Solar
  System. `tests/stars.test.ts` checks that both catalogues agree on Proxima's position.
- Real data enters through `src/sim/solarSystemData.ts`. `main.ts` preloads it with a 5 s
  timeout before the app starts, so presets can stay synchronous via `getSolarData()`. Without
  data, they fall back to built-in values.
- Moon presets set `sim.softening = 1e-8` (1.5 km). The default 1e-4 AU (15,000 km) is larger
  than Phobos's orbit and breaks it.
- Moons use *fitted mean elements*: about 200 orbits of Horizons samples, fitted to a
  constant a/e/i plus linear node, periapsis and mean-longitude rates. A single osculating
  snapshot drifted 50–65% of the orbit within months for the Moon and Io. Now the error is
  about 2% for the Moon and under 0.1% for the others (`tests/solarsystem.test.ts`).
- `scripts/build-solar-system.mjs` caches Horizons responses in `node_modules/.cache/horizons`
  because Horizons sometimes returns HTTP 503. Just rerun it.
- Run the moons in planet-centred presets. A global adaptive timestep with Phobos (7.6 h
  period) makes the full Solar System crawl.
- Horizons API: `https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='599'&...`.
  Parse the `result` text between `$$SOE` and `$$EOE`.
- The SBDB API is at `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=Ceres&phys-par=1`.
- Anything that isn't real data must say so in the UI tip text. Never present procedural
  values as real.
