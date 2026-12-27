// The swords F isn't using, their hilts sticking out of the top of his backpack. (The grass sword lives
// round his arm.) Render only.
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { PAIRS } from '../arsenal/pairs';
import { hiltOf } from './SwordView';

/** Each one's place in the pack's mouth, and how far it leans out (rad), so his head never hides them. */
const SEATS = [{ x: -0.13, lean: 0.42, back: 0.3 }, { x: 0.13, lean: -0.42, back: 0.36 }] as const;
const TOP = 0.27;
/** From the middle of the grip to the guard. */
const GUARD = 0.24;
/** Small: a detail to notice, never in the way of what is ahead. */
const SIZE = 0.42;
const POP = 0.16;

export class Pack {
  readonly root = new Group();
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.48 });
  private readonly hilts = PAIRS.filter(({ id }) => id !== 'grass').map(({ model }, i) => {
    const seat = SEATS[i]!;
    const holder = new Group(), mesh = new Mesh(hiltOf(model.name), this.material);
    mesh.castShadow = true;
    mesh.name = model.name + ' hilt';
    mesh.rotation.z = Math.PI; // the blade is down in the pack
    mesh.position.y = GUARD * SIZE;
    holder.add(mesh);
    holder.position.set(seat.x, TOP, 0.25);
    this.root.add(holder);
    return { name: model.name, holder, seat, age: Infinity };
  });

  /** `held` is out; the rest are in here, rattling by `sway` (rad) as he goes. */
  update(dt: number, held: string, sway: number): void {
    for (const hilt of this.hilts) {
      const { holder, seat } = hilt, stowed = hilt.name !== held;
      if (stowed && !holder.visible) hilt.age = 0;
      holder.visible = stowed;
      hilt.age += dt;
      // Dropped in, it bounces once.
      const t = Math.min(1, hilt.age / POP), kick = Math.sin(Math.PI * t) * (1 - t);
      holder.scale.setScalar(SIZE);
      holder.position.y = TOP + 0.07 * kick;
      holder.rotation.set(seat.back + sway, 0, seat.lean + 0.5 * sway * Math.sign(seat.lean));
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const { holder } of this.hilts) (holder.children[0] as Mesh).geometry.dispose();
    this.material.dispose();
  }
}
