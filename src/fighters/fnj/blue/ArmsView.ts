// The five arms that burst out of blue J (§14): each stretches to whoever it holds; a free one gropes
// about. Render only.
import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { damp } from '../../../core/math';
import { SIZE } from '../duo/formation';
import { Tendril } from '../view/Tendril';
import { ARMS, pulled, spotOf } from './spots';

const COBALT = 0x114bc9, AZURE = 0x2477f6;
/** A groping hand is about this far out (m). */
const GROPE = 2.1 * SIZE;
const GROW = 0.09;
const UP = new Vector3(0, 1, 0);
const BACK = new Vector3(0, 0, 1);
const _spot = new Vector3();
const _way = new Vector3();
const _side = new Vector3();

function hand(): Group {
  const group = new Group();
  const palm = new MeshStandardMaterial({ color: COBALT, roughness: 0.3 }), tips = new MeshStandardMaterial({ color: AZURE, roughness: 0.3 });
  group.add(new Mesh(new BoxGeometry(0.42, 0.42, 0.16), palm));
  // Four fingers and a thumb, curled round.
  for (let i = 0; i < 5; i++) {
    const finger = new Mesh(new BoxGeometry(0.09, 0.09, 0.36), tips);
    const thumb = i === 4;
    finger.position.set(thumb ? 0 : (i - 1.5) * 0.115, thumb ? -0.23 : 0.21, -0.2);
    finger.rotation.x = thumb ? 0.35 : -0.35;
    group.add(finger);
  }
  return group;
}

export class ArmsView {
  readonly root = new Group();
  private readonly arms = Array.from({ length: ARMS }, () => ({
    tube: new Tendril(COBALT, 8), hand: hand(), from: new Vector3(), tip: new Vector3(),
    held: false, time: 0, pull: 1, radius: 0.5, out: 0,
  }));
  private time = 0;
  /** They are out. */
  open = false;

  constructor() {
    for (const { tube, hand: h } of this.arms) {
      tube.mesh.material.roughness = 0.3;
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

  /** `body`: his middle as drawn; `feet`: where the sim has him. */
  update(dt: number, body: Readonly<Vector3>, feet: Readonly<Vector3>): void {
    this.time += dt;
    for (let i = 0; i < ARMS; i++) {
      const arm = this.arms[i]!, { tube, hand: h, tip } = arm;
      const was = arm.out;
      arm.out = MathUtils.clamp(arm.out + (this.open ? dt : -dt) / GROW, 0, 1);
      tube.mesh.visible = h.visible = arm.out > 0;
      if (!arm.out) continue;
      spotOf(i, feet, _spot);
      if (arm.held) {
        // The hand gets there at once, and brings them back.
        arm.time += dt;
        pulled(arm.from, _spot, arm.time / arm.pull, tip);
        _way.subVectors(tip, body).normalize();
        tip.addScaledVector(_way, -arm.radius * 0.75);
      } else {
        const a = this.time * 7 + i * 1.9;
        _way.subVectors(_spot, body).normalize().addScaledVector(UP, 0.5 * Math.sin(a)).normalize();
        _side.crossVectors(_way, UP).normalize();
        _spot.copy(body).addScaledVector(_way, GROPE * (0.85 + 0.25 * Math.sin(a * 1.3))).addScaledVector(_side, 0.5 * Math.cos(a));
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
      const bow = 0.18 * Math.min(far, 5) * Math.sin(this.time * 9 + i * 2.3);
      curve.v0.copy(body);
      curve.v3.copy(body).addScaledVector(_way, far);
      curve.v1.copy(body).addScaledVector(_way, far * 0.35).addScaledVector(_side, bow).addScaledVector(UP, 0.25 * SIZE);
      curve.v2.copy(body).addScaledVector(_way, far * 0.7).addScaledVector(_side, -bow);
      tube.update(0.12 * SIZE, 0.085 * SIZE);
      h.position.copy(curve.v3);
      h.quaternion.setFromUnitVectors(BACK, _side.copy(_way).negate());
      h.scale.setScalar(SIZE * (arm.held ? 1.35 : 1.05 + 0.15 * Math.sin(this.time * 11 + i)));
    }
  }

  dispose(): void {
    for (const { tube, hand: h } of this.arms) {
      tube.dispose();
      h.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        (o.material as MeshStandardMaterial).dispose();
      });
    }
  }
}
