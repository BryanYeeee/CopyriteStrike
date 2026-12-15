// A sim-time cooldown, as every numbered ability needs one.
export class Cooldown {
  private left = 0;
  private length = 0;

  get ready(): boolean {
    return this.left <= 1e-9;
  }

  /** Share still to run, 0..1, for the ability tray. */
  get share(): number {
    return this.ready || this.length <= 0 ? 0 : this.left / this.length;
  }

  start(seconds: number): void {
    this.left = this.length = seconds;
  }

  tick(dt: number): void {
    this.left = Math.max(0, this.left - dt);
  }
}
