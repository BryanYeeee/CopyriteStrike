// The moment to press 2 (§16): a ring in the next sword's colour closes on F, and is gone when the
// moment is.
import { AdditiveBlending, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';
import { SIZE } from '../duo/formation';

const WIDE = 2.6 * SIZE;
const TIGHT = 0.7 * SIZE;

export class SwapCue {
  readonly mesh = new Mesh(new TorusGeometry(1, 0.045, 6, 48).rotateX(Math.PI / 2), new MeshBasicMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false,
  }));
  private left = 0;
  private duration = 1;

  constructor() {
    this.mesh.name = 'Swap cue';
    this.mesh.visible = false;
  }

  start(color: number, duration: number): void {
    this.mesh.material.color.setHex(color);
    this.left = this.duration = duration;
  }

  stop(): void { this.left = 0; }

  update(dt: number, feet: Readonly<Vector3>): void {
    this.left = Math.max(0, this.left - dt);
    this.mesh.visible = this.left > 0;
    if (!this.mesh.visible) return;
    const share = this.left / this.duration;
    this.mesh.position.copy(feet).y += 0.5 * SIZE;
    const radius = MathUtils.lerp(TIGHT, WIDE, share);
    this.mesh.scale.set(radius, 2.2, radius);
    this.mesh.material.opacity = 0.35 + 0.6 * (1 - share);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
