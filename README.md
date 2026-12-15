# Astrarium: a browser universe sandbox

Explore a procedurally generated galaxy and warp into any of its 30,000 star systems. Visit the
real Solar System on any date or 4,800 real exoplanet systems. Then break them: fling planets,
shatter worlds, tear moons into rings, detonate supernovae, age stars into white dwarfs, and
watch black holes spiral together while radiating gravitational waves.

You can also play challenges, take guided lessons with live graphs, script your own force laws,
record replays, share scenes in a community gallery, build universes with friends in real time,
or describe a scene in plain English and have Claude build it.

Everything except the optional companion server runs in the browser.

**Documentation:** the [user guide](docs/GUIDE.md) explains how to use everything, step by step;
the [developer guide](docs/DEVELOPER.md) covers the architecture, tests and how to add features;
[HANDOFF.md](docs/HANDOFF.md) has the current status and backlog. This README is the full
feature reference and lists every data source.

| Black hole with gravitational lensing | Lesson with a live graph |
| --- | --- |
| ![Lensing](docs/screenshots/lensing.png) | ![Lesson](docs/screenshots/lesson-graph.png) |
| **Challenge: Save the Earth** | **Real exoplanets: TRAPPIST-1** |
| ![Challenge](docs/screenshots/challenge.png) | ![TRAPPIST-1](docs/screenshots/trappist.png) |
| **Scripting console** | **Black hole inspiral (relativity on)** |
| ![Console](docs/screenshots/console.png) | ![Inspiral](docs/screenshots/inspiral.png) |
| **Galaxy map** | **A moon torn into a ring** |
| ![Galaxy map](docs/screenshots/galaxy-map.png) | ![Ring maker](docs/screenshots/ring-maker.png) |
| **Giant impact** | **2,000-star cluster (Barnes–Hut)** |
| ![Giant impact](docs/screenshots/giant-impact.png) | ![Star cluster](docs/screenshots/star-cluster.png) |
| **Real Solar System (JPL data)** | **Jupiter's moons at true scale** |
| ![Real Solar System](docs/screenshots/real-solar-system.png) | ![Jupiter's moons](docs/screenshots/jupiter-moons.png) |
| **Every star within 33 light-years (HYG)** | **The Milky Way (real structure)** |
| ![Nearby stars](docs/screenshots/nearby-stars.png) | ![Milky Way](docs/screenshots/milky-way.png) |
| **Saturn's real rings (NASA radii)** | **Solar System at true scale** |
| ![Saturn's rings](docs/screenshots/saturn-rings.png) | ![True scale](docs/screenshots/true-scale.png) |
| **The Universe map: Local Group** | **The cosmic web (2MASS Redshift Survey)** |
| ![Local Group](docs/screenshots/universe-local.png) | ![Cosmic web](docs/screenshots/universe-web.png) |
| **The observable universe: CMB (WMAP)** | **Milky Way + Andromeda = Milkomeda** |
| ![CMB](docs/screenshots/cmb.png) | ![Milkomeda](docs/screenshots/milkomeda.png) |
| **Exoplanet hosts on the Milky Way map** | **NASA maps: Earth, Moon, Jupiter** |
| ![Exoplanet hosts](docs/screenshots/milky-way-exoplanets.png) | ![Real maps](docs/screenshots/real-maps.png) |
| **More real maps: Mercury, Mars, Phobos, Europa, Ganymede, Rhea, Iapetus, Vesta** | |
| ![More real maps](docs/screenshots/real-maps-more.png) | |

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # physics, science, real-data, challenge, lesson and web tests
npm run typecheck
npm run build      # static site in dist/
```

The web app works fully on its own. The gallery, multiplayer and "Create with Claude" buttons
need the [companion server](#companion-server). Without one, they explain how to connect.

### Desktop app (Windows)

Astrarium also comes as a Windows program, built with Electron from the same code. Compared
with a browser tab, it:
- asks Windows for the **high-performance GPU**, so laptops with two graphics chips use the
  dedicated one
- is never slowed down in the background
- starts at high graphics quality
- works offline, with all the real data bundled
- spreads the physics over all your CPU cores: the particles (asteroids, debris, galaxy stars),
  and in big scenes the whole Barnes–Hut gravity tree
- runs its own companion server, so the community gallery and multiplayer rooms work with no
  setup
  - It listens only on this computer (127.0.0.1) and keeps the gallery in the app's data
    folder.
  - The Claude scene builder turns on if `ANTHROPIC_API_KEY` is set.
  - A server you choose in the app's settings takes precedence.

Download `Astrarium-Setup-<version>-x64.exe` (installer) or `Astrarium-Portable-<version>-x64.exe`
(runs without installing) from the [Releases](https://github.com/beyondthesky0099/Universe-sandbox/releases)
page, or from the latest **Desktop app** run on the Actions tab. Laptops with a Snapdragon (ARM)
processor take the `-arm64` files.

**Graphics on any laptop:**
- It asks Windows for the high-performance GPU, and ignores Chromium's GPU blocklist, so older
  Intel, AMD and NVIDIA laptop chips still draw with the GPU instead of software.
- It starts at **Ultra** quality: it renders at 1.5× the screen's resolution for sharp edges, with
  the largest planet textures and more bodies in full detail.
- **Keep it smooth** (on by default) lowers the resolution when the frame rate drops below about
  55 fps, and raises it again when there is room. A strong graphics card stays above screen
  resolution; integrated graphics stay smooth. The frame-rate readout shows the resolution
  whenever it is lowered.
- Settings shows which graphics chip is drawing, so you can check that the laptop is using its
  dedicated GPU. The files aren't code-signed,
so the first time you run one, Windows SmartScreen may say it's from an unknown publisher:
choose *More info → Run anyway*. Press F11 for full screen.

**How the multi-core physics works:** the pull of the bodies on each test particle is computed in slices, one per CPU core. The cores share memory through SharedArrayBuffer and coordinate with Atomics. This needs cross-origin isolation (the COOP and COEP headers), which the desktop app and the dev and preview servers send. GitHub Pages can't send those headers, so the website keeps the single-threaded path.
- **Exact results:** the threaded result is identical to the single-threaded one (tested).
- **Measured speed-up:** in a 4-core test machine, without a renderer competing for cores, the force calculation ran 1.8× faster on 2 threads and 2.4× faster on 3.
- **Where it matters:** that calculation is about 87% of each step in the asteroid-heavy scenarios (Solar System, Rogue star, the Sun's future).
- **Big scenes:** scenes big enough for the Barnes–Hut tree (the spiral galaxy, the cluster, galaxy collisions) share the tree itself.
  - The physics thread copies the tree into shared memory each step, and every core walks it for its own bodies and particles, in the same order, so the results are identical.
  - Measured in Node with 20,000 bodies: 1.75× on 2 threads and 3.2× on 4.
- The physics panel shows how many cores are in use. Add `#threads=0` to the address to turn this off.

To build or run it yourself:

```
npm run desktop       # build the web app and open it in the desktop shell
npm run desktop:win   # build the Windows installer and portable .exe into desktop/release/
```

To publish a release, push a tag such as `v0.2.0`. GitHub Actions builds both .exe files on
Windows and attaches them to a release for that tag. "Use my location" in the Sky tab doesn't
work in the desktop app, so type your latitude and longitude instead.

## The interface

Astrarium wears the **Beyond The Sky** brand kit:
- **Colours:** Void Black, Eclipse Red for primary actions and the active view, Cosmic Blue
  accents, and Starlight and Orbit Grey text.
- **Type:** Space Grotesk for headings, Inter for text, and IBM Plex Mono for labels and numbers.
- **Shape:** sharp corners.
- **No logo in the app:** the top bar shows the name Astrarium, and the app opens straight into
  the scene with no splash. The eclipse-ring mark remains the favicon and the desktop app's icon.

On the Galaxy Map and Universe views, names never pile up. Where labels would overlap, the
important ones stay and the rest fade out until you zoom in and there's room for them:
- "You are here" first;
- then well-known names like the Orion Nebula or M13, ahead of bare catalogue numbers;
- then nearer objects.


- **Top bar:** search, Places and photo mode on the left; the four views (Universe, Galaxy Map,
  Sandbox, Sky) in the middle; the ⋯ menu on the right. The menu holds lessons, challenges, the
  live graph, multiplayer, the gallery, the console, sound and the tutorial.
- **Icon rail (left):** each view's panel is split into panes, one at a time:
  - Sandbox: Scenes, Create, Real data, Events, Physics, Display, Save & share, Settings.
  - The Galaxy Map, Universe and Sky have their own panes.
  Click the open pane's icon again to fold the panel away and give the view the whole screen.
- **Dock (bottom, Sandbox):** rewind, play and fast-forward; the clock; the speed slider; record
  and undo; the Select, Add and Nudge tools; and quick toggles for trails, orbits, labels and
  habitable zones.
- **Inspector (right):** the selected body's facts and actions, with ✕ to close it.
- **Phones:** the rail becomes a tab bar along the bottom, and panes open as sheets above it.

## Features

### Play
- **🎯 Launch something at it:** select any body (Earth, Mars, the Sun, a moon, a star…) and open
  *Launch something at …* in its panel.
  - **What:** a real-size impactor (the 20 m Chelyabinsk meteor, Tunguska's 60 m asteroid, an
    Apophis-size rock, 1 km, the 10 km Chicxulub asteroid, a 60 km comet), a Mars-size Theia, an
    Earth, a Jupiter, a star, a white dwarf, a neutron star or a black hole, or a copy of any body
    in the scene. Tick *Launch the real one* to send the body itself.
  - **Speed** in km/s (asteroids hit Earth at 11–30, comets at up to 72), **where it comes from**
    (head-on, from behind, from the Sun's side, from outside, above or below its orbit), the
    **aim** (dead centre, off-centre, grazing, a near miss, a fly-by) and **when it arrives**
    (an hour to a year).
  - The course is planned in a ghost copy of the scene: the start is corrected until it lands
    where you aimed, through the Sun's tide and the target's own pull. The dashed line shows it,
    with the forecast: impact time and speed, energy in megatons (compared with Hiroshima,
    Chelyabinsk, Tunguska, Tsar Bomba and Chicxulub, and with the energy holding the target
    together), or the miss distance, a tidal disruption, or a body in the way.
  - **🚀 Launch** follows the target and sets the clock so it arrives in about 12 seconds. The real
    simulation flies it: impact, merger, shattering, tidal break-up or a slingshot. Then the
    panel reports what happened. Asteroids and comets meet planets at their real size, so a
    near miss can pass inside a planet's enlarged drawing (tick *Real sizes* to see it).
- **🌌 Build it in empty space:** the *Empty space (nothing)* scene has no bodies at all, and
  *Impact lab* has Earth alone, with no Sun to pull things off course.
  - Add (B) has a **Real bodies** group: the Sun, the eight planets, the Moon and Pluto, at their
    real masses and colours. Mercury, Earth, the Moon, Mars and Jupiter wear their real NASA
    maps and Saturn its real rings. The first is placed under its own name ("Earth"), later ones
    are numbered ("Earth 2") and dressed the same.
  - Click to place one; drag to give it a speed. With *Auto-orbit* on, the Moon placed next to
    Earth starts on a circular orbit around it.
  - Then select any of them and launch at it (above). For a body alone in space the directions
    are the scene's axes (from the +x side, the −z side, above…). There is now a Moon-size body
    to throw too.
- **Challenges** (🏆): Bullseye, Save the Earth, Twin Earths, Lord of the Rings, Slingshot,
  Trojan Parking and Black Hole Snack. Each one gives you a limited number of velocity pushes
  (Nudge tool: press on a body and drag, and a dashed line previews the new path). You earn
  1–3 stars for using smaller pushes. Every challenge has an automated test that proves it can
  be won.
- **Daily puzzle:** a new seeded comet-hits-planet puzzle every day, the same for everyone,
  with a shareable result line.
- **Missions:** the Hohmann transfer planner shows the two burns needed to reach another orbit,
  in the body panel, and the Slingshot challenge has a fuel budget for a gravity assist.

### Real data
- **The real Solar System on any date:**
  - Planet positions come from JPL's approximate Keplerian elements, valid 3000 BC – 3000 AD.
    The tests check them against JPL Horizons, and they agree to within 0.01 AU.
  - Pluto, the dwarf planets, large and visited asteroids (Vesta, Pallas, Hygiea, Apophis, Bennu,
    Ryugu), Earth's quasi-satellite Kamoʻoalewa and its two known Trojans (2010 TK7, 2020 XL5),
    and famous comets (Halley, Encke, 67P, Hale–Bopp, NEOWISE, and Tsuchinshan–ATLAS on its
    hyperbolic way out) come from **JPL Horizons**. Search finds them from anywhere.
  - The **4,000 brightest real asteroids, Jupiter Trojans, Centaurs and Kuiper belt objects**
    come from the **JPL Small-Body Database**. They replace the illustrative belt.
  - **The edge of the Solar System**, shown as you zoom out (drawn, not simulated):
    - the **heliopause** at about 120 AU, where the Sun's wind meets interstellar gas. Voyager 1
      crossed it at 121.6 AU in 2012 and Voyager 2 at 119 AU in 2018. It is blunt towards the
      interstellar wind (from ecliptic longitude 255°) and trails a tail; the shape is a sketch;
    - the **Oort cloud**: the inner (Hills) cloud from 2,000 to 20,000 AU, thicker towards the
      ecliptic, and the outer cloud out to about 100,000 AU. It has never been seen directly
      (it is inferred from long-period comets), so its points are illustrative. In the Solar
      System you can zoom out to 250,000 AU to see all of it before the Galaxy map takes over.
  - Comets and small asteroids meet planets at their real sizes, so real close passes (Apophis
    in April 2029, a spacecraft's flyby) don't count as collisions with the enlarged drawings.
  - Masses, radii, rotation periods and axial tilts are real. Planets are drawn with their real
    spin axes from the IAU (Uranus on its side, Venus upside down), and Saturn's rings lie in its
    true equatorial plane.
- **Real sizes:** tick **Real sizes** in the Simulation panel to switch any scene from enlarged
  bodies to true radii. Known Solar System bodies use their measured JPL radius. Everything
  else uses mass–radius relations for its kind, down to a black hole's Schwarzschild radius.
  Mergers, fragments and supernova remnants keep real sizes, and collisions only happen at
  true contact. **Solar System (true scale)** adds the 12 largest moons to the whole system.
- **Real spacecraft:** 17 missions from JPL Horizons appear at their true positions on any
  date they were flying: Voyager 1 and 2, Pioneer 10 and 11, New Horizons, Parker Solar Probe,
  JWST, the Nancy Grace Roman Space Telescope (at the Sun–Earth L2 point since December 2026), Europa Clipper, JUICE, Lucy, BepiColombo, Psyche, and the historical Cassini, Galileo,
  Juno and Rosetta. Pick 1989 to catch Voyager 2 at Neptune, or 2015 for New Horizons at
  Pluto. They're drawn as cyan diamonds and can be steered with the transfer planner.
- **Real moon systems at true scale:** Earth & Moon, Mars, Jupiter, Saturn, Uranus, Neptune and
  Pluto–Charon, with **every known moon**: all 460 in JPL Horizons, from Saturn's ring moonlets
  to the swarms of tiny, mostly backwards irregular moons millions of kilometres out. Each is at
  its real position for today, and the real Sun at its true distance lights each scene and
  pulls on the moons. Search finds any moon by name or designation ("Himalia", "S/2023 S 60",
  "moons of Uranus") and takes you to it. Most small moons have never been resolved, so their
  sizes are estimates from brightness, and the body panel says so. The small moons (under
  2 × 10¹⁸ kg) are test bodies: they feel the planet, the big moons and the Sun, but their own
  negligible pull is left out, which keeps a scene of 300 moons fast. Saturn's C, B and A
  rings, the Cassini Division and the F ring are 6,000 orbiting particles at the radii from
  NASA's ring fact sheet, with density weighted by optical depth. Moons use mean orbits
  fitted to about 200 orbits of Horizons data, and they stay within 5% of JPL's positions
  (tested).
- **Real exoplanets:** a browser for 4,847 confirmed systems (6,451 planets) from the NASA
  Exoplanet Archive. You can search them and filter for temperate worlds. Load any system as a
  live simulation; masses estimated from radii are marked.
- **Real stars:** **Nearby stars** maps all 319 catalogued stars within 10 parsecs (33
  light-years) at their true 3D positions, including red dwarfs, white dwarfs and binaries.
  Colours come from B−V, masses are estimated from spectral type, and the 29 stars with known
  exoplanets can be visited.
- **Moving stars:** the nearby stars move with their real space velocities: for three quarters
  of them, distances and motions come from ESA's **Gaia DR4** (with the binaries whose orbits
  DR4 solved); the brightest (such as Alpha
  Centauri A and B, too bright for Gaia) keep HYG's Hipparcos-era values. Speed time up to
  millions of years per second to watch the neighbourhood rearrange. The scene lists upcoming
  close passes: Ross 248 becoming our nearest star in about 36,000 years, and Gliese 710 passing
  just 0.05 parsecs (about 10,500 AU) from the Sun in 1.29 million years, through the Oort cloud,
  as Gaia studies predict.
- **The real night sky:** the sandbox background shows the 8,920 naked-eye stars
  (magnitude ≤ 6.5) in their true directions, so the constellations are where they should be.

### Learn
- **Lessons** (📚): Kepler's laws, escape velocity, orbital resonance, tides and the Roche
  limit, Lagrange points, gravity assists, the habitable zone, and Einstein's gravity. Each
  lesson sets up a scene, explains it, and checks your task automatically.
- **Live graphs** (📈, `G`): distance, orbital speed, eccentricity, periapsis direction (to
  watch precession) and total energy. **Pin run** keeps a curve so you can compare it with the next run.

### Science
- **N-body gravity:** a kick-drift-kick leapfrog integrator with an adaptive timestep. A
  **Barnes–Hut octree** switches on above 160 bodies, and physics runs in a **Web Worker**
  (add `#worker=0` to the URL to keep it on the main thread).
- **Relativity:** a first post-Newtonian correction gives perihelion precession, spinning black
  holes drag orbits round their axis (Lense–Thirring, at 2GJ/c²a³), and
  **gravitational-wave** emission (Peters) makes compact binaries inspiral and merge with a
  ripple. You can lower the speed of light to see these effects within seconds.
- **Collisions:** slow impacts merge; fast rocky impacts **shatter**. **Tidal disruption**
  happens inside the Roche limit.
- **Stellar evolution:** stars age along their main-sequence lifetime and become giants, then
  a planetary nebula, then a white dwarf. Massive stars go **supernova** and leave neutron
  stars (with a natal kick, Hobbs et al. 2005) or black holes. White dwarfs pushed past 1.4 M☉
  explode as Type Ia supernovae.
- **Supernova physics** (`src/sim/supernovaPhysics.ts`): 10⁵¹ erg of ejecta expanding
  homologously at up to √(10E/3M) (about 3,500 km/s for a Type II, 11,000 km/s for a Type Ia);
  a light curve from ⁵⁶Ni → ⁵⁶Co decay (Nadyozhin 1994) diffused out as in Arnett's model, plus
  the Type II-P hydrogen plateau (Kasen & Woosley 2009); a blast wave in free expansion, then
  Sedov–Taylor, then the radiative snowplow (Cioffi et al. 1988). A body is blown apart when the
  energy it intercepts exceeds its gravitational binding energy; otherwise it survives, but loses
  its orbit if the star lost more than half its mass.
  **Which supernova a star makes depends on its mass and metallicity** (`src/sim/stellarFate.ts`,
  after Heger et al. 2003, Sukhbold et al. 2016 and Heger & Woosley 2002). Metal-rich stars lose
  more mass to winds (Ṁ ∝ Z^0.85), and that decides what the star looks like when it dies and how
  it explodes:
  - 8–9.5 M☉: a faint electron-capture supernova (like SN 1054, which made the Crab).
  - A red supergiant (~3,500 K, 500–1,000 R☉): a Type II-P with a ~100-day plateau and a neutron star.
  - A blue supergiant at low metallicity (~16,000 K, ~40 R☉): a fainter plateau, like SN 1987A.
  - Above ~25 M☉ at solar metallicity, winds strip the hydrogen: a Wolf–Rayet star (60,000–110,000 K) makes a Type Ib, Ic or broad-lined Ic hypernova (3×10⁵² erg), with no hydrogen in the debris.
  - Metal-poor stars of ~40–100 M☉ collapse into black holes without a supernova, just a faint red glow.
  - Helium cores of 35–64 M☉ make pulsational pair-instability supernovae: bright colliding shells, then a black hole below the ~45 M☉ mass gap.
  - Helium cores of 64–133 M☉ (around 140–260 M☉ at low metallicity) make pair-instability supernovae, which leave nothing and make up to ~57 M☉ of ⁵⁶Ni.
  - Type Ia white dwarfs make less ⁵⁶Ni the more metal-rich they are (Timmes et al. 2003).

  Every star has a metallicity slider in its panel, and the panel says how the star will die. The
  **Supernova Zoo** scenario sets off six stars with six different fates. These are single-star
  trends: real boundaries also depend on rotation and binary companions.
  The ejecta are layered as in the explosion models (Woosley & Weaver 1995; Sukhbold et al. 2016;
  the W7 Type Ia model): iron and silicon in the slow core, then oxygen and helium, then the
  hydrogen envelope outside. Each glows in its strongest emission line: gold iron, orange-red
  sulphur, teal oxygen, red hydrogen-alpha. Most of the gas is in knots, as in Cassiopeia A,
  and it piles up behind the blast wave once that slows down, instead of outrunning it.
- **Analysis:** Lagrange-point markers, near-resonance detection (for example "2:1 with
  Jupiter"), tidal locking, climate and habitable zones, and forecasts of collisions and close
  approaches.

### Visuals
- **Real surfaces:** zoom in close and 20 bodies show real spacecraft maps:
  - Earth (NASA Blue Marble, with real cloud cover), the Moon (LRO) and Jupiter (Cassini)
  - Mercury (MESSENGER) and Mars (Viking)
  - Phobos, Europa, Ganymede, Callisto, Enceladus, Tethys, Dione, Rhea, Iapetus, Triton,
    Pluto, Charon, Vesta and Ceres (USGS global mosaics from Viking, Voyager, Galileo,
    Cassini, Dawn and New Horizons)

  The big ones are 4096 × 2048 (2048 × 1024 on phones). Other bodies use procedural surfaces.
- **Real relief:** the Moon, Mercury, Mars, Vesta, Ceres, Pluto and Charon carry their real
  elevation maps (laser altimeters on LRO and Mars Global Surveyor; stereo models from MESSENGER,
  Dawn and New Horizons). Craters, Valles Marineris and Olympus Mons catch the light and throw
  shade along the day–night line.
- **Regolith lighting:** airless worlds reflect light like dusty soil, not like matte paint
  (McEwen's lunar–Lambert law), so a full Moon is a flat bright disc, as in photographs, and
  night sides are dark.
- **Black-hole gravitational lensing** in screen space, plus **bloom**.
- Procedural planets with oceans, continents, ice, lava, storms, cloud layers, atmosphere glow
  and rings, all generated in more detail as you zoom in.
- **GPU mega-sim** (WebGPU): 8k–32k mutually attracting bodies, every pair computed directly
  on the GPU. It's only offered when the browser supports WebGPU.
- **VR:** the 🥽 button in the top bar appears when a WebXR headset is available (`src/render/vr.ts`).
  - **Sandbox:** a tabletop. The trigger pauses, the left stick turns the table and the right
    stick resizes it.
  - **Galaxy Map and Universe:** you stand where the camera was. The left stick flies where you
    look; the right stick snap-turns (left/right) and changes speed (up/down).
  - **Sky:** you stand under the real sky.
  - The thumbstick logic is unit-tested, but it hasn't been tried on a headset here.
- Graphics presets: Low, Medium and High.

### Create and share
- **Scripting console** (`` ` ``): JavaScript with an `api` object. Add bodies, push them, run
  code every frame, or install **custom force laws** (drag, MOND-like gravity, anything you
  like). The force laws run inside the physics worker. Save scripts as **plugins** that load
  with the app; click **API help** for the full API.
- **Create with Claude:** type "a red dwarf with three water worlds and a gas giant on a
  comet-like orbit" and the companion server turns it into a scene.
- **Replays:** press ● to record, then scrub, change speed, and save or open replay files.
  **🎥 Video** records the canvas to WebM.
- **Save, Open and Share link:** the scene is compressed into the URL.
- **Embed:** copies an `<iframe>` snippet with a minimal interface for blogs and course pages.
- **Community gallery** (🌐): publish scenes, browse the top and newest, and vote.
- **Live multiplayer** (👥): share a room code and edit the same universe together, with chat.
  The first person in a room runs the physics.

### Explore
- **The Universe map** (**Universe** tab, or zoom far out of any galaxy):
  - **869 real galaxies** of the Local Volume, out to 85 million light-years, from the Updated
    Nearby Galaxy Catalog. Each is at its measured distance and drawn at its true diameter:
    Andromeda, Triangulum, the Magellanic Clouds, Centaurus A, M81 and M82, the Whirlpool and
    the Local Group's dwarfs.
  - **38,000 more galaxies** from the 2MASS Redshift Survey trace the **cosmic web** out to
    about 700 million light-years. The Virgo, Fornax, Centaurus, Perseus and Coma clusters and
    the Great Attractor are labelled.
  - **647 bright galaxies beyond the Local Volume** are clickable too, including M87 (Virgo A,
    home of the first black hole ever imaged), M49, M60, the Sombrero, M77 and Fornax A. They
    are placed by redshift, and their panels say so.
  - **The edge of the observable universe:** the cosmic microwave background from NASA's WMAP
    9-year map, on a sphere at its real distance: 45.3 billion light-years, just inside the edge
    of the observable universe at 46.2 billion (Planck 2018 cosmology). From inside it's a
    faint backdrop; zoom all the way out to see the whole observable universe from outside,
    with every galaxy above a speck at its centre.
  - Click a galaxy for its type, distance, size, mass, gas and motion (Andromeda is
    approaching at 296 km/s). Zoom in or press **Visit** to explore it. Visited galaxies are
    procedural stand-ins shaped like the real one (spiral, elliptical, lenticular, irregular
    or dwarf), clearly labelled as such.
- **The Milky Way** is the default galaxy (seed 1). It uses an approximate model of the real
  structure, after Reid et al. 2019 and Vallée 2017:
  - the Sun 8.2 kpc from the centre and 20 pc above the plane
  - four logarithmic spiral arms (Scutum–Centaurus, Sagittarius–Carina, Perseus and Outer)
    at a 12° pitch, plus the Local (Orion) Spur
  - the central bar at 27°, and Sgr A*
  - 12 real star clusters and 10 real nebulae (Pleiades, Omega Centauri, Orion Nebula, Crab,
    Carina, …) at their real galactic coordinates and distances

  - **Real black holes and pulsars**, labelled at their true positions: Gaia BH1, BH2 and BH3,
    Cygnus X-1, V404 Cygni, A0620-00, the Vela Pulsar and PSR J0437-4715. Positions come from
    SIMBAD; masses and distances come from each discovery paper.
  - **All 26 of Gaia DR4's black holes** (Gaia BH1 to BH26, December 2026). Gaia found each one
    from the wobble of a star orbiting something heavy and invisible. Among them:
    - Gaia BH21, the nearest black hole known, 650 light-years away; its visible partner is a
      white dwarf.
    - Gaia BH15, 37 M☉, heavier than BH3, around a pulsating red giant.
    - Gaia BH4, whose star goes round in 45 hours.
    - Two whose partners are hot subdwarf stars (BH6, BH10).
    Each opens in the Sandbox with the star where Gaia's orbit puts it today. Its card gives the
    mass range, the star's type, the orbit and its tilt. Search finds them as "Gaia BH21" or
    "Gaia-BH21", or by the star's Gaia DR4 source id.
  - **Gaia DR4's planet candidates** (December 2026): 9,413 stars where Gaia saw a planet or
    brown dwarf, from the wobble of the star on the sky, from a transit or from the star's
    changing speed. Planets are green, brown dwarfs amber, heavier or unmeasured companions grey;
    Gaia's 13 confirmed planets (Gaia-1b to Gaia-14b; Gaia-3b turned out spurious) and the nearest
    candidate planets are named. (3,614 planets, 5,514 brown dwarfs and 285 heavier or unmeasured.)
    - The card says how Gaia found it, its mass (for a wobble, the mass if it gives off no
      light, with Gaia's range), its orbit and tilt, the star, and whether the system was
      already known (TOI-…, HD …).
    - Enter opens the star with its companion on Gaia's orbit. Search finds them by Gaia's ids
      ("Gaia-ASOI-00788", "Gaia-4b") or the known system's name. Layers → "Planet candidates
      (Gaia DR4)" turns them off.
  - **Zoom in to arrive.** Select a black hole or pulsar (click its name or dot), then zoom in or
    press Enter, and it opens in the Sandbox.
    - Each black hole comes with its companion star on the orbit from its paper or from Gaia DR4.
      BH1–3 keep their papers' masses (pinned down with radial velocities); Gaia DR4 adds where
      the star is on its orbit, and the card shows Gaia's own mass beside the paper's.
    - The Gaia black holes are dormant: no disc, only their shadow and the bending of starlight.
    - The X-ray binaries feed from a disc.
  - **Search by kind.** The global search (🔍), the Galaxy Map's star search and the Universe
    pane's Find box all take a kind of object as well as a name: "pulsars", "agn", "quasars",
    "novae", "black holes", "cepheids", "masers" list the famous ones first.
  - **Visit an active nucleus.** Every quasar, Seyfert, LINER and blazar on the Universe map,
    and every named galaxy that hosts one (M77, M87, Centaurus A…), has a *Visit the nucleus*
    button, and the core of such a galaxy's map is that nucleus. The scene is to scale: the
    black hole (its measured mass where a paper has one, else one that would shine as bright as
    the catalogue says) with its disc, the broad-line clouds orbiting light-days out, a nuclear
    star cluster, the dusty torus a parsec out, ray-marched so that it hides the nucleus when seen
    edge-on, and twin jets beamed towards whichever side faces you. The camera starts where the
    unified model puts you: past the torus for a Seyfert 1 or quasar, through it for a Seyfert 2,
    down the jet for a blazar. Zoom in ten thousand times to reach the disc.
  - **Phoenix A**, the black hole at the heart of the Phoenix Cluster, may be the heaviest known:
    about 100 billion M☉ (Brockamp et al. 2016), 2.5 times TON 618. That figure is a model
    estimate from the shape of its galaxy's core, not a measurement, and its card, search entry
    and nucleus scene all say so. Its nucleus is a type 2 quasar hidden behind dust (Ueda et al.
    2013). Search "Phoenix A" and press *Visit the nucleus*.
  - **NGC 4258's warped maser disc.** In M106's nucleus the torus gives way to the disc that
    water masers have mapped (Humphreys et al. 2013): gas 0.1–0.3 pc from a 40-million-M☉ hole,
    warped in tilt and twist exactly as measured, with the red and blue high-velocity masers on
    its edges and the systemic masers in front. The camera starts where Earth is, and the masers
    fade when you fly round, because they beam only towards us.
  - **Radio lobes.** Tick *Radio lobes* in the Universe's Layers pane to see 38 radio galaxies' lobes in
    real radio-survey pictures (LOFAR, NVSS, SUMSS, GLEAM, WENSS), at their true size and angle
    around their galaxies: Cygnus A's two lobes 180 kpc apart, Centaurus A's 8° across the sky (half
    a million parsecs), M87's halo. Seven of them (3C 31, 3C 236, 3C 285, 3C 293, NGC 6109,
    3C 338, 3C 465) are LOFAR's 144 MHz pictures from LoTSS-DR2, seven times sharper than NVSS,
    with the jets' twists and bent tails. The galaxy panel gives the size.
  - **All 402 known Galactic novae and 1,601 other cataclysmic variables.** Novae (orange-red,
    recurrent ones deeper red) sit at Schaefer's best distances; the rest have Gaia DR3 distances.
    Zoom in to one and the white dwarf appears with its accretion disc (none for a polar, whose
    magnetic field channels the gas onto its poles) and its donor on the catalogued orbit, at
    real sizes. Masses the catalogue lacks take typical values, and the scene says so.
  - **Mass transfer.** In every nova, cataclysmic variable and X-ray binary you can watch the
    gas move:
    - The donor fills its Roche lobe (stretched towards its companion), and gas pours through the
      inner Lagrange point in a stream that the orbit's turning bends ahead. It strikes the disc's
      rim at a flickering hot spot. The disc is as big as the companion's tides allow, and its
      colour follows its temperature, hot inside and cooler at the edge.
    - Polars: partway down, the white dwarf's magnetic field takes the stream and leads it along
      a field line onto a hot spot near a magnetic pole. Intermediate polars keep a disc with its
      middle cleared.
    - High-mass X-ray binaries: a supergiant blows a wind that spirals out as the orbit turns,
      and the compact object bends some of it onto itself (Cyg X-1). A Be star throws off a disc
      of gas in its equator that the compact object crosses near periastron.
    - The scene says how much gas moves and why: gravitational waves or magnetic braking draining
      the orbit, the donor's thermal timescale, an evolved donor's swelling, or wind capture,
      with the light the infall gives off.
  - **Outbursts, eruptions and eclipses.**
    - Dwarf novae flare: every few weeks the disc heats up, turns blue-white and drains onto the
      white dwarf, then fades over a few days. SU UMa stars add longer superoutbursts, and WZ Sge
      stars wait decades. The scene starts just before an outburst.
    - Novae replay their eruption: the white dwarf flares to its catalogued peak, fades at its
      catalogued rate, and throws off a clumpy shell at the measured ejecta speed. The shell blows
      the disc away for a few weeks. The scene says how much hydrogen sets it off, and when the
      next eruption is due.
    - Eclipsing systems start seen from Earth, at their catalogued inclination: once an orbit the
      donor passes in front of the disc.
    - The live graph (📈) has a *Brightness* setting: the light curve in visible light, as seen
      from wherever the camera is. Look along the orbit to see eclipses.
  - **2,205 classical Cepheids** (yellow) at their period–luminosity distances, Delta Cephei and
    Polaris among them. Visit one and it swells, shrinks and brightens at its real period.
  - **199 maser sources** (green) with radio parallaxes from BeSSeL and VERA, the most precise
    distances across the disc, each tagged with its spiral arm. Visiting one shows a massive
    protostar in its gas disc with a few young neighbours (illustrative), or a red supergiant.
  - **3,632 real pulsars** from the ATNF Pulsar Catalogue at their estimated distances: young
    pulsars in blue, millisecond pulsars in white, 13 magnetars in magenta. The famous ones are
    named, and every one can be found with search.
  - **Zoom in to about 0.2 light-years.** Even a planetary nebula under a light-year across, like
    the Ghost of Jupiter, fills the view, as a shell of glowing oxygen and hydrogen around its
    white-dwarf star.
  - **4,813 real stars with known exoplanets** (NASA Exoplanet Archive), placed by their real
    galactic coordinates and distances. Click one to see its planets and visit it. The streak
    toward Cygnus is the field of view of the Kepler space telescope.

  The 30,000 explorable star systems are procedural stand-ins for its ~100 billion stars, and
  the UI says so.
- Any other seed generates a procedural spiral galaxy with clusters, nebulae, dust lanes and
  a central supermassive black hole.
- Search and filter 30,000 systems for habitable worlds, gas giants, binaries and more.
  Bookmark systems, and see which ones you've visited.
- Zoom into a star to warp into its system, and zoom out to return to the galaxy.

### Real asteroid flybys
Pick an upcoming close approach to Earth and press **Watch flyby**. There are eight, from JPL's
close-approach database: Apophis passing 38,011 km from Earth's centre on 13 April 2029
(inside the geostationary ring), 2024 YR4 in 2032, and others. Each starts four days before
closest approach, using the asteroid's, Moon's and Sun's real positions from JPL Horizons, at
true scale. The simulation then reproduces the encounter: the tests confirm Apophis's closest
distance to within 2% and its time to within an hour.

### Real nebulae
The map shows **5,676 real nebulae** from professional catalogues:

| Type | How many | Catalogue |
|---|---|---|
| HII regions (where stars are being born) | 2,174 | every confirmed one in the WISE catalogue |
| Planetary nebulae (shells from dying stars) | 1,143 | the Strasbourg-ESO catalogue |
| Supernova remnants | 294 | Green's catalogue, with distances for 187 from Ranasinghe & Leahy (2023) |
| Dark nebulae | 1,907 | Barnard's 349 dark objects, plus the Lynds clouds Barnard didn't list; 442 at Gaia distances of their molecular clouds (Zucker et al. 2020) |
| Reflection nebulae | 158 | van den Bergh's catalogue |

**Galaxy Map:** the nebulae with measured distances sit at their true 3D positions, as glowing clouds at their true physical size: 957 HII regions, 790 planetary nebulae, 187 supernova remnants and 140 reflection nebulae. The HII regions trace the spiral arms.
- **Every famous nebula is on the map.** 15 named nebulae have no distance in their own catalogue (the Lagoon, Eagle, Trifid, Rosette, Cone, Soul…). They take the distance of what lights or lies inside them: a maser with a radio parallax (Reid et al. 2019), the young star cluster at their heart at its Gaia distance (Hunt & Reffert 2023), their ionizing star's Gaia parallax, or their molecular cloud (Zucker et al. 2020). Search says which. Only Barnard's E, with no measured cloud nearby, stays on the Sky tab.
- Colours are the light each kind really emits: HII regions glow pink-red in hydrogen-alpha, planetary nebulae teal in doubly ionised oxygen, and reflection nebulae blue from scattered starlight. Each cloud is a few overlapping puffs spread through its volume, so it has depth as you orbit it. Clouds too small to see from far away are drawn at a minimum size and dimmed to match.
- Nebulae show their **real photographs** from the Digitized Sky Survey where the plates capture them: the 55 named ones (Orion, Carina, Lagoon, Eagle, the Crab, the Helix, the Horsehead, ...) and about 200 more glowing nebulae, plus 419 dark clouds on the Sky tab. The red plate is shown in red, the blue plate in blue and the fainter of the two in green, so stars stay white and hydrogen glow stays red. In emission nebulae the blue plate's excess over the red is the oxygen [O III] glow at 501 nm, which looks teal, so it adds to green too: the Ring, the Helix and the Cat's Eye show their teal centres, while reflection nebulae stay blue.
  - Each named nebula also has its own 512-pixel picture, four times sharper than its tile, loaded only when you fly up to it (phones too).
  - **The best-known nebulae use observatory photographs up close** (33 of them: Orion from Hubble, the Lagoon, Omega, Eagle and the Vela supernova remnant from ESO's VLT Survey Telescope, the Southern Ring from Webb, the Ring, the Crab, Cassiopeia A, the Eskimo and the Lobster's star cluster from Hubble, Tycho's supernova remnant in Chandra's X-rays, the Trifid and the Rosette from DECam, the Heart from Kitt Peak, ...), from the image archives of ESO, ESA/Hubble, ESA/Webb and NSF NOIRLab (CC BY 4.0). `node scripts/build-nebula-photos.mjs` reprojects each one into the survey picture's frame from the sky coordinates the archive gives for it. It checks the placement against the plates (mirror image, rotation, small shifts) and fills any corner the photograph doesn't reach from the plates. The photographer's credit shows at the bottom of the screen while the nebula fills the view. The far view uses the same picture.
  - `node scripts/build-nebula-images.mjs` photographs every nebula with a distance that is at least 1.2′ in radius, then keeps only the fields where the plates show diffuse light.
  - Most HII regions were found by WISE in the infrared and are hidden behind dust in visible light; their photographs show only stars, so they keep their emission-colour clouds.
  - Phones load only the named nebulae's page (1 MB); desktops load all four pages (5 MB).
- **Photographed nebulae become clouds of glowing points in 3D up close** (`src/render/photoPoints.ts`, `nebulaPoints.ts`): about 1.5 million points each (500,000 on phones), built in a background thread from the nebula's own sharp picture. That covers the 33 observatory photographs, the named nebulae's own pictures and Webb's five views.
  - Each point keeps the colour of its pixel, and together they add up to the picture's light, so seen from Earth's side the cloud is the photograph. From anywhere else it has depth, and you can fly in between the points.
  - A picture can't show depth, so the depth is a model, by the nebula's type. Planetary nebulae and supernova remnants are hollow shells: the brightness of the picture's rings is "onion-peeled" into nested shells, so a bright rim becomes the wall of a shell seen edge-on, and a faint halo becomes an outer shell. A nebula much longer than wide (the Red Spider, Lynds 483) gets two lobes, round in cross-section. The Crab fills its volume. HII and reflection nebulae are lumpy layers, their brighter gas nearer Earth. Each point sits near the middle of where its line of sight's light comes from, so filaments stay sharp seen from the side.
  - The picture's stars become points of their own, in front of the nebula, inside it and behind it, at their places in the sky; a planetary nebula's white dwarf sits at its centre.
- **Other nebulae become true volumes up close**, ray-marched on the GPU (`src/render/nebulaRaymarch.ts`). For every pixel, a ray steps through the gas, adding the light the gas emits and losing light to what it absorbs. Dust lanes darken what lies behind them, and the cloud has depth and parallax from every side.
  - A tone curve keeps each colour's hue as it brightens, so the cores of the Orion Nebula or the Crab roll off towards their own colour instead of burning out to white.
  - A dark cloud with glowing gas behind it is drawn from its photograph: the Horsehead stands as a silhouette against the red curtain of IC 434. Dark clouds against plain sky stay modelled dust.
  - Planetary nebulae show their central white dwarf, photographed or modelled.
  - **The others, by type:**
    - HII regions: clumpy gas around a cavity blown by their stars, teal oxygen inside and red hydrogen-alpha outside, with dust lanes.
    - Planetary nebulae: ellipsoidal shells.
    - Supernova remnants: thin, filamentary shells.
    - Dark nebulae: absorbing dust, faintly lit.
    - Reflection nebulae: blue scattered light.
  - Only the nebulae near where you're looking become volumes: two at a time on desktops, one on phones, with fewer ray steps on phones.
- Dark nebulae dim the light behind them. 442 of them are placed at the distance of their molecular cloud, measured with Gaia by Zucker et al. 2020: for example the Horsehead in Orion B at 411 pc, the Pipe at 180 pc and Rho Ophiuchi at 139 pc.
- Planetary-nebula distances come from Gaia parallaxes of their central stars where those are good, and otherwise from statistical estimates.
- Some HII distances are kinematic estimates, which can be off in the outer Galaxy.
- The remnant catalogue puts the Crab Nebula at 3.4 kpc (−1.0/+4.0), from the Crab pulsar's Gaia DR2 parallax. The long-standing estimate is about 2 kpc.
- Reflection nebulae are placed at the distance of the star that lights them. That's 140 of the 158, mostly from Gaia parallaxes via SIMBAD.
- Dark nebulae have no distances in their own catalogues. A cloud takes the distance of the nearest Zucker et al. 2020 sightline within 1° of its edge; Barnard 68 and the Snake take the Pipe's; the rest (1,463) appear on the sky only.

**Sky tab:** every nebula is outlined at its real position and angular size, and fades out in daylight. The 55 named ones show their Digitized Sky Survey photographs on the sky, at their true size and orientation.

Famous nebulae are labelled: Orion, Lagoon, Eagle, Helix, Ring, Cat's Eye, the Crab, Cassiopeia A, the Veil, the Horsehead, the Pipe, the Iris and others. The names are matched to the catalogues through the SIMBAD astronomy database, not typed in by hand. The Crescent and Witch Head nebulae, Barnard's Loop, the Gum Nebula, the Lambda Orionis Ring, the Spaghetti Nebula (Simeis 147) and M43 aren't in these catalogues: they're added from `scripts/build-famous-objects.mjs` (below). The California Nebula is still left unlabelled. Toggle the layer with **Real nebulae** in the Galaxy Map's Layers pane, or **Nebulae** in the Sky tab.

### What Webb (JWST) adds

- **Galaxies with Webb redshifts:** 19,159 galaxies whose distances JWST measured from their spectra, from the DAWN JWST Archive (JADES, CEERS, UNCOVER, CAPERS, RUBIES and more). On the Universe view each deep field is a thin beam back towards the Big Bang, coloured from pale blue nearby to deep red beyond redshift 10, and the best-known fields are named.
- **The most distant galaxy known:** MoM-z14 (redshift 14.44, seen 280 million years after the Big Bang; Naidu et al. 2025), which took the record from JADES-GS-z14-0 (14.18).
- **Little red dots:** the 341 compact red objects of Kocevski et al. 2024, in the same deep fields, drawn as larger red points. Many are thought to be black holes growing inside dense gas.
- **Exoplanet atmospheres:** 18 planets' cards (WASP-39 b, K2-18 b, TRAPPIST-1 b, 55 Cancri e, ...) say what Webb found in their atmospheres, what it means, and the paper.
- **The Pillars of Creation up close:** search for "Pillars of Creation" and you fly right up to them, inside the Eagle Nebula, where Webb's picture of the pillars (2022) is laid in. Its points take the place of the photograph's within Webb's footprint, at the same depths and in the photograph's colours on average, so up close it shows Webb's detail (zooming in on the Eagle, it appears below the centre).
  - `node scripts/build-webb-insets.mjs` builds it, after `build-nebula-photos.mjs`. The Carina "Cosmic Cliffs" (NGC 3324) and the Tarantula Nebula (in the Large Magellanic Cloud) have no nebula volume on the map yet to lay a Webb picture into.
- **The Webb flight:** one unbroken flight through five nebulae Webb photographed: the Crab Nebula, Cassiopeia A, Lynds 483, the Red Spider Nebula and the Exposed Cranium (PMR 1). Start it from the Galaxy pane ("🔭 Webb flight") or search "Webb flight". "⏺ Record it" saves the flight as a video with the name cards drawn in.
  - Each nebula is Webb's real picture at its real place in the Milky Way, and it becomes that nebula's 3D volume on the map (search "PMR 1" or "Red Spider (Webb)" to fly to one).
  - Up close each is a cloud of glowing points (above). A picture can't show depth, so the depth is a model: Cassiopeia A is the hollow shell that Doppler maps of its gas show it to be, the Crab fills its volume, Lynds 483 and the Red Spider have two lobes, and the Exposed Cranium is a shell.
  - The camera arrives on Earth's side, pushes in and swings a little to show the depth, then pulls back, crosses the Galaxy and dives into the next nebula (the smooth zoom-and-pan of van Wijk & Nuij 2003).
  - `node scripts/build-webb-views.mjs` builds the pictures.
- Toggles: "Webb deep fields (JWST)" and "Little red dots (JWST)" on the Universe tab.

### The cosmic web out to billions of light-years (DESI) and Planck's clusters

- **DESI:** 400,750 galaxies and quasars from the first data release of the Dark Energy Spectroscopic Instrument (1 in 24 of its 9.8 million), each at the comoving distance for its redshift: bright galaxies in warm white (to redshift 0.6), red galaxies in orange (to 1.1), star-forming galaxies in blue (to 1.6) and quasars in violet (to 3.5, seen as they were 12 billion years ago). Zoom out past a billion light-years to see it.
  - Seen from outside, the whole survey piles up along every line of sight, so it's drawn faint. **Only DESI's slice, face-on** shows instead every bright and red galaxy within 1° of the celestial equator (about 420,000) and flies out to look down on that sheet: the filaments and voids of the cosmic web, reaching back 8 billion years.
- **Planck SZ clusters:** the 1,094 galaxy clusters of the second Planck catalogue with a redshift and a mass, found by the shadow their hot gas casts on the cosmic microwave background (the Sunyaev–Zel'dovich effect). Ice blue, bigger for heavier clusters, the farthest seen as it was 7.8 billion years ago; the Coma Cluster, the Bullet Cluster, El Gordo and other famous ones are named. They show in the microwave and X-ray views too.
- Toggles: "Deep cosmic web (DESI)", "Only DESI's slice, face-on" and "Planck SZ clusters" on the Universe tab.

### Euclid's pictures up close

- **Real pictures of galaxies and lenses:** ESA's Euclid telescope photographed 11 targets in its Early Release Observations and the Einstein ring in NGC 6505. Each picture is laid into the Universe view at its galaxy, facing Earth and as wide as the patch of sky it shows. Fly to one from Earth's side (search for it, or click its name) and the picture takes over from the drawn galaxy. From other angles the drawn galaxy comes back, since a flat picture would give itself away.
  - Galaxies: IC 342 (the "Hidden Galaxy"), NGC 6822, IC 10, NGC 2403, Holmberg II and NGC 6744, plus the Dorado Group (NGC 1549 and NGC 1553).
  - Clusters: the Perseus Cluster and Abell 2764, and the lensing cluster Abell 2390, whose mass bends the light of galaxies behind it into arcs.
  - The Einstein ring in NGC 6505: the light of a galaxy far behind it (4.4 billion light-years away), bent into a perfect ring.
- Euclid's dark-matter maps from weak lensing aren't public yet: its first data release (November 2026) left out weak lensing, which is due in June 2027. Its quick and first releases also carry a non-commercial licence, so they're left out.
- Toggle: "Euclid pictures" on the Universe tab (also in the visible and near-infrared views).

### Roman's first pictures

The Nancy Grace Roman Space Telescope launched on 30 August 2026 and released its first pictures
on 7 December 2026. Roman sees in the infrared, and its camera takes in 100 times more sky at once
than Hubble's.

- **In the Universe view:** two of the pictures are of galaxies, and they are laid in where they
  belong, like Euclid's. Fornax A (NGC 1316) is a giant galaxy wrapped in shells of stars from an
  old merger, and Abell 3128 is a galaxy cluster 800 million light-years away. Fly to one from
  Earth's side and the picture takes over. Toggle: "Roman pictures" in the Universe's Layers pane.
- **In the Sky tab:** every picture is pinned to the sky at its true size, at the right angle.
  The *In the sky* pane lists them: pick one to turn to it. They show only when the sky is dark.
  Toggle: "Show them in the sky".
- **Placed by their stars:** NASA's images carry no sky coordinates, so each one was matched star
  for star against the 2MASS infrared catalogue to find its centre, its tilt and its size. A
  picture is kept only if at least 100 of its stars line up with 2MASS.
- **In the Solar System:** Roman itself is one of the real spacecraft, at the Sun–Earth L2 point
  near Webb. In enlarged-size scenes it hides inside the drawn Earth, as Webb does; switch to true
  scale to see it.
- Roman's surveys and catalogues aren't public yet. Science operations begin in January 2027, and
  NASA says the data will be made public as soon as it's processed.

### Layers: turn surveys on and off
Both maps have a **🧩 Layers** pane with every survey and catalogue as a checkbox, grouped by
kind. In the Universe: the cosmic web, DESI, Euclid and Webb; Abell, Planck and eROSITA clusters;
quasars, Seyferts, blazars, Fermi, radio lobes and LOFAR's giants; gamma-ray and fast radio bursts;
Laniakea, the Zone of Avoidance, dark matter and the microwave background. In the Galaxy Map: Gaia
stars, Cepheids, Wolf–Rayet and hypervelocity stars; nebulae, clusters, the Local Bubble, the
bubbles and masers; pulsars, X-ray binaries and novae. **All on** and **All off** switch them
together (All off leaves the plain map), and every choice is remembered for your next visit. The
wavelength menu is in the same pane.

### X-ray clusters (eROSITA)

- **10,441 galaxy clusters and groups** from eROSITA's first all-sky X-ray survey (eRASS1), at their real distances in the Universe view: gold dots, bigger for heavier clusters. eROSITA sees the clusters' gas, at tens of millions of degrees; that's ten times as many clusters as Planck found. They fill only half the sky, Galactic longitudes 180–360°, because only the German half of the survey is public. Clusters that Planck also found carry its names (the Bullet Cluster, El Gordo, Abell 1689…). Toggle: "X-ray clusters (eROSITA)" (also in the X-ray view).
- The Sky tab's X-ray choice also has the eRASS1 map itself: see **Other wavelengths** above.

### Giant radio galaxies (LOFAR)

- **2,060 giant radio galaxies** from LOFAR's Two-metre Sky Survey (LoTSS-DR2; Oei et al. 2023), at their real distances in the Universe view: coral dots, bigger for longer lobes. Each is a galaxy whose black hole has blown radio lobes more than 0.7 Mpc (2.3 million light-years) end to end. Alcyoneus, 5 Mpc (16 million light-years), and the three longest are labelled. They cover only the part of the northern sky the survey has mapped. Toggle: "Giant radio galaxies (LOFAR)" (also in the radio view).

### The real gamma-ray sky (Fermi)

- **Gamma-ray blazars:** 1,869 active galaxies with measured redshifts from Fermi's 4LAC-DR3 catalogue, almost all of them blazars, placed at their real distances in the Universe view. Pink are flat-spectrum radio quasars, violet BL Lac objects; bigger dots are brighter in gamma rays. The 12 brightest, led by 3C 454.3, are labelled. Toggle: "Gamma-ray blazars (Fermi)" (also in the gamma-ray view).
- **Gamma-ray pulsars:** the 231 pulsars of Fermi's third pulsar catalogue (3PC) with known distances, on the Galaxy Map: pink for millisecond pulsars, violet for young ones, 32 of which are silent in radio, like Geminga. A pulsar's card shows its gamma-ray power. Toggle: "Gamma-ray pulsars (Fermi)" (also in the gamma-ray view).

### 326 light-years of real stars (Gaia)
Press **✨ 326 ly (Gaia)** for every star within 100 parsecs (326 light-years) brighter than Gaia magnitude 11: about 45,500 stars from ESA Gaia DR4.
- **Real positions and motions:** each star sits at its measured position and moves with its real velocity, from Gaia's proper motion plus its radial velocity. About 10% have no radial velocity, so they move only across the sky.
- **Real structure:** the Hyades show up as a clump 47 parsecs away.
- **Colours** come from Gaia's temperatures.
- **Names:** bright stars are named from HYG. The very brightest, like Sirius, Vega and Arcturus, are too bright for Gaia to measure, so they come from HYG too.
- **Speeding up time** shows the neighbourhood drifting apart over millions of years.

### Real star clusters
**7,193 real star clusters** from two catalogues:
- **Gaia census (Hunt & Reffert 2023):** 6,818 open clusters and 228 moving groups, each with its Gaia distance, size, number of member stars and age.
- **Harris catalogue:** 147 globular clusters, with distances, sizes and metal content.

**Galaxy Map:** they sit at their measured distances. Open clusters are gold and crowd around the Sun, where Gaia's census is most complete. Globular clusters are orange and scattered through the halo.

**Sky tab:** every cluster is outlined at its real size.

49 famous clusters are labelled, among them all of Messier's open clusters, matched through SIMBAD by catalogue designation and position: the Pleiades, the Hyades, the Beehive, the Double Cluster, the Jewel Box, Omega Centauri, 47 Tucanae, M13 and others. Toggle them with **Real star clusters** in the Galaxy Map's Layers pane, or **Star clusters** in the Sky tab.

The 145 globular clusters with distances, and the open clusters with at least 300 Gaia members or a name, are also drawn as balls of stars at their measured sizes. Each is a Plummer sphere whose half-light radius is the catalogue's (Harris for globulars, Hunt & Reffert for open clusters), so flying to M13 or the Pleiades shows a cluster of stars rather than a dot. The stars are a representative sample: their number follows the cluster's brightness or membership, and their colours its age. They are not the cluster's real individual stars.

### Voyager Grand Tour
Pick a flyby and press **Fly with Voyager** to ride along on one of the six real planetary
encounters: Voyager 1 at Jupiter and Saturn, and Voyager 2 at Jupiter, Saturn, Uranus and
Neptune. Each starts two days out, with the spacecraft, the planet's major moons and the Sun
at their JPL Horizons positions, at true scale. The camera rides behind the probe looking at
the planet; press the button again to continue the tour. The simulated closest approaches
match Horizons to within 0.1% and a minute.

### Sky from Earth (planetarium)
The **Sky** tab shows the real sky from anywhere on Earth at any time: the Sun, the Moon with
its phase, the planets and 8,900 stars, with twilight colours. Pick a city, type a latitude and
longitude, or use your location, then run time forward. The Moon comes from the main terms of
the ELP-2000/82 lunar theory (Meeus), and the planets from JPL's approximate elements. The tests
check positions against JPL Horizons at three sites and four dates: the Moon is within half an
arcminute and most planets within one.

**Other wavelengths:** the Sky tab's Layers pane has a Wavelength menu that shows the whole sky as
telescopes see it in other kinds of light. Each band is a real all-sky survey, placed where it
really is on your sky, and each comes with a note on what you're seeing and its credit:
- radio at 408 MHz;
- the 21 cm line of hydrogen;
- the microwave background;
- carbon monoxide in molecular clouds;
- far, mid and near-infrared;
- hydrogen-alpha;
- ultraviolet;
- X-rays from ROSAT's all-sky survey, and a sharper, deeper map from eROSITA's first survey
  (eRASS1). It covers only the half of the sky that eROSITA's German team has released, Galactic
  longitudes 180–360°: the eROSITA bubbles, Vela, the Large Magellanic Cloud and thousands of
  clusters and black holes;
- gamma rays.

In these views daylight doesn't matter (radio telescopes work by day), the stars dim to a guide,
and the catalogue outlines hide. The maps are built by `node scripts/build-sky-bands.mjs`, through
the CDS hips2fits service and NASA SkyView.

The **Galaxy Map** and the **Universe** map have the same choice: the 🌈 switch just under the view
tabs (also in both maps' Layers panes). One wavelength applies to both maps.
Only what shines in that light stays on the map, each layer still following its checkbox, and a
note under the switch says what you're seeing:
- **Galaxy Map:** the Milky Way's stars, glow and dust change with the light. In radio and gamma
  rays the stars go almost dark, and pulsars, masers and the giant bubbles stay. In the far
  infrared the dust lanes glow instead of blocking. In the near infrared you see through the dust to
  the stars. In X-rays the X-ray binaries, the hot Local Bubble and the eROSITA bubbles remain; in
  gamma rays, the Fermi bubbles.
- **Universe:** ordinary galaxies dim where they're faint. Radio keeps the radio lobes, quasars,
  blazars and fast radio bursts. Microwaves bring up the afterglow of the Big Bang and the galaxy
  clusters. X-rays keep the clusters (their hot gas), the active nuclei and the gamma-ray bursts;
  gamma rays the blazars and the bursts. In radio, hydrogen, the infrared, X-rays and gamma rays
  the Zone of Avoidance goes, since that light passes through the Milky Way's dust.

### Point your phone at the sky
On a phone or tablet, open the Sky tab and press **📱 Point at the sky**, then hold the phone up.
The view follows the phone through its motion sensors, so whatever it points at is what the
screen shows. Put the crosshair on something and a card names it (planet, bright star, the Moon
and how much of it is lit) and says which way you are facing: handy at a star party for "what's
that bright one?". The side pane closes, the nebula and cluster outlines hide and the names grow,
so the screen shows just the sky. It switches to now,
in real time, at your location, and keeps the screen awake. North comes from the compass
(Chrome on Android reports it directly; on an iPhone, Safari asks for motion access first and
the compass heading is used). Compasses are easily thrown off by metal and phone cases, so if
the stars don't line up with the real ones, drag sideways to turn the view until they do.

### New from Rubin
The Vera C. Rubin Observatory photographs the whole southern sky every few nights and sends an
alert, within minutes, for anything that changed. In the Sky tab's *In the sky* pane, press
**🔭 What's new** to fetch the last three nights of its public alerts from the Fink broker:
supernovae (with their Transient Name Server names, and their type and redshift once
spectroscopy has classified them), likely supernovae not yet confirmed, sources brightening in
other galaxies, and flares on red dwarf stars. Up to 40 are listed and ringed on the sky
(supernovae orange, other named transients gold, brightening sources blue, flares red); pick
one to turn to it and see whether it is above your horizon. They are magnitude 16–24, far too
faint for the eye. The list is live, so it needs an internet connection.

### Solar eclipses
In the Sky tab, pick one of the 18 total, annular and hybrid eclipses of 2024–2035 and press
**Watch**. You stand at the point of greatest eclipse just before totality: the sky darkens
and the corona appears. A world map shows the path of totality and the moving shadow; click
it to watch from anywhere, and the panel gives the local duration and time. The shadow is
traced from JPL Horizons Sun and Moon positions and agrees with NASA's catalogue: time of
greatest eclipse within 1 s, central duration within 1 s, and path width within 1% (about 7%
for grazing eclipses). The corona's streamers are decorative.

### Halley's return (2061)
Press **☄️ Halley 2061** for the real Solar System in April 2061 with Comet Halley on its JPL
Horizons path (an orbit solution that includes the comet's jets). The simulation reproduces
JPL's perihelion on 28 July 2061 at 0.593 AU (within half a day and 0.5%), the pass 0.477 AU
from Earth the next day, and a close pass just 0.054 AU (8 million km) from Venus on 20 August.
All comets now grow tails as they near the Sun: a straight blue ion tail pointing directly
away from the Sun and a curved dust tail trailing behind. The tail lengths are illustrative.
The selected body's forecast also became more precise: it now finds the closest point between
its samples, so fast encounters like this one are no longer missed.

### Rubin's new asteroids
Press **🔭 Rubin's new asteroids** for the Solar System today with the 24,790 objects the Vera C.
Rubin Observatory discovered up to July 2026 (every object the Minor Planet Center credits to its
observatory code X05 that has a JPL orbit under that designation): about 22,000 main-belt
asteroids, 2,400 Kuiper belt objects beyond Neptune, Trojans and centaurs as particles, and as
named bodies the 56 near-Earth objects (orange), 2025 MN45 (which spins once every 1.88
minutes), the three largest Kuiper belt objects and the one whose orbit reaches farthest. Sizes
are estimated from brightness. Many orbits rest on only weeks of observations and will still
change.

### Real gravitational-wave events
Pick a LIGO/Virgo/KAGRA detection and press **Replay merger**. The list starts with 11 famous
ones: GW150914 (the first ever), the neutron-star collision GW170817, GW190521, GW190814 (a
lopsided pair) and the neutron star–black hole mergers. After them come the rest of the GWTC
catalogue, about 270 more mergers grouped by observing run, newest first: O4b (2024–25, from
GWTC-5.0), O4a (2023–24, GWTC-4), O3b and O3a. They include GW231123, the heaviest pair
yet (137 + 101 M☉). Each replay
uses the event's published masses, and the panel shows its real distance and how much mass
became gravitational-wave energy. The orbit and speed of light are scaled so the final orbits
play out in seconds, and the pair merges at the innermost stable orbit (6GM/c²).

Press **🔊 Hear the chirp** to hear the event as the detectors heard it: the leading-order
inspiral chirp of the real masses, redshifted by the source's distance (flat ΛCDM), ending in
the final black hole's ringdown at its fundamental frequency. GW150914 sweeps up through about
0.2 s to ring near 250 Hz, as observed; GW170817 is a 12-second excerpt of a chirp that lasted
about 100 s. Tick "4× higher" to make low chirps audible on small speakers. It is a
sonification from the published parameters, not the detector recording.

### Milky Way meets Andromeda
The **Milky Way meets Andromeda (real)** scenario simulates the coming collision in
kiloparsecs and millions of years:
- Andromeda at its catalogued position, 770 kpc away
- the HST-measured relative velocity (109 km/s closing, about 17 km/s sideways; van der Marel
  et al. 2012)
- both galaxies' masses, and Andromeda's real disk tilt

The cores meet after **about 3.9 billion years**, matching that study's prediction, and merge
into "Milkomeda" with long tidal tails. Each galaxy is a single softened mass, so the final
merger comes sooner than in reality, where dynamical friction delays it by about 2 billion
years.

### Scenarios
Solar System (today) · Solar System (true scale) · Milky Way meets Andromeda (real) · Earth & Moon · Mars, Jupiter, Saturn, Uranus and Neptune with their moons ·
Pluto & Charon · Planet Formation · Giant Impact · Ring Maker · Binary Star ·
Figure-8 Three-Body · Rogue Star Flyby · Black Hole Feast · Supernova · The Sun's Future ·
Relativistic Precession · Black Hole Inspiral · Pulsar Planets (PSR B1257+12) · Hulse–Taylor Binary Pulsar · Galactic Core · Star Cluster Collapse ·
Self-Gravitating Disk · Galaxy Collision · Empty Space

### Phones and tablets
On a touch-screen phone or tablet, or a device with 4 or fewer CPU cores or 4 GB of memory or
less, the app starts with lighter graphics (low quality, bloom and lensing off) unless you've
chosen your own settings, and runs the orbit forecast every 2 s instead of every second. In
a phone emulation (390×844 screen, 4× slower CPU) this took the default Solar System from
about 2.5 to 17 frames per second. In the Sky tab, pinch to zoom.

## Real atmospheres

Planets with air scatter sunlight as real atmospheres do (`src/render/atmosphere.ts`): single
scattering computed per pixel, with molecules scattering blue (Rayleigh, ∝ λ⁻⁴) and haze or dust
scattering mostly forwards (Mie), and light dimmed on its way in and out. The coefficients and
scale heights are the real ones:
- **Earth:** Bruneton & Neyret 2008: a blue limb and sky, and red-orange light along the day–night line.
- **Mars:** thin CO₂ plus blue-absorbing dust: a pale butterscotch haze.
- **Venus:** thick sulphuric-acid haze: a featureless yellow-white veil, as in visible-light photos.
- **Titan:** orange tholin smog reaching 600 km.
- **The giant planets:** thin limbs.
- **Procedural worlds:** air picked from their climate.

Each atmosphere is drawn in its real proportion to the planet's radius (Earth's 100 km is 1.6%),
at least 2% so it stays visible.

## Auroras

Planets with a magnetic field and air glow around their magnetic poles (`src/render/aurora.ts`):
- **Shape:** curtains of light ride the auroral oval, with drifting rays and folds, and a diffuse
  glow beneath them. Each oval sits around the magnetic axis, which is tilted from the spin axis
  and turns with the planet.
- **Earth:** dipole tilt 9.4° (IGRF-14). The oval is at ~67° magnetic latitude on the night side
  and ~77° on the day side. The light is green oxygen at 557.7 nm (100–150 km, the brightest), red
  oxygen at 630.0 nm above 200 km, and a violet N₂⁺ lower edge.
- **Jupiter:** tilt 10.3° (Juno). Its main oval is held in place by the planet's rotation, not the
  solar wind.
- **Saturn:** aligned within 0.01°. **Uranus:** tilt 59°. **Neptune:** tilt 47°.
- The giants' auroras shine in ultraviolet and infrared. They are drawn in false colour, as in the
  Hubble and JWST images.
- Visible auroras fade on the day side, where sunlight swamps them.
- **Strength:** set by the stellar wind, which scales with (starting distance ÷ distance)². Push a
  planet towards its star and its auroras brighten and spread towards the equator, as in a
  geomagnetic storm.
- **No aurora:** Venus, Mars and the Moon have no global magnetic field.
- **Procedural worlds:** gas giants, and rocky worlds with air from 0.3 Earth masses up, get a
  modelled aurora.

## Planet formation

The **Planet Formation** scene grows a planetary system from a young star's disc
(`src/sim/planetFormation.ts`), following the core-accretion picture:
- **The disc:** 80 planetary embryos carry the solids of a disc six times the minimum-mass solar
  nebula (Hayashi 1981). Beyond the snow line at 2.7 AU ice freezes out, so there is about four
  times more solid material there. The snow line is drawn as a blue ring, and the gas disc as a
  warm glow.
- **Collisions:** embryos crash and merge into bigger bodies. Their isolation masses (Kokubo & Ida
  2002) range from about a Moon to a Mars inside the snow line, and several Earths beyond it.
- **Giants:** a core past ~10 Earth masses pulls in gas faster and faster (runaway accretion,
  Pollack et al. 1996). It stops when it opens a gap in the disc, about a Jupiter mass at 5 AU
  (Lin & Papaloizou 1993), or when the gas runs out.
- **Clearing:** after 3 million years (Haisch et al. 2001) the star blows the gas away, and what
  hasn't become a giant by then stays rocky or icy. The new giants often scatter the leftover
  embryos, and sometimes each other.
- **Speed:** bodies here are drawn and collide much larger than real ones, so growth runs about
  3,000× faster than in nature, and the gas clock is sped up to match.

## Land on planets

Select a rocky planet or moon and press **🛬 Land** to stand on its surface (`src/render/lander.ts`):
- **The sky is the planet's own atmosphere seen from inside:**
  - Earth: blue by day, red at sunset.
  - Mars: butterscotch.
  - The Moon: black, with stars even at noon.
- **The day passes for real:** the Sun rises and sets as the planet turns at its real rotation
  rate. Time runs at ten minutes a second while you're down, and the HUD shows the local time.
- **The ground uses the planet's real map:** you land in the Arabian desert's colours if that's
  where you are. Relief is added on top: hills on worlds with air, craters on airless ones.
- **By day the stars fade:** a lit sky drowns them; at night they come back.
- **Controls:** drag to look around, WASD to walk, and the wheel to zoom. Take off (or Esc)
  returns to orbit.
- Gas giants have no surface to stand on.
- The terrain's shape is a model; only its colours come from the real maps.

## Real stars around the Sun (Gaia)

The Galaxy Map shows 61,033 real stars around the Sun from ESA's Gaia DR4: every star brighter
than magnitude 8 whose parallax is measured to 20% or better.
- **Where and what:** each star sits at its measured distance (after the parallax bias DR4 gives for each star),
  in its real colour, sized by its luminosity.
- **What you can see:** zoom in on "You are here" to find the real neighbourhood: the Pleiades and
  Hyades, the blue giants of Orion and Scorpius–Centaurus, and the Gould Belt. The procedural
  stars stand in for the billions Gaia can't show at this brightness.
- Turn them off with "Real stars (Gaia)" in the galaxy panel.

## Spinning black holes

Black holes have a spin, a* from 0 to 0.998, the most that gas can spin one up to (Thorne 1974).
It is set with a slider in the black hole's panel (`src/sim/kerr.ts`).
- **The horizon shrinks:** from 2 to about 1 GM/c².
- **The disc gets closer:** its inner edge, the innermost stable orbit, moves in from 6 to 1.24
  GM/c² (Bardeen, Press & Teukolsky 1972).
- **More energy comes out:** the disc turns 5.7% of the infalling mass into light without spin,
  and 32% at a* = 0.998.
- **The shadow changes shape:** seen from the side, it is flattened and pushed sideways, exactly
  as Bardeen (1973) calculated.
- **The shadow is the right size:** with **Real sizes** on, the dark disc is √27 GM/c² across in
  radius, 2.6 times the event horizon (a 10 M☉ hole: a 77 km shadow around a 30 km horizon); the
  horizon, the disc's inner edge and the lens all follow from it.
- **The accretion disc is shaded per pixel:**
  - Thin-disc temperatures.
  - The gas orbits at up to ~40% of light speed, so the side coming towards you is
    Doppler-boosted, bluer and brighter, and the other side is dimmed and reddened.
  - Gravitational redshift dims the inner edge.
  - With lensing on, the disc is drawn by tracing each pixel's light ray around the hole
    (Schwarzschild null geodesics, integrated in the shader): the far side appears bent up and
    over the shadow and again beneath it, the near side passes in front, and the Doppler
    brightening follows the real path of the light. Without lensing, a flat disc stands in.
- **Mergers leave spinning holes:** spin is worked out from the masses and spins (Rezzolla et al.
  2008). Two equal holes give 0.69; LIGO measured GW150914's remnant at 0.67.
- **Real values:** the galactic-core scene's hole spins at 0.94, as the Event Horizon Telescope's
  favoured Sgr A* models do.
- **Real pictures:** a black hole's panel has the Event Horizon Telescope's images under
  "📷 Real black holes, photographed", next to the simulated hole: M87* (2019) and Sgr A* (2022),
  each also in polarised light, which traces their magnetic fields. Sgr A*'s own picture comes up
  first in the S-stars scene. The caption compares the measured ring (42 and 51.8 micro-arcseconds)
  with the shadow general relativity predicts for each hole's mass, and gives the selected hole's
  shadow size.

## Realistic stars and planets

- **Star surfaces** (`src/render/starSurface.ts`) look as telescopes show them.
  - Stars cooler than ~7,000 K are tiled with convection cells (granulation) that slowly
    change, over larger supergranulation.
  - Red giants have only a handful of huge cells, as on Betelgeuse. Hot stars and white dwarfs
    are smooth.
  - The disc darkens and reddens towards its edge (limb darkening, per colour).
  - Sun-like stars have sunspots with filamentary penumbrae and bright faculae.
  - Close up, a faint corona surrounds the star.
- **Planets as photographed.** A planet where its star is overhead shows its map's true colour.
  - Jupiter's and Saturn's hazes absorb blue, so their limbs stay warm.
  - Gas giants without a real map get uneven belts and zones, turbulence sheared along them,
    spiralling storms, and quiet ice giants with methane streaks. Saturn has its north-polar
    hexagon.
- **Shadows and lights.**
  - Ringed planets shade their rings, and the rings band the planet with shadow.
  - Earth shows its city lights on the night side (NASA Black Marble).
  - The Sun glints off Earth's oceans.

## Neutron stars and pulsars

Zoom in on a neutron star and you see what its gravity and magnetism do (`src/sim/neutronStar.ts`,
`src/render/neutronStar.ts`):

- **Bent light.** Gravity bends its light so much that about three quarters of the surface shows
  at once, often both magnetic poles together (Beloborodov 2002).
- **Hot poles.** Heat flows along the magnetic field, so the magnetic poles glow brighter than the
  equator. The polar caps, where particles rain back down, are hottest.
- **Magnetic field and beams.** A dipole field is tilted from the spin axis.
  - Beams run along the magnetic axis, as wide as real radio beams (Rankin 1993), and sweep
    round like a lighthouse.
  - Each beam is drawn as glowing gas: a white core and a blue halo, blazing when you look down
    it. The star flashes when one crosses you.
  - Beyond the light cylinder the field can't keep up with the star and winds into a spiral (the
    striped wind), drawn as spiral streaks turning with the star.
- **Wind nebulae.** Young, powerful pulsars (the Crab, Vela and others above 10²⁹ W) sit in a
  glowing wind nebula.
  - It has a wispy torus in the spin equator, an inner ring of knots and jets along the spin
    axis: the pattern Chandra shows for both.
  - The side flowing towards you is brighter (Doppler boosting).
  - Like the wound field, it is drawn much closer to the star than to scale.
- **Real spin.** Known pulsars (the Crab, Vela, PSR J0437−4715, PSR B1257+12, the Hulse–Taylor
  pulsar) use their catalogued period and spin-down.
  - Other neutron stars, like those born in a supernova here, are typical newborn pulsars
    (Faucher-Giguère & Kaspi 2006).
  - Pulsars faster than 4 turns a second are slowed so the screen can show them.
- **Its panel** gives the period, magnetic field, age, temperature, spin-down power, light
  cylinder, density, gravity, escape speed and how much of the surface you can see.
- **Weighed and measured (NICER).** NASA's NICER X-ray telescope has measured both the mass and
  the size of five millisecond pulsars, from how gravity bends the X-ray pulses from their hot
  spots: PSR J0030+0451, J0740+6620 (2.07 M☉, the heaviest), J0437−4715 (the nearest), J1231−1411
  and J0614−3329 (10.3 km, the smallest).
  - Visit one from the Galaxy Map and it has its measured mass; its panel and its Galaxy Map card
    give the mass and radius with their uncertainties and the paper.
  - Its density, gravity, escape speed and light bending use the measured radius. Other neutron
    stars use a typical 12 km.
  - `node scripts/check-nicer.mjs` checks every number against the papers' abstracts on arXiv.

- **Hear it.** 🔊 plays its radio pulses as sound, one click per turn, at the real spin rate.
  Slow pulsars tick, Vela buzzes, the Crab growls and millisecond pulsars hum a note.
- **Visit any of 3,632 real pulsars** from the Galaxy Map or search.
  - Click a pulsar for its catalogued period, field, age and companion. Enter opens it in the
    Sandbox spinning at its measured rate.
  - A binary pulsar brings its companion on the catalogued orbit: a white dwarf, a second neutron
    star (the Double Pulsar's companion is a pulsar too) or an evaporating star.
  - Tight binaries use real sizes.

Scenes:
- **Pulsar Planets** is PSR B1257+12, where the first planets beyond the Sun were found in 1992.
  Its three planets, Draugr, Poltergeist and Phobetor, sit on orbits from the pulsar's timing.
- **Hulse–Taylor Binary Pulsar** is PSR B1913+16 on its measured orbit (Weisberg & Huang 2016),
  at real sizes and with relativity at the real speed of light.
  - The periastron turns 4.2° a year.
  - Its panel shows the classic chart: the orbit's measured decay against general relativity's
    prediction (99.83 ± 0.16% of it), the first evidence for gravitational waves.
  - The two stars will merge in 300 million years (Peters 1964).

## More about a planet

Select a planet or moon and open **📖 More about** in its panel:
- **Measured physical values:** radius, surface gravity, escape velocity, mean density, rotation,
  axial tilt and albedo (JPL), or for exoplanets the NASA Exoplanet Archive's radius, equilibrium
  temperature and discovery year. Modelled worlds get their size from their mass, and say so.
- **Worked out from its orbit:** starlight received, equilibrium temperature, and Hill sphere.
- **Earth Similarity Index** (Schulze-Makuch et al. 2011): radius, density, escape velocity and
  temperature compared with Earth's. Earth scores 1, Mars ≈ 0.7 and Jupiter ≈ 0.3. The index
  measures likeness, not habitability.
- Links to Wikipedia, or to the NASA Exoplanet Archive for exoplanets.

## Places

Press **L** or 📍 to save the current viewpoint in any view and come back to it later:
- **Sandbox:** the scenario and the camera. When you're following a body, the camera is stored
  relative to it, in its radii, so the place still works after it has moved on its orbit or the
  real-size toggle has changed.
- **Galaxy Map and Universe:** the camera and its target.
- **Sky:** the date, your place on Earth and where you're looking.
- Each place can be renamed, deleted, or copied as a link (`#place=…`) that opens the same view
  for anyone.
- A few famous places are built in: Earth beyond the Moon, Saturn's rings from above, Jupiter and
  its moons, the Orion Nebula, the Pleiades, the Crab Nebula and the Andromeda Galaxy.

## Photo mode

Press **P** or 📷 (next to search) to hide the interface and frame a picture in any view:
- Sliders for exposure, contrast, colour and field of view.
- Labels can be shown or hidden. In the Sandbox, O and T hide orbits and trails.
- **Save picture** renders the view again at 1×, 2× or 4× the screen's resolution, within the
  GPU's limits and about 16 megapixels, and downloads it as a PNG.
- Esc or P leaves photo mode.

## Fly a spaceship

In the Sandbox, **🚀 Fly a spaceship** puts a ship in orbit around the selected body (or
Earth), three of its real radii up, and switches the scene to real sizes so the orbit is visible
outside the planet.
- **Engines:** a chemical rocket (1 g, 10 km/s of Δv), an ion drive like NASA's Dawn
  (0.08 mm/s², 11 km/s), or a hypothetical fusion torch (1 g, no fuel limit).
- **Flying:** hold Prograde, Retrograde, Out, In, Normal or Anti (or W/S, A/D, Q/E) to thrust; a
  throttle sets the power. Gravity from everything in the scene acts on the ship, and the panel
  shows its altitude, speed, orbit, period and fuel.
- **Autopilot:** flies into orbit around any body in the scene. It accelerates, turns, brakes,
  then circularises and lets go. It runs inside the physics step, so it can hold an orbit that lasts
  hours even when time runs at days per second. A 1 g torch flies from Earth to Mars in about two
  days; a chemical rocket runs out of fuel long before.
- Ships collide with a body's real surface, not its enlarged drawing.

## Travel at any speed

On the Galaxy Map and in the Universe tab, the 🚀 bar at the bottom sets a travel speed:
- Real speeds: walking, a car, an airliner, the Space Station, Voyager 1 (17 km/s), the Parker Solar Probe (192 km/s), the fastest known star (1,700 km/s).
- Fractions of light speed, up to 99.99%, and light speed itself.
- Faster than light, up to a billion light-years per second, labelled as not physically possible (shown as a camera speed).

Tick **Travel at this speed** and clicking a name, double-clicking a star or galaxy, or picking a
search result travels there at that speed instead of flying in a moment. **Cruise** travels
straight ahead. The trip plays in about 25 seconds, or in real time, or ×1,000 up to
×1 trillion. Two clocks show the trip: Earth time (the galaxy's frame) and your own time on
board, slower by the Lorentz factor γ. For example, Alpha Centauri at 99% of light takes 4.41
years of Earth time and 0.62 years on board.

**Near light speed you see what special relativity predicts** (`src/render/relativity.ts`):
- Aberration crowds the stars towards the direction of travel (cos θ′ = (cos θ + β)/(1 + β cos θ)).
- The Doppler shift turns the sky ahead blue and behind red, as a blackbody D = γ(1 + β cos θ) times hotter or cooler.
- Beaming brightens the light ahead. It is softened on screen so the colours stay visible.

## Search everything

The 🔍 button (or `/`, or Ctrl+K) searches about 28,000 things at once, and picking a result
takes you there:
- **Galaxy Map:** nebulae and star clusters with measured distances, black holes and pulsars.
- **Sky tab:** named stars, the Sun, the Moon and the planets, and nebulae or clusters without a distance.
- **Universe tab:** galaxies and galaxy clusters.
- **Sandbox:** exoplanet systems and their planets (the system loads), the bodies in the current
  scene, and scenarios, gravitational-wave events, asteroid flybys and Voyager encounters.
- **Also:** lessons and challenges start, and eclipses open in the Sky tab.

Matching ignores case, spaces, punctuation and accents, and knows catalogue names: "m42",
"ngc 7293", "LDN 1689", "trappist-1 e" and "car neb" all work. Famous objects rank first.

## Controls

| Input | Action |
| --- | --- |
| Drag / right-drag / scroll | Orbit / pan / zoom (in Spawn and Nudge modes, right-drag orbits) |
| Click / double-click | Select / select and follow (Sandbox); select / fly to (Galaxy) |
| 🔍, `/` or Ctrl+K | Search everything, then Enter or click to go there |
| Click a name label | Go there: follow the body or the Lagrange point (Sandbox), fly to it (Galaxy Map, Universe), turn and zoom to it (Sky) |
| `Space` | Pause / resume |
| Hold ⏩ (or `.`) / tap ⏩ | Fast-forward at 10× while held / double the speed |
| Hold `R` (or ⏪) | Rewind |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `V` / `B` / `N` | Select / Spawn / Nudge tool (in the Galaxy view, `B` bookmarks) |
| `F` | Follow the selected body |
| `G` | Live graph |
| `` ` `` | Scripting console |
| `Del` | Delete the selected body |
| `H` / `O` / `T` | Toggle habitable zones / orbit path / trails |
| `[` / `]` | Slower / faster |
| `M` | Switch between Galaxy Map and Sandbox |
| `Enter` | Visit the selected star (Galaxy) |
| `?` | Tutorial |
| `Esc` | Cancel / unfollow / deselect |

### URL options

You can combine these after `#`, separated by `&`:

| Option | Effect |
| --- | --- |
| `preset=<id>` | Load a scenario on start: `solar`, `inspiral`, `precession`, `future`, `rings`, `impact`, `feast`, `supernova`, `core`, `cluster`, `spiral`, `galaxies`, … |
| `galaxy=<seed>` | Open a specific galaxy |
| `scene=<data>` | A shared scene (what **Share link** creates) |
| `embed=1` | Minimal interface for iframes |
| `room=<CODE>` | Join a multiplayer room |
| `server=<url>` | Use this companion server |
| `worker=0` | Run physics on the main thread |
| `tour=0` | Skip the first-run tutorial |

## Companion server

`server/` is a small Node service (no build step; Node 22.18+ runs the TypeScript directly). It
provides:

- `GET /api/health`: which features are enabled.
- `POST /api/describe`: the plain-English scene builder, using the Claude API through the
  official Anthropic SDK. It returns a structured scene that is validated against a schema and
  sanitised again in the browser. The model is set in `server/src/scene.ts`, with server-side
  fallbacks enabled for refused requests.
- `GET/POST /api/scenes`, `POST /api/scenes/:id/vote`: the community gallery, stored as a JSON
  file.
- `/ws`: the multiplayer relay. Rooms are host-authoritative: the host simulates and
  broadcasts, and guests send edits.
- Optionally, the built web app itself (`STATIC_DIR`), so one process serves everything.

```
cd server
npm install
ANTHROPIC_API_KEY=sk-ant-... npm start     # http://localhost:8787
npm test                                    # API, gallery and multiplayer tests
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | Listen port |
| `DATA_DIR` | `./data` | Where `gallery.json` is kept |
| `ALLOWED_ORIGINS` | `*` | Comma-separated browser origins allowed to call the API, e.g. `https://you.github.io` |
| `STATIC_DIR` | – | Serve a built web app from this folder (e.g. `../dist`) |
| `ANTHROPIC_API_KEY` | – | Enables **Create with Claude**. Without it, the gallery and multiplayer still work |
| `DESCRIBE_PER_HOUR` | `20` | Scene-builder requests allowed per visitor per hour |

> **Cost and abuse:** every scene-builder request is a paid Claude API call on your key. On a
> public deployment, set `ALLOWED_ORIGINS` to your site, keep `DESCRIBE_PER_HOUR` low, and set a
> spending limit in the Anthropic Console. Gallery posts and votes are rate-limited per IP, but
> there is no moderation or login.

### Docker

```
docker build -t astrarium .
docker run -p 8787:8787 -v astrarium-data:/data -e ANTHROPIC_API_KEY=sk-ant-... astrarium
```

The image builds the web app and serves it together with the API on port 8787. The gallery is
stored in the `/data` volume.

## Put it online

**Static site on GitHub Pages:**
1. In the GitHub repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Optional: to connect the site to your companion server, add a repository variable
   **`ASTRARIUM_SERVER_URL`** (Settings → Secrets and variables → Actions → Variables), for
   example `https://astrarium.example.com`.
3. Push to `main`, or run the *Deploy to GitHub Pages* workflow from the **Actions** tab. The
   site appears at `https://<user>.github.io/<repo>/`.

**Server:** run the Docker image (or `npm start` in `server/`) on any host that supports
WebSockets: Fly.io, Render, Railway or a VPS. Put HTTPS in front of it, because browsers on an
HTTPS page can't open `ws://` connections. If the server also hosts the app (`STATIC_DIR`, which
the Docker image sets up), you don't need Pages at all.

Players can also point the app at any server from the 🌐 or 👥 panel. The setting is saved in
their browser.

`.github/workflows/ci.yml` type-checks, tests and builds both the app and the server on every
push and pull request.

## Units, simplifications and limitations

- Simulation units are **AU, solar masses and years**, so `G = 4π²`.
- By default, body radii are **inflated** so bodies are visible and collide at solar-system
  scales (turn on **Real sizes** for true radii). Tidal limits always use nominal densities.
- Test particles (belts, debris, gas) are massless: they feel gravity but don't exert it. Mass
  lost to tidal debris isn't tracked.
- **Relativity** is approximate: a capped 1PN correction, the Lense–Thirring spin–orbit term in
  the test-body limit (spins fixed on one axis, no spin–spin term), plus orbit-averaged gravitational-wave
  energy loss. It reproduces precession and inspirals qualitatively, not to observational
  precision. The "light speed" slider exaggerates the effects on purpose.
- **Stellar evolution** uses simple mass–lifetime and mass–luminosity relations, not stellar
  models.
- The starfield's lensing is a screen-space effect, not ray tracing: a point-lens deflection with
  the Einstein radius for the camera's distance, θ_E = √(2 R_s / D), so the bent region grows as
  you back away (17 shadow radii from 1,000 Schwarzschild radii out). The accretion disc, though,
  is ray-traced: the lens pass integrates u'' = 3u² − u for each pixel's ray around the hole
  (non-spinning geometry; the shadow's spin-shaped outline is kept).
- JPL approximate elements are accurate to a few arcminutes for 1800–2050. Small bodies and
  moons use two-body Kepler motion from a 2026 epoch, so they drift slowly over decades.
  Moon systems leave out the Sun's pull and planetary oblateness. Exoplanet systems
  only include planets with a known orbit, and mutual inclinations are unknown, so orbits are
  drawn nearly coplanar.
- **Tested here:** physics, science, real-data, challenge, lesson and protocol suites, the
  server API, gallery and multiplayer (also end to end with two browsers), replays, embeds, and
  the scene-builder request and error handling against a fake client.
- **Not tested here:** live calls to the Claude API, WebGPU rendering on a real GPU (the compute
  shaders were validated, but the headless browser can't present WebGPU frames), VR headsets,
  sound output, and video recording on real hardware.

## Licence

Astrarium is © 2026 Bhanu Prakash. All rights reserved: see [LICENSE](LICENSE). The app may be used
free of charge for personal, educational and non-commercial purposes; copying, modifying or
redistributing it needs written permission. The third-party software, data and images it uses keep
their own licences, collected in `public/THIRD-PARTY-NOTICES.txt` (in the app: ⋯ → Legal). Rebuild
the notices with `node scripts/build-notices.mjs` whenever the credits below or the dependencies
change; a test checks they are current.

## Data credits

- *This research has made use of the NASA Exoplanet Archive, which is operated by the
  California Institute of Technology, under contract with the National Aeronautics and Space
  Administration under the Exoplanet Exploration Program.* The catalogue in
  `public/data/exoplanets.json` comes from the `pscomppars` table. Rebuild it with
  `node scripts/build-exoplanets.mjs`.
- Planet surface maps are NASA mission imagery: Visible Earth Blue Marble, the SVS CGI Moon
  Kit, Cassini PIA07782, and USGS Astrogeology global mosaics (public domain). Each source and
  processing step is listed in `public/textures/CREDITS.md`. Rebuild them with
  `node scripts/build-planet-textures.mjs` (Earth, Jupiter and the 1024-wide maps) and
  `python3 -I scripts/build-planet-relief.py` (the 4096-wide maps and the relief maps, from the
  LRO LOLA, MGS MOLA, MESSENGER, Dawn and New Horizons elevation models; needs numpy, Pillow
  and rasterio, and downloads about 8 GB).
- Saturn's ring radii, optical depths and albedos come from the NASA Saturnian Rings Fact
  Sheet (nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html). Rebuild them with
  `node scripts/build-saturn-rings.mjs`.
- Gravitational-wave events: masses and distances from the LIGO/Virgo/KAGRA discovery papers.
  `node scripts/build-gw-events.mjs` checks every number against the paper's arXiv abstract.
- The other gravitational-wave mergers: the cumulative GWTC catalogue (GWTC-1 to GWTC-5.0) of
  the LIGO Scientific, Virgo and KAGRA Collaborations, from the Gravitational Wave Open Science
  Center (gwosc.org), CC BY 4.0. Source-frame masses, remnant masses, luminosity distances and
  redshifts are the catalogue's median values. Rebuild with `node scripts/build-gw-catalog.mjs`.
- Asteroid flybys: the JPL Close-Approach Data API with JPL Horizons starting states (rebuild
  with `node scripts/build-flybys.mjs`).
- X-ray binaries: the Galactic HMXB catalogue (Fortin, García, Chaty & Coleiro 2023, A&A 671,
  A149; VizieR J/A+A/671/A149) with Gaia EDR3 distances (Bailer-Jones et al. 2021), and the
  Galactic LMXB catalogue (Fortin, Kalsi, García, Simaz-Bunzel & Chaty 2024, A&A 684, A124;
  VizieR J/A+A/684/A124). Wolf–Rayet stars: the VIIth Catalogue of Galactic Wolf–Rayet Stars
  (van der Hucht 2001, New Astron. Rev. 45, 135; VizieR III/215), photometric distances.
  Rebuild with `node scripts/build-galactic-objects.mjs`. Every one with a distance is on the
  Galaxy Map, and each opens in the Sandbox as its real pair; masses or periods the catalogue
  lacks take typical values, and the scene says so.
- Novae: Schaefer 2022, MNRAS 517, 6150 (VizieR J/MNRAS/517/6150), the best distance of every known
  Galactic nova. Cataclysmic variables: Canbay, Bilir, Özdönmez & Ak 2023, AJ 165, 163 (VizieR
  J/AJ/165/163), Gaia DR3 distances, with subtypes, masses and eclipses from the Ritter & Kolb
  catalogue (B/cb, 7.24). Cepheids: Skowron et al. 2019, Science 365, 478 (VizieR
  J/other/Sci/365.478), mid-infrared period–luminosity distances; Polaris's distance from Bond et
  al. 2018. Masers: Reid et al. 2019, ApJ 885, 131 (VizieR J/ApJ/885/131), VLBI parallaxes. Same
  build script. Cepheid luminosities use the Benedict et al. (2007) period–luminosity relation,
  radii the Gieren et al. (1998) period–radius relation, and donor masses the Knigge et al. (2011)
  donor sequence.
- Outbursts and eruptions (`src/sim/binaryCycles.ts`): the disc-instability picture of dwarf
  novae (Osaki 1996, PASP 108, 39; Lasota 2001, New Astron. Rev. 45, 449), typical recurrence
  times by subtype from Warner 1995 (*Cataclysmic Variable Stars*), amplitudes from the
  Kukarkin–Parenago relation; nova ignition at a base pressure of 2 × 10¹⁹ dyn/cm² (Fujimoto
  1982, ApJ 257, 767; Truran & Livio 1986) with Nauenberg's (1972) white-dwarf radii; eruption
  peaks, t₃ and line widths from Schaefer 2022. Light curves treat each part as a blackbody in the
  V band and the donor as a sphere, so eclipses come out a little deep. The disc's recovery
  after a nova and the cycle times are typical values, and the scenes say so.
- Mass transfer (`src/sim/massTransfer.ts`): Roche lobes from Eggleton 1983, ApJ 268, 368; the
  stream's path after Lubow & Shu 1975, ApJ 198, 383; disc tidal radius after Paczyński 1977,
  ApJ 216, 822; circularization radius, wind (Bondi–Hoyle) capture and disc temperatures from
  Frank, King & Raine, *Accretion Power in Astrophysics* (3rd ed.) and Shakura & Sunyaev 1973;
  magnetic braking from Rappaport, Verbunt & Joss 1983, ApJ 275, 713; rates checked against
  Knigge, Baraffe & Patterson 2011, ApJS 194, 28; supergiant winds after Castor, Abbott & Klein
  1975 and Lamers, Snow & Lindholm 1995. HMXB classes (supergiant, Be, SFXT) and companion
  spectral types from Fortin et al. 2023; Cyg X-1's donor filling 0.98 of its lobe from
  Miller-Jones et al. 2021, Science 371, 1046. Rates for evolved donors and Be outbursts, the
  supergiant wind's strength, polar field geometry and where the field takes the stream are
  typical values, and the scene says so.
- Active nuclei up close: luminosity from the V magnitude and distance with L_bol ≈ 9 λL_λ(5100 Å)
  (Kaspi et al. 2000); broad-line radius from Bentz et al. (2013); dust sublimation radius from
  Nenkova et al. (2008); Eddington ratios and viewing angles by type from the unified model
  (Antonucci 1993, Urry & Padovani 1995). The torus shape, jets and nuclear cluster are
  illustrative, and the scene says so.
- NGC 4258's maser disc: the base model of Humphreys et al. 2013, ApJ 775, 13 (Table 3; maser
  velocity ranges from Table 1); systemic-maser radius and bolometric luminosity from Herrnstein
  et al. 2005, ApJ 629, 719.
- Radio lobes (`node scripts/build-radio-lobes.mjs`): galaxies from the 3CRR catalogue (Laing,
  Riley & Longair 1983, MNRAS 204, 151; VizieR J/MNRAS/204/151) plus six famous southern and
  bright ones via SIMBAD; pictures from NASA's SkyView: the NRAO VLA Sky Survey (Condon et al.
  1998, AJ 115, 1693), the Sydney University Molonglo Sky Survey (Mauch et al. 2003, MNRAS 342,
  1117), GLEAM (Hurley-Walker et al. 2017, MNRAS 464, 1146) and WENSS (Rengelink et al. 1997,
  A&AS 124, 259); and, where it covers them, the LOFAR Two-metre Sky Survey DR2 (Shimwell et al.
  2022, A&A 659, A1; CC BY-SA 4.0), via its HiPS map and the CDS hips2fits service. LOFAR is the
  Low Frequency Array designed and constructed by ASTRON. The seven LoTSS tiles of
  `public/data/radio-lobes.jpg` are adapted from it and shared under the same CC BY-SA 4.0 licence. Sizes of the giants whose lobes the surveys can't join: Willis, Strom & Wilson
  1974 (DA 240, 3C 236), Waggett, Warner & Baldwin 1977 (NGC 6251), Ekers et al. 1983 (Fornax A),
  Junkes et al. 1993 (Centaurus A).
- Black holes and pulsars: positions from SIMBAD; masses and distances from the discovery papers,
  verified against their arXiv abstracts by `node scripts/build-compact-objects.mjs`.
- Gaia DR4 black holes: ESA **Gaia DR4**, table `gaiadr4.bh_two_body_orbit` (the named, unrefuted
  ones), from the Gaia archive TAP service (rebuild with `node scripts/build-gaia-black-holes.mjs`).
  © ESA/Gaia/DPAC, CC BY-SA 3.0 IGO. The star types come from the table's notes and its
  dereddened colours and magnitudes.
- Gaia DR4 planet candidates: ESA **Gaia DR4**, table `gaiadr4.gaia_exoplanet_candidates` (minus
  the rows Gaia marks rejected or spurious), with each star's orbit (`nss_two_body_orbit`),
  masses (`nss_masses`), transit (`vari_planetary_transit`, a few from DR3's), position and
  distance (`gaia_source`) and mass and radius (`ap_xp`), from the Gaia archive TAP service
  (rebuild with `node scripts/build-gaia-planets.mjs`). © ESA/Gaia/DPAC, CC BY-SA 3.0 IGO. The
  companions' masses for dark companions, minimum masses and transit radii are worked out from
  Gaia's orbits and depths by the script.
- Pulsars: the ATNF Pulsar Catalogue v2.6.1 (Manchester, Hobbs, Teoh & Hobbs 2005, AJ 129, 1993;
  https://www.atnf.csiro.au/research/pulsar/psrcat/), rebuilt with
  `node scripts/build-pulsars.mjs`. The PSR B1257+12 planets' orbits come from its timing
  solution there (Konacki & Wolszczan 2003).
- Neutron stars: light bending from Beloborodov (2002), beam widths from Rankin (1993), the
  newborn-pulsar population from Faucher-Giguère & Kaspi (2006). The binary orbits of visited
  pulsars come from the ATNF catalogue too.
- Hulse–Taylor binary pulsar: Weisberg & Huang (2016, ApJ 829, 55); orbital decay from Peters &
  Mathews (1963) and the time to merge from Peters (1964).
- Saturn's ring gaps: the IAU ring nomenclature table in the USGS Gazetteer of Planetary
  Nomenclature (https://planetarynames.wr.usgs.gov/Page/Rings), rebuilt with
  `node scripts/build-saturn-rings.mjs`.
- Earth at night: NASA Earth Observatory "Black Marble 2016" (credits in
  `public/textures/CREDITS.md`).
- Io: the USGS Galileo SSI / Voyager colour-merged global mosaic (credits in
  `public/textures/CREDITS.md`).
- Cosmic microwave background: the NASA WMAP 9-year ILC map from LAMBDA (public domain),
  reprojected from HEALPix by `python3 -I scripts/build-cmb.py` (needs numpy and ImageMagick).
- Spacecraft trajectories: NASA/JPL Horizons, state vectors every 10 days (rebuild with
  `node scripts/build-spacecraft.mjs`).
- Nearby-star distances and motions: ESA **Gaia DR4** (Gaia Collaboration 2026), from the Gaia
  archive TAP service, cross-matched to HYG by `node scripts/build-stars.mjs`; stars whose DR4
  fit is poor (RUWE > 10) keep their catalogue values.
  This work has made use of data from the European Space Agency (ESA) mission Gaia, processed
  by the Gaia Data Processing and Analysis Consortium (DPAC).
- Halley's 2061 return: NASA/JPL Horizons (rebuild with `node scripts/build-halley.mjs`).
- Rubin's asteroids (`node scripts/build-rubin-asteroids.mjs`): the discovery observations credited
  to the NSF–DOE Vera C. Rubin Observatory (code X05) among its observations reported to the IAU
  Minor Planet Center, from the Asteroid Institute's open export of them
  (b612.ai/rubin-mpc-downloads, a B612 Foundation program); orbits from the NASA/JPL Small-Body
  Database Query API.
- Rubin's live alerts (Sky tab, fetched at run time, nothing bundled): NSF–DOE Vera C. Rubin
  Observatory Legacy Survey of Space and Time alerts, via the Fink broker's public API
  (api.lsst.fink-portal.org; Möller et al. 2021, MNRAS 501, 3272).
- Nebulae: the WISE Catalog of Galactic HII Regions (Anderson et al. 2014, ApJS 212, 1), the
  Strasbourg-ESO Catalogue of Galactic Planetary Nebulae (Acker et al. 1992), Gaia EDR3 distances
  of planetary-nebula central stars (Gonzalez-Santamaria et al. 2021, A&A 656, A51), statistical
  distances (Stanghellini & Haywood 2010, ApJ 714, 1096), Green's catalogue of Galactic
  supernova remnants (Green 2019) with distances from Ranasinghe & Leahy (2023, ApJS 265, 53),
  Lynds' Catalogue of Dark Nebulae (1962), Barnard's dark objects (1927) with molecular-cloud
  distances from Zucker et al. (2020, A&A 633, A51), and van den Bergh's
  reflection nebulae (1966), via VizieR (CDS), placed at the distances of their illuminating stars
  (parallaxes from SIMBAD's TAP service, mostly Gaia EDR3). Familiar names resolved with SIMBAD (rebuild
  with `node scripts/build-nebulae.mjs`).
- Nebula photographs: the Digitized Sky Survey, produced at the Space Telescope Science Institute
  under U.S. Government grant NAG W-2166, from photographic data of the Oschin Schmidt Telescope
  (Palomar) and the UK Schmidt Telescope (POSS-I, POSS-II, SERC surveys), retrieved through NASA's
  SkyView (rebuild with `node scripts/build-nebula-images.mjs`).
- Nebula observatory photographs (CC BY 4.0), from the image archives of ESO (eso.org), ESA/Hubble
  (esahubble.org), ESA/Webb (esawebb.org) and NSF NOIRLab (noirlab.edu), reprojected with the
  coordinates the archives give (rebuild with `node scripts/build-nebula-photos.mjs`, after
  `build-nebula-images.mjs`). Credits:
  - Lagoon Nebula (M8): ESO/VPHAS+ team.
  - Trifid Nebula (M20): NSF–DOE Vera C. Rubin Observatory/NOIRLab/SLAC/AURA.
  - Omega Nebula (M17): ESO/INAF-VST/OmegaCAM. Acknowledgement: OmegaCen/Astro-WISE/Kapteyn Institute.
  - Eagle Nebula (M16): ESO. Its Pillars of Creation close-up (`node scripts/build-webb-insets.mjs`):
    NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI).
  - North America Nebula: KPNO/NOIRLab/NSF/AURA/Adam Block.
  - Bubble Nebula: T.A. Rector (University of Alaska Anchorage), WIYN ODI team & WIYN/NOIRLab/NSF/AURA.
  - Pacman Nebula: T.A. Rector/University of Alaska Anchorage and WIYN/AURA/NSF.
  - Flaming Star Nebula: T.A.Rector and B.A.Wolpa/NOIRLab/NSF/AURA.
  - Cone Nebula: T.A. Rector (NRAO/AUI/NSF and NOIRLab/NSF/AURA) and B.A. Wolpa (NOIRLab/NSF/AURA).
  - Rosette Nebula: CTIO/NOIRLab/DOE/NSF/AURA; Image Processing: T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), D. de Martin & M. Zamani (NSF NOIRLab).
  - Orion Nebula (M42): NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team.
  - Carina Nebula: ESO. Acknowledgement: VPHAS+ Consortium/Cambridge Astronomical Survey Unit.
  - Running Chicken Nebula: ESO/VPHAS+ team. Acknowledgement: CASU.
  - Cat's Paw Nebula: ESO.
  - Helix Nebula: ESO.
  - Dumbbell Nebula (M27): ESO/I. Appenzeller, W. Seifert, O. Stahl, M. Zamani.
  - Ring Nebula (M57): NASA, ESA, and C. Robert O’Dell (Vanderbilt University).
  - Cat's Eye Nebula: ESA, NASA, HEIC and The Hubble Heritage Team (STScI/AURA).
  - Little Dumbbell (M76): NASA, ESA, STScI, A. Pagan (STScI).
  - Owl Nebula (M97): International Gemini Observatory/NOIRLab/NSF/AURA/Émilie Storer (Collège Charlemagne, QUE)/André-Nicolas Chené (HIA/NRCof Canada)/T. Rector (U.Alaska, Anchorage).
  - Southern Ring Nebula: NASA, ESA, CSA, STScI, and the Webb ERO Production Team.
  - Butterfly Nebula: International Gemini Observatory/NOIRLab/NSF/AURA Image Processing: J. Miller & M. Rodriguez (International Gemini Observatory/NSF NOIRLab), T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), M. Zamani (NSF NOIRLab).
  - Cygnus Loop (Veil Nebula): NASA, ESA, the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration, and the Digitized Sky Survey 2. Acknowledgment: J. Hester (Arizona State University) and Davide De Martin (ESA/Hubble).
  - Cassiopeia A: NASA, ESA, and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgement: Robert A. Fesen (Dartmouth College, USA) and James Long (ESA/Hubble).
  - Crab Nebula (M1): NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble).
  - Jellyfish Nebula (IC 443): KPNO/NOIRLab/NSF/AURA/Tom Bash and John Fox/Adam Block.
  - Eskimo Nebula: NASA, ESA, Andrew Fruchter (STScI), and the ERO team (STScI + ST-ECF).
  - Tycho's Supernova Remnant: NASA/ESA, CXO and P. Ruiz-Lapuente (University of Barcelona).
  - Vela Supernova Remnant: ESO/VPHAS+ team. Acknowledgement: Cambridge Astronomical Survey Unit.
  - Heart Nebula: T.A. Rector (University of Alaska Anchorage) and H. Schweiker (WIYN and NOIRLab/NSF/AURA).
  - Lobster Nebula: NASA, ESA and Jesús Maíz Apellániz (Instituto de Astrofísica de Andalucía, Spain). Acknowledgement: Davide De Martin (ESA/Hubble).
  - Horsehead Nebula (B33): ESO.
  - M78: ESO/Igor Chekalin.
- Webb's nebula views for the Webb flight (CC BY 4.0, ESA/Webb, esawebb.org), reprojected with the
  coordinates the archive gives (rebuild with `node scripts/build-webb-views.mjs`). Credits:
  - Crab Nebula: NASA, ESA, CSA, STScI, T. Temim (Princeton University).
  - Cassiopeia A: NASA, ESA, CSA, T. Temim (Columbia University), R. Arendt (UMBC), D. Milisavljevic (Purdue University). Image Processing: J. DePasquale (STScI).
  - Lynds 483: NASA, ESA, CSA, STScI.
  - Red Spider Nebula (NGC 6537): ESA/Webb, NASA & CSA, J. H. Kastner (Rochester Institute of Technology).
  - Exposed Cranium (PMR 1): NASA, ESA, CSA, STScI, Image Processing: Joseph DePasquale (STScI).
- Stars within 100 pc: ESA Gaia DR4 via the Gaia archive (rebuild with `node scripts/build-stars-100pc.mjs`),
  with names and the brightest stars from HYG v4.1.
- Real stars on the Galaxy Map: every star brighter than G = 8 with a parallax good to 20% (61,033
  stars), ESA Gaia DR4 (Gaia Collaboration 2026) via the Gaia archive, with each star's
  tentative parallax bias (rebuild with `node scripts/build-gaia-bright.mjs`).
- Famous objects the catalogues miss (`public/data/famous-objects.json`, rebuild with
  `node scripts/build-famous-objects.mjs`): record-breaking and strange stars (UY Scuti,
  Stephenson 2-18, Tabby's Star, Przybylski's Star, WISE 0855−0714, Scholz's Star, the magnetar
  SGR 1806−20, …), M24, M40, M73, the Smith Cloud, large nebulae (Barnard's Loop, the Gum Nebula,
  …), oddball galaxies (Hoag's Object, Malin 1, IC 1101, Dragonfly 44, the Cartwheel, Stephan's
  Quintet, Crater II, Antlia II), the Virgo Messier galaxies the redshift survey misplaces, El
  Gordo, the Phoenix Cluster and its central black hole Phoenix A, the Einstein Cross and Earendel. A second pass added Eta Carinae,
  the Pistol Star, WR 104, Westerlund 1, the Arches and Quintuplet clusters and other stars;
  about 20 more nebulae (Flame, Pelican, California, Boomerang, Red Rectangle, …) and familiar
  names for 9 catalogue nebulae, matched by position (Thor's Helmet, the Red Spider, the Ant, …);
  the asterisms Kemble's Cascade and the Coathanger in the Sky tab; and Mayall's Object,
  I Zwicky 18, Markarian 421, Hercules A, MACS0647-JD, CR7, Abell S1063 and MACS J0717.
  Large-scale structures (the Saraswati Supercluster, the Dipole Repeller, the KBC Void, the
  South Pole Wall, the Eridanus Supervoid, the Huge-LQG) are labelled from their discovery papers. Positions from SIMBAD (Wenger et
  al. 2000), except Stephenson 2-18, Dragonfly 44 and Earendel, whose discovery papers give them;
  distances and notes from the paper cited with each object, or from Gaia DR3 parallaxes.
- The Saraswati Supercluster's galaxy clusters: the WHL catalogue (Wen, Han & Liu 2012, ApJS 199,
  34; VizieR J/ApJS/199/34), chosen as Bagchi et al. 2017 (ApJ 844, 25) chose them: within 90 Mpc
  of Abell 2631 in SDSS Stripe 82 (rebuild with `node scripts/build-saraswati.mjs`).
- The Huge-LQG's 73 quasars: the SDSS DR7 quasar catalogue (Schneider et al. 2010, AJ 139, 2360;
  VizieR VII/260), linked friends-of-friends at 100 Mpc as by Clowes et al. 2013 (MNRAS 429,
  2910) (rebuild with `node scripts/build-huge-lqg.mjs`).
- The wormhole: the shape and the ray equations of the wormhole in the film Interstellar (James,
  von Tunzelmann, Franklin & Thorne 2015, Am. J. Phys. 83, 486). No wormhole is known to exist.
- Structure shapes: the Sloan Great Wall (Gott et al. 2005; Einasto et al. 2011), the
  Horologium–Reticulum Supercluster (Fleenor et al. 2005) and the South Pole Wall (Pomarède et al.
  2020) traced by their Abell clusters; void sizes from Hoffman et al. 2017, Keenan, Barger &
  Cowie 2013 and Szapudi et al. 2015; the CMB Cold Spot from Cruz et al. 2005; the Sagittarius
  Stream from Majewski et al. 2003 and Belokurov et al. 2014; R136 from Crowther et al. 2016;
  R136a1 from Crowther et al. 2010, Brands et al. 2022 and Kalari et al. 2022; WOH G64 from
  Ohnaka et al. 2024 and Levesque et al. 2009.
- Star clusters: Hunt & Reffert 2023 ("Improving the open cluster census. II.", A&A 673, A114),
  based on ESA Gaia DR3, and the Harris catalogue of Milky Way globular clusters (VII/202), via
  VizieR (CDS); familiar names resolved with SIMBAD (rebuild with `node scripts/build-clusters.mjs`).
- Voyager encounters: NASA/JPL Horizons planetocentric states of Voyager 1 and 2, the moons and
  the Sun (rebuild with `node scripts/build-voyager.mjs`).
- Solar eclipses: the list and reference values from NASA's Five Millennium Canon of Solar
  Eclipses (Espenak & Meeus, eclipse.gsfc.nasa.gov), with JPL Horizons apparent Sun and Moon
  positions (rebuild with `node scripts/build-eclipses.mjs`).
- Planetarium checks: JPL Horizons topocentric positions in `tests/fixtures/sky-reference.json`
  (rebuild with `node scripts/build-sky-reference.mjs`). The Moon's theory is from Meeus,
  *Astronomical Algorithms* (2nd ed., ch. 47).
- Galaxies: the **Updated Nearby Galaxy Catalog** (Karachentsev, Makarov & Kaisina 2013, AJ
  145, 101) and the **2MASS Redshift Survey** (Huchra et al. 2012, ApJS 199, 26), retrieved
  from VizieR (CDS). Rebuild them with `node scripts/build-galaxies.mjs`. Survey distances use
  Hubble's law (H0 = 67.66 km/s/Mpc, Planck 2018), so clusters appear stretched along the line of sight
  ("fingers of God"). Cluster labels use approximate published positions. Each galaxy's
  position angle on the sky comes from **HyperLEDA** (Paturel et al. 2003, A&A 412, 45;
  VizieR VII/237), matched by position (when HyperLEDA is unreachable, a rebuild keeps the last
  build's angles); the Universe view draws galaxies at that angle and
  the catalogue's inclination. A 2MRS galaxy listed only by its 2MASS number, or under another
  catalogue, takes the name of an OpenNGC galaxy within 1′ (the Antennae, the Coma Cluster's
  NGC 4889 and NGC 4874: 4,284 galaxies), and Messier galaxies carry their M number. Every 2MRS galaxy with a catalogue name (NGC, IC, UGC, ESO,
  MCG, Markarian…) is a named, clickable entry; the NGC/IC ones take their position angles,
  optical axis ratios and common names from **OpenNGC** (Mattia Verga,
  https://github.com/mattiaverga/OpenNGC, **CC BY-SA 4.0**).
- Deep universe (`node scripts/build-deep-universe.mjs`): rich galaxy clusters from the
  **Abell catalogue** (Abell, Corwin & Olowin 1989, ApJS 70, 1; VizieR VII/110A) with the
  redshifts of Struble & Rood (1987); active galactic nuclei from the **Véron-Cetty & Véron**
  catalogue, 13th edition (2010, A&A 518, A10; VizieR VII/258), the brightest (V < 17.5) and every
  quasar beyond redshift 5, split by its class into quasars, Seyfert galaxies and LINERs, and BL
  Lac objects, with its spectrum codes and 5 GHz fluxes. A nucleus within 1.5′ of a named galaxy
  becomes that galaxy's nucleus (M77, M87, Centaurus A, Circinus…). Black-hole masses of famous
  nuclei are entered by hand from the papers named in each panel (EHT 2019, Humphreys et al.
  2013, Greenhill et al. 1996 and 2003, Bentz et al. 2006, Peterson et al. 2004, Valtonen et al.
  2008…);
  and record holders (MoM-z14, JADES-GS-z14-0, GN-z11, J0313−1806, ULAS J1120+0641, TON 618, 3C 273)
  entered by hand from the papers cited in `public/data/universe-objects.json`. They sit at the
  comoving distance for their redshift in a flat ΛCDM cosmology with the Planck 2018
  parameters (Planck Collaboration 2020, A&A 641, A6: H0 = 67.66 km/s/Mpc, Ωm = 0.3111, plus
  radiation; `src/sim/cosmology.ts`). The universe is 13.79 billion years old, the microwave
  background's last-scattering surface is 13,880 Mpc (45.3 billion light-years) away, and the
  observable universe's edge (the particle horizon) 46.2 billion light-years. Supercluster, wall and void labels use approximate published
  positions.
- Interstellar objects (`node scripts/build-interstellar.mjs`): ʻOumuamua, 2I/Borisov and 3I/ATLAS
  with their hyperbolic orbits from the **NASA/JPL Small-Body Database API**; discovery facts from
  Meech et al. 2017 (Nature 552, 378), Micheli et al. 2018 (Nature 559, 223), Bodewits et al.
  2020 (Nature Astronomy 4, 867) and Seligman et al. 2025.
- Beyond the galaxy (drawn from published measurements; shapes approximate where noted):
  the Fermi bubbles (Su, Slatyer & Finkbeiner 2010, ApJ 724, 1044) and eROSITA bubbles (Predehl
  et al. 2020, Nature 588, 227); the Milky Way's dark-matter halo as an NFW profile (Navarro,
  Frenk & White 1997) with M200 = 1.08 × 10¹² M☉ (Cautun et al. 2020, MNRAS 494, 4291); the
  Bullet Cluster's mass and gas after Clowe et al. 2006 (ApJ 648, L109) and Markevitch et al.
  2004; the Magellanic Stream along the Magellanic coordinate system (Nidever, Majewski & Butler
  Burton 2008, ApJ 679, 432; Nidever et al. 2010, ApJ 723, 1618), its distance from models
  (Besla et al. 2012, MNRAS 421, 2109); the Zone of Avoidance (Kraan-Korteweg & Lahav 2000); the
  Quipu superstructure (Böhringer et al. 2025, A&A 695, A59); the claimed Giant Arc (Lopez, Clowes
  & Williger 2022, MNRAS 516, 1557) and Big Ring (Lopez et al. 2024, JCAP 07, 055), positions read
  off their figures; and the claimed Hercules–Corona Borealis Great Wall (Horváth, Hakkila &
  Bagoly 2014, A&A 561, L12).
- The Milky Way extras (`python3 -I scripts/build-galactic-extras.py`, needs numpy): the S-stars'
  orbits round Sgr A* (Gillessen et al. 2017, ApJ 837, 30; VizieR J/ApJ/837/30) for the
  "Sgr A* and the S-stars" scene; hypervelocity stars (Brown et al. 2012, ApJ 751, 55; VizieR
  J/ApJ/751/55) and S5-HVS1 (Koposov et al. 2020, MNRAS 491, 2465); the Radcliffe Wave's best-fit
  model (Konietzka et al. 2024, Nature 628, 62; Harvard Dataverse doi:10.7910/DVN/F98QHY, CC0);
  and the Local Bubble's shell (Pelgrims et al. 2020, A&A 636, L17; doi:10.7910/DVN/RHPVNC, CC0).
  The 68 NANOGrav 15-year pulsars are from Agazie et al. 2023 (ApJL 951, L9, table 5).
- The sky in other wavelengths (`node scripts/build-sky-bands.mjs`): reprojected by the CDS hips2fits
  service (Fernique et al. 2015, A&A 578, A114) and NASA SkyView (HEASARC). The surveys:
  - 408 MHz: Haslam et al. 1982 (A&AS 47, 1), reprocessed by Remazeilles et al. 2015 (MNRAS 451,
    4311), LAMBDA/NASA.
  - 21 cm: HI4PI Collaboration 2016 (A&A 594, A116).
  - Microwave: the WMAP map above.
  - CO: Dame, Hartmann & Thaddeus 2001 (ApJ 547, 792).
  - Far infrared: IRAS/IRIS (Miville-Deschênes & Lagache 2005, ApJS 157, 302).
  - 12 µm: Meisner & Finkbeiner 2014 (ApJ 781, 5), from NASA's WISE.
  - 3.4–4.6 µm: unWISE (Lang 2014, AJ 147, 108; Meisner et al. 2017, AJ 153, 38).
  - Hα: Finkbeiner 2003 (ApJS 146, 407).
  - Ultraviolet: NASA's GALEX GR6 All-sky Imaging Survey (Bianchi et al. 2017, ApJS 230, 24).
  - X-rays: the ROSAT All-Sky Survey diffuse maps (Snowden et al. 1997, ApJ 485, 125), MPE.
  - X-rays (eROSITA): the eRASS1 count and exposure maps of eROSITA-DE DR1 (Merloni et al. 2024,
    A&A 682, A34). This work is based on data from eROSITA, the soft X-ray instrument aboard SRG, a
    joint Russian-German science mission supported by the Russian Space Agency (Roskosmos), in the
    interests of the Russian Academy of Sciences represented by its Space Research Institute (IKI),
    and the Deutsches Zentrum für Luft- und Raumfahrt (DLR). The SRG spacecraft was built by
    Lavochkin Association (NPOL) and its subcontractors, and is operated by NPOL with support from
    the Max Planck Institute for Extraterrestrial Physics (MPE). The development and construction
    of the eROSITA X-ray instrument was led by MPE, with contributions from the Dr. Karl Remeis
    Observatory Bamberg & ECAP (FAU Erlangen-Nuernberg), the University of Hamburg Observatory, the
    Leibniz Institute for Astrophysics Potsdam (AIP), and the Institute for Astronomy and
    Astrophysics of the University of Tübingen, with the support of DLR and the Max Planck Society.
    The Argelander Institute for Astronomy of the University of Bonn and the Ludwig Maximilians
    Universität Munich also participated in the science preparation for eROSITA. The eROSITA data
    shown here were processed using the eSASS software system developed by the German eROSITA
    consortium.
  - Gamma rays: the NASA/DOE Fermi LAT Collaboration.
- eROSITA galaxy clusters (`node scripts/build-erosita-clusters.mjs`): the eRASS1 primary cluster
  catalogue (Bulbul et al. 2024, A&A 685, A106), via VizieR (J/A+A/685/A106), part of eROSITA-DE DR1
  (Merloni et al. 2024, A&A 682, A34; acknowledgement under the sky maps above).
- Giant radio galaxies (`node scripts/build-giant-radio-galaxies.mjs`): Oei et al. 2023, A&A 672,
  A163, via VizieR (J/A+A/672/A163), from the LOFAR Two-metre Sky Survey DR2 (Shimwell et al. 2022,
  A&A 659, A1); Alcyoneus: Oei et al. 2022, A&A 660, A2.
- Neutron-star masses and radii from NASA's NICER (`src/sim/nicer.ts`, checked by
  `node scripts/check-nicer.mjs`): Riley et al. 2019 (ApJL 887, L21) and Miller et al. 2019 (ApJL
  887, L24) for PSR J0030+0451; Riley et al. 2021 (arXiv:2105.06980) and Miller et al. 2021
  (arXiv:2105.06979) for PSR J0740+6620; Choudhury et al. 2024 (arXiv:2407.06789) for PSR
  J0437−4715; Salmi et al. 2024 (ApJ 976, 58) for PSR J1231−1411; Mauviard et al. 2025
  (arXiv:2506.14883) for PSR J0614−3329.
- Black hole images (`node scripts/build-eht-images.mjs`): EHT Collaboration, CC BY 4.0, via ESO
  (eso1907a, eso2105a, eso2208-eht-mwa, eso2406a). Papers: Event Horizon Telescope Collaboration
  2019 (ApJL 875, L1), 2021 (ApJL 910, L12), 2022 (ApJL 930, L12) and 2024 (ApJL 964, L25).
- Fermi gamma-ray sources (`node scripts/build-fermi.mjs`), from the Fermi Science Support Center
  (NASA, public domain): the 4FGL-DR4 catalogue (Abdollahi et al. 2022, ApJS 260, 53; Ballet et al.
  2023, arXiv:2307.12546), the 4LAC-DR3 blazars (Ajello et al. 2022, ApJS 263, 24) and the third
  pulsar catalogue, 3PC (Smith et al. 2023, ApJ 958, 191).
- Fast radio bursts (`node scripts/build-frbs.mjs`): hosts and redshifts of the DSA-110 sample of
  Sharma et al. 2024 (Nature 635, 61; the authors' data release on GitHub), plus FRB 20121102A
  (Tendulkar et al. 2017, ApJL 834, L7) and FRB 20220610A (Ryder et al. 2023, Science 382, 294).
- Galaxies with Webb redshifts (`node scripts/build-jwst-galaxies.mjs`): the DAWN JWST Archive
  NIRSpec merged table v4.4 (Brammer & Valentino 2025, doi:10.5281/zenodo.15472354, CC BY 4.0;
  de Graaff et al. 2025, A&A 697, 189; Heintz et al. 2025, A&A 693, 60; Valentino et al. 2025,
  A&A 699, A358), grade-3 redshifts only, from the public data of JADES, CEERS, UNCOVER, CAPERS,
  RUBIES and other JWST programmes. MoM-z14: Naidu et al. 2025 (Open Journal of Astrophysics,
  arXiv:2505.11263); JADES-GS-z14-0's ALMA redshift: Carniani et al. 2025 (A&A 696, A87) and
  Schouws et al. 2025 (ApJ).
- Little red dots (`node scripts/build-little-red-dots.mjs`): Kocevski et al. 2024 (ApJ, "The Rise of
  Faint, Red AGN at z>4", arXiv:2404.03576), Table 3 as the authors publish it
  (github.com/dalekocevski/Kocevski24).
- The cosmic web beyond 700 million light-years (`node scripts/build-desi.mjs`): the large-scale
  structure clustering catalogues (LSScats v1.5: BGS_BRIGHT, LRG, ELG_LOPnotqso, QSO) of DESI Data
  Release 1 (DESI Collaboration 2025, "Data Release 1 of the Dark Energy Spectroscopic Instrument",
  arXiv:2503.14745), **CC BY 4.0**, from data.desi.lbl.gov. A random sample, plus every bright and red
  galaxy within 1° of the celestial equator.
  This research used data obtained with the Dark Energy Spectroscopic Instrument (DESI). DESI
  construction and operations is managed by the Lawrence Berkeley National Laboratory. This material
  is based upon work supported by the U.S. Department of Energy, Office of Science, Office of
  High-Energy Physics, under Contract No. DE–AC02–05CH11231, and by the National Energy Research
  Scientific Computing Center, a DOE Office of Science User Facility under the same contract.
  Additional support for DESI was provided by the U.S. National Science Foundation (NSF), Division of
  Astronomical Sciences under Contract No. AST-0950945 to the NSF's National Optical-Infrared Astronomy
  Research Laboratory; the Science and Technology Facilities Council of the United Kingdom; the Gordon
  and Betty Moore Foundation; the Heising-Simons Foundation; the French Alternative Energies and Atomic
  Energy Commission (CEA); the National Council of Humanities, Science and Technology of Mexico
  (CONAHCYT); the Ministry of Science and Innovation of Spain (MICINN), and by the DESI Member
  Institutions: www.desi.lbl.gov/collaborating-institutions. The DESI collaboration is honored to be
  permitted to conduct scientific research on I'oligam Du'ag (Kitt Peak), a mountain with particular
  significance to the Tohono O'odham Nation. Any opinions, findings, and conclusions or
  recommendations expressed in this material are those of the author(s) and do not necessarily
  reflect the views of the U.S. National Science Foundation, the U.S. Department of Energy, or any of
  the listed funding agencies.
- Euclid pictures (`node scripts/build-euclid-photos.mjs`): ESA/Euclid/Euclid Consortium/NASA, image
  processing by J.-C. Cuillandre (CEA Paris-Saclay) and G. Anselmi; the Einstein ring in NGC 6505 also
  T. Li (O'Riordan et al. 2025, A&A 694, A145). **CC BY-SA 3.0 IGO.** The Euclid Early Release
  Observations (Cuillandre et al. 2025, A&A 697, A6) and the Einstein ring, cut from the CDS HiPS
  surveys (CDS/P/Euclid/ERO/color, CDS/P/Euclid/NGC6505-Einstein-Ring) with the CDS hips2fits service,
  each sky background subtracted; positions from the CDS Sesame name resolver.
- Roman pictures (`python3 scripts/build-roman-photos.py`, needs `pip install numpy scipy pillow
  astroalign`): the Nancy Grace Roman Space Telescope's first images, NASA release 26-101
  (7 December 2026). Credit: NASA, STScI, Caltech/IPAC; image processing by Joseph DePasquale,
  Alyssa Pagan (STScI), Robert Hurt, Vihang Mehta (Caltech/IPAC), Dario Fadda (STScI) and Maxime
  Rizzo (NASA Goddard). NASA images are not copyrighted and are used under NASA's media usage
  guidelines (no endorsement implied). Placed on the sky by matching their stars to the 2MASS All-Sky
  Catalog of Point Sources (Cutri et al. 2003, VizieR II/246) with astroalign (Beroiz et al. 2020,
  Astronomy and Computing 32, 100384). This publication makes use of data products from the Two
  Micron All Sky Survey, which is a joint project of the University of Massachusetts and the
  Infrared Processing and Analysis Center/California Institute of Technology, funded by the
  National Aeronautics and Space Administration and the National Science Foundation.
- Planck SZ clusters (`node scripts/build-planck-clusters.mjs`): the second Planck catalogue of
  Sunyaev–Zel'dovich sources, PSZ2 (Planck Collaboration 2016, A&A 594, A27), through VizieR
  (J/A+A/594/A27), the clusters with a redshift and an SZ mass. Based on observations obtained with
  Planck (www.esa.int/Planck), an ESA science mission with instruments and contributions directly
  funded by ESA Member States, NASA, and Canada.
- Planet Nine's hypothetical orbit: Brown & Batygin 2021 (AJ 162, 219). The zodiacal cloud: the
  fan model's r^−1.3 density (Kelsall et al. 1998, ApJ 508, 44). Chicxulub: Collins et al. 2020
  (Nature Communications 11, 1480). The Hubble Ultra Deep Field: Beckwith et al. 2006 (AJ 132, 1729).
- The Boötes Void: found by Kirshner, Oemler, Schechter & Shectman 1981 (ApJ 248, L57) at RA 14h50m,
  Dec +46°, 15,500 km/s; radius 3,100 km/s from Wegner, Salzer, Taylor & Hirschauer 2019 (ApJ 883,
  29). Its emptiness is measured in the map's 2MASS galaxies: in its near half (the survey ends at
  15,000 km/s) 8 galaxies where the same distances elsewhere average 33, about a quarter.
- Gamma-ray bursts (`node scripts/build-grbs.mjs`): the 620 bursts with measured redshifts in
  Jochen Greiner's table of localized GRBs (MPE, https://www.mpe.mpg.de/~jcg/grbgen.html), drawn at
  their comoving distances. They reproduce the excess behind the Hercules–Corona Borealis Great
  Wall: 14 bursts at redshift 1.6–2.1 within 45° of RA 255°, Dec +27.75° among those known by
  2012 (chance: about 6), 20 of 83 today (chance: about 12).
- Laniakea (`python3 -I scripts/build-laniakea.py`, needs numpy): the **CosmicFlows-4** density
  and peculiar-velocity grids of Courtois, Dupuy, Guinet, Baulieu, Ruppin & Brenas 2023, "Gravity
  in the local Universe: density and velocity fields using CosmicFlows-4", A&A 670, L15
  (https://doi.org/10.1051/0004-6361/202245331), from Zenodo record 20653238
  (https://zenodo.org/records/20653238), licensed **CC BY 4.0**. From them the script traces
  3,000 flow lines and finds Laniakea as the basin of attraction holding the Milky Way, following
  Dupuy et al. 2019 and Dupuy & Courtois 2023, "Dynamic cosmography of the local Universe:
  Laniakea and five more watershed superclusters", A&A 678, A176. Our basin: 1.95 × 10⁶ (h⁻¹ Mpc)³
  (theirs 1.9 × 10⁶); it holds Virgo, Fornax, Centaurus, Hydra, Norma and Pavo and not Coma,
  Perseus, Shapley or Hercules. Laniakea was discovered by Tully, Courtois, Hoffman & Pomarède
  2014, Nature 513, 71, whose famous map this view follows.
- Star data: **HYG database v4.1** by David Nash (astronexus), licensed **CC BY-SA 4.0**
  (https://codeberg.org/astronexus/hyg). The derived files `public/data/stars-near.json` and
  `public/data/stars-bright.json` are also CC BY-SA 4.0 (the named bright stars carry their HYG
  distances, so search flies to them on the galaxy map). Rebuild them with
  `node scripts/build-stars.mjs`.
- Real double stars in the Sandbox (`src/sim/realBinaries.ts`): Sirius A and B (Bond et al. 2017,
  ApJ 840, 70), Alpha Centauri A and B (Pourbaix & Boffin 2016, A&A 586, A90) with Proxima
  (Kervella, Thévenin & Lovis 2017, A&A 598, L7), and Procyon A and B (Bond et al. 2015, ApJ 813,
  106), each started where it is on its orbit today.
- Planet positions use E. M. Standish, *Keplerian Elements for Approximate Positions of the
  Major Planets* (JPL Solar System Dynamics).
- Dwarf planets, asteroids, comets and moons come from NASA/JPL Horizons
  (ssd.jpl.nasa.gov/horizons). The 4,000 small bodies come from the JPL Small-Body Database
  Query API. Rebuild them with `node scripts/build-solar-system.mjs` and
  `node scripts/build-small-bodies.mjs`.
- All the other known moons (`public/data/moons.json`): orbits from NASA/JPL Horizons, fitted
  the same way as the large moons. Measured sizes and masses come from the JPL Planetary Satellite
  Physical Parameters table (ssd.jpl.nasa.gov/sats/phys_par). The other sizes, the orbital groups
  and the discovery years come from Wikipedia's "Moons of Jupiter/Saturn/Uranus/Neptune" tables
  (CC BY-SA 4.0), which compile the discovery papers and MPC circulars; most of those sizes are
  estimated from brightness. Rebuild with `node scripts/build-moons.mjs`.
- Horizons has no mass or size for Eris, Haumea or Makemake, so those values come from
  published papers, cited in the build script. The Makemake mass is an estimate. Masses of
  comets and the smallest moons are estimated from their size and an assumed density, and
  marked as estimates in the data.

## Project layout

```
src/
  sim/        physics: bodies, integrator, Barnes–Hut, collisions, tides, relativity,
              stellar evolution, climate, analysis, ephemerides, exoplanets, worker
  procgen/    seeded RNG, names, star-system and galaxy generators
  render/     Three.js views, body visuals, procedural textures, lensing + bloom
  gpu/        WebGPU N-body mega-sim
  game/       challenges, transfer planner, lessons, scene specs
  net/        companion-server and multiplayer clients
  ui/         history, sharing, graphs, replays/video, scripting console, tutorial
  audio.ts    WebAudio drone and effects
  app.ts      the orchestrator: simulation, views, frame loop, scenarios, history, selection
  app/        one controller per feature (places, photo, landing, VR, sky, travel, ship,
              search, body panel, galaxy map, lessons, input wiring…)
server/       companion server (gallery, multiplayer, scene builder)
scripts/      data build scripts
tests/        vitest suites
```

The physics core (`src/sim`) has no rendering dependencies, so it runs headlessly in tests and
in the Web Worker.
