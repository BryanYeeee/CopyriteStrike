// The sprint-jump orbs (docs/characters/j-christ.md §9.3): eight gold lights on three tilted
// orbits round him, with a faint hum of light. They pop into a small sparkle when he lands.
// Added to the rig root, so they follow him. Render only.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const COUNT = 8;
const ORBITS = 3;
const GOLD = 0xffd36b;
const RADIUS = 0.95;
const POP_TIME = 0.35;
const TAU = Math.PI * 2;

export class SwordOrbs {
  readonly root = new THREE.Group();
  private readonly orbs: THREE.Mesh[] = [];
  private readonly rings: THREE.Group[] = [];
  private readonly hum = new THREE.Mesh(
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshBasicMaterial({
      color: GOLD, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  private readonly geometry = new THREE.SphereGeometry(0.11, 10, 8);
  private readonly material = new THREE.MeshBasicMaterial({
    color: GOLD, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  private level = 0;
  private pop = 0;
  private on = false;
  get wanted(): boolean {
    return this.on;
  }

  constructor() {
    // Three orbits tilted differently round the body, the orbs spread evenly over them.
    for (let i = 0; i < ORBITS; i++) {
      const ring = new THREE.Group();
      ring.rotation.set((i * TAU) / 6 + 0.4, (i * TAU) / ORBITS, 0.5 * i);
      this.rings.push(ring);
      this.root.add(ring);
    }
    for (let i = 0; i < COUNT; i++) {
      const orb = new THREE.Mesh(this.geometry, this.material);
      this.orbs.push(orb);
      this.rings[i % ORBITS]!.add(orb);
    }
    nightSource(this.hum, GOLD, 15, 7, this.material);
    this.hum.position.y = 0;
    this.hum.scale.set(0.9, 1.3, 0.9);
    this.root.position.y = 1.0;
    this.root.add(this.hum);
    this.root.visible = false;
  }

  /** The orbs went up (true) or were taken (false: they just vanish with the hit's own effect). */
  set(on: boolean): void {
    this.on = on;
    if (on) this.pop = 0;
    else if (this.level < 0.01) this.root.visible = false;
  }

  /** He landed with them still up: a small harmless sparkle. */
  popNow(): void {
    this.on = false;
    this.pop = POP_TIME;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  update(frameDt: number, time: number): void {
    const target = this.on ? 1 : 0;
    this.level += (target - this.level) * (1 - Math.exp(-12 * frameDt));
    this.pop = Math.max(0, this.pop - frameDt);
    const popping = this.pop > 0;
    this.root.visible = this.level > 0.01 || popping;
    if (!this.root.visible) return;
    const burst = popping ? 1 - this.pop / POP_TIME : 0;
    this.material.opacity = popping ? 1 - burst : this.level;
    const spread = RADIUS * (popping ? 1 + 1.6 * burst : 0.4 + 0.6 * this.level);
    for (let i = 0; i < this.orbs.length; i++) {
      const ring = Math.floor(i / ORBITS);
      const angle = time * (2.4 + 0.5 * (i % ORBITS)) + (i * TAU) / COUNT * 1.7 + ring;
      this.orbs[i]!.position.set(Math.cos(angle) * spread, 0, Math.sin(angle) * spread);
      this.orbs[i]!.scale.setScalar(popping ? 1 - 0.7 * burst : 1 + 0.15 * Math.sin(time * 9 + i));
    }
    this.hum.material.opacity = 0.14 * this.level * (0.8 + 0.2 * Math.sin(time * 5));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.hum.geometry.dispose();
    this.hum.material.dispose();
  }
}
