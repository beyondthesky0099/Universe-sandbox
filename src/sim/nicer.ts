/**
 * Neutron stars weighed and measured by NASA's NICER X-ray telescope on the Space Station: it times
 * the X-ray pulses from hot spots on millisecond pulsars, and the way gravity bends their light
 * gives the star's mass and radius together. Values from each paper's abstract (median and 68%
 * interval); `node scripts/check-nicer.mjs` checks every number against the abstract on arXiv.
 *
 * No imports: the check script runs this file directly in Node.
 */
export interface NicerMeasurement {
  /** PSR J name. */
  psr: string;
  mass: number;
  massPlus: number;
  massMinus: number;
  /** Equatorial radius (km). */
  radius: number;
  radiusPlus: number;
  radiusMinus: number;
  paper: string;
  arxiv: string;
  /** Where the mass comes from, or a caveat. */
  note?: string;
  /** The independent second analysis, where there is one. */
  alt?: { mass?: number; radius: number; paper: string; arxiv: string };
  /** Exact strings in the abstracts that back the numbers. */
  quote: string[];
  altQuote?: string[];
}

export const NICER: NicerMeasurement[] = [
  {
    psr: 'J0030+0451', mass: 1.34, massPlus: 0.15, massMinus: 0.16, radius: 12.71, radiusPlus: 1.14, radiusMinus: 1.19,
    paper: 'Riley et al. 2019, ApJL 887, L21', arxiv: '1912.05702',
    note: 'The first neutron star whose mass and size were measured together, from its X-ray pulses alone.',
    alt: { mass: 1.44, radius: 13.02, paper: 'Miller et al. 2019, ApJL 887, L24', arxiv: '1912.05705' },
    quote: ['$1.34_{-0.16}^{+0.15}$', '$12.71_{-1.19}^{+1.14}$ km'],
    altQuote: ['$R_e = 13.02^{+1.24}_{-1.06}$ km', '$M = 1.44^{+0.15}_{-0.14}'],
  },
  {
    psr: 'J0740+6620', mass: 2.072, massPlus: 0.067, massMinus: 0.066, radius: 12.39, radiusPlus: 1.3, radiusMinus: 0.98,
    paper: 'Riley et al. 2021, ApJL 918', arxiv: '2105.06980',
    note: 'The heaviest neutron star known with a measured size: twice the Sun in a ball about as wide as a city, yet no smaller than lighter ones. Its mass comes from radio timing (NANOGrav, CHIME).',
    alt: { radius: 13.7, paper: 'Miller et al. 2021, ApJL 918', arxiv: '2105.06979' },
    quote: ['$12.39_{-0.98}^{+1.30}$ km', '$2.072_{-0.066}^{+0.067}$'],
    altQuote: ['$13.7^{+2.6}_{-1.5}$ km'],
  },
  {
    psr: 'J0437-4715', mass: 1.418, massPlus: 0.037, massMinus: 0.037, radius: 11.36, radiusPlus: 0.95, radiusMinus: 0.63,
    paper: 'Choudhury et al. 2024, ApJL', arxiv: '2407.06789',
    note: 'The nearest and brightest millisecond pulsar. Its mass comes from radio timing (Parkes Pulsar Timing Array).',
    quote: ['$M = 1.418 \\pm 0.037$', '$R = 11.36^{+0.95}_{-0.63}$ km'],
  },
  {
    psr: 'J1231-1411', mass: 1.04, massPlus: 0.05, massMinus: 0.03, radius: 12.6, radiusPlus: 0.3, radiusMinus: 0.3,
    paper: 'Salmi et al. 2024, ApJ 976, 58', arxiv: '2409.14923',
    note: 'A hard case: the fit only settles when the radius is limited to what other measurements allow, so its size is less certain than the error suggests.',
    quote: ['$12.6 \\pm 0.3$ km', '$1.04_{-0.03}^{+0.05}$'],
  },
  {
    psr: 'J0614-3329', mass: 1.44, massPlus: 0.06, massMinus: 0.07, radius: 10.29, radiusPlus: 1.01, radiusMinus: 0.86,
    paper: 'Mauviard et al. 2025', arxiv: '2506.14883',
    note: 'Seen edge-on; the smallest radius NICER has measured. Its mass comes from radio timing (MeerKAT).',
    quote: ['$R_{\\rm eq}=10.29^{+1.01}_{-0.86}\\,$km', '$M=1.44^{+0.06}_{-0.07}'],
  },
];

export const NICER_CREDIT = 'Neutron-star masses and radii: NASA NICER (papers cited per pulsar).';

/** The PSR J name in a pulsar's or body's name ("PSR J0437−4715", "J0437-4715"), with an ASCII minus. */
function jName(name: string): string | undefined {
  return name.match(/J\d{4}[+\-−–]\d{4}/)?.[0].replace(/[−–]/, '-');
}

/** NICER's measurement for a pulsar, by its name. */
export function nicerFor(name: string): NicerMeasurement | undefined {
  const j = jName(name);
  return j ? NICER.find((m) => m.psr === j) : undefined;
}
