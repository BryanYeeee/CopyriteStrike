// The Holy Slam's impact (docs/characters/j-christ.md §9.6): a wide gold shockwave ring racing out
// along the ground, a second behind it, a pillar of light, dust and sparks; and a light trail
// streaming up behind him as he dives. Render only; pooled; a deterministic hash for the jitter.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import { jitter } from './SlamLineFx';

const GOLD = 0xffd36b;
const WHITE = 0xfff4d6;
const DUST = 0xc9a86a;
const RING_LIFE = 0.55;
const PILLAR_LIFE = 0.6;
const DUST_COUNT = 72;
const SPARK_COUNT = 150;
const BASE_DUST = 24;
const BASE_SPARKS = 30;
const LIFE = 0.9;

function glow(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

export class SlamImpactFx {
  readonly root = new THREE.Group();
  private readonly ringGeometry = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
  private readonly pillarGeometry = new THREE.CylinderGeometry(0.5, 1, 1, 16, 1, true).translate(0, 0.5, 0);
  private readonly puffGeometry = new THREE.SphereGeometry(0.4, 8, 6);
  private readonly sparkGeometry = new THREE.BoxGeometry(0.07, 0.07, 0.3);
  private readonly trailGeometry = new THREE.ConeGeometry(0.35, 1, 10, 1, true).translate(0, -0.5, 0);
  private readonly rings = [GOLD, WHITE, GOLD, WHITE].map((c) => new THREE.Mesh(this.ringGeometry, glow(c)));
  private readonly pillar = new THREE.Mesh(this.pillarGeometry, glow(WHITE));
  private readonly trail = new THREE.Mesh(this.trailGeometry, glow(GOLD));
  private readonly puffs: THREE.Mesh[] = [];
  private readonly sparks: THREE.Mesh[] = [];
  private age = Infinity;
  private radius = 5;
  private strength = 0;
  private readonly at = new THREE.Vector3();
  private trailW = 0;
  private showPillar = true;
  /** 1 for a plain slam; the LMB strike grows it with the height he fell from. */
  private drama = 1;

  constructor() {
    nightSource(this.rings[0], GOLD, 180, 22, this.rings[0].material).from.y = 0.15;
    nightSource(this.trail, GOLD, 65, 14, this.trail.material).to = new THREE.Vector3(0, -1, 0);
    this.root.add(...this.rings, this.pillar, this.trail);
    for (let i = 0; i < DUST_COUNT; i++) {
      const puff = new THREE.Mesh(this.puffGeometry, glow(DUST));
      this.puffs.push(puff);
      this.root.add(puff);
    }
    for (let i = 0; i < SPARK_COUNT; i++) {
      const spark = new THREE.Mesh(this.sparkGeometry, glow(GOLD));
      this.sparks.push(spark);
      this.root.add(spark);
    }
    this.root.visible = false;
  }

  /** `strength` 1 is a plain slam; a charged or orbed one is bigger and brighter. */
  play(x: number, y: number, z: number, radius: number, strength: number, pillar = true): void {
    this.showPillar = pillar;
    this.drama = pillar ? 1 : 1 + 3.5 * strength;
    this.at.set(x, y, z);
    this.radius = radius;
    this.strength = strength;
    this.age = 0;
  }

  /** While he dives: a trail of light up behind him. */
  update(scene: THREE.Object3D | null, dt: number, diving: boolean, feet: THREE.Vector3): void {
    this.trailW += ((diving ? 1 : 0) - this.trailW) * (1 - Math.exp(-20 * dt));
    this.age += dt;
    const d = this.drama;
    const life = LIFE * (1 + 0.45 * (d - 1));
    const playing = this.age < life;
    this.root.visible = playing || this.trailW > 0.01;
    if (!this.root.visible) return;
    if (scene && this.root.parent !== scene) scene.add(this.root);
    this.trail.visible = this.trailW > 0.01;
    if (this.trail.visible) {
      this.trail.position.set(feet.x, feet.y + 1.8 + 6 * this.trailW, feet.z);
      this.trail.scale.set(1, 10 * this.trailW, 1);
      this.trail.rotation.set(Math.PI, 0, 0);
      (this.trail.material as THREE.MeshBasicMaterial).opacity = 0.5 * this.trailW;
    }
    for (const m of [...this.rings, this.pillar, ...this.puffs, ...this.sparks]) m.visible = playing;
    if (!playing) return;
    const bright = Math.min(1, 0.6 + 0.4 * this.strength);
    this.rings.forEach((ring, i) => {
      const k = Math.min(1, Math.max(0, this.age - 0.08 * i) / (RING_LIFE * (1 + 0.3 * (d - 1))));
      ring.visible = k < 1 && (i < 2 || d > 1.4 * i);
      ring.position.copy(this.at).setY(this.at.y + 0.07);
      ring.scale.setScalar(Math.max(0.01, this.radius * (1 + 0.5 * (d - 1)) * (1 - (1 - k) ** 3) * (i ? 1 - 0.15 * i : 1)));
      (ring.material as THREE.MeshBasicMaterial).opacity = bright * (1 - k);
    });
    const pk = Math.min(1, this.age / PILLAR_LIFE);
    this.pillar.visible = pk < 1 && this.showPillar;
    this.pillar.position.copy(this.at);
    this.pillar.scale.set(1.3 + this.strength * 0.8, (7 + 5 * this.strength) * Math.min(1, pk * 6), 1.3 + this.strength * 0.8);
    (this.pillar.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - pk);
    this.puffs.forEach((puff, i) => {
      puff.visible = i < BASE_DUST * d;
      const k = Math.min(1, this.age / life);
      const angle = (i / DUST_COUNT) * Math.PI * 2 + jitter(i, 1) * 0.2;
      const reach = this.radius * (1 + 0.5 * (d - 1)) * (0.35 + 0.65 * Math.abs(jitter(i, 2))) * (1 - (1 - k) ** 2);
      puff.position.set(this.at.x + Math.cos(angle) * reach, this.at.y + 0.25 + 0.8 * k * d, this.at.z + Math.sin(angle) * reach);
      puff.scale.setScalar((0.8 + 2 * k) * (1 + 0.5 * (d - 1)));
      (puff.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - k);
    });
    this.sparks.forEach((spark, i) => {
      spark.visible = i < BASE_SPARKS * d;
      const t = this.age;
      const angle = (i / SPARK_COUNT) * Math.PI * 2 + jitter(i, 3);
      const out = (3 + 6 * Math.abs(jitter(i, 4))) * (1 + 0.5 * (d - 1));
      const up = (5 + 7 * Math.abs(jitter(i, 5))) * (1 + 0.7 * (d - 1));
      spark.position.set(this.at.x + Math.cos(angle) * out * t, this.at.y + 0.2 + up * t - 12 * t * t, this.at.z + Math.sin(angle) * out * t);
      spark.rotation.y = -angle;
      spark.scale.setScalar(1 + 0.6 * (d - 1));
      (spark.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t / life);
      spark.visible = i < BASE_SPARKS * d && spark.position.y >= this.at.y;
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of [this.ringGeometry, this.pillarGeometry, this.puffGeometry, this.sparkGeometry, this.trailGeometry]) g.dispose();
    for (const m of [...this.rings, this.pillar, this.trail, ...this.puffs, ...this.sparks]) (m.material as THREE.Material).dispose();
  }
}
