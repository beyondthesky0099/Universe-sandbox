/**
 * What JWST found in exoplanet atmospheres: the best-known results, entered by hand from the papers
 * cited with each (no catalogue collects them). Keyed by the NASA Exoplanet Archive's planet names,
 * so they show on that planet's "More about" card.
 */
export interface WebbAtmosphere {
  /** Molecules (or materials) detected, or what was found instead. */
  found: string;
  note: string;
  ref: string;
}

export const WEBB_ATMOSPHERES: Record<string, WebbAtmosphere> = {
  'WASP-39 b': {
    found: 'CO₂, SO₂, H₂O, CO, Na, K',
    note: 'The first clear carbon dioxide on an exoplanet (2022), and sulfur dioxide made by its star’s light: the first photochemistry seen on another world.',
    ref: 'JWST Transiting Exoplanet Community ERS Team 2023, Nature 614, 649; Rustamkulov et al. 2023, Nature 614, 659; Tsai et al. 2023, Nature 617, 483',
  },
  'WASP-107 b': {
    found: 'H₂O, CO, CO₂, SO₂, CH₄; silicate clouds',
    note: 'A puffy warm Neptune with so little methane that its interior must be hot, probably heated by tides from its slightly oval orbit. It has clouds of silicate (sand) grains.',
    ref: 'Dyrek et al. 2024, Nature 625, 51; Sing et al. 2024, Nature 630, 831; Welbanks et al. 2024, Nature 630, 836',
  },
  'K2-18 b': {
    found: 'CH₄, CO₂',
    note: 'Methane and carbon dioxide in a sub-Neptune in its star’s habitable zone. A claimed hint of dimethyl sulfide, which on Earth only life makes, is disputed and unconfirmed.',
    ref: 'Madhusudhan et al. 2023, ApJL 956, L13',
  },
  'WASP-80 b': {
    found: 'CH₄, H₂O',
    note: 'Methane in a warm Jupiter, seen both as the planet passed in front of its star and as it passed behind.',
    ref: 'Bell et al. 2023, Nature 623, 709',
  },
  'HD 189733 b': {
    found: 'H₂O, CO₂, CO, H₂S',
    note: 'The first hydrogen sulfide found on an exoplanet (it smells of rotten eggs), and almost no methane: the planet is rich in heavy elements.',
    ref: 'Fu et al. 2024, Nature 632, 752',
  },
  'WASP-17 b': {
    found: 'SiO₂ (quartz) clouds',
    note: 'Clouds of tiny quartz crystals high in its atmosphere.',
    ref: 'Grant et al. 2023, ApJL 956, L29',
  },
  'WASP-96 b': {
    found: 'H₂O',
    note: 'Water vapour, in one of Webb’s first spectra released (July 2022).',
    ref: 'Radica et al. 2023, MNRAS 524, 835',
  },
  'WASP-18 b': {
    found: 'H₂O (in emission)',
    note: 'Water vapour glowing on its dayside: the upper air is hotter than the air below it (a temperature inversion).',
    ref: 'Coulombe et al. 2023, Nature 620, 292',
  },
  'WASP-43 b': {
    found: 'H₂O; no CH₄',
    note: 'Mapped all the way round: thick clouds on its night side, and no methane, so winds near 8,000 km/h must stir the air.',
    ref: 'Bell et al. 2024, Nature Astronomy 8, 879',
  },
  'GJ 3470 b': {
    found: 'H₂O, CH₄, SO₂, CO₂',
    note: 'The smallest and coolest planet known with sulfur dioxide, made by starlight-driven chemistry.',
    ref: 'Beatty et al. 2024, ApJL 970, L10',
  },
  'TOI-270 d': {
    found: 'CH₄, CO₂, H₂O',
    note: 'A sub-Neptune with methane, carbon dioxide and water. One team reads it as a hot, metal-rich mixed envelope; another as a possible ocean world under hydrogen.',
    ref: 'Benneke et al. 2024 (arXiv:2403.03325); Holmberg & Madhusudhan 2024, A&A 683, L2',
  },
  'GJ 1214 b': {
    found: 'A reflective haze; molecules not identified',
    note: 'Hidden under a bright haze. The way it gives off heat points to an atmosphere rich in heavy molecules such as water or carbon dioxide.',
    ref: 'Kempton et al. 2023, Nature 620, 67',
  },
  '55 Cnc e': {
    found: 'CO or CO₂',
    note: 'A lava world with a real atmosphere, probably carbon monoxide or carbon dioxide rising from its magma ocean.',
    ref: 'Hu et al. 2024, Nature 630, 609',
  },
  'GJ 486 b': {
    found: 'H₂O (possibly)',
    note: 'Signs of water vapour: either a thin, steamy atmosphere or cool starspots on its star. The data can’t yet tell which.',
    ref: 'Moran et al. 2023, ApJL 948, L11',
  },
  'LHS 475 b': {
    found: 'No thick atmosphere',
    note: 'An Earth-sized rocky planet, the first Webb confirmed (2023). Its flat spectrum rules out a thick hydrogen atmosphere.',
    ref: 'Lustig-Yaeger et al. 2023, Nature Astronomy 7, 1317',
  },
  'TRAPPIST-1 b': {
    found: 'Little or no atmosphere',
    note: 'Its dayside glows at about 500 K, as hot as bare rock would be: little or no air to carry heat to the night side.',
    ref: 'Greene et al. 2023, Nature 618, 39',
  },
  'TRAPPIST-1 c': {
    found: 'No thick CO₂ atmosphere',
    note: 'No thick carbon-dioxide atmosphere like Venus’s: at most a thin one.',
    ref: 'Zieba et al. 2023, Nature 620, 746',
  },
  'VHS J125601.92-125723.9 b': {
    found: 'H₂O, CH₄, CO, CO₂, Na, K; silicate clouds',
    note: 'A young planetary-mass companion imaged directly, far from its stars: one of the most detailed spectra of such a world, with clouds of silicate grains.',
    ref: 'Miles et al. 2023, ApJL 946, L6',
  },
};
