// Places both bodies and hands them their events. The poses live in FView and JView.
import { Group, Vector3 } from 'three';
import { angleDelta } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { Socket } from '../../../presentation/ProceduralRig';
import { SwordTrail } from '../../../presentation/SwordTrail';
import { animationSection, type AnimationTuning } from '../../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../../types';
import { findPair, PAIRS } from '../arsenal/pairs';
import { follow } from '../duo/formation';
import { FView } from './FView';
import { JView } from './JView';
import { BLADE_LENGTH } from './swordModels';

const _dir = new Vector3();
const _offset = new Vector3();
const _side = new Vector3();
const _destination = new Vector3();
const SELECT_SPACING = 0.5;

export class DuoPresenter implements CharacterPresenter {
  readonly root = new Group();
  private readonly f = new FView();
  private readonly j = new JView();
  private readonly trail = new SwordTrail();
  private readonly anim: AnimationTuning;
  private readonly unsubscribe: () => void;
  private jLeads = false;
  private walk = 1;
  private walkDuration = 0;
  private readonly partnerFeet = new Vector3();
  private rejoining = false;
  private initialized = false;

  constructor(ctx: PresenterContext) {
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    this.root.add(this.f.rig.root, this.j.rig.root, this.trail.mesh);
    this.trail.setColor(PAIRS[0].spark);
    this.unsubscribe = ctx.events.on('ability:used', (e) => this.onAbility(e));
  }

  private onAbility(e: GameEvents['ability:used']): void {
    switch (e.ability) {
      case 'fnj.pair': {
        const pair = findPair(e.variant);
        if (!pair) return;
        this.f.blade.equip(pair);
        this.trail.setColor(pair.spark);
        return;
      }
      case 'fnj.windup':
        if (e.duration) (e.variant === 'slash' ? this.f : this.j).prepare(e.duration);
        return;
      case 'fnj.lead':
        this.setRemoteForm(e.variant ?? null);
        this.walkDuration = e.duration ?? 0;
        this.walk = this.walkDuration > 0 ? 0 : 1;
        if (!this.walkDuration) this.initialized = false;
        this.stop();
        return;
      case 'fnj.cancel':
        this.stop();
        return;
      case 'fnj.punch':
      case 'fnj.slash':
        if (!e.duration || !e.charge || e.charge >= 1 || e.x == null || e.y == null || e.z == null) return;
        (e.ability === 'fnj.punch' ? this.j : this.f).start(e.duration, e.charge, e.x, e.y, e.z);
    }
  }

  private stop(): void {
    this.f.stop();
    this.j.stop();
  }

  setRemoteForm(form: string | null): void { this.jLeads = form === 'j'; }

  update(snap: MotorSnapshot, dt: number, selectionBlend = 0): void {
    const lead = this.jLeads ? this.j : this.f;
    const partner = this.jLeads ? this.f : this.j;
    const a = lead.rig.root.position, b = partner.rig.root.position;
    const yaw = snap.facingYaw;
    // Ease in and out of a slot that cover or a slope has moved.
    const target = snap.attachPoint ?? follow(snap.position, yaw, _destination);
    const feet = this.partnerFeet;
    const easing = this.initialized && (snap.attachPoint || this.rejoining) && feet.distanceTo(target) < 12;
    feet.lerp(target, easing ? 1 - Math.exp(-32 * dt) : 1);
    this.rejoining = !!easing && feet.distanceToSquared(target) > 1e-4;
    this.initialized = true;
    a.copy(snap.position);
    b.copy(feet);
    let leadYaw = yaw, partnerYaw = yaw, step = 0;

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
      // Move the roots equally around the camera pivot.
      _side.set(Math.cos(yaw), 0, -Math.sin(yaw));
      a.lerp(_destination.copy(snap.position).addScaledVector(_side, -SELECT_SPACING), selectionBlend);
      b.lerp(_destination.copy(snap.position).addScaledVector(_side, SELECT_SPACING), selectionBlend);
      leadYaw += selectionBlend * angleDelta(leadYaw, yaw);
      partnerYaw += selectionBlend * angleDelta(partnerYaw, yaw);
    }
    lead.update(snap, dt, this.anim, leadYaw, step);
    partner.update(snap, dt, this.anim, partnerYaw, step);
    this.trail.update(dt, this.f.sweeping, this.f.blade, BLADE_LENGTH);
  }

  getSocket(name: Socket, out: Vector3): Vector3 {
    return (this.jLeads ? this.j : this.f).rig.socket(name, out);
  }

  dispose(): void {
    this.unsubscribe();
    this.trail.dispose();
    this.f.dispose();
    this.j.dispose();
    this.root.removeFromParent();
  }
}
