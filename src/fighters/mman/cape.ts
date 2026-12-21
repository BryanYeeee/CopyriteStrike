// The cape (docs/characters/m-man.md §5.2): a chain of damped springs down the three mantle
// joints, a travelling flutter and a few named moments. Presentation only.
import { MathUtils } from 'three';
import { defineSection, num, type SectionValues } from '../../config/params';
import { angleDelta } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { setJoint, type Pose } from '../../presentation/pose';

export const capeSection = defineSection({
  id: 'cape', label: 'Cape', scope: 'fighter', order: 65, collapsed: true,
  params: {
    stiffness: num('Stiffness', 40, 5, 120, 1, '1/s²'),
    damping: num('Damping', 7, 1, 21, 0.5, '1/s'),
    lag: num('Joint lag', 0.06, 0, 0.2, 0.005, 's'),
    speedLift: num('Lift per speed', 0.05, 0, 0.15, 0.005, 'rad per m/s'),
    maxLift: num('Max lift', 1.45, 0, 1.8, 0.05, 'rad'),
    flutter: num('Flutter', 0.18, 0, 0.55, 0.01, 'rad'),
    flutterRate: num('Flutter rate', 6, 0, 18, 0.5, 'Hz'),
    flutterPhase: num('Flutter phase', 1.1, 0, 3.2, 0.1, 'rad'),
    idleBillow: num('Idle billow', 0.06, 0, 0.2, 0.005, 'rad'),
    turnSwing: num('Turn swing', 0.4, 0, 1.2, 0.05),
  },
});
export type CapeTuning = SectionValues<typeof capeSection>;

/** A shape the cape takes for a move; null lets the air decide. */
export type CapeMoment = 'wrap' | 'flare' | 'flat' | null;

const JOINTS = ['scarf1', 'scarf2', 'scarf3'] as const;
/** How much lift each m/s² of speeding up or braking adds (rad). */
const ACCEL_LIFT = 0.014;
/** How far a side-lying strafe lets it hang toward the floor (rad). */
const DRAPE = 0.35;
/** The most it swings aside, and the most one panel may bend from the one above (rad). */
const MAX_SWING = 0.22;
const MAX_BEND = 0.28;
const STEP = 1 / 120;
const WRAP = [0.18, 0.86, 1.3];

/** A segment's angle from hanging: `lift` behind him, `swing` to his right. */
interface Segment { lift: number; liftSpeed: number; swing: number; swingSpeed: number; lagLift: number; lagSwing: number }

export class Cape {
  private readonly segments: Segment[] = JOINTS.map(() => ({
    lift: 0.1, liftSpeed: 0, swing: 0, swingSpeed: 0, lagLift: 0.1, lagSwing: 0,
  }));
  private time = 0;
  private flow = 0;
  private forward = 0;
  private accel = 0;
  private yaw: number | null = null;

  /** A sharp flick from a punch: he throws it up and to one side. */
  whip(side: number): void {
    for (const s of this.segments) {
      s.liftSpeed += 2.5;
      s.swingSpeed += side * 2;
    }
  }

  /** A hop on the beat of his music. */
  bounce(): void {
    for (const s of this.segments) s.liftSpeed += 1.8;
  }

  /** Writes the mantle joints into `pose`, whose pitch must already be final. */
  update(
    pose: Pose, snap: MotorSnapshot, dt: number, t: CapeTuning, side: number, moment: CapeMoment,
  ): void {
    this.time += dt;
    const sin = Math.sin(snap.facingYaw);
    const cos = Math.cos(snap.facingYaw);
    const { x, y, z } = snap.velocity;
    const forward = -x * sin - z * cos;
    const right = x * cos - z * sin;
    const turn = this.yaw === null || dt <= 0 ? 0 : angleDelta(this.yaw, snap.facingYaw) / dt;
    this.yaw = snap.facingYaw;
    if (dt > 0) {
      const raw = MathUtils.clamp((forward - this.forward) / dt, -80, 80);
      this.accel += (raw - this.accel) * (1 - Math.exp(-10 * dt));
    }
    this.forward = forward;

    // Speed lifts it; falling billows it up and rising drags it down.
    let lift = 0.1 + t.speedLift * (Math.max(0, forward) - y * (snap.grounded ? 0 : 0.9));
    lift = Math.min(lift + ACCEL_LIFT * this.accel, t.maxLift);
    let swing = MathUtils.clamp(t.turnSwing * turn * 0.15 - right * 0.012, -MAX_SWING, MAX_SWING);
    swing = MathUtils.lerp(swing, side * DRAPE, Math.min(1, Math.abs(side)));
    if (moment === 'flare') lift = 1.05;

    const lag = t.lag > 0 ? 1 - Math.exp(-dt / t.lag) : 1;
    let targetLift = Math.max(lift, 0);
    let targetSwing = swing;
    for (const s of this.segments) {
      for (let left = Math.min(dt, 0.1); left > 0; left -= STEP) {
        const h = Math.min(left, STEP);
        s.liftSpeed += (t.stiffness * (targetLift - s.lift) - t.damping * s.liftSpeed) * h;
        s.swingSpeed += (t.stiffness * (targetSwing - s.swing) - t.damping * s.swingSpeed) * h;
        s.lift += s.liftSpeed * h;
        s.swing += s.swingSpeed * h;
      }
      s.lagLift += (s.lift - s.lagLift) * lag;
      s.lagSwing += (s.swing - s.lagSwing) * lag;
      targetLift = s.lagLift;
      targetSwing = s.lagSwing;
    }

    // The wave: faster and wider with speed, a slow billow when he is still.
    const speed = snap.velocity.length();
    this.flow += dt * 2 * Math.PI * MathUtils.lerp(0.45, t.flutterRate, Math.min(1, speed / 16));
    const amplitude = t.idleBillow + t.flutter * Math.min(1, speed / 24);
    // Behind the line of his body, however he leans: it never hangs through him.
    const behind = Math.min(-0.03, pose.pitch - 0.08);
    let parentLift = pose.pitch;
    let previous = 0;
    for (let i = 0; i < JOINTS.length; i++) {
      const s = this.segments[i]!;
      const wave = Math.sin(this.flow - i * t.flutterPhase) * amplitude * (0.5 + 0.25 * i);
      // Lifting behind him is a negative turn about x.
      let angle = -s.lift + wave;
      if (i > 0) angle = MathUtils.clamp(angle, previous - MAX_BEND, previous + MAX_BEND);
      angle = Math.min(angle, behind);
      previous = angle;
      // Only the shoulders swing it aside, so the panels stay one sheet.
      const aside = i === 0 ? MathUtils.clamp(s.swing, -DRAPE, DRAPE) : 0;
      setJoint(pose, JOINTS[i]!, angle - parentLift, 0, aside);
      parentLift = angle;
    }
    // In a roll it curls round the tucked body, whatever the air is doing.
    // At full zoom it snaps out flat along his back, with only a tremble.
    if (moment === 'flat') {
      JOINTS.forEach((joint, i) => setJoint(pose, joint,
        (i === 0 ? -0.14 : 0) + Math.sin(this.time * 40 - i * 1.4) * 0.03));
    }
    if (moment === 'wrap') JOINTS.forEach((joint, i) => setJoint(pose, joint, WRAP[i]!));
  }
}
