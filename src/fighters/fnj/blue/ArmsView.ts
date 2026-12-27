// The five arms that burst out of blue J (§14): each stretches to whoever it holds; a free one gropes
// about. Render only.
import { Group, MathUtils, Vector3, type Mesh } from 'three';
import { damp } from '../../../core/math';
import { SIZE } from '../duo/formation';
import { flare } from '../view/Sleeve';
import { Tendril } from '../view/Tendril';
import { COBALT, hand } from './body';
import { bake, free } from './bake';
import { ARMS, pulled, spotOf } from './spots';

/** A groping hand is about this far out, times how big he is. */
const GROPE = 1.5 * SIZE;
const GROW = 0.09;
const UP = new Vector3(0, 1, 0);
const BACK = new Vector3(0, 0, 1);
const _spot = new Vector3();
const _way = new Vector3();
const _side = new Vector3();

/** Slim, then all the way out into the hand. */
const swell = (t: number): number => 0.45 + 0.55 * flare(t) ** 1.5;

/** His own mitt, turned to reach ahead. */
function mitt(): Mesh {
  const own = hand();
  own.rotation.x = Math.PI / 2;
  own.scale.setScalar(4.6);
  return bake(own);
}

export class ArmsView {
  readonly root = new Group();
  private readonly mitt = mitt();
  private readonly arms = Array.from({ length: ARMS }, () => ({
    tube: new Tendril(COBALT, 6), hand: this.mitt.clone(), from: new Vector3(), tip: new Vector3(),
    held: false, time: 0, pull: 1, radius: 0.5, out: 0,
  }));
  private time = 0;
  /** They are out. */
  open = false;

  constructor() {
    for (const { tube, hand: h } of this.arms) {
      tube.mesh.material.flatShading = true;
      h.visible = false;
      this.root.add(tube.mesh, h);
    }
  }

  grab(i: number, x: number, y: number, z: number, pull: number, radius: number): void {
    const arm = this.arms[i];
    if (!arm) return;
    arm.from.set(x, y, z);
    arm.held = true;
    arm.time = 0;
    arm.pull = pull;
    arm.radius = radius;
  }

  free(i: number): void {
    const arm = this.arms[i];
    if (arm) arm.held = false;
  }

  close(): void {
    this.open = false;
    for (const arm of this.arms) arm.held = false;
  }

  /** `body`: his middle as drawn; `feet`: where the sim has him; `size`: how big he is. */
  update(dt: number, body: Readonly<Vector3>, feet: Readonly<Vector3>, size: number): void {
    this.time += dt;
    for (let i = 0; i < ARMS; i++) {
      const arm = this.arms[i]!, { tube, hand: h, tip } = arm;
      const was = arm.out;
      arm.out = MathUtils.clamp(arm.out + (this.open ? dt : -dt) / GROW, 0, 1);
      tube.mesh.visible = h.visible = arm.out > 0;
      if (!arm.out) continue;
      spotOf(i, feet, size, _spot);
      if (arm.held) {
        // The hand gets there at once, and brings them back.
        arm.time += dt;
        pulled(arm.from, _spot, arm.time / arm.pull, tip);
        _way.subVectors(tip, body).normalize();
        tip.addScaledVector(_way, -arm.radius * 0.75);
      } else {
        const a = this.time * 3.2 + i * 1.9;
        _way.subVectors(_spot, body).normalize().addScaledVector(UP, 0.5 * Math.sin(a)).normalize();
        _side.crossVectors(_way, UP).normalize();
        _spot.copy(body).addScaledVector(_way, GROPE * size * (0.85 + 0.25 * Math.sin(a * 1.3))).addScaledVector(_side, 0.3 * size * Math.cos(a));
        if (!was) tip.copy(body);
        tip.set(damp(tip.x, _spot.x, 28, dt), damp(tip.y, _spot.y, 28, dt), damp(tip.z, _spot.z, 28, dt));
        _way.subVectors(tip, body);
        if (_way.lengthSq() < 1e-4) _way.copy(UP);
        _way.normalize();
      }
      const { curve } = tube;
      const far = body.distanceTo(tip) * arm.out;
      _side.crossVectors(_way, UP);
      if (_side.lengthSq() < 1e-4) _side.set(1, 0, 0);
      _side.normalize();
      const bow = 0.18 * Math.min(far, 5) * Math.sin(this.time * 4 + i * 2.3);
      curve.v0.copy(body);
      curve.v3.copy(body).addScaledVector(_way, far);
      curve.v1.copy(body).addScaledVector(_way, far * 0.35).addScaledVector(_side, bow).addScaledVector(UP, 0.2 * size);
      curve.v2.copy(body).addScaledVector(_way, far * 0.7).addScaledVector(_side, -bow);
      tube.fatten(0.24 * size * (arm.held ? 1.25 : 1), swell);
      h.position.copy(curve.v3);
      h.quaternion.setFromUnitVectors(BACK, _side.copy(_way).negate());
      h.scale.setScalar(0.75 * size * (arm.held ? 1.25 : 1));
    }
  }

  dispose(): void {
    for (const { tube } of this.arms) tube.dispose();
    free(this.mitt); // the hands all share it
  }
}
