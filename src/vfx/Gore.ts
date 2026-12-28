// What a Gnasher fight throws about: blood that lands and stains, sand, meaty chunks, a white
// starburst on each blow and a ring on the big ones (docs/gnashers.md §5). Pooled, render only.
import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { VfxTuning } from './tuning';

const BITS = 900, STAINS = 220, STARS = 24, RINGS = 14;
const FALL = 26;
const BLOOD = 0xc3102c, BRIGHT = 0xff3247, MEAT = 0x7d2336, HIDE = 0x584050, SAND = 0xd9b67d, SOUL = 0x7dffda;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _roll = new THREE.Quaternion();
const _s = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);

/** An eight-pointed star, flat, one metre to its long points. */
function star(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 0.2 : i % 4 ? 0.55 : 1;
    const a = (i / 16) * Math.PI * 2;
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else shape.moveTo(0, r);
  }
  return new THREE.ShapeGeometry(shape);
}

function pool(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, GONE);
    mesh.setColorAt(i, _c.set(0xffffff));
  }
  return mesh;
}

export class Gore {
  readonly root = new THREE.Group();
  private readonly bits = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BITS);
  private readonly at = Array.from({ length: BITS }, () => new THREE.Vector3());
  private readonly velocity = Array.from({ length: BITS }, () => new THREE.Vector3());
  private readonly age = new Float32Array(BITS).fill(Infinity);
  private readonly life = new Float32Array(BITS).fill(1);
  private readonly size = new Float32Array(BITS);
  private readonly stains = new Uint8Array(BITS);
  private nextBit = 0;

  private readonly pools = pool(
    new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), STAINS,
  );
  private readonly stainAge = new Float32Array(STAINS).fill(Infinity);
  private readonly stainSize = new Float32Array(STAINS);
  private readonly stainAt = Array.from({ length: STAINS }, () => new THREE.Vector3());
  private nextStain = 0;

  private readonly stars = pool(star(), new THREE.MeshBasicMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  }), STARS);
  private readonly starAge = new Float32Array(STARS).fill(Infinity);
  private readonly starSize = new Float32Array(STARS);
  private readonly starRoll = new Float32Array(STARS);
  private readonly starAt = Array.from({ length: STARS }, () => new THREE.Vector3());
  private nextStar = 0;

  private readonly rings = pool(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), RINGS);
  private readonly ringAge = new Float32Array(RINGS).fill(Infinity);
  private readonly ringSize = new Float32Array(RINGS);
  private readonly ringAt = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private readonly ringColor = Array.from({ length: RINGS }, () => new THREE.Color());
  private nextRing = 0;

  constructor(private readonly tuning: VfxTuning, events: EventBus<GameEvents>) {
    this.stars.renderOrder = 5;
    this.root.add(this.bits, this.pools, this.stars, this.rings);
    events.on('gnasher:burst', (b) => this.burst(b));
    events.on('combat:hit', ({ target, x, y, z, ko, launchSpeed }) => {
      if (target.startsWith('breaker-')) {
        this.star(x, y, z, ko ? 3.5 : 2.1);
        this.spray(x, y, z, 0, 2, 0, launchSpeed > 0 ? 32 : 16, 9, BLOOD, 0.26, 1.35, true);
        return;
      }
      if (!target.startsWith('gnasher')) return;
      this.star(x, y, z, ko ? 1.5 : 0.8);
      this.spray(x, y, z, 0, 0, 0, ko ? 0 : launchSpeed > 0 ? 10 : 4, 5, BLOOD, 0.11, 0.6, true);
    });
  }

  clear(): void {
    this.age.fill(Infinity);
    this.stainAge.fill(Infinity);
    this.starAge.fill(Infinity);
    this.ringAge.fill(Infinity);
    for (const mesh of [this.bits, this.pools, this.stars, this.rings]) {
      mesh.visible = false;
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, GONE);
    }
  }

  private burst({ kind, x, y, z, dx, dy, dz, power, size: s }: GameEvents['gnasher:burst']): void {
    switch (kind) {
      case 'emerge':
        this.spray(x, 0.1, z, 0, 4.5, 0, 12, 3.2 * s, SAND, 0.16 * s, 0.6, false);
        break;
      case 'leap':
        this.spray(x, 0.1, z, -dx * 0.25, 3, -dz * 0.25, 7, 2, SAND, 0.12 * s, 0.4, false);
        break;
      case 'slam':
        this.spray(x, Math.max(0.1, y), z, dx * 0.4, 3, dz * 0.4, Math.min(12, 3 + power * 0.5), 3, SAND, 0.13 * s, 0.45, false);
        break;
      case 'kill':
        // Thrown out along the blow, faster than the body.
        this.spray(x, y + 0.8 * s, z, dx * 0.7, dy * 0.6 + 2, dz * 0.7, 26, 5, BRIGHT, 0.15 * s, 0.8, true);
        this.ring(x, y + 0.7 * s, z, 1.9 * s, 0xffd9c0);
        break;
      case 'pop':
        this.spray(x, y + 0.4 * s, z, dx * 0.3, 6, dz * 0.3, 22, 6, BLOOD, 0.18 * s, 0.8, true);
        this.spray(x, y + 0.4 * s, z, dx * 0.3, 5, dz * 0.3, 6, 5, MEAT, 0.24 * s, 0.9, true);
        this.spray(x, y + 0.4 * s, z, dx * 0.3, 5, dz * 0.3, 4, 5, HIDE, 0.28 * s, 0.9, false);
        // BloodSpawn owns the persistent pool. Spray still leaves temporary specks.
        break;
      case 'shed':
        this.ring(x, y, z, 5 + s, 0xffffff);
        this.star(x, y, z, 2.2);
        this.spray(x, y, z, 0, 3, 0, 14, 9, BRIGHT, 0.1 * s, 0.5, true);
        break;
      case 'soul':
        this.spray(x, y, z, 0, 2, 0, 4, 3, SOUL, 0.07, 0.3, false);
        break;
      case 'latch':
        this.spray(x, y + 0.7 * s, z, 0, 2, 0, 5, 4, BRIGHT, 0.08 * s, 0.4, true);
    }
  }

  /** `count` bits from a point, carried by `(dx, dy, dz)` and scattered at `scatter` (m/s). */
  private spray(
    x: number, y: number, z: number, dx: number, dy: number, dz: number, count: number, scatter: number,
    color: number, size: number, life: number, stains: boolean,
  ): void {
    const wanted = Math.round(count * this.tuning.goreAmount);
    for (let n = 0; n < wanted; n++) {
      const i = this.nextBit;
      this.nextBit = (i + 1) % BITS;
      this.age[i] = 0;
      this.life[i] = life * (0.6 + 0.6 * Math.random());
      this.size[i] = size * (0.5 + 0.9 * Math.random());
      this.stains[i] = Number(stains && Math.random() < 0.3);
      this.at[i].set(x, y, z);
      const carry = 0.4 + 0.8 * Math.random();
      this.velocity[i].randomDirection().multiplyScalar(scatter * (0.4 + 0.6 * Math.random()));
      this.velocity[i].x += dx * carry;
      this.velocity[i].y += dy * carry;
      this.velocity[i].z += dz * carry;
      this.bits.setColorAt(i, _c.set(color).multiplyScalar(0.75 + 0.5 * Math.random()));
    }
    if (wanted <= 0) return;
    this.bits.visible = true;
    this.bits.instanceColor!.needsUpdate = true;
  }

  private stain(x: number, z: number, size: number): void {
    if (this.tuning.goreAmount <= 0) return;
    const i = this.nextStain;
    this.nextStain = (i + 1) % STAINS;
    this.stainAge[i] = 0;
    this.stainSize[i] = size * (0.8 + 0.4 * Math.random());
    this.stainAt[i].set(x, 0.012 + 0.00006 * i, z);
    this.pools.setColorAt(i, _c.set(BLOOD).multiplyScalar(0.35 + 0.25 * Math.random()));
    this.pools.instanceColor!.needsUpdate = true;
    this.pools.visible = true;
  }

  private star(x: number, y: number, z: number, size: number): void {
    const i = this.nextStar;
    this.nextStar = (i + 1) % STARS;
    this.starAge[i] = 0;
    this.starSize[i] = size * this.tuning.impactStar;
    this.starRoll[i] = Math.random() * Math.PI;
    this.starAt[i].set(x, y, z);
    this.stars.visible = true;
  }

  private ring(x: number, y: number, z: number, size: number, color: number): void {
    const i = this.nextRing;
    this.nextRing = (i + 1) % RINGS;
    this.ringAge[i] = 0;
    this.ringSize[i] = size;
    this.ringAt[i].set(x, y, z);
    this.ringColor[i].set(color);
    this.rings.visible = true;
  }

  update(frameDt: number, camera: THREE.Camera, gathering = false): void {
    if (this.bits.visible) this.moveBits(frameDt);
    // Pull the incidental splatter away as the main pools rise.
    if (this.pools.visible) this.dryStains(gathering ? frameDt * 5 : frameDt);
    if (this.stars.visible) this.burnStars(frameDt, camera);
    if (this.rings.visible) this.growRings(frameDt);
  }

  private moveBits(dt: number): void {
    let alive = false;
    for (let i = 0; i < BITS; i++) {
      if (this.age[i] === Infinity) continue;
      this.age[i] += dt;
      const p = this.at[i], v = this.velocity[i];
      v.y -= FALL * dt;
      p.addScaledVector(v, dt);
      const landed = p.y < 0.02 && v.y < 0;
      if (landed && this.stains[i]) this.stain(p.x, p.z, this.size[i] * 1.6);
      if (this.age[i] >= this.life[i] || (landed && this.stains[i])) {
        this.age[i] = Infinity;
        this.bits.setMatrixAt(i, GONE);
        continue;
      }
      if (landed) {
        p.y = 0.02;
        v.set(v.x * 0.5, -v.y * 0.3, v.z * 0.5);
      }
      alive = true;
      // Stretched along its flight, and shrinking away.
      const speed = v.length();
      const left = this.size[i] * Math.min(1, 2.5 * (1 - this.age[i] / this.life[i]));
      _q.setFromUnitVectors(Z, _d.copy(v).divideScalar(speed || 1));
      _s.set(left, left, left * (1 + speed * 0.09));
      this.bits.setMatrixAt(i, _m.compose(p, _q, _s));
    }
    this.bits.visible = alive;
    this.bits.instanceMatrix.needsUpdate = true;
  }

  private dryStains(dt: number): void {
    const life = this.tuning.stainLife;
    let alive = false;
    for (let i = 0; i < STAINS; i++) {
      if (this.stainAge[i] === Infinity) continue;
      this.stainAge[i] += dt;
      const left = 1 - this.stainAge[i] / life;
      if (left <= 0) {
        this.stainAge[i] = Infinity;
        this.pools.setMatrixAt(i, GONE);
        continue;
      }
      alive = true;
      const spread = this.stainSize[i] * Math.min(1, 0.4 + this.stainAge[i] * 6) * Math.min(1, left * 5);
      _q.setFromAxisAngle(Y, i * 2.4);
      this.pools.setMatrixAt(i, _m.compose(this.stainAt[i], _q, _s.set(spread, 1, spread * 0.75)));
    }
    this.pools.visible = alive;
    this.pools.instanceMatrix.needsUpdate = true;
  }

  private burnStars(dt: number, camera: THREE.Camera): void {
    let alive = false;
    for (let i = 0; i < STARS; i++) {
      if (this.starAge[i] === Infinity) continue;
      const t = (this.starAge[i] += dt) / 0.12;
      if (t >= 1) {
        this.starAge[i] = Infinity;
        this.stars.setMatrixAt(i, GONE);
        continue;
      }
      alive = true;
      const size = this.starSize[i] * (0.55 + 0.6 * Math.sqrt(t));
      _q.copy(camera.quaternion).multiply(_roll.setFromAxisAngle(Z, this.starRoll[i]));
      this.stars.setMatrixAt(i, _m.compose(this.starAt[i], _q, _s.set(size * (1 - t * 0.7), size, 1)));
      this.stars.setColorAt(i, _c.setRGB(1, 0.93 - 0.4 * t, 0.75 - 0.7 * t).multiplyScalar(1.4 * (1 - t * t)));
    }
    this.stars.visible = alive;
    this.stars.instanceMatrix.needsUpdate = true;
    this.stars.instanceColor!.needsUpdate = true;
  }

  private growRings(dt: number): void {
    let alive = false;
    for (let i = 0; i < RINGS; i++) {
      if (this.ringAge[i] === Infinity) continue;
      const t = (this.ringAge[i] += dt) / 0.26;
      if (t >= 1) {
        this.ringAge[i] = Infinity;
        this.rings.setMatrixAt(i, GONE);
        continue;
      }
      alive = true;
      const size = this.ringSize[i] * (1 - (1 - t) ** 3);
      this.rings.setMatrixAt(i, _m.compose(this.ringAt[i], _q.identity(), _s.set(size, 1, size)));
      this.rings.setColorAt(i, _c.copy(this.ringColor[i]).multiplyScalar(1 - t));
    }
    this.rings.visible = alive;
    this.rings.instanceMatrix.needsUpdate = true;
    this.rings.instanceColor!.needsUpdate = true;
  }
}
