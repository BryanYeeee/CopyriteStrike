// The crawl on top of the pose: head along the climb direction, chest against the wall, and a
// look back over the shoulder when still (docs/spidass-kit.md §11). Presentation only.
import { Quaternion, Vector3 } from 'three';
import { angleDelta, clamp, damp } from '../../../core/math';
import type { MotorSnapshot } from '../../../movement/types';
import { setJoint, type Pose } from '../../../presentation/pose';
import type { AnimationTuning } from '../../../presentation/tuning';

const UP = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);
/** Slower than this the body keeps its heading and counts as still (m/s). */
const STILL_SPEED = 0.6;
/** How far the neck turns toward the camera (rad). */
const HEAD_TURN = 1.4;
const _local = new Vector3();
const _inverse = new Quaternion();

export class CrawlAnimation {
  /** Turn in the wall plane: 0 is head up (rad). */
  private heading = 0;
  private side = 1;
  private inset = 0;

  /** Sets `tilt` and the head, and moves the model up to the wall. */
  update(
    pose: Pose, tilt: Quaternion, position: Vector3, snap: MotorSnapshot,
    tuning: AnimationTuning, frameDt: number,
  ): void {
    const active = snap.pose === 'wallCrawl';
    this.inset = damp(this.inset, active ? tuning.crawlInset : 0, tuning.poseSharpness, frameDt);
    position.addScaledVector(snap.wallNormal, -this.inset);
    if (!active) {
      this.heading = 0;
      return;
    }
    const speed = snap.velocity.length();
    if (speed > STILL_SPEED) {
      _local.copy(snap.velocity).applyAxisAngle(UP, -snap.facingYaw);
      const target = Math.atan2(-_local.x, _local.y);
      const alpha = 1 - Math.exp(-tuning.crawlTurnSharpness * frameDt);
      this.heading += angleDelta(this.heading, target) * alpha;
    }
    tilt.setFromAxisAngle(Z_AXIS, this.heading);
    if (speed <= STILL_SPEED) this.lookBack(pose, tilt, snap);
  }

  private lookBack(pose: Pose, tilt: Quaternion, snap: MotorSnapshot): void {
    _local.copy(snap.aimDir).negate().applyAxisAngle(UP, -snap.facingYaw);
    _local.applyQuaternion(_inverse.copy(tilt).invert());
    // Stay on one shoulder while the camera is close to straight behind.
    if (Math.abs(_local.x) > 0.2) this.side = -Math.sign(_local.x);
    const turn = clamp(Math.abs(Math.atan2(-_local.x, -_local.z)), 0, HEAD_TURN);
    setJoint(pose, 'head', 0.25, this.side * turn);
  }
}
