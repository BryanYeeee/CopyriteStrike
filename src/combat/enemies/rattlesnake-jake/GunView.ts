// Draws the tail gun: its sleeves and spinning barrels, the line it draws on the player before it
// fires, its shells, and a mark on the sand where each will land. Render only.
import * as T from 'three';
import { damp } from '../../../core/math';
import { GUN, LENGTH } from './anatomy';
import { barrelGeometry, gunGeometry, shellGeometry } from './gearMesh';
import type { RattlesnakeJake } from './RattlesnakeJake';
import { rattlesnakeJakeFragment, rigidVertex } from './rattlesnakeJakeShader';
import { SHELL, type Shell, SHELLS } from './Shells';

type Uniforms = Record<string, T.IUniform>;
const Z = new T.Vector3(0, 0, 1);
/** The trail behind a shell (m). */
const TRAIL = 26;
const HOT = 0xff5a14;
const _way = new T.Vector3(), _root = new T.Vector3();

const light = (opacity: number, side: T.Side = T.FrontSide): T.MeshBasicMaterial => new T.MeshBasicMaterial({
  color: HOT, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, side,
});

/** Plain red, so it shows on bright sand. */
const warning = (side: T.Side = T.FrontSide): T.MeshBasicMaterial => new T.MeshBasicMaterial({
  color: 0xff1e08, transparent: true, depthWrite: false, side,
});

export class GunView {
  readonly root = new T.Group();
  private readonly gun = new T.Group();
  private readonly barrels: T.Mesh;
  private readonly heat = { value: 0 };
  private readonly ash = { value: 0 };
  private readonly hurt = { value: 0 };
  private readonly line = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), warning());
  private readonly shells: T.Group[] = [];
  private readonly marks: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [];
  private spin = 0;

  constructor(shared: Uniforms) {
    const metal = (uniforms: Uniforms): T.ShaderMaterial => new T.ShaderMaterial({
      vertexShader: rigidVertex, fragmentShader: rattlesnakeJakeFragment, vertexColors: true, side: T.DoubleSide, uniforms: { ...shared, ...uniforms },
    });
    const iron = metal({ heat: this.heat, ash: this.ash, hurt: this.hurt });
    this.barrels = new T.Mesh(barrelGeometry(), iron);
    this.gun.add(new T.Mesh(gunGeometry(), iron), this.barrels);
    this.root.add(this.gun, this.line);
    const shell = shellGeometry(), brass = metal({ hurt: { value: 0 } });
    const trail = new T.ConeGeometry(1, TRAIL, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -TRAIL / 2 - 1.2), fire = light(0.42, T.DoubleSide);
    const glow = new T.SphereGeometry(1.7, 12, 8), haze = light(0.26);
    // The aiming mark takes one more.
    const ring = new T.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i <= SHELLS; i++) {
      const mark = new T.Mesh(ring, warning(T.DoubleSide));
      mark.renderOrder = 2;
      this.marks.push(mark);
      this.root.add(mark);
      if (i === SHELLS) break;
      const group = new T.Group();
      group.add(new T.Mesh(shell, brass), new T.Mesh(trail, fire), new T.Mesh(glow, haze));
      group.scale.setScalar(SHELL);
      this.shells.push(group);
      this.root.add(group);
    }
  }

  update(jake: RattlesnakeJake, alpha: number, dt: number): void {
    const { gun, line } = this, { spine, phase } = jake, { aim, sinceShot, broken } = jake.gun;
    const kick = Math.exp(-sinceShot * 7);
    gun.visible = phase !== 'dead';
    this.heat.value = broken ? 0 : 0.3 + 1.1 * aim + 1.6 * kick;
    this.ash.value = Number(broken);
    this.hurt.value = Math.exp(-jake.tail.sinceHit * 9);
    spine.at(LENGTH, _root, spine.shown);
    _way.lerpVectors(jake.gun.before, jake.gun.way, alpha).normalize();
    gun.quaternion.setFromUnitVectors(Z, _way);
    // It rattles while it lines up a shot, and kicks when it fires.
    this.spin += dt * (2 + 26 * aim + 18 * kick) * Number(!broken);
    gun.rotateZ(aim * 0.14 * Math.sin(this.spin * 9));
    gun.scale.setScalar(spine.girth);
    gun.position.copy(_root).addScaledVector(_way, -3.2 * kick);
    this.barrels.rotation.z = broken ? 0.4 : this.spin;
    this.barrels.position.z = broken ? -2.5 : 0;

    line.visible = aim > 0;
    const muzzle = _root.addScaledVector(_way, GUN * spine.girth);
    const sight = this.marks[SHELLS]!, reach = this.land(sight, muzzle, _way, jake.gun.aim * 0.9, 9 - 5 * aim);
    if (line.visible) {
      line.position.copy(muzzle);
      line.quaternion.copy(gun.quaternion);
      const wide = 0.05 + 0.2 * aim * aim;
      line.scale.set(wide, wide, reach);
      line.material.opacity = 0.2 + 0.6 * aim * aim;
    }
    jake.shells.all.forEach((shell, i) => this.fly(shell, i, alpha, dt));
  }

  private fly(shell: Shell, i: number, alpha: number, dt: number): void {
    const group = this.shells[i]!, mark = this.marks[i]!;
    group.visible = shell.alive;
    mark.visible = false;
    if (!shell.alive) return;
    group.position.lerpVectors(shell.previous, shell.position, alpha);
    _way.copy(shell.velocity).normalize();
    group.quaternion.setFromUnitVectors(Z, _way);
    group.rotateZ(shell.age * 7);
    group.children[1]!.scale.set(1, 1, Math.min(1, damp(0.05, 1, 5, shell.age)));
    const away = this.land(mark, group.position, _way, 0.85, 1);
    // It closes in as the shell comes down.
    const left = away / Math.max(1, shell.velocity.length());
    mark.scale.setScalar(4 + Math.min(9, left * 8) + 0.4 * Math.sin(shell.age * 30 + dt));
  }

  /** Puts `mark` where a shot from `from` along `way` meets the sand. Returns how far off that is (m). */
  private land(mark: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>, from: T.Vector3, way: T.Vector3, strength: number, size: number): number {
    const far = way.y < -0.03 ? from.y / -way.y : Infinity;
    mark.visible = strength > 0 && far < 330;
    if (mark.visible) {
      mark.position.set(from.x + way.x * far, 0.12, from.z + way.z * far);
      mark.scale.setScalar(size);
      mark.material.opacity = strength;
    }
    return Math.min(far, 330);
  }
}
