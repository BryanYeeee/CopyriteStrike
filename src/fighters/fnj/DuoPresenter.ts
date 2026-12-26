import { Group, MathUtils, Vector3 } from 'three';
import { angleDelta } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { yawFromDirection } from '../../movement/states/common';
import { addJoint, clearPose, createPose, JOINTS, setJoint, type Pose } from '../../presentation/pose';
import { arms, legs, POSES, type PoseFn } from '../../presentation/poses';
import type { ProceduralRig, Socket } from '../../presentation/ProceduralRig';
import { SwordTrail } from '../../presentation/SwordTrail';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PortraitSubject, PresenterContext } from '../types';
import { follow } from './formation';
import { BLUE_ARM, GOLD_ARM, makeBlueJ, makeF, makeJ } from './look';
import { SWORDS } from './swords';
import { SwordView } from './SwordView';

const _point = new Vector3();
const _dir = new Vector3();
const _offset = new Vector3();
const _side = new Vector3();
const _destination = new Vector3();
const X = new Vector3(1, 0, 0);

function swordArm(pose: Pose, swing: number, weight: number): void {
  // Counter the torso lean, bend the elbow and turn the wrist back by
  // the shoulder's outward angle so the blade points straight up.
  const lean = pose.pitch + pose.angles[JOINTS.indexOf('spine') * 3]! + pose.angles[JOINTS.indexOf('chest') * 3]!;
  const spread = 0.3;
  const sweep = MathUtils.lerp(spread, 1.35 - 2.95 * swing, weight);
  setJoint(pose, 'upperArmR', MathUtils.lerp(-lean, 1.46, weight), 0, sweep);
  setJoint(pose, 'foreArmR', Math.PI / 2 * (1 - weight));
  setJoint(pose, 'handR', -1.49 * weight, -spread * (1 - weight));
  if (weight > 0) {
    setJoint(pose, 'chest', -0.06 * weight, (swing - 0.5) * weight, 0.22 * weight);
    setJoint(pose, 'upperArmL', -0.38, 0, -0.58);
  }
}

/** Frame both faces together, with J leaning up beside F's free arm. */
export function duoPortrait(): PortraitSubject {
  const root = new Group(), f = makeF(), j = makeJ();
  const blade = new SwordView();
  f.mount('handR', blade);
  const pose = createPose();
  POSES.idle(pose, { phase: 0, speed: 0, time: 0 });
  j.apply(pose, 1, 1);
  swordArm(pose, 0, 0);
  f.apply(pose, 1, 1);
  f.root.position.x = 0.255;
  f.root.rotation.y = -0.22;
  j.root.position.set(-0.09, 0.43, -0.21);
  j.root.rotation.y = -0.38;
  root.add(f.root, j.root);
  return { root, dispose() { blade.dispose(); f.dispose(); j.dispose(); } };
}

class Actor {
  readonly aim = new Vector3();
  private readonly pose = createPose();
  private readonly input = { phase: 0, speed: 0, time: 0 };
  private preparing = 0;
  private loaded = false;
  private windup = 0;
  private recovery = 0;
  private time = Infinity;
  sweeping = false;
  private arm = GOLD_ARM;

  constructor(public rig: ProceduralRig, private readonly sword: boolean) {}

  changeRig(rig: ProceduralRig, blue: boolean): void {
    rig.apply(this.pose, 1, 1);
    this.rig = rig;
    this.arm = blue ? BLUE_ARM : GOLD_ARM;
  }

  prepare(duration: number): void {
    this.time = 0;
    this.preparing = duration;
  }

  start(duration: number, contact: number, x: number, y: number, z: number): void {
    this.time = 0;
    this.loaded = this.preparing > 0;
    this.preparing = 0;
    this.windup = duration * contact;
    this.recovery = duration - this.windup;
    this.aim.set(x, y, z);
  }

  stop(): void {
    this.preparing = 0;
    this.time = Infinity;
  }

  update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, yaw: number, stepSpeed: number, independent = false): void {
    const { input, pose, rig } = this;
    const root = rig.root;
    const running = snap.grounded && stepSpeed > 0.1;
    input.speed = independent ? stepSpeed : Math.max(stepSpeed, Math.hypot(snap.velocity.x, snap.velocity.z));
    input.phase += 2 * Math.PI * input.speed * dt / (anim.strideLength * root.scale.x);
    input.time += dt;
    clearPose(pose);
    const gait = running ? 'run' : independent && snap.grounded ? 'idle' : snap.pose;
    const shape = (POSES as Record<string, PoseFn | undefined>)[gait] ?? POSES.idle;
    shape(pose, input);
    const blueIdle = this.arm === BLUE_ARM && gait === 'idle';
    if (blueIdle) {
      addJoint(pose, 'spine', -0.085);
      addJoint(pose, 'head', 0.09);
      arms(pose, 0.11, 0.11, 0.056, 0.68);
      setJoint(pose, 'handL', -0.49);
      setJoint(pose, 'handR', -0.49);
    }
    const roll = snap.pose === 'roll' || snap.pose === 'airRoll';
    rig.spin.setFromAxisAngle(X, roll ? -2 * Math.PI * snap.stateProgress : 0);
    this.time += dt;
    const attacking = !this.preparing && this.time < this.windup + this.recovery;
    const up = attacking ? Math.min(1, this.time / this.windup) : 0;
    const down = attacking ? Math.max(0, (this.time - this.windup) / this.recovery) : 1;
    // Hold the cocked pose until the sim releases the strike. Aim and reach are
    // sampled on release so moving targets can still be tracked during the draw.
    const load = this.preparing ? MathUtils.smoothstep(this.time / this.preparing, 0, 1)
      : attacking && this.loaded ? 1 - MathUtils.smoothstep(up, 0, 0.8) : 0;
    const turn = MathUtils.smoothstep(up, 0, 0.48);
    const fade = 1 - MathUtils.smoothstep(down, 0.35, 1);
    const weight = attacking ? (this.loaded ? 1 : turn) * fade : load;
    const swing = MathUtils.smoothstep(up + down * 2, 0.48, 1.52);
    this.sweeping = attacking && up > 0.5 && down < 0.3;
    if (attacking) {
      _dir.subVectors(this.aim, root.position);
      yaw += turn * fade * angleDelta(yaw, yawFromDirection(_dir.x, _dir.z));
    }
    root.rotation.y = yaw;
    if (this.sword && !roll) swordArm(pose, swing, weight);
    if (this.sword && load) {
      // Draw the blade up over the right shoulder before cutting across.
      addJoint(pose, 'handR', 1.38 * load);
      setJoint(pose, 'spine', 0.14 * load, -0.36 * load);
    }
    if (!this.sword && (attacking || load)) {
      setJoint(pose, 'spine', -0.34 * weight + 0.53 * load, -0.36 * weight - 0.22 * load);
      setJoint(pose, 'upperArmR', -0.9 * weight - 1.1 * load, 0, 0.68 * weight);
      setJoint(pose, 'foreArmR', 0.32 * load);
      setJoint(pose, 'upperArmL', -0.6 * weight + 1.85 * load, 0, -0.8 * weight);
    }
    if (blueIdle) {
      const bend = 0.39 + 0.2 * load;
      legs(pose, bend, -2 * bend, bend, -2 * bend, true, 0.07);
      pose.drop = 0.84 * (1 - Math.cos(bend));
    } else if (load && gait === 'idle') {
      const bend = 0.46 * load;
      legs(pose, bend, -2 * bend, bend, -2 * bend, true, 0.1);
      pose.drop = (this.sword ? 0.085 : 0.05) * load * load;
    }
    rig.apply(pose, 1 - Math.exp(-(attacking ? 55 : anim.poseSharpness) * dt), 1 - Math.exp(-20 * dt));
    if (!this.sword) this.punch(up, down, weight - load * 0.25);
    if (snap.pose === 'roll') rig.settle();
  }

  private punch(up: number, down: number, weight: number): void {
    const { rig } = this;
    const reach = MathUtils.smoothstep(up, 0.28, 1) * (1 - MathUtils.smoothstep(down, 0.15, 0.94));
    // Grow the clenched hand independently so a point-blank hit still reads as a giant fist.
    const { upper, fore, fist: resting, punch } = this.arm;
    const size = MathUtils.lerp(resting, punch, weight);
    const fist = size / resting;
    let stretch = 1;
    if (reach > 0) {
      rig.jointPosition('upperArmR', _point);
      _dir.subVectors(this.aim, _point);
      const length = _dir.length() / rig.root.scale.x;
      rig.aim('upperArmR', _dir, reach);
      rig.aim('foreArmR', _dir, reach);
      rig.straighten('handR', reach);
      stretch += reach * MathUtils.clamp((length - upper - 0.12 * size) / fore - 1, 0, 25);
    }
    const width = 1 + 1.65 * reach;
    rig.swell('foreArmR', width, stretch);
    rig.swell('handR', fist / width, fist / stretch);
  }
}

export class DuoPresenter implements CharacterPresenter {
  readonly root = new Group();
  private readonly f = new Actor(makeF(), true);
  private readonly j = new Actor(makeJ(), false);
  private alternateJ?: ProceduralRig;
  private blue = false;
  private jScale = this.j.rig.root.scale.x;
  private readonly blade = new SwordView();
  private readonly trail = new SwordTrail();
  private readonly anim: AnimationTuning;
  private readonly unsubscribe: () => void;
  private jLeads = false;
  private walk = 1;
  private walkDuration = 0;
  private readonly partnerFeet = new Vector3();
  private readonly ground: PresenterContext['tuning']['ground'];
  private rejoining = false;
  private initialized = false;
  private travelYaw = 0;

  constructor(ctx: PresenterContext) {
    this.ground = ctx.tuning.ground;
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    this.f.rig.root.name = 'F';
    this.j.rig.root.name = 'J';
    this.root.add(this.f.rig.root, this.j.rig.root, this.trail.mesh);
    this.trail.setColor(SWORDS[0].spark);
    this.f.rig.mount('handR', this.blade);
    this.f.rig.mount('foreArmR', this.blade.bracelet);
    this.unsubscribe = ctx.events.on('ability:used', e => {
      if (e.ability === 'fnj.form') {
        this.setJForm(e.variant === 'blue');
        return;
      }
      if (e.ability === 'fnj.sword') {
        const sword = SWORDS.find(s => s.name === e.variant);
        if (sword) {
          this.blade.equip(sword);
          this.trail.setColor(sword.spark);
        }
        return;
      }
      if (e.ability === 'fnj.windup' && e.duration) {
        const partner = e.variant === 'slash' ? this.f : this.j;
        partner.prepare(e.duration);
        return;
      }
      if (e.ability === 'fnj.lead') {
        this.setRemoteForm(e.variant ?? null);
        this.walkDuration = e.duration ?? 0;
        this.walk = this.walkDuration > 0 ? 0 : 1;
        if (!this.walkDuration) this.initialized = false;
      }
      if (e.ability === 'fnj.cancel' || e.ability === 'fnj.lead') {
        this.f.stop();
        this.j.stop();
      }
      if (e.ability !== 'fnj.punch' && e.ability !== 'fnj.slash') return;
      if (!e.duration || !e.charge || e.charge >= 1 || e.x == null || e.y == null || e.z == null) return;
      const actor = e.ability === 'fnj.punch' ? this.j : this.f;
      actor.start(e.duration, e.charge, e.x, e.y, e.z);
    });
  }

  setRemoteForm(form: string | null): void { this.jLeads = form === 'j'; }

  private setJForm(blue: boolean): void {
    if (this.blue === blue) return;
    this.blue = blue;
    // Keep the actor's current attack and stride while swapping the rig.
    const old = this.j.rig;
    const next = this.alternateJ ?? makeBlueJ();
    next.root.name = 'J';
    next.root.position.copy(old.root.position);
    next.root.quaternion.copy(old.root.quaternion);
    const scale = old.root.scale.x;
    old.root.scale.setScalar(this.jScale);
    this.jScale = next.root.scale.x;
    next.root.scale.setScalar(scale);
    old.root.removeFromParent();
    this.alternateJ = old;
    this.j.changeRig(next, blue);
    this.root.add(next.root);
  }

  update(snap: MotorSnapshot, dt: number, selectionBlend = 0): void {
    const size = this.j.rig.root.scale;
    size.setScalar(MathUtils.damp(size.x, this.jScale, 22, dt));
    const lead = this.jLeads ? this.j : this.f;
    const partner = this.jLeads ? this.f : this.j;
    const a = lead.rig.root.position, b = partner.rig.root.position;
    const yaw = snap.facingYaw;
    const target = snap.attachPoint ?? follow(snap.position, yaw, _destination);
    const feet = this.partnerFeet;
    const gap = feet.distanceTo(target);
    _dir.subVectors(target, feet).setY(0);
    const chasing = this.initialized && (snap.attachPoint || this.rejoining) && gap < 12;
    // Close the last bit of interpolation lag at running speed before
    // following the leader exactly again.
    let blend = 1;
    if (chasing && snap.attachPoint) blend = 1 - Math.exp(-32 * dt);
    else if (chasing && gap > 0) blend = Math.min(1, (snap.velocity.length() + this.ground.runSpeed) * dt / gap);
    this.rejoining = blend < 1;
    feet.lerp(target, blend);
    this.initialized = true;
    a.copy(snap.position);
    b.copy(feet);
    let leadYaw = yaw, partnerYaw = yaw;
    let step = 0;
    // Derive the gait from distance actually travelled along the arc. Turn
    // into the run, then settle facing inward when the partner plants.
    const circling = !!snap.attachPoint && feet.distanceToSquared(a) > 2.56;
    const chase = circling && chasing && dt > 0 ? Math.min(12, _dir.length() * blend / dt) : 0;
    if (circling) {
      const heading = chase > 0.8 ? yawFromDirection(_dir.x, _dir.z) : yawFromDirection(a.x - b.x, a.z - b.z);
      this.travelYaw += angleDelta(this.travelYaw, heading) * (1 - Math.exp(-18 * dt));
      partnerYaw = this.travelYaw;
    } else this.travelYaw = yaw;

    if (this.walk < 1) {
      // Opposite semicircles between the two moving slots. The new leader
      // starts at the old follow position, so neither model pops on switch.
      this.walk = Math.min(1, this.walk + dt / this.walkDuration);
      const angle = Math.PI * this.walk;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      _offset.subVectors(b, a);
      _side.set(-_offset.z, 0, _offset.x);
      a.addScaledVector(_offset, (1 + cos) / 2).addScaledVector(_side, sin / 2);
      b.addScaledVector(_offset, -(1 + cos) / 2).addScaledVector(_side, -sin / 2);
      _dir.copy(_offset).multiplyScalar(-sin).addScaledVector(_side, cos);
      const turn = Math.min(1, this.walk * 6, (1 - this.walk) * 6);
      leadYaw += turn * angleDelta(leadYaw, yawFromDirection(_dir.x, _dir.z));
      partnerYaw += turn * angleDelta(partnerYaw, yawFromDirection(-_dir.x, -_dir.z));
      step = turn * Math.min(10, Math.PI * _offset.length() / this.walkDuration);
    }

    if (selectionBlend > 0) {
      // Move the roots equally around the camera pivot, even during a flank.
      _side.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const spacing = this.blue ? 0.56 : 0.48;
      a.lerp(_destination.copy(snap.position).addScaledVector(_side, -spacing), selectionBlend);
      b.lerp(_destination.copy(snap.position).addScaledVector(_side, spacing), selectionBlend);
      leadYaw += selectionBlend * angleDelta(leadYaw, yaw);
      partnerYaw += selectionBlend * angleDelta(partnerYaw, yaw);
    }
    lead.update(snap, dt, this.anim, leadYaw, step);
    partner.update(snap, dt, this.anim, partnerYaw, Math.max(step, chase), circling);
    this.trail.update(dt, this.f.sweeping, this.blade, 1.47);
  }

  getSocket(name: Socket, out: Vector3): Vector3 {
    return (this.jLeads ? this.j : this.f).rig.socket(name, out);
  }

  dispose(): void {
    this.unsubscribe();
    this.blade.dispose();
    this.trail.dispose();
    this.f.rig.dispose();
    this.j.rig.dispose();
    this.alternateJ?.dispose();
    this.root.removeFromParent();
  }
}
