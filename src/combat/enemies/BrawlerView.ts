import { nightSource } from '../../render/NightLights';
import { Vector3 } from 'three';
import { angleDelta } from '../../core/math';
import { clearPose, createPose, setJoint } from '../../presentation/pose';
import { MODEL_HEIGHT } from '../../presentation/ProceduralRig';
import type { Brawler } from './Brawler';
import { createCrawlerRig } from './crawlerSkin';

const _joint = new Vector3();
const _sight = new Vector3();
const _offset = new Vector3();
const OCCLUDERS = ['head', 'chest', 'hips', 'shinL', 'shinR', 'foreArmL', 'foreArmR'] as const;

export class BrawlerView {
  private readonly rig = createCrawlerRig();
  private readonly pose = createPose();
  private stride = 0;
  private time = 0;
  private rise = 0;

  private readonly shockLight = nightSource(this.rig.root, 0x65caff, 24, 10);

  constructor(readonly enemy: Brawler) {
    this.root.scale.setScalar(enemy.body.standingHeight / MODEL_HEIGHT);
    this.root.rotation.y = enemy.body.facingYaw;
    this.time = enemy.body.position.z;
    this.update(0, 1);
  }

  get root() { return this.rig.root; }

  // A flanker can cross the chase camera while it runs behind the player.
  protectCamera(camera: Vector3, player: Readonly<Vector3>): void {
    _sight.subVectors(player, camera);
    _sight.y += 1;
    const length = _sight.length();
    _sight.normalize();
    this.root.visible = true;
    for (const joint of OCCLUDERS) {
      this.rig.jointPosition(joint, _joint);
      _offset.subVectors(_joint, camera);
      const along = _offset.dot(_sight);
      if (along >= length) continue;
      const thickness = joint === 'chest' || joint === 'head' ? 0.45 : 0.31;
      const margin = thickness * this.root.scale.x + Math.max(0, 1.4 - Math.abs(along) * 0.5);
      if (_offset.addScaledVector(_sight, -Math.max(0, along)).lengthSq() < margin ** 2) {
        this.root.visible = false;
        break;
      }
    }
  }

  update(alpha: number, dt: number): void {
    const { pose, enemy, root } = this;
    this.shockLight.from.y = 0.9;
    this.shockLight.gain = enemy.body.effect === 'electric' && enemy.body.hitstun > 0 ? 1 : 0;
    const { body, phase, progress } = enemy;
    root.position.lerpVectors(body.previous, body.position, alpha);
    const speed = Math.hypot(body.velocity.x, body.velocity.z);
    const moving = phase === 'pursue' && speed > 0.15 && !enemy.standing;
    const direction = Math.atan2(-body.velocity.x, -body.velocity.z);
    const turn = moving ? Math.max(-1.3, Math.min(1.3, angleDelta(body.facingYaw, direction))) : 0;
    root.rotation.y += angleDelta(root.rotation.y, body.facingYaw + turn) * (1 - Math.exp(-14 * dt));
    this.time += dt;
    if (moving) this.stride += speed * dt * 5.8 / root.scale.x;
    this.rise += ((enemy.standing ? 1 : 0) - this.rise) * (1 - Math.exp(-dt * (enemy.standing ? 4 : 11)));
    clearPose(pose);
    const low = 1 - this.rise;
    const hurt = body.hitstun > 0 || body.hitstop > 0 || body.reel;
    const jump = phase === 'leap';
    const load = phase === 'crouch' ? progress : 0;
    const punch = phase === 'punch';
    const reach = punch ? Math.min(1, Math.max(0, (progress - 0.55) * 3)) : 0;
    const gait = moving ? Math.min(1, speed / 3) : 0;
    const tilt = 1.29 * low + 0.42 + load * 0.3 - (punch ? 0.48 - reach * 0.42 : 0);
    pose.drop = 0.31 * low + 0.05 + 0.11 * load + 0.02 * Math.sin(this.time * 4) + 0.036 * gait * Math.cos(this.stride * 2);
    setJoint(pose, 'spine', -tilt);
    setJoint(pose, 'neck', tilt - 0.13);
    setJoint(pose, 'head', hurt ? 0.65 : 0.09 - this.rise * 0.37, -turn * 0.87,
      0.08 * Math.sin(this.time * 3) + this.rise * 0.39 * Math.tanh(6 * Math.sin(this.time * 4)));

    // Diagonal pairs alternate. Solve the elbow and knee bends from each planted or lifted paw.
    for (const side of ['L', 'R'] as const) {
      const sign = side === 'L' ? -1 : 1;
      const step = sign * gait * Math.cos(this.stride);
      const lift = sign * gait * Math.sin(this.stride);
      const rear = -0.26 * low + 0.22 * step;
      const hip = 0.88 - pose.drop - Math.max(0, lift) * 0.17;
      const knee = Math.acos(Math.min(1, Math.hypot(hip, rear) / 0.88));
      const thigh = Math.atan2(rear, hip) + knee;
      setJoint(pose, `thigh${side}`, jump ? 1.2 : thigh, 0, sign * 0.13);
      setJoint(pose, `shin${side}`, jump ? -1.45 : -2 * knee);
      setJoint(pose, `foot${side}`, 2 * knee - thigh);

      const front = 0.31 - step * 0.26;
      const shoulder = 1.014 - pose.drop + 0.4 * Math.cos(tilt) + Math.min(0, lift) * 0.19;
      const elbow = Math.acos(Math.min(1, Math.hypot(shoulder, front) / 0.92));
      const arm = Math.atan2(front, shoulder) - elbow;
      const swipe = punch && side === 'R';
      const pitch = hurt ? -0.6 : jump ? 1.78 : swipe ? -0.48 + 1.98 * reach : arm - this.rise * 0.37;
      setJoint(pose, `upperArm${side}`, tilt + pitch, 0, sign * (0.58 - low * 0.28));
      setJoint(pose, `foreArm${side}`, jump ? 0.12 : swipe ? 1.6 - 1.49 * reach : 2 * elbow + 0.48 * this.rise,
        0, -sign * 0.77 * this.rise);
      setJoint(pose, `hand${side}`, jump || swipe ? 0 : low * (1.19 - arm - 2 * elbow));
    }
    const blend = 1 - Math.exp(-dt * 30);
    this.rig.apply(pose, blend, blend);
  }
}
