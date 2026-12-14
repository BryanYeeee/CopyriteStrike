// One panel row per param: label · slider · number · unit · reset.
import type { ParamDef } from '../../config/params';
import type { RegisteredSection, TuningStore } from '../../config/TuningStore';

export interface Row {
  readonly element: HTMLElement;
  /** Re-reads the store. Call after any change to this param. */
  refresh(): void;
}

const APPLIES_BADGE = { live: '', 'next-action': 'next', rebuild: 'rebuild', reload: 'reload' };

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createRow(
  store: TuningStore,
  section: RegisteredSection,
  name: string,
  param: ParamDef,
): Row {
  const { key, values } = section;
  const element = el('div', 'tp-row');
  element.dataset.param = `${key}.${name}`;

  const label = el('label', 'tp-label', param.label);
  label.title = param.hint ?? '';
  const badge = APPLIES_BADGE[param.applies];
  if (badge) label.append(el('span', 'tp-badge', badge));
  element.append(label);

  const set = (value: unknown) => store.set(key, name, value);
  let show: () => void;

  if (param.kind === 'bool') {
    const box = el('input', 'tp-wide');
    box.type = 'checkbox';
    box.setAttribute('aria-label', param.label);
    show = () => (box.checked = values[name] === true);
    box.addEventListener('change', () => set(box.checked));
    element.append(box);
  } else if (param.kind === 'choice') {
    const select = el('select', 'tp-wide');
    select.setAttribute('aria-label', param.label);
    for (const option of param.options) select.add(new Option(option, option));
    show = () => (select.value = String(values[name]));
    select.addEventListener('change', () => {
      set(select.value);
      select.blur(); // a focused select would swallow movement keys
    });
    element.append(select);
  } else {
    const range = el('input', 'tp-range');
    const number = el('input', 'tp-number');
    for (const [input, type] of [[range, 'range'], [number, 'number']] as const) {
      input.type = type;
      input.min = String(param.min);
      input.max = String(param.max);
      input.step = String(param.step);
      input.setAttribute('aria-label', param.label);
    }
    show = () => {
      range.value = number.value = String(values[name]);
    };
    range.addEventListener('input', () => set(range.valueAsNumber));
    number.addEventListener('change', () => {
      set(number.valueAsNumber);
      show(); // the clamped value, even if nothing changed
    });
    number.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') show();
      if (event.key === 'Enter' || event.key === 'Escape') number.blur();
    });
    element.append(range, number, el('span', 'tp-unit', param.unit ?? ''));
  }

  const reset = el('button', 'tp-reset', '↺');
  reset.type = 'button';
  reset.title = `Reset to ${store.effectiveDefault(key, name)}`;
  reset.addEventListener('click', () => store.reset(key, name));
  element.append(reset);

  const refresh = () => {
    show();
    const overridden = store.isOverridden(key, name);
    element.classList.toggle('modified', overridden);
    reset.disabled = !overridden;
  };
  refresh();
  return { element, refresh };
}
