import {
  Vector3, Group,
  Mesh, MeshStandardMaterial,
} from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import { energyJet, JET_CAPACITY } from '../../../vfx/energyJet';
import { blockRock } from '../../../vfx/faceted';
import { wave, tendrils } from '../../../vfx/water';
import { windBall, windCoil } from '../../../vfx/wind';
import { flightPitch } from '../airPoses';
import { Glider } from './Glider';
import type { Element } from '../movementProfiles';

const socket = new Vector3();
const back = new Vector3();
const seat = new Vector3(0, 0.475, 0);
const tilt = new Vector3(0.19, 1, 0.12).normalize();
const trail = new Vector3(0, 0, 1);
const Y = new Vector3(0, 1, 0);

export class ElementMovementView {
  electric = false;
  private jumpElectric = false;
  readonly root = new Group();
  private readonly board = new Mesh(blockRock().scale(0.65, 0.65, 0.65), new MeshStandardMaterial({
    color: 0x73624b, roughness: 0.95,
  }));
  private readonly water = new EnergyParticles(1700);
  casting: 'water' | 'blood' | null = null;
  castPhase = 0;
  private castTime = 0;
  private readonly wind = new EnergyParticles(1600);
  private readonly jets = new EnergyParticles(4 * JET_CAPACITY);
  private readonly wing = new Glider();
  private dodgeTime = 0;
  private gustTime = 0;
  private jumpElement: Element = 'air';
  private jumpTime = 0;
  private waveTime = 0;
  private time = 0;

  constructor() {
    this.root.add(this.board, this.water.mesh, this.wind.mesh, this.wing.mesh, this.jets.mesh);
    for (const mesh of [this.board, this.wing.mesh]) mesh.userData.skipSoulMask = true;
  }

  cast(kind: 'water' | 'blood'): void {
    if (this.casting !== kind) this.castPhase = -1.85;
    this.casting = kind;
    this.castTime = 0.52;
  }

  clearCast(): void {
    this.casting = null;
    this.castTime = 0;
  }

  dodge(): void { this.dodgeTime = 0.32; }
  gust(): void { this.gustTime = 0.65; }

  jump(element: Element): void {
    this.jumpElement = element;
    this.jumpElectric = this.electric;
    this.jumpTime = 0.45;
  }

  slide(element: Element): void {
    if (element === 'water') this.waveTime = 0.38;
  }

  update(snap: MotorSnapshot, element: Element, dt: number, rig: ProceduralRig): void {
    this.time += dt;
    this.jumpTime = Math.max(0, this.jumpTime - dt);
    this.waveTime = Math.max(0, this.waveTime - dt);
    const sprinting = snap.pose === 'sprint';
    const jump = this.jumpTime > 0;
    this.wing.update(rig, snap.pose === '4v4t4r.glide', flightPitch(snap.velocity));
    this.board.visible = (element === 'earth' && sprinting) || (jump && this.jumpElement === 'earth');
    this.board.scale.set(0.88, 0.3 * (jump ? this.jumpTime / 0.45 : 1), 1.36);
    this.board.position.y = 0.02;
    this.board.rotation.y = this.time * 0.4;
    this.water.clear();
    if (element === 'water') {
      const phase = this.time * 7;
      if (sprinting || snap.pose === 'slide' || this.waveTime > 0) {
        const width = snap.pose === 'slide' ? 0.4 : 0.26;
        wave(this.water, socket.set(0, 0.09, 0.25), phase, 0.63, 0.13, width, 1.1, 0.9);
        wave(this.water, socket.set(0, 0.04, 0.8), phase + 2, 0.46, 0.08, 0.17, 0.8, 0.7);
      }
      if (jump && this.jumpElement === 'water') {
        const t = 1 - this.jumpTime / 0.45;
        wave(this.water, socket.set(0, -2 * t, 0), phase, 0.65, 1.25 + t, 0.41, 2.2, 1 - t * t);
      }
      const fade = Math.min(1, this.castTime * 5);
      if (this.casting === 'water') {
        wave(this.water, socket.set(0, 0.58, 0), this.castPhase, 1.16, 0.96, 0.28, 1.05, fade, 0.56);
      } else if (this.casting === 'blood') {
        for (const hand of ['handL', 'handR'] as const) {
          rig.root.worldToLocal(rig.socket(hand, socket));
          tendrils(this.water, socket, hand === 'handL' ? phase : -phase, 0.19, 0.82, fade);
        }
      }
      this.castPhase += dt * 10;
      this.castTime -= dt;
      if (this.castTime <= 0) this.clearCast();
    }
    this.water.flush();
    this.drawWind(snap, element, dt, rig);
    this.jets.clear(this.time);
    const lifting = jump && this.jumpElement === 'fire';
    if ((element === 'fire' && sprinting) || lifting) {
      const strength = lifting ? this.jumpTime / 0.45 : 1;
      const electric = lifting ? this.jumpElectric : this.electric;
      back.copy(snap.velocity).applyAxisAngle(Y, -rig.root.rotation.y).negate();
      back.y = lifting ? -18 : 2;
      back.normalize();
      for (let i = 0; i < 4; i++) {
        if (i < 2) rig.socket(i === 0 ? 'handL' : 'handR', socket);
        else rig.jointPosition(i === 2 ? 'footL' : 'footR', socket);
        rig.root.worldToLocal(socket);
        const reach = (lifting ? 1.65 : 0.76) * strength * (i < 2 ? 0.7 : 1);
        energyJet(this.jets, socket, back, reach, 0.18 * strength, this.time + i * 0.37, electric);
      }
    }
    this.jets.flush();
  }

  private drawWind(snap: MotorSnapshot, element: Element, dt: number, rig: ProceduralRig): void {
    this.wind.clear();
    const phase = this.time * 11;
    if (element === 'air' && snap.pose === 'sprint') {
      windBall(this.wind, seat, tilt, 0.475, phase);
      windCoil(this.wind, seat, trail, phase, 1.65, 0.35, 0.16, 1.6, 0.07, 0.6);
    }
    if (this.wing.mesh.visible) {
      const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
      back.set(0, 0, 1).applyQuaternion(this.wing.mesh.quaternion);
      for (let sign = -1; sign <= 1; sign += 2) {
        this.wing.wingtip(sign, socket);
        windCoil(this.wind, socket, back, phase * sign, 1 + speed * 0.08, 0.045, 0.18, 1.45, 0.047, 0.7);
      }
    }
    this.gustTime = Math.max(0, this.gustTime - dt);
    this.dodgeTime = Math.max(0, this.dodgeTime - dt);
    if (this.jumpElement === 'air' && this.jumpTime > 0) {
      const t = 1 - this.jumpTime / 0.45;
      socket.set(0, -t * 1.4, 0);
      windCoil(this.wind, socket, Y, -phase, 1.5, 0.18 + t * 0.6, 0.62, 2.6, 0.14, 1 - t);
    }
    if (this.gustTime > 0) {
      socket.set(0, 0, 0);
      windCoil(this.wind, socket, Y, -phase, 1.97, 0.38, 1.04, 2.8, 0.14, this.gustTime / 0.65);
    }
    if (this.dodgeTime > 0) {
      back.copy(snap.velocity).negate().normalize().applyAxisAngle(Y, -rig.root.rotation.y);
      socket.set(0, 0.89, 0);
      const t = 1 - this.dodgeTime / 0.32;
      windCoil(this.wind, socket, back, phase, 0.4 + 3.8 * t, 0.39, 0.98, 2.6, 0.13, 1 - t);
    }
    this.wind.flush();
  }

  dispose(): void {
    this.board.geometry.dispose();
    this.board.material.dispose();
    this.water.dispose();
    this.wind.dispose();
    this.wing.dispose();
    this.jets.dispose();
  }
}
