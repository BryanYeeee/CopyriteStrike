import { Vector3 } from 'three';

export interface Anchor {
  readonly id: string;
  readonly position: Vector3;
}

/** Authored tether points. Any grapple-like ability can use them. */
export class AnchorRegistry {
  private readonly list: Anchor[] = [];

  add(x: number, y: number, z: number): Anchor {
    const anchor = { id: `A${this.list.length}`, position: new Vector3(x, y, z) };
    this.list.push(anchor);
    return anchor;
  }

  get all(): readonly Anchor[] {
    return this.list;
  }
}
