// The change (§12): J backs off and opens wide, F takes two steps and dolphin-dives in, and J gulps and
// hops to where F stood, where the Suit swells up. Drives both rigs itself until then.
import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { angleDelta } from '../../../core/math';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorSnapshot } from '../../../movement/types';
import { clearPose, createPose, setJoint } from '../../../presentation/pose';
import { legs } from '../../../presentation/poses';
import { stance, torso } from '../view/body';
import type { FView } from '../view/FView';
import { bump } from '../view/moves';
import type { JView } from '../view/JView';
import { GROW_AT } from './Suit';

const X = new Vector3(1, 0, 0);
const _way = new Vector3();
const _mouth = new Vector3();
/** How far J leans back to catch him, and how much further when he does (rad). */
const LEAN = 0.55;
const ROCK = 0.35;
/** How far from F his mouth ends up, and how far F runs before he leaves the ground (m). */
const AWAY = 2.7;
const RUN = 1;
/** Shares of the time until he has been swallowed. */
const OPEN = 0.24;
const RUN_FROM = 0.2;
const DIVE = 0.5;
const GULP = 0.8;

/** Under his muzzle: a dark hole, a tongue and a jaw that drops. */
function mouth(): { group: Group; dispose(): void } {
  const group = new Group();
  const make = (color: number, size: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color, roughness: 0.6 }));
    mesh.position.set(...at);
    group.add(mesh);
    return mesh;
  };
  const pieces = [
    make(0x3a1020, [0.6, 0.5, 0.08], [0, -0.26, -0.33]),
    make(0xff7763, [0.34, 0.1, 0.16], [0, -0.45, -0.38]),
    make(0xffb413, [0.7, 0.11, 0.22], [0, -0.54, -0.34]),
    make(0xffb413, [0.07, 0.52, 0.18], [-0.32, -0.27, -0.34]),
    make(0xffb413, [0.07, 0.52, 0.18], [0.32, -0.27, -0.34]),
  ];
  return { group, dispose: () => { for (const p of pieces) { p.geometry.dispose(); p.material.dispose(); } } };
}

export class Entrance {
  private readonly mouth = mouth();
  private readonly pose = createPose();
  private time = 0;
  private duration = 1;

  constructor(private readonly f: FView, private readonly j: JView) {
    j.rig.mount('head', this.mouth.group);
    this.mouth.group.visible = false;
  }

  start(enterTime: number): void {
    this.time = 0;
    this.duration = Math.max(0.01, enterTime * GROW_AT);
  }

  /** `slot`: where J stood. */
  update(snap: MotorSnapshot, dt: number, slot: Readonly<Vector3>): void {
    this.time += dt;
    const p = Math.min(1, this.time / this.duration);
    _way.subVectors(slot, snap.position).setY(0);
    const from = _way.length();
    if (from > 1e-3) _way.divideScalar(from);
    else _way.set(Math.cos(snap.facingYaw), 0, -Math.sin(snap.facingYaw));
    this.swallow(snap, p, dt, from);
    this.dive(snap, p, dt);
  }

  private swallow(snap: MotorSnapshot, p: number, dt: number, from: number): void {
    const { j, pose } = this;
    const { rig } = j;
    const open = MathUtils.smoothstep(p, 0.03, OPEN) * (1 - MathUtils.smoothstep(p, GULP - 0.03, GULP + 0.03));
    const back = MathUtils.smoothstep(p, 0, OPEN), gulp = MathUtils.clamp((p - GULP) / (1 - GULP), 0, 1);
    const share = 1 - Math.exp(-20 * dt);
    const wanted = gulp > 0 ? snap.facingYaw : yawFromDirection(-_way.x, -_way.z);
    j.yaw += angleDelta(j.yaw, wanted) * share;
    const away = MathUtils.lerp(from, AWAY, back) * (1 - MathUtils.smoothstep(gulp, 0.15, 1));
    rig.root.position.copy(snap.position).addScaledVector(_way, away);
    rig.root.position.y += 0.9 * Math.sin(Math.PI * MathUtils.clamp((gulp - 0.15) / 0.85, 0, 1)) + 0.12 * Math.abs(Math.sin(3 * Math.PI * back)) * (1 - back);
    rig.root.rotation.y = j.yaw;
    // Stuffed: he wobbles wider with each swallow.
    const fat = 0.55 * MathUtils.smoothstep(gulp, 0, 0.8) + 0.12 * Math.sin(gulp * 14) * (1 - gulp);
    rig.root.scale.set(j.size * (1 + fat), j.size * (1 + 0.6 * fat - 0.1 * Math.sin(gulp * 14)), j.size * (1 + fat));
    clearPose(pose);
    stance(pose, [0.28, 0.25], 0.3, -0.5, 0.3, -0.5, 0.2);
    torso(pose, 0.45 * open, 0, 0);
    const wide = 0.5 + 0.95 * open;
    setJoint(pose, 'upperArmL', 0.3, 0, -wide);
    setJoint(pose, 'upperArmR', 0.3, 0, wide);
    setJoint(pose, 'foreArmL', 0.5);
    setJoint(pose, 'foreArmR', 0.5);
    rig.tilt.setFromAxisAngle(X, LEAN * open + ROCK * bump(p, GULP - 0.14, GULP - 0.02, GULP + 0.1));
    rig.spin.identity();
    rig.apply(pose, share, share);
    rig.swell('head', 1 + 1.1 * open);
    this.mouth.group.visible = open > 0.01;
    this.mouth.group.scale.set(0.5 + 0.5 * open, Math.max(0.01, open), 1);
  }

  private dive(snap: MotorSnapshot, p: number, dt: number): void {
    const { f, pose } = this;
    const { rig } = f;
    const run = MathUtils.clamp((p - RUN_FROM) / (DIVE - RUN_FROM), 0, 1);
    const air = MathUtils.clamp((p - DIVE) / (GULP - DIVE), 0, 1);
    f.blade.visible = run <= 0; // no swords in there
    rig.root.visible = air < 1;
    if (!rig.root.visible) return;
    const share = 1 - Math.exp(-24 * dt);
    f.yaw += angleDelta(f.yaw, yawFromDirection(_way.x, _way.z)) * share;
    rig.root.rotation.y = f.yaw;
    const along = RUN * run * run + (AWAY - RUN + 0.15) * air;
    rig.root.position.copy(snap.position).addScaledVector(_way, along);
    rig.root.position.y += 1.15 * Math.sin(Math.PI * Math.min(1, air * 0.95));
    // Down into his upturned mouth.
    rig.root.position.lerp(this.j.rig.jointPosition('head', _mouth), MathUtils.smoothstep(air, 0.55, 1));
    // Arms first, feet last, and smaller all the way down.
    rig.root.scale.setScalar(f.size * (1 - 0.88 * MathUtils.smoothstep(air, 0.62, 1)));
    clearPose(pose);
    if (air > 0) {
      setJoint(pose, 'upperArmL', 2.95, 0, 0.1);
      setJoint(pose, 'upperArmR', 2.95, 0, -0.1);
      legs(pose, 0.1, -0.35 * (1 - air), 0.1, -0.35 * (1 - air));
      setJoint(pose, 'head', 0.3);
    } else {
      const s = Math.sin(run * 2 * Math.PI) * Math.min(1, run * 4), crouch = MathUtils.smoothstep(p, 0.05, RUN_FROM) * (1 - run);
      legs(pose, 1.05 * s + 0.5 * crouch, -0.3 - 1.1 * Math.max(0, -s) - 0.9 * crouch, -1.05 * s + 0.5 * crouch, -0.3 - 1.1 * Math.max(0, s) - 0.9 * crouch);
      setJoint(pose, 'upperArmL', -1.1 * s - 0.6 * crouch, 0, -0.2);
      setJoint(pose, 'upperArmR', 1.1 * s - 0.6 * crouch, 0, 0.2);
      setJoint(pose, 'foreArmL', 1.2);
      setJoint(pose, 'foreArmR', 1.2);
      torso(pose, -0.25 - 0.2 * crouch, 0, 0);
      pose.drop = 0.12 * crouch;
    }
    rig.spin.identity();
    rig.tilt.setFromAxisAngle(X, -1.45 * MathUtils.smoothstep(air, 0, 0.4) - 0.75 * MathUtils.smoothstep(air, 0.4, 0.9));
    rig.apply(pose, share, share);
  }

  /** Hands both rigs back. */
  end(): void {
    this.mouth.group.visible = false;
    this.f.blade.visible = true;
    this.j.rig.swell('head', 1);
    this.f.rig.root.visible = this.j.rig.root.visible = true;
  }

  dispose(): void { this.mouth.dispose(); }
}
