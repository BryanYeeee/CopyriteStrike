import { Box3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TuningStore } from '../../config/TuningStore';
import { inputSection } from '../../config/sections/input';
import { EventBus } from '../../core/EventBus';
import { createSnapshot } from '../../movement/snapshot';
import { registerMovementTuning } from '../createFighter';
import { mman } from './definition';
import { FLIGHT } from './flight';

function createPresenter() {
  const store = new TuningStore();
  const tuning = registerMovementTuning(mman, store, store.register(inputSection));
  return mman.createPresenter({ def: mman, events: new EventBus(), store, tuning });
}

it('leads with one fist in flight and returns both hands to the belt at rest', () => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  try {
    snap.pose = FLIGHT;
    snap.velocity.set(0, 0, -30);
    presenter.update(snap, 1);
    const right = presenter.getSocket('handR', new Vector3());
    expect(right.z).toBeLessThan(presenter.getSocket('chest', new Vector3()).z);
    snap.pose = 'idle';
    snap.velocity.set(0, 0, 0);
    presenter.update(snap, 1);
    const left = presenter.getSocket('handL', new Vector3());
    presenter.getSocket('handR', right);
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.y).toBeCloseTo(right.y);
    expect(right.y).toBeLessThan(presenter.getSocket('chest', new Vector3()).y);
  } finally {
    presenter.dispose();
  }
});

it('keeps the folded cape and chest close to the floor through a roll', () => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  snap.pose = 'roll';
  try {
    for (let i = 0; i < 24; i++) {
      snap.stateProgress = i / 24;
      presenter.update(snap, 1);
      presenter.root.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(presenter.root, true);
      expect(Math.abs(bounds.min.y), `roll frame ${i}`).toBeLessThan(0.04);
    }
  } finally {
    presenter.dispose();
  }
});
