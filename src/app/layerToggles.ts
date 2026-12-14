import { $ } from '../ui/dom';
import { prefs } from '../ui/galaxyStore';

/** Sub-options that change how a layer is drawn rather than show one: All on/off leaves them alone. */
const NOT_LAYERS = new Set(['opt-cosmos-desi-slice']);

/**
 * The Layers panes of the Universe and the Galaxy Map: every survey and catalogue has a checkbox
 * (their own listeners, in input.ts and wavelength.ts, show and hide them); this adds All on / All
 * off and remembers each choice between visits.
 */
export class LayerTogglesUI {
  /** Call after the checkboxes' own listeners are bound, so restoring a choice applies it. */
  wire(): void {
    for (const view of ['cosmos', 'galaxy'] as const) {
      const pane = $(`btn-${view}-layers-all`).closest('section')!;
      const boxes = [...pane.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
      const key = `layers.${view}`;
      const saved = prefs.get<Record<string, boolean>>(key, {});
      const save = () => prefs.set(key, Object.fromEntries(boxes.map((b) => [b.id, b.checked])));
      const set = (box: HTMLInputElement, on: boolean) => {
        if (box.checked === on) return;
        box.checked = on;
        box.dispatchEvent(new Event('change'));
      };
      for (const box of boxes) {
        if (typeof saved[box.id] === 'boolean') set(box, saved[box.id]);
        box.addEventListener('change', save);
      }
      for (const [suffix, on] of [
        ['all', true],
        ['none', false],
      ] as const)
        $(`btn-${view}-layers-${suffix}`).addEventListener('click', () => {
          for (const box of boxes) if (!NOT_LAYERS.has(box.id)) set(box, on);
          save();
        });
    }
  }
}
