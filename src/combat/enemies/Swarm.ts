import type { Combatant } from '../types';
import type { Brawler } from './Brawler';

export const ORBIT_RATE = 1.38; // radians per second

export interface Order {
  angle: number;
  radius: number;
  watch: boolean;
  attackUntil: number;
  charges: number;
}

/** A shared attack budget. A windup or airborne attacker keeps its place until it lands. */
export class Swarm {
  private time = 0;
  private next = 1.5;
  private burst = 0;
  private lastYaw = 0;
  private readonly orders: Order[];

  constructor(private readonly members: Brawler[]) {
    this.orders = members.map(() => ({ angle: 0, radius: 0, watch: false, attackUntil: 0, charges: 0 }));
  }

  reset(): void {
    this.time = this.burst = this.lastYaw = 0;
    this.next = 1.5;
    for (const order of this.orders) order.attackUntil = order.charges = 0;
    for (const enemy of this.members) enemy.reset();
  }

  tick(dt: number, player: Combatant): void {
    this.time += dt;
    let active = 0;
    let candidate = -1;
    let best = Infinity;
    for (let i = 0; i < this.members.length; i++) {
      const enemy = this.members[i]!;
      const order = this.orders[i]!;
      if (enemy.phase === 'recover') order.attackUntil = 0;
      else if (enemy.phase !== 'pursue' || order.attackUntil > this.time) {
        active++;
        continue;
      }
      if (this.time < this.next || !enemy.body.grounded || enemy.standing) continue;
      const { x, z } = enemy.body.position;
      const dx = x - player.position.x;
      const dz = z - player.position.z;
      const distance = Math.hypot(dx, dz);
      // Rotate through eligible attackers, preferring a new flank on ties.
      const score = distance + 3 * Math.cos(Math.atan2(dx, dz) - this.lastYaw);
      const fewest = candidate < 0 ? Infinity : this.orders[candidate]!.charges;
      if (order.charges > fewest || (order.charges === fewest && score >= best)) continue;
      if (distance < 12 && enemy.visible(player)) {
        candidate = i;
        best = score;
      }
    }
    if (active < 2 && candidate >= 0) {
      this.orders[candidate]!.charges++;
      this.orders[candidate]!.attackUntil = this.time + 2.6;
      this.lastYaw = this.members[candidate]!.body.facingYaw;
      this.next = this.time + (++this.burst % 3 === 0 ? 3.2 : 1.05);
    }
    for (let i = 0; i < this.members.length; i++) {
      const order = this.orders[i]!;
      // Space the giants evenly, with a little variation in their distance.
      order.angle = Math.PI + this.time * ORBIT_RATE + i * 2 * Math.PI / this.members.length;
      order.radius = 9.6 + Math.sin(this.time * 4.2 + i * 4);
      order.watch = (this.time + i * 3.71) % (7 + i % 4) < 1.45;
      this.members[i]!.tick(dt, player, order.attackUntil > this.time ? undefined : order);
    }
  }
}
