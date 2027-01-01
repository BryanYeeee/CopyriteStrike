// Draws what the tail gun has in the air, and a cog turning on the sand where each will land. A rocket has
// no mark until it stops steering. Render only.
import * as T from 'three';
import { damp } from '../../../core/math';
import { shellGeometry } from './gearMesh';
import { rocketGeometry } from './launcherMesh';
import type { RattlesnakeJake } from './RattlesnakeJake';
import { glareVertex, haloFragment } from './rattlesnakeJakeShader';
import { type Shell, SHELLS } from './Shells';

const Z = new T.Vector3(0, 0, 1);
/** The trail behind a shell, in shells. */
const TRAIL = 11;
/** Nothing is marked from further off than this (m). */
const FAR = 330;
const HOT = 0xff5a14;
/** The burn in his eyes. */
const BURN = 0xff4a08;
/** Plain and dark enough to show on bright sand. */
const DANGER = 0xff1e08;
const _way = new T.Vector3();

/** Not additive: that turns white against bright sand and sky. */
const flame = (color: number, opacity: number): T.MeshBasicMaterial => new T.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide,
});

const disc = new T.PlaneGeometry(2, 2);
/** A soft glow `size` m in radius, always facing the camera. */
export function halo(color: number, size: number, strength: number): T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  const mesh = new T.Mesh(disc, new T.ShaderMaterial({
    vertexShader: glareVertex, fragmentShader: haloFragment, transparent: true, depthWrite: false,
    uniforms: { color: { value: new T.Color(color) }, size: { value: size }, strength: { value: strength } },
  }));
  mesh.renderOrder = 2;
  return mesh;
}

const cog = toothed(new T.RingGeometry(0.76, 1, 84).rotateX(-Math.PI / 2), 84);
function toothed(geometry: T.BufferGeometry, sides: number): T.BufferGeometry {
  const at = geometry.attributes.position!;
  // The outer edge comes after the inner one.
  for (let k = 0; k <= sides; k++) {
    if (k % 7 < 4) continue;
    const i = sides + 1 + k;
    at.setXYZ(i, at.getX(i) * 1.2, at.getY(i), at.getZ(i) * 1.2);
  }
  return geometry;
}

type Mark = T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;

export class ShotsView {
  readonly root = new T.Group();
  private readonly shells: T.Group[] = [];
  private readonly rockets: T.Group[] = [];
  private readonly marks: Mark[] = [];

  constructor(metal: T.Material) {
    const trail = new T.ConeGeometry(1, TRAIL, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -TRAIL / 2 - 1.2);
    const build = (body: T.BufferGeometry, skin: T.Material, color: number, core: number, thin: number): T.Group => {
      const group = new T.Group(), outer = new T.Mesh(trail, flame(color, 0.5)), inner = new T.Mesh(trail, flame(core, 0.75));
      outer.scale.set(thin, thin, 1);
      inner.scale.set(thin * 0.5, thin * 0.5, 0.5);
      const fire = new T.Group();
      fire.add(outer, inner);
      group.add(new T.Mesh(body, skin), fire, halo(color, 9, 0.55));
      this.root.add(group);
      return group;
    };
    const mark = (): Mark => {
      const mesh = new T.Mesh(cog, new T.MeshBasicMaterial({ color: DANGER, transparent: true, depthWrite: false, side: T.DoubleSide }));
      mesh.renderOrder = 2;
      this.root.add(mesh);
      return mesh;
    };
    const shell = shellGeometry(), rocket = rocketGeometry();
    for (let i = 0; i < SHELLS; i++) {
      this.shells.push(build(shell, metal, HOT, 0xffd27a, 1));
      this.rockets.push(build(rocket, metal, BURN, 0xffb01e, 0.7));
      this.marks.push(mark());
    }
  }

  /** `muzzle` and `way`: where the gun points. Returns how far its shot would go (m). */
  update(jake: RattlesnakeJake, muzzle: T.Vector3, way: T.Vector3, size: number, alpha: number): number {
    jake.shells.all.forEach((shell, i) => this.fly(shell, i, size, alpha));
    return landing(muzzle, way);
  }

  private fly(shell: Shell, i: number, size: number, alpha: number): void {
    const mark = this.marks[i]!, { homing, age } = shell, group = (homing ? this.rockets : this.shells)[i]!;
    this.shells[i]!.visible = shell.alive && !homing;
    this.rockets[i]!.visible = shell.alive && homing;
    mark.visible = false;
    if (!shell.alive) return;
    group.position.lerpVectors(shell.previous, shell.position, alpha);
    _way.copy(shell.velocity).normalize();
    group.quaternion.setFromUnitVectors(Z, _way);
    // A shell spins; a rocket snakes from side to side.
    if (homing) group.rotateY(0.16 * Math.sin(age * 13));
    else group.rotateZ(age * 7);
    // It comes out of a barrel, and swells to its full size.
    group.scale.setScalar(size * damp(0.45, 1, 9, age));
    group.children[1]!.scale.z = Math.min(1, damp(0.05, 1, 5, age)) * (0.9 + 0.1 * Math.sin(age * 60));
    if (homing && !shell.loose) return;
    const away = landing(group.position, _way);
    if (away >= FAR) return;
    mark.visible = true;
    mark.position.set(group.position.x + _way.x * away, 0.14, group.position.z + _way.z * away);
    mark.rotation.y = 2.4 * age;
    // It closes in as the shell comes down.
    const left = away / Math.max(1, shell.velocity.length());
    mark.scale.setScalar(size + 2.5 + Math.min(9, left * 8) + 0.4 * Math.sin(age * 30));
  }
}

/** How far a shot from `from` along `way` goes before it meets the sand (m), up to `FAR`. */
function landing(from: T.Vector3, way: T.Vector3): number {
  return way.y < -0.03 ? Math.min(FAR, from.y / -way.y) : FAR;
}
