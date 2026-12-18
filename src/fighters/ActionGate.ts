// Which hand and prop moves block which (docs/characters/j-christ.md §3). One declarative table
// instead of booleans spread across modules. With no rules, everything is allowed.

export interface ActionRule {
  /** May not start while this runs. '*': every other action. */
  blocks: readonly string[] | '*';
  /** Ended, through their onCancel, when this starts. */
  cancels?: readonly string[];
}

export type ActionRules = Readonly<Record<string, ActionRule>>;

export interface ActionTable {
  rules: ActionRules;
  /** Motor states during which nothing starts (except `busyExempt`). */
  busy: readonly string[];
  busyExempt?: readonly string[];
}

export class ActionGate {
  private readonly running = new Map<string, (() => void) | undefined>();

  constructor(
    private readonly table: ActionTable | undefined,
    private readonly stateId: () => string,
  ) {}

  /** Nothing running blocks it, and the motor state isn't busy. */
  allows(action: string): boolean {
    const table = this.table;
    if (!table) return true;
    if (table.busy.includes(this.stateId()) && !table.busyExempt?.includes(action)) return false;
    for (const name of this.running.keys()) {
      if (name === action) continue;
      const blocks = table.rules[name]?.blocks;
      if (blocks === '*' || blocks?.includes(action)) return false;
    }
    return true;
  }

  begin(action: string, onCancel?: () => void): void {
    for (const other of this.table?.rules[action]?.cancels ?? []) {
      if (!this.running.has(other)) continue;
      const cancel = this.running.get(other);
      this.running.delete(other);
      cancel?.();
    }
    this.running.set(action, onCancel);
  }

  end(action: string): void {
    this.running.delete(action);
  }

  isRunning(action: string): boolean {
    return this.running.has(action);
  }

  cancelAll(): void {
    for (const name of this.running.keys()) {
      const cancel = this.running.get(name);
      this.running.delete(name);
      cancel?.();
    }
  }

  /** Respawn: nothing runs any more (modules undo their own work in `reset`). */
  clear(): void {
    this.running.clear();
  }
}
