// Where a water ball bursts: a crown of droplets and two rings racing out. Render only.
import { publishInstances } from '../vfx/instances';
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { noise } from '../../../vfx/EnergyParticles';

const SPLASHES = 6;
const DROPS = 48;
const RING = 36;
const PER = DROPS + RING;
const TIME = 0.7;

const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const matrix = new Matrix4();
const Y = new Vector3(0, 1, 0);

export class SplashView {
  readonly root = new Group();
  private readonly drops = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({
    color: 0x5fd8ff, emissive: 0x1f6fd1, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, flatShading: true,
  }), SPLASHES * PER);
  private readonly splashes = Array.from({ length: SPLASHES }, () => ({
    at: new Vector3(), radius: 0, age: TIME,
  }));
  private next = 0;

  constructor() {
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    this.drops.userData.skipSoulMask = true;
    this.root.add(this.drops);
  }

  burst(at: Vector3, radius: number): void {
    const splash = this.splashes[this.next]!;
    this.next = (this.next + 1) % SPLASHES;
    splash.at.copy(at);
    splash.radius = radius;
    splash.age = 0;
  }

  update(dt: number): void {
    this.drops.count = 0;
    for (const splash of this.splashes) {
      if (splash.age >= TIME) continue;
      splash.age += dt;
      const t = Math.min(1, splash.age / TIME);
      const spread = 1 - (1 - t) ** 3;
      for (let i = 0; i < DROPS; i++) {
        const angle = i * 2.4;
        const reach = splash.radius * spread * (0.25 + 0.75 * noise(i));
        const height = splash.radius * (0.5 + noise(i + 31)) * 4 * t * (1 - t);
        place.set(Math.cos(angle) * reach, height, Math.sin(angle) * reach).add(splash.at);
        const size = (0.22 + 0.3 * noise(i + 7)) * (1 - t);
        this.drops.setMatrixAt(this.drops.count++, matrix.compose(place, turn.identity(), scale.set(size, size * 2, size)));
      }
      for (let i = 0; i < RING; i++) {
        const angle = (i / RING) * Math.PI * 2;
        const reach = splash.radius * spread;
        place.set(Math.cos(angle) * reach, 0.15, Math.sin(angle) * reach).add(splash.at);
        turn.setFromAxisAngle(Y, -angle);
        const high = 0.9 * (1 - t);
        this.drops.setMatrixAt(this.drops.count++,
          matrix.compose(place, turn, scale.set(0.2, high, reach * 0.19)));
      }
    }
    publishInstances(this.drops);
  }

  reset(): void {
    for (const splash of this.splashes) splash.age = TIME;
    this.drops.count = 0;
  }

  dispose(): void {
    this.drops.dispose();
    this.drops.geometry.dispose();
    (this.drops.material as MeshStandardMaterial).dispose();
  }
}
