#!/usr/bin/env node
/**
 * Build public/THIRD-PARTY-NOTICES.txt, and copy LICENSE to public/LICENSE.txt so the app and the
 * Windows app carry it. The notices are the licences of the third-party software, data and images
 * that Astrarium includes or loads. The app shows it under ⋯ → Legal, and the Windows app ships it.
 *
 * - Software: each bundled package's licence text, read from node_modules (the web app bundles
 *   three; the Windows app also bundles the companion server's packages into desktop/server.cjs).
 * - Data and images: the "Data credits" section of README.md and public/textures/CREDITS.md.
 *
 *   node scripts/build-notices.mjs      (run `npm install` here and in server/ first)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

/** A package's name, version, licence and full licence text. */
function pkg(dir) {
  const p = JSON.parse(read(`${dir}/package.json`));
  const file = readdirSync(new URL(dir, root)).find((f) => /^(licen[cs]e|copying)(\.md|\.txt)?$/i.test(f));
  if (!file) throw new Error(`No licence file in ${dir}`);
  return { name: p.name, version: p.version, license: p.license, text: read(`${dir}/${file}`).trim() };
}

const web = [pkg('node_modules/three')];
const server = ['server/node_modules/@anthropic-ai/sdk', 'server/node_modules/ws', 'server/node_modules/zod'].map(pkg);

/** A section of README.md, from its heading to the next heading of the same level. */
function readmeSection(title) {
  const text = read('README.md');
  const start = text.indexOf(`## ${title}\n`);
  if (start < 0) throw new Error(`README.md has no "${title}" section`);
  const end = text.indexOf('\n## ', start + 4);
  return text.slice(start + title.length + 4, end < 0 ? undefined : end).trim();
}

const rule = '='.repeat(78);
const software = (list) => list.map((p) => `${'-'.repeat(78)}\n${p.name} ${p.version} (${p.license})\n${'-'.repeat(78)}\n\n${p.text}\n`).join('\n');

const out = `ASTRARIUM: THIRD-PARTY NOTICES

Astrarium is copyright (c) 2026 Bhanu Prakash. All rights reserved (see LICENSE).

Astrarium includes or loads the third-party software, data and images below. Each remains under
its own licence, and nothing in Astrarium's licence limits the rights those licences give you.
Datasets that Astrarium adapted from sources under a ShareAlike licence (such as CC BY-SA 4.0) are
offered under that same licence, as it requires.

${rule}
1. SOFTWARE IN THE APP
${rule}

${software(web)}
The fonts Space Grotesk, Inter and IBM Plex Mono are loaded from Google Fonts and are licensed
under the SIL Open Font License 1.1.

${rule}
2. SOFTWARE IN THE WINDOWS APP (in addition to the above)
${rule}

The Windows app runs on Electron (MIT licence), which includes Chromium and other open-source
components; their licences are installed with the app as LICENSE.electron.txt and
LICENSES.chromium.html. Its built-in companion server bundles:

${software(server)}
${rule}
3. DATA AND IMAGES
${rule}

${readmeSection('Data credits')}

${rule}
4. PLANET TEXTURES
${rule}

${read('public/textures/CREDITS.md').replace(/^# .*\n+/, '').trim()}
`;

if (!existsSync(new URL('public', root))) throw new Error('Run from the repository');
writeFileSync(new URL('public/THIRD-PARTY-NOTICES.txt', root), out);
writeFileSync(new URL('public/LICENSE.txt', root), read('LICENSE'));
console.log(`public/THIRD-PARTY-NOTICES.txt: ${web.length + server.length} packages, ${out.length.toLocaleString('en-US')} characters`);
