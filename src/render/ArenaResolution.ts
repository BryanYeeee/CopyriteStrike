/** Sample a single GPU fence without waiting for it or reading back pixels. */
export class ArenaResolution {
  private fence: WebGLSync | null = null;
  private age = 0;
  private busy = 0;
  private clearTime = 0;
  private cooldown = 0;
  private tenths = 10;

  constructor(private readonly gl: WebGL2RenderingContext) {}

  sample(dt: number, enabled: boolean): number {
    const gl = this.gl;
    if (!enabled || gl.isContextLost()) {
      if (this.fence) gl.deleteSync(this.fence);
      this.fence = null;
      this.age = this.busy = this.clearTime = this.cooldown = 0;
      this.tenths = 10;
      return 1;
    }

    this.cooldown -= dt;
    if (this.fence && ++this.age < 3) return this.tenths / 10;
    if (this.fence) {
      // Require repeated three-frame backlogs. An idle GPU at a browser-imposed
      // 30 Hz cap or a fast display running above 60 Hz shouldn't lose detail.
      const behind = dt >= 0.015 && gl.getSyncParameter(this.fence, gl.SYNC_STATUS) === gl.UNSIGNALED;
      gl.deleteSync(this.fence);
      this.busy = behind ? this.busy + 1 : 0;
      this.clearTime = behind || dt > 0.019 ? 0 : this.clearTime + dt * this.age;
      if (this.busy >= 2 && this.cooldown <= 0 && this.tenths > 7) {
        this.tenths--;
        this.cooldown = 0.5;
      } else if (this.clearTime >= 8 && this.tenths < 10) {
        this.tenths++;
        this.clearTime = 0;
      }
    }
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.age = 0;
    return this.tenths / 10;
  }
}
