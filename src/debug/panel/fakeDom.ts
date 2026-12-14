// Test helper: just enough DOM to run the panel under Node, without a jsdom dependency.

type Listener = (event: object) => void;

export class FakeElement {
  readonly children: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly attributes: Record<string, string> = {};
  private readonly listeners: Record<string, Listener[]> = {};
  private readonly classes = new Set<string>();
  className = '';
  textContent = '';
  title = '';
  type = '';
  value = '';
  min = '';
  max = '';
  step = '';
  checked = false;
  disabled = false;
  hidden = false;
  open = false;
  spellcheck = true;

  readonly classList = {
    toggle: (name: string, on: boolean) => void (on ? this.classes.add(name) : this.classes.delete(name)),
    contains: (name: string) => this.classes.has(name),
  };

  constructor(readonly tagName: string) {}

  get valueAsNumber(): number {
    return this.value === '' ? NaN : Number(this.value);
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes);
  }
  add(option: FakeElement): void {
    this.children.push(option);
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  addEventListener(type: string, listener: Listener): void {
    (this.listeners[type] ??= []).push(listener);
  }
  matches(): boolean {
    return false;
  }
  blur(): void {}
  focus(): void {}
  select(): void {}
  showModal(): void {
    this.open = true;
  }
  close(): void {
    this.open = false;
  }

  fire(type: string, extra: object = {}): void {
    const event = { target: this, detail: 0, preventDefault() {}, ...extra };
    for (const listener of this.listeners[type] ?? []) listener(event);
  }

  /** This element and every descendant matching the test. */
  findAll(test: (node: FakeElement) => boolean): FakeElement[] {
    const below = this.children.flatMap((child) => child.findAll(test));
    return test(this) ? [this, ...below] : below;
  }
}

export const fakeDocument = {
  activeElement: null,
  createElement: (tag: string) => new FakeElement(tag),
};

export class FakeOption extends FakeElement {
  constructor(text: string, value: string) {
    super('option');
    this.textContent = text;
    this.value = value;
  }
}
