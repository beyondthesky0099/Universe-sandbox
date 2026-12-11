#!/usr/bin/env node
/**
 * Check the NICER neutron-star masses and radii in src/sim/nicer.ts against each paper's abstract on
 * arXiv: every quoted string must appear in the abstract, and every number must appear in its
 * quotes. A typo fails. (Node runs the .ts file directly: it has no imports and no TS-only syntax.)
 *
 *   node scripts/check-nicer.mjs
 */
const { NICER } = await import('../src/sim/nicer.ts');

const ids = [...new Set(NICER.flatMap((m) => [m.arxiv, m.alt?.arxiv].filter(Boolean)))];
const res = await fetch(`https://export.arxiv.org/api/query?id_list=${ids.join(',')}&max_results=${ids.length}`);
if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`);
const xml = await res.text();
const abstracts = new Map();
for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
  const id = entry.match(/<id>http:\/\/arxiv\.org\/abs\/([\d.]+)/)[1];
  abstracts.set(id, entry.match(/<summary>([\s\S]*?)<\/summary>/)[1].replace(/\s+/g, ' '));
}
const problems = [];
const check = (arxiv, quotes, numbers, what) => {
  const text = abstracts.get(arxiv);
  if (!text) return problems.push(`${what}: no abstract for arXiv:${arxiv}`);
  for (const q of quotes) if (!text.includes(q)) problems.push(`${what}: "${q}" not in arXiv:${arxiv}`);
  const joined = quotes.join(' ');
  for (const n of numbers) if (n !== undefined && !new RegExp(`(^|[^\\d.])${String(n).replace('.', '\\.')}0*($|[^\\d])`).test(joined)) problems.push(`${what}: ${n} not in its quotes`);
};
for (const m of NICER) {
  check(m.arxiv, m.quote, [m.mass, m.massPlus, m.massMinus, m.radius, m.radiusPlus, m.radiusMinus], m.psr);
  if (m.alt) check(m.alt.arxiv, m.altQuote ?? [], [m.alt.mass, m.alt.radius], `${m.psr} (second analysis)`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`All ${NICER.length} NICER measurements match their abstracts (${ids.length} papers).`);
