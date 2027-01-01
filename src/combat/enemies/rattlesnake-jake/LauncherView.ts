// The steam engine on the enraged tail gun: cogs turning, pistons pumping, and steam blown off its
// chimneys. Render only.
import * as T from 'three';
import { cogGeometry, launcherGeometry, rodGeometry, STACKS } from './launcherMesh';
import { halo } from './ShotsView';

/** Puffs in the air at once, how long each lasts (s), and how fast it rises (m/s). */
const PUFFS = 14, LAST = 1.5, RISE = 7;
const STEAM = 0xe6ddd0;
/** How far the pistons travel (m). */
const STROKE = 0.9;

interface Puff {
  readonly mesh: ReturnType<typeof halo>;
  age: number;
}

export class LauncherView {
  /** Goes on the gun. */
  readonly root = new T.Group();
  /** Stays in the world. */
  readonly steam = new T.Group();
  private readonly cogs: readonly T.Mesh[];
  private readonly rods: readonly T.Mesh[];
  private readonly puffs: Puff[] = [];
  private turn = 0;
  private due = 0;
  private next = 0;

  constructor(metal: T.Material) {
    this.cogs = [0, 1].map((i) => new T.Mesh(cogGeometry(i), metal));
    const rod = rodGeometry();
    this.rods = [0, 1].map((i) => {
      const mesh = new T.Mesh(rod, metal);
      mesh.rotation.z = (i * Math.PI) / 2;
      return mesh;
    });
    this.root.add(new T.Mesh(launcherGeometry(), metal), ...this.cogs, ...this.rods);
    for (let i = 0; i < PUFFS; i++) {
      const mesh = halo(STEAM, 1, 0);
      mesh.visible = false;
      this.steam.add(mesh);
      this.puffs.push({ mesh, age: LAST });
    }
  }

  /** `grown`: how far out it has burst. `work`: how hard it runs, 0–1 and over. */
  update(grown: number, work: number, dt: number): void {
    const shown = grown > 0;
    this.root.visible = shown;
    if (shown) {
      this.root.scale.set(Math.max(0.05, grown), Math.max(0.05, grown), 1);
      this.turn += dt * (1.1 + 5 * work);
      this.cogs[0]!.rotation.z = this.turn;
      this.cogs[1]!.rotation.z = -this.turn * 1.57;
      this.rods.forEach((rod, i) => { rod.position.z = STROKE * Math.sin(this.turn * 4 + i * Math.PI); });
      this.due -= dt * (1 + 2 * work);
      if (this.due <= 0) {
        this.due += 0.17;
        this.blow();
      }
    }
    for (const puff of this.puffs) {
      puff.age += dt;
      const { mesh } = puff, t = puff.age / LAST;
      mesh.visible = t < 1;
      if (!mesh.visible) continue;
      mesh.position.y += RISE * (1 - 0.6 * t) * dt;
      mesh.material.uniforms.size!.value = 1.4 + 4.6 * Math.sqrt(t);
      mesh.material.uniforms.strength!.value = 0.6 * (1 - t) * Math.min(1, t * 9);
    }
  }

  private blow(): void {
    const puff = this.puffs[this.next % PUFFS]!, [x, y, z] = STACKS[(this.next * 3) % STACKS.length]!;
    this.next++;
    puff.age = 0;
    this.root.localToWorld(puff.mesh.position.set(x, y, z));
  }
}
