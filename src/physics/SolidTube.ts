// A chain of flat-topped links that can be laid, resized and lifted away: a body too big to walk
// through. A single plate that keeps under one character's feet gives them smooth footing on it: the
// joints between moving links don't.
import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { interactionGroups, Layer } from './collisionGroups';
import type { PhysicsWorld } from './PhysicsWorld';

const SOLID = interactionGroups(Layer.CREATURE, 0xffff);
const GHOST = interactionGroups(Layer.RIDDEN, 0xffff);
const UP = new Vector3(0, 1, 0);
/** Half the plate's thickness (m). */
const THICK = 0.3;
const _along = new Vector3(), _side = new Vector3(), _up = new Vector3(), _middle = new Vector3();
const _turn = new Quaternion(), _basis = new Matrix4(), _half = new Vector3();

export class SolidTube {
  private readonly links: RAPIER.Collider[];
  private readonly laid: Uint8Array;
  private readonly ghosts: Uint8Array;
  private readonly tile: RAPIER.Collider;
  private dirty = false;

  constructor(private readonly world: PhysicsWorld, count: number) {
    this.laid = new Uint8Array(count);
    this.ghosts = new Uint8Array(count);
    this.links = Array.from({ length: count }, () => {
      const link = world.raw.createCollider(RAPIER.ColliderDesc.roundCuboid(1, 1, 1, 0.5).setCollisionGroups(SOLID));
      link.setEnabled(false);
      return link;
    });
    this.tile = world.raw.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 1).setCollisionGroups(SOLID));
    this.tile.setEnabled(false);
  }

  /** Lays link `i` from `a` to `b`: a square bar of half-width `flat`, with its edges rounded out by `round`. */
  lay(i: number, a: Vector3, b: Vector3, flat: number, round: number): void {
    const link = this.links[i]!;
    _along.subVectors(b, a);
    const length = _along.length() || 1;
    _along.divideScalar(length);
    _side.crossVectors(UP, _along).normalize();
    _up.crossVectors(_along, _side);
    // Its ends are rounded too, which laps each link over the next.
    link.setHalfExtents(_half.set(flat, flat, Math.max(0.05, length / 2 - round * 0.35)));
    link.setRoundRadius(round);
    link.setTranslation(_middle.addVectors(a, b).multiplyScalar(0.5));
    link.setRotation(_turn.setFromRotationMatrix(_basis.makeBasis(_side, _up, _along)));
    if (!this.laid[i]) link.setEnabled(true);
    this.laid[i] = 1;
    this.dirty = true;
  }

  /** Holds a plate `reach` m across each way, with its face at `at`, square to `out`. `null` takes it away. */
  plate(at: Vector3 | null, out: Vector3, along: Vector3, reach: number): void {
    const { tile } = this;
    if (tile.isEnabled() !== !!at) tile.setEnabled(!!at);
    this.dirty = true;
    if (!at) return;
    _side.crossVectors(out, along).normalize();
    _along.crossVectors(_side, out);
    tile.setHalfExtents(_half.set(reach, THICK, reach));
    tile.setTranslation(_middle.copy(at).addScaledVector(out, -THICK));
    tile.setRotation(_turn.setFromRotationMatrix(_basis.makeBasis(_side, out, _along)));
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
