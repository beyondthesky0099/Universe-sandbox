import { $ } from '../ui/dom';

/**
 * ⋯ → Legal: copyright, licence, disclaimer, privacy and credits (index.html #legal-modal). The
 * full licence and the third-party notices (scripts/build-notices.mjs) load only when asked for.
 */
export class LegalUI {
  get isOpen(): boolean {
    return !$('legal-modal').classList.contains('hidden');
  }

  open(): void {
    $('legal-full').classList.add('hidden');
    $('legal-modal').classList.remove('hidden');
    $('legal-modal').querySelector<HTMLElement>('.modal-card')?.scrollTo(0, 0);
  }

  close(): void {
    $('legal-modal').classList.add('hidden');
  }

  /** Show LICENSE.txt or THIRD-PARTY-NOTICES.txt in the page. */
  async show(file: 'LICENSE.txt' | 'THIRD-PARTY-NOTICES.txt'): Promise<void> {
    const pre = $('legal-full');
    pre.textContent = 'Loading…';
    pre.classList.remove('hidden');
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}${file}`);
      pre.textContent = r.ok ? await r.text() : `Couldn't load ${file}.`;
    } catch {
      pre.textContent = `Couldn't load ${file}.`;
    }
    pre.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
