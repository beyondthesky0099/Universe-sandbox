import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(f, 'utf8');

describe('licence and notices', () => {
  it('ships the licence with the app', () => {
    expect(read('public/LICENSE.txt')).toBe(read('LICENSE'));
    expect(read('LICENSE')).toMatch(/Copyright \(c\) 2026 Bhanu Prakash\. All rights reserved\./);
  });

  it('keeps the third-party notices up to date (rerun scripts/build-notices.mjs)', () => {
    const notices = read('public/THIRD-PARTY-NOTICES.txt');
    const readme = read('README.md');
    const start = readme.indexOf('## Data credits\n');
    const end = readme.indexOf('\n## ', start + 4);
    expect(notices).toContain(readme.slice(start + '## Data credits\n'.length, end).trim());
    expect(notices).toContain(read('node_modules/three/LICENSE').trim());
  });

  it('marks every package as unlicensed (all rights reserved)', () => {
    for (const f of ['package.json', 'server/package.json', 'desktop/package.json']) {
      const p = JSON.parse(read(f)) as { license?: string; author?: string };
      expect(p.license, f).toBe('UNLICENSED');
      expect(p.author, f).toBe('Bhanu Prakash');
    }
  });
});
