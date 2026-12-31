// Where he means to go: in and out of the columns, winding round one now and then, keeping off the
// walls and, wherever he can, off his own coils. Sim only.
import { angleDelta, clamp } from '../../../core/math';
import { columns, GATE, RX, TOWER } from '../../../world/colosseum/layout';
import { BODY, HEAD } from './anatomy';
import type { Trail } from './Trail';

interface Pillar { x: number; z: number; r: number }

/** The eye tower stands too near one column to pass between, so the two count as one. */
const pillars: Pillar[] = [
  { x: TOWER.x - 5.5, z: TOWER.z / 2, r: TOWER.r + 6 },
  ...columns.filter(({ x, z }) => Math.hypot(x - TOWER.x, z - TOWER.z) > 24).map(({ x, z, r }) => ({ x, z, r })),
];
/** GOLB, once he has landed. */
const giant: Pillar = { x: 0, z: 0, r: 26 };
const GIVE_UP = 14;
/** How far ahead he swerves round a column (m). */
const LOOK = 46;
/** Ways he could turn off his course (rad), and how far down each he looks, in steps (m). */
const WAYS = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 2.9, -2.9];
const STRIDE = 9, STRIDES = 21;

export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

export class Weave {
  private pillar: Pillar = pillars[1]!;
  private side = 1;
  /** Radians left to go round. */
  private left = 0;
  private bearing = 0;
  private time = Infinity;
  private pillars: readonly Pillar[] = pillars;
  /** When he last went round each one. */
  private readonly seen = new Map<Pillar, number>();
  private clock = 0;
  private detour = 0;
  private untilLook = 0;

  constructor(private readonly random: () => number) {}

  reset(): void {
    this.time = Infinity;
    this.seen.clear();
    this.detour = this.untilLook = 0;
  }

  setGiant(landed: boolean): void {
    if (landed !== (this.pillars !== pillars)) this.pillars = landed ? [...pillars, giant] : pillars;
  }

  /** How near his head's centre may come to a pillar (m). */
  private room(p: Pillar, girth: number, slim = 1): number {
    return p.r + HEAD * girth * slim + 0.5;
  }

  /** The way to the next bend, from here. */
  course(x: number, z: number, yaw: number, girth: number, dt: number): number {
    this.time += dt;
    this.clock += dt;
    const { pillar } = this;
    let dx = x - pillar.x, dz = z - pillar.z;
    const bearing = Math.atan2(dx, dz), distance = Math.hypot(dx, dz);
    const ring = this.room(pillar, girth) + 7;
    if (this.time > GIVE_UP + this.left * 4) this.choose(x, z, yaw);
    else if (distance < ring * 1.8) {
      this.left -= Math.abs(angleDelta(this.bearing, bearing));
      if (this.left <= 0) this.choose(x, z, yaw);
    }
    this.bearing = bearing;
    const p = this.pillar;
    dx = x - p.x;
    dz = z - p.z;
    const goal = Math.atan2(dx, dz) + this.side * (Math.hypot(dx, dz) < ring * 1.4 ? 0.85 : 1.25);
    return yawTo(p.x + Math.sin(goal) * ring - x, p.z + Math.cos(goal) * ring - z);
  }

  private choose(x: number, z: number, yaw: number): void {
    const last = this.pillar;
    let best = -Infinity;
    for (const p of this.pillars) {
      const dx = p.x - x, dz = p.z - z, distance = Math.hypot(dx, dz);
      if (p === last || distance < 34 || distance > 190) continue;
      const turn = Math.abs(angleDelta(yaw, yawTo(dx, dz)));
      const score = this.random() * 1.6 - turn - Math.max(0, distance - 120) * 0.012
        - 2.4 * Math.max(0, 1 - (this.clock - (this.seen.get(p) ?? -99)) / 32);
      if (score <= best) continue;
      best = score;
      this.pillar = p;
    }
    this.seen.set(this.pillar, this.clock);
    this.side = -this.side;
    this.left = this.random() < 0.25 ? 3 + 2.6 * this.random() : 0.5 + 0.8 * this.random();
    this.time = 0;
    this.bearing = Math.atan2(x - this.pillar.x, z - this.pillar.z);
  }

  /** `course`, or the nearest way to it that doesn't lead over his own coils or into a wall. */
  plan(trail: Trail, x: number, z: number, yaw: number, course: number, girth: number, dt: number): number {
    this.untilLook -= dt;
    if (this.untilLook <= 0) {
      this.untilLook = 0.1;
      let least = Infinity, best = 0;
      for (const way of WAYS) {
        const cost = Math.abs(way) * 1.1 + Math.abs(way - this.detour) * 0.45;
        if (cost >= least) continue;
        const total = cost + this.trouble(trail, x, z, yaw, course + way, girth, least - cost);
        if (total >= least) continue;
        least = total;
        best = way;
      }
      this.detour = best;
    }
    return course + this.detour;
  }

  /** What turning to `to` and carrying on would run into, up to `most`. */
  private trouble(trail: Trail, x: number, z: number, yaw: number, to: number, girth: number, most: number): number {
    const clear = (2 * BODY + 4) * girth;
    let sum = 0;
    for (let i = 1; i <= STRIDES && sum < most; i++) {
      yaw += clamp(angleDelta(yaw, to), -STRIDE / 26, STRIDE / 26);
      x -= Math.sin(yaw) * STRIDE;
      z -= Math.cos(yaw) * STRIDE;
      const weight = 1.25 - i / STRIDES;
      sum += weight * trail.crowding(x, z, i * STRIDE, clear);
      const edge = Math.hypot(x / (RX - HEAD * girth - 8), z / (GATE - HEAD * girth - 8));
      if (edge > 1) sum += weight * (1.2 + (edge - 1) * 12);
      for (const p of this.pillars) {
        if (Math.hypot(x - p.x, z - p.z) < this.room(p, girth) - 3) sum += weight * 0.8;
      }
    }
    return sum;
  }

  /** `yaw`, turned aside from any column close ahead. */
  steer(x: number, z: number, yaw: number, girth: number): number {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let nearest = LOOK, turned = yaw;
    for (const p of this.pillars) {
      const dx = p.x - x, dz = p.z - z, distance = Math.hypot(dx, dz), room = this.room(p, girth) + 1;
      if (distance - room >= nearest) continue;
      const along = dx * fx + dz * fz, aside = dx * fz - dz * fx;
      if (along <= 0 || Math.abs(aside) >= room) continue;
      nearest = distance - room;
      const graze = Math.asin(clamp(room / distance, 0, 1));
      // Whichever way round is shorter, and only as much as it is near.
      const whole = angleDelta(yaw, yawTo(dx, dz) + (aside > 0 ? -1 : 1) * graze);
      turned = yaw + whole * clamp(1.35 - nearest / LOOK, 0, 1);
    }
    // The wall: run along it, bending inward.
    const ax = RX - HEAD * girth - 6, az = GATE - HEAD * girth - 6;
    const px = (x - Math.sin(turned) * 40) / ax, pz = (z - Math.cos(turned) * 40) / az;
    const out = px * px + pz * pz;
    if (out > 1) {
      const nx = x / (ax * ax), nz = z / (az * az);
      const way = fx * nz - fz * nx > 0 ? 1 : -1;
      const wall = yawTo(way * nz, -way * nx), inward = yawTo(-nx, -nz);
      const safe = wall + clamp(angleDelta(wall, inward), -1, 1) * Math.min(0.9, (out - 1) * 1.6);
      turned += angleDelta(turned, safe) * Math.min(1, (out - 1) * 4);
    }
    return turned;
  }

  /** Keeps `p` out of the pillars and inside the wall. Returns how far it was moved (m). */
  confine(p: { x: number; z: number }, girth: number, slim = 1): number {
    const { x, z } = p;
    for (const o of this.pillars) {
      const dx = p.x - o.x, dz = p.z - o.z, distance = Math.hypot(dx, dz) || 1, room = this.room(o, girth, slim);
      if (distance >= room) continue;
      // Eased out, so leaving a rush close to one doesn't jolt him.
      const out = Math.min(room, Math.max(distance + 0.25, o.r + (BODY + 2.3) * girth));
      p.x = o.x + (dx / distance) * out;
      p.z = o.z + (dz / distance) * out;
    }
    const out = Math.hypot(p.x / (RX - BODY * girth - 5), p.z / (GATE - BODY * girth - 5));
    if (out > 1) {
      p.x /= out;
      p.z /= out;
    }
    return Math.hypot(p.x - x, p.z - z);
  }

  /** Whether he could charge straight from here to there. */
  open(x: number, z: number, tx: number, tz: number, girth: number): boolean {
    const dx = tx - x, dz = tz - z, length = Math.hypot(dx, dz) || 1;
    return this.pillars.every((p) => {
      const along = ((p.x - x) * dx + (p.z - z) * dz) / length;
      if (along < 0 || along > length) return true;
      return Math.abs((p.x - x) * dz - (p.z - z) * dx) / length > this.room(p, girth);
    });
  }
}
