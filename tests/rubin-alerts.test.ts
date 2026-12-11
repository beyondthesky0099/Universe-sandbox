import { describe, expect, it } from 'vitest';
import { alertSummary, equatorialToEcliptic, fetchRubinAlerts, mergeAlerts, mjdToDate, nJyToMag, parseFinkRow, pickAlerts, shortPosition } from '../src/sim/rubinAlerts';

// Rows in the shape the Fink/LSST API returns (values from its live stream, December 2026).
const tnsRow = { 'r:ra': 151.313077749, 'r:dec': 1.4329426903, 'r:midpointMjdTai': 61383.3311341837, 'r:psfFlux': 660.5321, 'r:band': 'g', 'f:xm_tns_fullname': 'SN 2026bcg', 'f:xm_tns_type': 'SN Ia', 'f:xm_tns_redshift': '0.04616', 'f:xm_mangrove_HyperLEDA_name': 'IC0588' };
const flareRow = { 'r:ra': 10, 'r:dec': -30, 'r:midpointMjdTai': 61383.31, 'r:psfFlux': 15000, 'r:band': 'u', 'f:xm_tns_fullname': null, 'f:xm_mangrove_HyperLEDA_name': 'nan' };

describe('Rubin alerts (Fink broker)', () => {
  it('converts fluxes, dates and positions', () => {
    // 3631 Jy is magnitude 0 (AB); 1 nJy is 31.4 (rounded, as Rubin uses it).
    expect(nJyToMag(3631e9)).toBeCloseTo(0, 3);
    expect(nJyToMag(1)).toBeCloseTo(31.4, 6);
    expect(nJyToMag(-5)).toBeUndefined();
    expect(mjdToDate(61383).toISOString()).toBe('2026-12-09T00:00:00.000Z');
    // The north celestial pole is 23.44° from the ecliptic pole.
    const p = equatorialToEcliptic(0, 90);
    expect(Math.acos(p[2]) * 180 / Math.PI).toBeCloseTo(23.44, 2);
    // The vernal equinox is on both equators.
    expect(equatorialToEcliptic(0, 0).map((c) => Math.round(c * 1e9) / 1e9)).toEqual([1, 0, 0]);
    expect(shortPosition(151.313, 1.433)).toBe('10h05m +01°26′');
    expect(shortPosition(359.99, -0.999)).toBe('00h00m −01°00′');
  });

  it('parses rows, treating Fink placeholders as missing', () => {
    const a = parseFinkRow(tnsRow, 'transient')!;
    expect(a).toMatchObject({ name: 'SN 2026bcg', kind: 'supernova', type: 'SN Ia', z: 0.04616, host: 'IC 588', band: 'g', tns: true });
    expect(a.mag).toBeCloseTo(24.35, 2);
    const f = parseFinkRow(flareRow, 'flare')!;
    expect(f.name).toBe('Star flare 00h40m −30°00′');
    expect(f.host).toBeUndefined();
    expect(parseFinkRow({ 'r:ra': null }, 'bright')).toBeUndefined();
  });

  it('merges alerts of one object and keeps the latest brightness and the TNS name', () => {
    const early = parseFinkRow({ ...tnsRow, 'f:xm_tns_fullname': null, 'f:xm_tns_type': 'nan', 'r:midpointMjdTai': 61382.3, 'r:psfFlux': 300 }, 'supernova')!;
    // 0.3″ apart, either side of a whole arcsecond: still one object.
    const late = parseFinkRow({ ...tnsRow, 'r:ra': tnsRow['r:ra'] + 0.3 / 3600 }, 'transient')!;
    const [m, ...rest] = mergeAlerts([early, late]);
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ name: 'SN 2026bcg', alerts: 2, mjd: late.mjd, type: 'SN Ia' });
    expect(m.mag).toBeCloseTo(late.mag!, 6);
  });

  it('lists classified supernovae first and caps the flares', () => {
    const flares = Array.from({ length: 30 }, (_, k) => parseFinkRow({ ...flareRow, 'r:ra': k }, 'flare')!);
    const list = pickAlerts([...flares, parseFinkRow(tnsRow, 'transient')!], 20);
    expect(list[0].name).toBe('SN 2026bcg');
    expect(list.filter((a) => a.kind === 'flare').length).toBe(5);
    expect(alertSummary(list[0], new Date('2026-12-09T14:00:00Z'))).toBe('supernova, classified SN Ia in IC 588, redshift 0.04616; magnitude 24.4 in g, 6 hours ago');
  });

  it('asks Fink for each tag over the last nights with an ISO start date', async () => {
    const urls: string[] = [];
    const fake = (async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(url.includes('in_tns') ? [tnsRow] : [flareRow]));
    }) as typeof fetch;
    const { alerts, total } = await fetchRubinAlerts(new Date('2026-12-11T12:00:00Z'), 3, fake);
    expect(urls).toHaveLength(4);
    for (const u of urls) expect(new URL(u).searchParams.get('startdate')).toBe('2026-12-08');
    expect(total).toBe(2);
    expect(alerts.map((a) => a.name)).toEqual(['SN 2026bcg', 'Star flare 00h40m −30°00′']);
  });
});
