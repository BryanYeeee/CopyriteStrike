// Meteor Dive (docs/characters/m-man.md §10.1): a burning nose and streaks on the way down, then a
// flash, a pillar, ground waves, flung rubble, sparks, rolling dust and a scorched crater. Pooled,
// and placed in world space although held in the figure. Render only.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const DUST = 28;
const ROCKS = 36;
const SPARKS = 48;
const STREAKS = 18;
const TRAIL = 16;
const CRACKS = 18;
const GRAVITY = 26;
const WAVE = 0.5;
const CRATER = 2.6;
const TRAIL_LIFE = 0.4;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

/** 0..1 from an index: the same scatter every time, without a random source. */
const noise = (i: number, salt: number): number => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A soft round blob, for flame and dust. */
function softTexture(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.max(0, 1 - d) ** 1.4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Fades a shape out along y: under additive blending black is clear. `from` is the bright end. */
function fade(geometry: THREE.BufferGeometry, from: number, to: number): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const k = THREE.MathUtils.clamp((at.getY(i) - from) / (to - from), 0, 1);
    colors.fill((1 - k) ** 1.6, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** One draw for many of the same shape, each placed by a stand-in that is never in the scene. */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  readonly parts: THREE.Object3D[];

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.parts = Array.from({ length: count }, () => {
      const part = new THREE.Object3D();
      part.visible = false;
      return part;
    });
  }

  /** Call once the stand-ins have moved. */
  write(): void {
    let any = false;
    this.parts.forEach((part, i) => {
      any ||= part.visible;
      if (part.visible) part.updateMatrix();
      else part.matrix.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, part.matrix);
    });
    this.mesh.visible = any;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Bit<T extends THREE.Object3D = THREE.Object3D> {
  readonly object: T;
  readonly velocity: THREE.Vector3;
  age: number;
  life: number;
  size: number;
}

export class MeteorFx {
  private readonly texture = softTexture();
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly rock = new THREE.DodecahedronGeometry(1, 0);
  private readonly disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private readonly band = new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);
  private readonly tube = fade(new THREE.CylinderGeometry(0.6, 1.35, 1, 24, 8, true).translate(0, 0.5, 0), 0, 1);
  private readonly cone = fade(new THREE.ConeGeometry(1, 1, 20, 8, true), 0.5, -0.5);
  private readonly materials: THREE.Material[] = [];
  private readonly group = new THREE.Group();

  private readonly flash: THREE.Sprite;
  private readonly pillar: THREE.Mesh;
  private readonly waves: THREE.Mesh[];
  private readonly scorch: THREE.Mesh;
  private readonly cracks: Batch;
  private readonly batches: Batch[];
  private readonly nose: THREE.Group;
  private readonly dust: Bit<THREE.Sprite>[];
  private readonly rocks: Bit[];
  private readonly sparks: Bit[];
  private readonly trail: Bit<THREE.Sprite>[];
  private readonly streaks: Batch;

  private readonly centre = new THREE.Vector3();
  private radius = 0;
  private age = Infinity;
  private clock = 0;
  private trailIn = 0;
  private nextTrail = 0;
  /** How long after an impact something is still showing. */
  private lasting = TRAIL_LIFE;

  constructor() {
    this.group.matrixAutoUpdate = false;
    const flat = (color: number, additive = true) => {
      const material = new THREE.MeshBasicMaterial({
        color, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      this.materials.push(material);
      return material;
    };
    const sprite = (color: number, additive: boolean) => {
      const material = new THREE.SpriteMaterial({
        map: this.texture, color, transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      this.materials.push(material);
      const s = new THREE.Sprite(material);
      s.visible = false;
      return s;
    };
    const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const m = new THREE.Mesh(geometry, material);
      m.visible = false;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    const bit = <T extends THREE.Object3D>(object: T): Bit<T> => {
      object.visible = false;
      this.group.add(object);
      return { object, velocity: new THREE.Vector3(), age: 0, life: 0, size: 1 };
    };

    this.flash = sprite(0xfff1c4, true);
    this.group.add(this.flash);
    const beam = flat(0xffa445);
    beam.vertexColors = true;
    this.pillar = mesh(this.tube, beam);
    this.waves = [flat(0xffffff), flat(0xffa040), flat(0xd9c3a0, false)].map((m) => mesh(this.band, m));
    this.scorch = mesh(this.disc, flat(0x17100c, false));
    this.cracks = new Batch(this.box, flat(0x0d0906, false), CRACKS);
    const stone = new THREE.MeshStandardMaterial({ color: 0x6d625a, roughness: 1, flatShading: true });
    this.materials.push(stone);
    const rubble = new Batch(this.rock, stone, ROCKS);
    const embers = new Batch(this.box, flat(0xffc560), SPARKS);
    const still = (object: THREE.Object3D): Bit => ({ object, velocity: new THREE.Vector3(), age: 0, life: 0, size: 1 });
    this.rocks = rubble.parts.map(still);
    this.sparks = embers.parts.map(still);
    this.dust = Array.from({ length: DUST }, (_, i) => bit(sprite(i % 3 === 0 ? 0x6f5c48 : 0xa8927a, false)));
    this.trail = Array.from({ length: TRAIL }, (_, i) => bit(sprite(i % 2 === 0 ? 0xff7a1f : 0xffc14a, true)));
    const wind = flat(0xeaf6ff);
    wind.opacity = 0.55;
    this.streaks = new Batch(this.box, wind, STREAKS);
    this.batches = [rubble, embers, this.cracks, this.streaks];
    for (const batch of this.batches) this.group.add(batch.mesh);

    // The burning shock round his leading fists.
    this.nose = new THREE.Group();
    const shells: [number, number, number][] = [[0xfff3d0, 0.55, 1.5], [0xff8a2a, 0.9, 2.6], [0xff4a12, 1.2, 3.6]];
    shells.forEach(([color, width, height], i) => {
      const material = flat(color);
      material.vertexColors = true;
      material.opacity = 0.75 - i * 0.18;
      const shell = new THREE.Mesh(this.cone, material);
      shell.frustumCulled = false;
      // Point down, open end up past him.
      shell.rotation.x = Math.PI;
      shell.scale.set(width, height, width);
      shell.position.y = height / 2 - 0.6;
      this.nose.add(shell);
    });
    this.nose.visible = false;
    nightSource(this.nose, 0xff7b22, 88, 16).from.y = 1;
    nightSource(this.flash, 0xffbd61, 220, 24, this.flash.material);
    this.group.add(this.nose);
  }

  /** The hit: everything at the floor, out to `radius`. */
  impact(x: number, y: number, z: number, radius: number): void {
    this.centre.set(x, y, z);
    this.radius = radius;
    this.age = 0;
    const big = radius / 5;
    this.rocks.forEach((r, i) => {
      const angle = i * GOLDEN;
      const out = 0.25 + noise(i, 1) * 0.75;
      r.object.position.set(x + Math.cos(angle) * out, y + 0.2, z + Math.sin(angle) * out);
      const speed = (3 + noise(i, 2) * 9) * big;
      r.velocity.set(Math.cos(angle) * speed, 5 + noise(i, 3) * 11, Math.sin(angle) * speed);
      r.size = 0.07 + noise(i, 4) ** 3 * 0.38;
      r.age = 0;
      r.life = 1 + noise(i, 5) * 0.8;
    });
    this.sparks.forEach((s, i) => {
      const angle = i * GOLDEN + 1;
      s.object.position.set(x, y + 0.2, z);
      const speed = (12 + noise(i, 6) * 18) * big;
      s.velocity.set(Math.cos(angle) * speed, 3 + noise(i, 7) * 14, Math.sin(angle) * speed);
      s.size = 0.4 + noise(i, 8) * 0.8;
      s.age = 0;
      s.life = 0.25 + noise(i, 9) * 0.35;
    });
    this.dust.forEach((d, i) => {
      // Two rolls of it: a fast skirt along the floor and a slow cloud over the middle.
      const skirt = i < DUST * 0.65;
      const angle = i * GOLDEN;
      const start = skirt ? 0.8 : noise(i, 10) * 1.2;
      d.object.position.set(x + Math.cos(angle) * start, y + 0.6, z + Math.sin(angle) * start);
      const speed = skirt ? radius * (2.2 + noise(i, 11)) : 1 + noise(i, 11) * 2;
      d.velocity.set(Math.cos(angle) * speed, skirt ? noise(i, 12) * 1.5 : 3 + noise(i, 12) * 5, Math.sin(angle) * speed);
      d.size = (skirt ? 1.8 : 2.6) * (0.7 + noise(i, 13) * 0.7) * Math.sqrt(big);
      d.age = 0;
      d.life = 0.8 + noise(i, 14) * 0.9;
    });
    // Jagged: each crack is two lengths, the outer bent off the inner.
    this.cracks.parts.forEach((crack, i) => {
      const arm = Math.floor(i / 2);
      const outer = i % 2 === 1;
      const base = (arm / (CRACKS / 2)) * Math.PI * 2 + noise(arm, 15) * 0.6;
      const inner = radius * (0.22 + noise(arm, 16) * 0.2);
      const angle = outer ? base + (noise(arm, 25) - 0.5) * 1.3 : base;
      const length = outer ? inner * (0.6 + noise(arm, 26) * 0.7) : inner;
      const reach = outer ? inner : 0;
      crack.position.set(
        x + Math.cos(base) * reach + Math.cos(angle) * length / 2, y + 0.04,
        z + Math.sin(base) * reach + Math.sin(angle) * length / 2,
      );
      crack.rotation.y = -angle;
      crack.scale.set(length, 0.02, (outer ? 0.07 : 0.17) * (0.7 + noise(i, 17) * 0.6));
    });
    this.scorch.position.set(x, y + 0.03, z);
    this.pillar.position.set(x, y, z);
    this.flash.position.set(x, y + 1, z);
    for (const wave of this.waves) wave.position.set(x, y + 0.12, z);
  }

  /** `diving` lights the nose and trail at `position`, his feet. */
  update(root: THREE.Object3D, diving: boolean, position: THREE.Vector3, dt: number): void {
    this.clock += dt;
    this.age += dt;
    // Out of the figure when there is nothing to show.
    if (!diving && this.age > Math.max(CRATER, this.lasting)) {
      this.group.removeFromParent();
      return;
    }
    if (this.group.parent !== root) root.add(this.group);
    root.updateWorldMatrix(true, false);
    // Everything in the group is a world position.
    this.group.matrix.copy(root.matrixWorld).invert();
    this.group.matrixWorldNeedsUpdate = true;
    this.fall(diving, position, dt);
    this.burst(dt);
    for (const batch of this.batches) batch.write();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.texture.dispose();
    for (const batch of this.batches) batch.mesh.dispose();
    for (const item of [this.box, this.rock, this.disc, this.band, this.tube, this.cone, ...this.materials]) {
      item.dispose();
    }
  }

  private fall(diving: boolean, position: THREE.Vector3, dt: number): void {
    this.nose.visible = diving;
    if (diving) {
      this.nose.position.copy(position);
      this.nose.rotation.y = this.clock * 30;
      this.nose.scale.setScalar(1 + 0.08 * Math.sin(this.clock * 60));
      this.trailIn -= dt;
      if (this.trailIn <= 0) {
        this.trailIn = TRAIL_LIFE / TRAIL;
        const t = this.trail[this.nextTrail]!;
        const i = this.nextTrail;
        this.nextTrail = (i + 1) % TRAIL;
        t.object.position.copy(position);
        t.object.position.x += (noise(i, 18) - 0.5) * 0.7;
        t.object.position.y += 1.4;
        t.object.position.z += (noise(i, 19) - 0.5) * 0.7;
        t.size = 0.9 + noise(i, 20) * 0.8;
        t.age = 0;
        t.life = TRAIL_LIFE;
      }
    }
    this.streaks.parts.forEach((streak, i) => {
      streak.visible = diving;
      if (!diving) return;
      const angle = i * GOLDEN;
      const out = 0.6 + noise(i, 21) * 1.1;
      // Rushing up past him.
      const rise = (this.clock * (3 + noise(i, 22) * 2) + noise(i, 23)) % 1;
      streak.position.set(position.x + Math.cos(angle) * out, position.y - 1 + rise * 8, position.z + Math.sin(angle) * out);
      streak.scale.set(0.035, 1 + noise(i, 24) * 2, 0.035);
    });
    for (const t of this.trail) {
      t.age += dt;
      const k = t.life > 0 ? t.age / t.life : 1;
      t.object.visible = k < 1;
      if (k >= 1) continue;
      t.object.scale.setScalar(t.size * (1 - k * 0.6));
      t.object.material.opacity = 0.7 * (1 - k);
    }
  }

  private burst(dt: number): void {
    const age = this.age;
    const radius = this.radius;
    const wave = age / WAVE;
    this.flash.visible = age < 0.22;
    if (this.flash.visible) {
      this.flash.scale.setScalar(radius * (0.4 + age * 4));
      this.flash.material.opacity = 1 - age / 0.22;
    }
    this.pillar.visible = age < 0.45;
    if (this.pillar.visible) {
      const k = age / 0.45;
      this.pillar.scale.set(radius * 0.14 * (1 - k * 0.8), radius * 2.2 * Math.min(1, k * 3), radius * 0.14 * (1 - k * 0.8));
      (this.pillar.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
    this.waves.forEach((mesh, i) => {
      // Each a beat behind the last, and a little wider.
      const k = wave - i * 0.16;
      mesh.visible = k > 0 && k < 1;
      if (!mesh.visible) return;
      mesh.scale.setScalar(radius * (1 + i * 0.18) * (1 - (1 - k) ** 3) + 0.01);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
    const crater = age < CRATER;
    const fade = crater ? Math.min(1, (CRATER - age) / 1) : 0;
    this.scorch.visible = crater;
    if (crater) {
      this.scorch.scale.setScalar(radius * 0.38);
      (this.scorch.material as THREE.MeshBasicMaterial).opacity = 0.65 * fade;
    }
    for (const crack of this.cracks.parts) crack.visible = crater;
    if (crater) (this.cracks.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;

    for (const r of this.rocks) {
      r.age += dt;
      r.object.visible = r.age < r.life;
      if (!r.object.visible) continue;
      r.velocity.y -= GRAVITY * dt;
      r.object.position.addScaledVector(r.velocity, dt);
      // Bounced once off the floor, then it comes to rest.
      if (r.object.position.y < this.centre.y + r.size * 0.5) {
        r.object.position.y = this.centre.y + r.size * 0.5;
        r.velocity.multiplyScalar(0.45);
        r.velocity.y = Math.abs(r.velocity.y);
      }
      r.object.rotation.x += dt * r.velocity.length();
      r.object.rotation.z += dt * r.velocity.length() * 0.6;
      r.object.scale.setScalar(r.size * Math.min(1, (r.life - r.age) * 4));
    }
    for (const s of this.sparks) {
      s.age += dt;
      s.object.visible = s.age < s.life;
      if (!s.object.visible) continue;
      s.velocity.y -= GRAVITY * 0.5 * dt;
      s.object.position.addScaledVector(s.velocity, dt);
      s.object.quaternion.setFromUnitVectors(UP, _dir.copy(s.velocity).normalize());
      const k = 1 - s.age / s.life;
      s.object.scale.set(0.06 * k, s.size * k, 0.06 * k);
    }
    for (const d of this.dust) {
      d.age += dt;
      const k = d.life > 0 ? d.age / d.life : 1;
      d.object.visible = k < 1;
      if (!d.object.visible) continue;
      d.velocity.multiplyScalar(Math.exp(-4.5 * dt));
      d.velocity.y += 1.8 * dt;
      d.object.position.addScaledVector(d.velocity, dt);
      d.object.scale.setScalar(d.size * (0.5 + 1.8 * Math.sqrt(k)));
      d.object.material.opacity = Math.min(1, k * 12) * (1 - k);
    }
  }
}
