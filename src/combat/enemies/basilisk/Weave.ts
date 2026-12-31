// Where it means to go: in and out of the columns, wrapping itself round one now and then, and
// never into a wall. Sim only.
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
const GIVE_UP = 16;
const LOOK = 62;

export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** Ways round its own body it considers (rad). */
const DETOURS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25];

export class Weave {
  /** Coiled round a column, where the zigzag would throw it off. */
  coiling = false;
  private pillar: Pillar = pillars[1]!;
  private side = 1;
  /** Radians left to go round. */
  private left = 0;
  private bearing = 0;
  private time = Infinity;
  private pillars: readonly Pillar[] = pillars;
  /** When it last went round each one. */
  private readonly seen = new Map<Pillar, number>();
  private clock = 0;
  private detour = 0;
  private untilLook = 0;

  constructor(private readonly random: () => number) {}

  reset(): void {
    this.time = Infinity;
    this.coiling = false;
    this.seen.clear();
    this.detour = this.untilLook = 0;
  }

  setGiant(landed: boolean): void {
    if (landed !== (this.pillars !== pillars)) this.pillars = landed ? [...pillars, giant] : pillars;
  }

  /** How near its head's centre may come to a pillar (m). */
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
    const ring = this.room(pillar, girth) + 3;
    if (this.time > GIVE_UP + this.left * 8) this.choose(x, z, yaw);
    else if (distance < ring * 1.7) {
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
      if (p === last || distance < 34 || distance > 150) continue;
      const turn = Math.abs(angleDelta(yaw, yawTo(dx, dz)));
      const score = this.random() * 1.6 - turn - Math.max(0, distance - 90) * 0.012
        - 2.4 * Math.max(0, 1 - (this.clock - (this.seen.get(p) ?? -99)) / 32);
      if (score <= best) continue;
      best = score;
      this.pillar = p;
    }
    this.seen.set(this.pillar, this.clock);
    this.side = -this.side;
    this.coiling = this.random() < 0.3;
    this.left = this.coiling ? 3.2 + 3.4 * this.random() : 0.7 + 0.9 * this.random();
    this.time = 0;
    this.bearing = Math.atan2(x - this.pillar.x, z - this.pillar.z);
  }

  /** `yaw`, bent toward open sand when its own body lies that way. */
  uncross(trail: Trail, yaw: number, girth: number, dt: number): number {
    this.untilLook -= dt;
    if (this.untilLook <= 0) {
      this.untilLook = 0.15;
      let least = Infinity, best = 0;
      for (const way of DETOURS) {
        const cost = trail.crowding(-Math.sin(yaw + way), -Math.cos(yaw + way), girth)
          + Math.abs(way) * 1.6 + Math.abs(way - this.detour) * 0.7;
        if (cost >= least) continue;
        least = cost;
        best = way;
      }
      this.detour = best;
    }
    return yaw + this.detour;
  }

  /** `yaw`, turned aside from whatever stands in the way. */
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
      // Whichever way round is shorter.
      turned = yawTo(dx, dz) + (aside > 0 ? -1 : 1) * graze;
    }
    // The wall: run along it, bending inward.
    const ax = RX - HEAD * girth - 6, az = GATE - HEAD * girth - 6;
    const px = (x - Math.sin(turned) * 40) / ax, pz = (z - Math.cos(turned) * 40) / az;
    const out = px * px + pz * pz;
    if (out > 1) {
      const nx = x / (ax * ax), nz = z / (az * az);
      const way = fx * nz - fz * nx > 0 ? 1 : -1;
      const along = yawTo(way * nz, -way * nx), inward = yawTo(-nx, -nz);
      turned = along + clamp(angleDelta(along, inward), -1, 1) * Math.min(0.9, (out - 1) * 1.6);
    }
    return turned;
  }

  /** Keeps `p` out of the pillars and inside the wall. Returns how far it was moved (m). */
  confine(p: { x: number; z: number }, girth: number, slim = 1): number {
    const { x, z } = p;
    for (const o of this.pillars) {
      const dx = p.x - o.x, dz = p.z - o.z, distance = Math.hypot(dx, dz) || 1, room = this.room(o, girth, slim);
      if (distance >= room) continue;
      // Eased out, so leaving a rush close to one doesn't jolt it.
      const out = Math.min(room, Math.max(distance + 0.25, o.r + BODY * girth + 0.3));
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

  /** Whether it could charge straight from here to there. */
  open(x: number, z: number, tx: number, tz: number, girth: number): boolean {
    const dx = tx - x, dz = tz - z, length = Math.hypot(dx, dz) || 1;
    return this.pillars.every((p) => {
      const along = ((p.x - x) * dx + (p.z - z) * dz) / length;
      if (along < 0 || along > length) return true;
      return Math.abs((p.x - x) * dz - (p.z - z) * dx) / length > this.room(p, girth);
    });
  }
}
