import { Vector3 } from 'three';

export interface Anchor {
  readonly id: string;
  readonly position: Vector3;
  /** Taken before any other in reach, whatever the camera's angle (a drone you launched). */
  readonly priority?: boolean;
  /** How it is being used right now, set by whoever is tied to it. */
  use?: 'swing' | 'zip' | null;
}

/** Authored tether points. Any grapple-like ability can use them. */
export class AnchorRegistry {
  private readonly list: Anchor[] = [];
  private nextId = 0;

  add(x: number, y: number, z: number): Anchor {
    const anchor = { id: `A${this.nextId++}`, position: new Vector3(x, y, z) };
    this.list.push(anchor);
    return anchor;
  }

  remove(anchor: Anchor): void {
    const index = this.list.indexOf(anchor);
    if (index >= 0) this.list.splice(index, 1);
  }

  /** A movable priority anchor; its owner moves `position` in place. */
  addDynamic(id: string): Anchor {
    const anchor: Anchor = { id, position: new Vector3(), priority: true };
    this.list.push(anchor);
    return anchor;
  }

  get all(): readonly Anchor[] {
    return this.list;
  }
}
