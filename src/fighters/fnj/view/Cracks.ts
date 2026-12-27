// Broken ground: jagged dark slits that open at once and close again. Render only, pooled.
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { noise } from '../../../vfx/EnergyParticles';

const SPOTS = 16;
const SLITS = 9;
const LIFE = 1.1;
const FADE = 0.4;
const STONE = new Color(0x1c1714);
const BLOOD = new Color(0xc3142a);
const UP = new Vector3(0, 1, 0);
const _place = new Vector3();
const _scale = new Vector3();
const _turn = new Quaternion();
const _matrix = new Matrix4();

export class Cracks {
  readonly mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), SPOTS * SLITS);
  private readonly spots = Array.from({ length: SPOTS }, () => ({ at: new Vector3(), radius: 0, age: Infinity }));
  private next = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Unused slits start as unit boxes at the origin otherwise.
    _matrix.makeScale(0, 0, 0);
    for (let i = 0; i < SPOTS * SLITS; i++) {
      this.mesh.setColorAt(i, STONE);
      this.mesh.setMatrixAt(i, _matrix);
    }
  }

  open(x: number, y: number, z: number, radius: number, blood: boolean): void {
    const index = this.next;
    this.next = (index + 1) % SPOTS;
    const spot = this.spots[index]!;
    spot.at.set(x, y, z);
    spot.radius = radius;
    spot.age = 0;
    for (let i = 0; i < SLITS; i++) this.mesh.setColorAt(index * SLITS + i, blood ? BLOOD : STONE);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    for (let s = 0; s < SPOTS; s++) {
      const spot = this.spots[s]!;
      if (spot.age > LIFE + dt) continue;
      spot.age += dt;
      any ||= spot.age <= LIFE;
      const open = Math.max(0, Math.min(1, (LIFE - spot.age) / FADE));
      for (let i = 0; i < SLITS; i++) {
        const angle = (i + 0.7 * noise(i + s * 17)) * 2 * Math.PI / SLITS;
        const long = spot.radius * (0.45 + 0.55 * noise(i + s * 31 + 5));
        _turn.setFromAxisAngle(UP, -angle);
        _place.set(Math.cos(angle) * long * 0.55, 0.012, Math.sin(angle) * long * 0.55).add(spot.at);
        _scale.set(long, 0.03, spot.radius * 0.07 * open).max(_least);
        this.mesh.setMatrixAt(s * SLITS + i, _matrix.compose(_place, _turn, open > 0 ? _scale : _gone));
      }
    }
    this.mesh.visible = any;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

const _least = new Vector3(1e-4, 1e-4, 1e-4);
const _gone = new Vector3(0, 0, 0);
