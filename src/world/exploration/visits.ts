export class Visits {
  private readonly lit = new Set<string>();
  visit(x: number, z: number, activate: boolean) {
    if (activate && Math.hypot(x - 496, z - 100) < 5) this.lit.add('gate');
    return this.lit.has('gate');
  }
}
