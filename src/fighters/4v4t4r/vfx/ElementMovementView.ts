import { nightSource } from '../../../render/NightLights';
import {
  Vector3, Group,
  Mesh, MeshStandardMaterial,
} from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import { energyJet, JET_CAPACITY } from '../../../vfx/energyJet';
import { blockRock } from '../../../vfx/faceted';
import { wave } from '../../../vfx/water';
import { windBall, windCoil } from '../../../vfx/wind';
import { flightPitch, SCOOTER_RADIUS } from '../air/poses';
import { Glider } from './Glider';
import type { Element } from '../movementProfiles';

const socket = new Vector3();
const back = new Vector3();
// The sprint seat was authored around a 0.475 ball; a bigger one lifts her by the difference.
const seat = new Vector3();
const down = new Vector3(0, -1, 0);
const tilt = new Vector3(0.19, 1, 0.12).normalize();
const trail = new Vector3(0, 0, 1);
const Y = new Vector3(0, 1, 0);

/** How far the scooter raises her above her usual seat (model m). */
export function scooterLift(): number {
  return (SCOOTER_RADIUS - 0.475) * 2;
}

export class ElementMovementView {
  readonly root = new Group();
  private readonly board = new Mesh(blockRock().scale(0.65, 0.65, 0.65), new MeshStandardMaterial({
    color: 0x73624b, roughness: 0.95,
  }));
  private readonly water = new EnergyParticles(1700);
  private readonly wind = new EnergyParticles(2000);
  private readonly jets = new EnergyParticles(4 * JET_CAPACITY);
  private readonly wing = new Glider();
  /** False while the scooter ball is away. */
  scooter = true;
  private jumpElement: Element = 'air';
  private jumpTime = 0;
  private waveTime = 0;
  private time = 0;

  constructor() {
    nightSource(this.jets.mesh, 0xff7721, 14, 7).from.y = 0.45;
    this.root.add(this.board, this.water.mesh, this.wind.mesh, this.wing.mesh, this.jets.mesh);
    for (const mesh of [this.board, this.wing.mesh]) mesh.userData.skipSoulMask = true;
  }

  jump(element: Element): void {
    this.jumpElement = element;
    this.jumpTime = 0.45;
  }

  slide(element: Element): void {
    if (element === 'water') this.waveTime = 0.38;
  }

  update(
    snap: MotorSnapshot, element: Element, dt: number, rig: ProceduralRig, mount = 1, lift = scooterLift(),
  ): void {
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
    }
    this.water.flush();
    this.drawWind(snap, element, rig, mount, lift);
    this.jets.clear(this.time);
    const lifting = jump && this.jumpElement === 'fire';
    if ((element === 'fire' && sprinting) || lifting) {
      const strength = lifting ? this.jumpTime / 0.45 : 1;
      back.copy(snap.velocity).applyAxisAngle(Y, -rig.root.rotation.y).negate();
      back.y = lifting ? -18 : 2;
      back.normalize();
      for (let i = 0; i < 4; i++) {
        if (i < 2) rig.socket(i === 0 ? 'handL' : 'handR', socket);
        else rig.jointPosition(i === 2 ? 'footL' : 'footR', socket);
        rig.root.worldToLocal(socket);
        const reach = (lifting ? 1.65 : 0.76) * strength * (i < 2 ? 0.7 : 1);
        energyJet(this.jets, socket, back, reach, 0.18 * strength, this.time + i * 0.37, false);
      }
    }
    if (snap.pose === '4v4t4r.hover') this.hoverFlames(snap, rig);
    if (snap.pose === '4v4t4r.fireDive' && snap.stateProgress < 1) {
      // A pillar skyward from the raised fist, streaming up behind the drop.
      rig.root.worldToLocal(rig.socket('handR', socket));
      // Trails back the way she came, longer and fatter the faster she falls.
      const speed = snap.velocity.length();
      if (speed > 1) back.copy(snap.velocity).applyAxisAngle(Y, -rig.root.rotation.y).negate().normalize();
      else back.set(0, 1, 0);
      energyJet(this.jets, socket, back, 3.6 + speed * 0.09, 0.4 + speed * 0.005, this.time, false);
      rig.root.worldToLocal(rig.socket('chest', socket));
      if (snap.stateProgress > 0) energyJet(this.jets, socket, back, 2.6 + speed * 0.07, 0.55 + speed * 0.008, this.time + 0.4, false);
    }
    this.jets.flush();
  }

  /** Flames under each sole, and small ones trailing the fists on the move. */
  private hoverFlames(snap: MotorSnapshot, rig: ProceduralRig): void {
    for (let i = 0; i < 2; i++) {
      rig.root.worldToLocal(rig.jointPosition(i === 0 ? 'footL' : 'footR', socket));
      energyJet(this.jets, socket, back.set(0, -1, 0), 0.8, 0.16, this.time + i * 0.37, false);
    }
    if (Math.hypot(snap.velocity.x, snap.velocity.z) < 2) return;
    back.copy(snap.velocity).applyAxisAngle(Y, -rig.root.rotation.y).negate().normalize();
    for (let i = 0; i < 2; i++) {
      rig.root.worldToLocal(rig.socket(i === 0 ? 'handL' : 'handR', socket));
      energyJet(this.jets, socket, back, 0.45, 0.09, this.time + i * 0.61, false);
    }
  }

  private drawWind(
    snap: MotorSnapshot, element: Element, rig: ProceduralRig, mount: number, lift: number,
  ): void {
    this.wind.clear();
    const phase = this.time * 11;
    if (element === 'air' && snap.pose === 'sprint' && this.scooter) {
      const radius = SCOOTER_RADIUS * Math.max(0.2, mount); // swells under her as she climbs on
      const streak = 1.65 + Math.max(0, Math.hypot(snap.velocity.x, snap.velocity.z) - 20) * 0.2;
      // The root is already lifted, so the ball's centre is measured down from there.
      seat.set(0, radius - lift, 0);
      windBall(this.wind, seat, tilt, radius, phase);
      windCoil(this.wind, seat, trail, phase, streak * 2, radius * 0.7, radius * 0.3, 1.6, 0.1, 0.6);
    }
    if (snap.pose === '4v4t4r.jet') {
      this.soleJets(rig, phase);
      this.tornado(rig, phase);
    }
    if (this.wing.mesh.visible) {
      const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
      back.set(0, 0, 1).applyQuaternion(this.wing.mesh.quaternion);
      for (let sign = -1; sign <= 1; sign += 2) {
        this.wing.wingtip(sign, socket);
        windCoil(this.wind, socket, back, phase * sign, 1 + speed * 0.08, 0.045, 0.18, 1.45, 0.047, 0.7);
      }
    }
    if (this.jumpElement === 'air' && this.jumpTime > 0) {
      const t = 1 - this.jumpTime / 0.45;
      socket.set(0, -t * 1.4, 0);
      windCoil(this.wind, socket, Y, -phase, 1.5, 0.18 + t * 0.6, 0.62, 2.6, 0.14, 1 - t);
    }
    this.wind.flush();
  }

  /** One blast, straight down from the straight leg's sole. The bent leg has none. */
  private soleJets(rig: ProceduralRig, phase: number): void {
    rig.root.worldToLocal(rig.jointPosition('footL', socket));
    windCoil(this.wind, socket, down, -phase * 1.6, 1.4, 0.05, 0.28, 2.6, 0.09, 0.95);
  }

  /** A small twister from her waist down to a point. */
  private tornado(rig: ProceduralRig, phase: number): void {
    rig.root.worldToLocal(rig.jointPosition('hips', socket));
    for (let i = 0; i < 3; i++) {
      windCoil(this.wind, socket, down, -phase * 1.3 + (i * Math.PI * 2) / 3, 1.5, 0.75, 0.08, 2.2, 0.085, 0.75);
    }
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
