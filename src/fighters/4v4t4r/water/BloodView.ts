import { Group, Vector3 } from 'three';
import type { Combatant } from '../../../combat/types';
import { boltMesh, setBolt } from '../../../vfx/bolt';
import type { CharacterPresenter } from '../../types';

const SEGMENTS = 14;
const ORBIT = 18;

const hand = new Vector3();
const chest = new Vector3();
const a = new Vector3();
const b = new Vector3();

/** Crimson strands from both wrists, and a slow orbit round whoever she holds. Render only. */
export class BloodView {
  readonly root = new Group();
  private readonly strands = boltMesh(SEGMENTS * 2, 0xd4213d);
  private readonly orbit = boltMesh(ORBIT, 0xa3122a);
  private time = 0;

  constructor() {
    this.root.add(this.strands, this.orbit);
    this.strands.visible = this.orbit.visible = false;
  }

  update(presenter: CharacterPresenter, dt: number, target: Combatant | null): void {
    this.time += dt;
    this.strands.visible = this.orbit.visible = target !== null;
    if (!target) return;
    chest.copy(target.position).y += target.height * 0.55;
    for (let i = 0; i < 2; i++) {
      presenter.getSocket(i === 0 ? 'handL' : 'handR', hand);
      setBolt(this.strands, i * SEGMENTS, SEGMENTS, hand, chest, 0.09, 0.05);
    }
    const r = target.radius * 2.1;
    for (let i = 0; i < ORBIT; i++) {
      const angle = this.time * 3 + (i / ORBIT) * Math.PI * 2;
      const lift = Math.sin(angle * 2 + this.time) * target.height * 0.3;
      a.set(Math.cos(angle) * r, lift, Math.sin(angle) * r).add(chest);
      b.set(Math.cos(angle + 0.25) * r, lift, Math.sin(angle + 0.25) * r).add(chest);
      setBolt(this.orbit, i, 1, a, b, 0, 0.09);
    }
    this.strands.instanceMatrix.needsUpdate = this.orbit.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    this.strands.visible = this.orbit.visible = false;
  }
}
