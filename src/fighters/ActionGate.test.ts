import { describe, expect, it, vi } from 'vitest';
import { ActionGate, type ActionTable } from './ActionGate';

const table: ActionTable = {
  rules: {
    breakdance: { blocks: '*' },
    ascend: { blocks: ['book', 'flask'] },
    flaskOut: { blocks: ['flask'] },
    surf: { blocks: [], cancels: ['ascend'] },
  },
  busy: ['roll'],
  busyExempt: ['toggle'],
};

function gate(state = { id: 'ground' }) {
  return { state, gate: new ActionGate(table, () => state.id) };
}

describe('ActionGate', () => {
  it('allows everything with no table', () => {
    const open = new ActionGate(undefined, () => 'roll');
    open.begin('anything');
    expect(open.allows('book')).toBe(true);
  });

  it('allows everything while nothing runs', () => {
    expect(gate().gate.allows('book')).toBe(true);
  });

  it('blocks what a running action lists, until it ends', () => {
    const { gate: g } = gate();
    g.begin('ascend');
    expect(g.allows('book')).toBe(false);
    expect(g.allows('flask')).toBe(false);
    expect(g.allows('toggle')).toBe(true);
    g.end('ascend');
    expect(g.allows('book')).toBe(true);
  });

  it("blocks every other action with '*', but not itself", () => {
    const { gate: g } = gate();
    g.begin('breakdance');
    expect(g.allows('toggle')).toBe(false);
    expect(g.allows('anything')).toBe(false);
    expect(g.allows('breakdance')).toBe(true);
  });

  it('blocks a flask while the flask is out', () => {
    const { gate: g } = gate();
    g.begin('flaskOut');
    expect(g.allows('flask')).toBe(false);
    expect(g.allows('book')).toBe(true);
  });

  it('blocks everything but the exempt in a busy state', () => {
    const { gate: g, state } = gate({ id: 'roll' });
    expect(g.allows('book')).toBe(false);
    expect(g.allows('toggle')).toBe(true);
    state.id = 'ground';
    expect(g.allows('book')).toBe(true);
  });

  it('ends what an action cancels, through its onCancel', () => {
    const { gate: g } = gate();
    const cancel = vi.fn();
    g.begin('ascend', cancel);
    g.begin('surf');
    expect(cancel).toHaveBeenCalledOnce();
    expect(g.isRunning('ascend')).toBe(false);
    expect(g.isRunning('surf')).toBe(true);
  });

  it('forgets everything on clear', () => {
    const { gate: g } = gate();
    g.begin('breakdance');
    g.clear();
    expect(g.allows('book')).toBe(true);
    expect(g.isRunning('breakdance')).toBe(false);
  });
});
