import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { galacticToMap } from '../src/procgen/galaxy';
import { DWELL, FlightPath, zoomPan, type Vec3 } from '../src/sim/flightPath';
import { nebulaKey } from '../src/sim/nebulaImages';
import { parseNebulae } from '../src/sim/nebulae';
import { lightYearsText, parseWebbViews, viewWidthLy, webbCard, webbViewKey, type WebbViews } from '../src/sim/webbViews';
import { webbEntries } from '../src/ui/searchSources';
import { SearchIndex } from '../src/ui/search';

const data = parseWebbViews(JSON.parse(readFileSync(new URL('../public/data/webb-views.json', import.meta.url), 'utf8')) as WebbViews);
const nebulae = parseNebulae(JSON.parse(readFileSync(new URL('../public/data/nebulae.json', import.meta.url), 'utf8')));
const view = (name: string) => data.views.find((v) => v.name === name)!;

describe("Webb's nebula views", () => {
  it('has the five pictures, credited, at sensible sizes', () => {
    expect(data.views.map((v) => v.name)).toEqual(['Crab Nebula', 'Cassiopeia A', 'Lynds 483', 'Red Spider Nebula', 'Exposed Cranium']);
    for (const v of data.views) {
      expect(existsSync(new URL(`../public/data/${v.file}`, import.meta.url)), v.file).toBe(true);
      expect(v.credit, v.name).toMatch(/NASA|ESA\/Webb/);
      expect(v.credit).not.toMatch(/<|&amp;/);
      // Webb's NIRCam and MIRI fields: a few arcminutes.
      expect(v.fieldDeg * 60).toBeGreaterThan(2);
      expect(v.fieldDeg * 60).toBeLessThan(6);
    }
    // The published sizes: Cassiopeia A about 10 light-years across (its picture a bit wider), the
    // Red Spider's lobes 3 light-years each, Lynds 483's outflow a fraction of a light-year.
    expect(viewWidthLy(view('Cassiopeia A'))).toBeGreaterThan(10);
    expect(viewWidthLy(view('Cassiopeia A'))).toBeLessThan(25);
    expect(viewWidthLy(view('Lynds 483'))).toBeLessThan(1);
    expect(viewWidthLy(view('Exposed Cranium'))).toBeCloseTo(3.5, 0);
  });

  it('lands on its catalogue nebula, at the catalogue distance', () => {
    for (const v of data.views) {
      const key = webbViewKey(v);
      if (!key) continue;
      const n = nebulae.find((x) => nebulaKey(x) === key);
      expect(n, v.name).toBeDefined();
      expect(v.distanceKpc).toBeCloseTo(n!.distanceKpc!, 3);
      // The picture's centre within a couple of arcminutes of the catalogue position.
      expect(Math.hypot((v.l - n!.l) * Math.cos((v.b * Math.PI) / 180), v.b - n!.b) * 60).toBeLessThan(2);
    }
    expect(webbViewKey(view('Lynds 483'))).toBeUndefined();
    expect(Math.round(view('Lynds 483').distanceKpc * 3261.56)).toBe(650);
    expect(Math.round(view('Exposed Cranium').distanceKpc * 3261.56)).toBe(5000);
    expect(view('Cassiopeia A').depth).toBe('shell');
  });

  it('writes name cards', () => {
    expect(lightYearsText(650 / 3261.56)).toBe('650');
    expect(lightYearsText(5000 / 3261.56)).toBe('5,000');
    expect(lightYearsText(3.3)).toBe('11,000');
    const cas = webbCard(view('Cassiopeia A'));
    expect(cas.title).toBe('Cassiopeia A');
    expect(cas.meta).toBe('Supernova remnant · James Webb Space Telescope, MIRI · 11,000 light-years');
    // An uncertain distance is flagged, and why.
    const spider = webbCard(view('Red Spider Nebula'));
    expect(spider.meta).toMatch(/light-years\*$/);
    expect(spider.fact).toMatch(/\*Poorly known/);
  });

  it('is found by name, designation and nickname; the flight too', () => {
    const index = new SearchIndex();
    index.add(webbEntries(data.views));
    const first = (q: string) => index.search(q)[0]?.name;
    expect(first('PMR 1')).toBe('Exposed Cranium (Webb)');
    expect(first('green monster')).toBe('Cassiopeia A (Webb)');
    expect(first('L483')).toBe('Lynds 483 (Webb)');
    expect(first('webb flight')).toBe('Webb flight');
    expect(index.search('webb flight')[0].action).toEqual({ type: 'webbFlight' });
  });
});

describe('The Webb flight path', () => {
  const sun = galacticToMap(0, 0, 0) as Vec3;
  const stops = data.views.map((v) => ({ center: galacticToMap(v.l, v.b, v.distanceKpc) as Vec3, radius: ((v.distanceKpc * Math.tan((v.fieldDeg * Math.PI) / 180)) * (100 / 15)) / 2 }));
  const start = { position: [0, 60, 60] as Vec3, target: [0, 0, 0] as Vec3 };
  const path = new FlightPath(stops, sun, start);
  const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  it('zooms and pans smoothly between two views', () => {
    const zp = zoomPan(0.03, 0.06, 25);
    expect(zp.at(0).distance).toBeCloseTo(0.03, 6);
    expect(zp.at(0).across).toBeCloseTo(0, 6);
    expect(zp.at(zp.S).distance).toBeCloseTo(0.06, 4);
    expect(zp.at(zp.S).across).toBeCloseTo(1, 4);
    // It pulls back far enough to see both ends.
    const widest = Math.max(...Array.from({ length: 50 }, (_, i) => zp.at((zp.S * i) / 49).distance));
    expect(widest).toBeGreaterThan(10);
    // Nowhere to pan: a plain zoom.
    const z = zoomPan(1, 8, 0);
    expect(z.at(z.S).distance).toBeCloseTo(8, 6);
  });

  it('starts where the camera is, visits each stop from the Sun’s side, and ends', () => {
    expect(path.duration).toBeCloseTo(path.legs.reduce((a, b) => a + b, 0) + stops.length * DWELL, 6);
    for (const leg of path.legs) {
      expect(leg).toBeGreaterThanOrEqual(6);
      expect(leg).toBeLessThanOrEqual(11);
    }
    const f0 = path.at(0);
    expect(dist(f0.position, start.position)).toBeLessThan(1e-6);
    let t = 0;
    stops.forEach((s, i) => {
      t += path.legs[i];
      for (const u of [0.01, 0.5, 0.99]) {
        const f = path.at(t + u * DWELL);
        expect(f.stop).toBe(i);
        const d = dist(f.position, s.center) / s.radius;
        expect(d).toBeGreaterThan(2.5);
        expect(d).toBeLessThan(4.3);
        // Within 35° of the direction to the Sun: close to Webb's picture, turning enough to show depth.
        const toSun = sun.map((x, k) => x - s.center[k]);
        const toCam = f.position.map((x, k) => x - s.center[k]);
        const cos = (toSun[0] * toCam[0] + toSun[1] * toCam[1] + toSun[2] * toCam[2]) / (Math.hypot(...toSun) * Math.hypot(...toCam));
        expect(cos).toBeGreaterThan(Math.cos((35 * Math.PI) / 180));
      }
      t += DWELL;
    });
    expect(path.at(path.duration + 1).done).toBe(true);
  });

  it('never jumps: each frame moves a small part of the way to what it looks at', () => {
    let prev = path.at(0);
    for (let t = 1 / 30; t < path.duration; t += 1 / 30) {
      const f = path.at(t);
      const span = Math.max(dist(prev.position, prev.target), dist(f.position, f.target));
      expect(dist(f.position, prev.position) / span, `t = ${t.toFixed(2)}`).toBeLessThan(0.25);
      prev = f;
    }
  });
});
