// A chain of capsules that can be laid, resized and lifted away: a body too big to walk through.
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { interactionGroups, Layer } from './collisionGroups';
import type { PhysicsWorld } from './PhysicsWorld';

const SOLID = interactionGroups(Layer.CREATURE, 0xffff);
const GHOST = interactionGroups(0, 0);
const UP = new Vector3(0, 1, 0);
const _axis = new Vector3(), _middle = new Vector3(), _turn = new Quaternion();

export class SolidTube {
  private readonly links: RAPIER.Collider[];
  private readonly laid: Uint8Array;
  private readonly ghosts: Uint8Array;
  private dirty = false;

  constructor(private readonly world: PhysicsWorld, count: number) {
    this.laid = new Uint8Array(count);
    this.ghosts = new Uint8Array(count);
    this.links = Array.from({ length: count }, () => {
      const link = world.raw.createCollider(RAPIER.ColliderDesc.capsule(1, 1).setCollisionGroups(SOLID));
      link.setEnabled(false);
      return link;
    });
  }

  /** Lays link `i` from `a` to `b`. */
  lay(i: number, a: Vector3, b: Vector3, radius: number): void {
    const link = this.links[i]!;
    _axis.subVectors(b, a);
    const length = _axis.length();
    link.setHalfHeight(length / 2);
    link.setRadius(radius);
    link.setTranslation(_middle.addVectors(a, b).multiplyScalar(0.5));
    link.setRotation(_turn.setFromUnitVectors(UP, _axis.divideScalar(length || 1)));
    if (!this.laid[i]) link.setEnabled(true);
    this.laid[i] = 1;
    this.dirty = true;
  }

  lift(i: number): void {
    if (!this.laid[i]) return;
    this.links[i]!.setEnabled(false);
    this.laid[i] = 0;
    this.dirty = true;
  }

  /** Lets characters through link `i`, or stops them again. */
  ghost(i: number, on: boolean): void {
    if (this.ghosts[i] === Number(on)) return;
    this.ghosts[i] = Number(on);
    this.links[i]!.setCollisionGroups(on ? GHOST : SOLID);
    this.dirty = true;
  }

  /** Call once after a round of changes, before anything queries the world. */
  refresh(): void {
    if (this.dirty) this.world.refreshQueries();
    this.dirty = false;
  }
}
