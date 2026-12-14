// Import textarea, also used to show the JSON when the clipboard is refused.
import type { TuningStore } from '../../config/TuningStore';
import { el } from './rows';

export class JsonDialog {
  readonly element = el('dialog', 'tp-dialog');
  private readonly title = el('h3');
  private readonly text = el('textarea');
  private readonly status = el('p', 'tp-status');
  private readonly apply = el('button', '', 'Apply');

  constructor(store: TuningStore) {
    const close = el('button', '', 'Close');
    close.type = this.apply.type = 'button';
    close.addEventListener('click', () => this.element.close());
    this.apply.addEventListener('click', () => {
      const { applied, rejected } = store.importOverrides(this.text.value);
      if (rejected.length === 0) this.element.close();
      else this.status.textContent = `Applied ${applied}. Rejected: ${rejected.join(', ')}`;
    });
    this.text.spellcheck = false;
    this.text.setAttribute('aria-label', 'Tuning JSON');
    const buttons = el('div', 'tp-buttons');
    buttons.append(this.apply, close);
    this.element.append(this.title, this.text, this.status, buttons);
  }

  openImport(): void {
    this.open('Import JSON', '', true);
  }

  openCopy(json: string): void {
    this.open('Copy this JSON', json, false);
    this.text.select();
  }

  private open(title: string, value: string, canApply: boolean): void {
    this.title.textContent = title;
    this.text.value = value;
    this.status.textContent = '';
    this.apply.hidden = !canApply;
    this.element.showModal();
    this.text.focus();
  }
}
