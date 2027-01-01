// Draws the tail gun: its sleeves and spinning barrels, the line it draws on the player before it
// fires, and the rocket tubes that break out of it when he is enraged. Render only.
import * as T from 'three';
import { GUN, LENGTH } from './anatomy';
import { barrelGeometry, gunGeometry, launcherGeometry } from './gearMesh';
import type { RattlesnakeJake } from './RattlesnakeJake';
import { rattlesnakeJakeFragment, rigidVertex } from './rattlesnakeJakeShader';
import { flame, halo, ShotsView, VENOM } from './ShotsView';

type Uniforms = Record<string, T.IUniform>;
const Z = new T.Vector3(0, 0, 1);
/** How long the tubes take to burst out (s). */
const SPROUT = 0.45;
const _way = new T.Vector3(), _root = new T.Vector3();

export class GunView {
  readonly root = new T.Group();
  private readonly gun = new T.Group();
  private readonly barrels: T.Mesh;
  private readonly launcher: T.Mesh;
  private readonly flame = new T.Mesh(new T.ConeGeometry(2.3, 9, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, GUN + 3.6), flame(VENOM, 0.4));
  private readonly halo = halo(VENOM, 20, 0.5);
  private readonly heat = { value: 0 };
  private readonly ash = { value: 0 };
  private readonly hurt = { value: 0 };
  private readonly venom = { value: 0 };
  private readonly line = new T.Mesh(
    new T.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    new T.MeshBasicMaterial({ color: 0xff1e08, transparent: true, depthWrite: false }),
  );
  private readonly shots: ShotsView;
  private spin = 0;
  /** Seconds since the tubes burst out. */
  private sprouted = 0;

  constructor(shared: Uniforms) {
    const metal = (uniforms: Uniforms): T.ShaderMaterial => new T.ShaderMaterial({
      vertexShader: rigidVertex, fragmentShader: rattlesnakeJakeFragment, vertexColors: true, side: T.DoubleSide, uniforms: { ...shared, ...uniforms },
    });
    const iron = metal({ heat: this.heat, ash: this.ash, hurt: this.hurt, venom: this.venom });
    this.barrels = new T.Mesh(barrelGeometry(), iron);
    this.launcher = new T.Mesh(launcherGeometry(), iron);
    this.halo.position.z = GUN * 0.6;
    this.gun.add(new T.Mesh(gunGeometry(), iron), this.barrels, this.launcher, this.flame, this.halo);
    this.shots = new ShotsView((venom) => metal({ hurt: { value: 0 }, venom: { value: venom } }));
    this.root.add(this.gun, this.line, this.shots.root);
  }

  update(jake: RattlesnakeJake, size: number, alpha: number, dt: number): void {
    const { gun, line } = this, { spine, phase, armed } = jake, { aim, sinceShot, broken } = jake.gun;
    const kick = Math.exp(-sinceShot * 7);
    this.sprouted = armed ? this.sprouted + dt : 0;
    // They overshoot, then settle.
    const out = Math.min(1, this.sprouted / SPROUT), grown = armed ? 1 + 0.5 * Math.exp(-out * 3) * Math.sin(out * 7) * (1 - out) - (1 - out) ** 3 : 0;
    const flare = armed ? Math.exp(-this.sprouted * 2.2) : 0;
    gun.visible = phase !== 'dead';
    this.venom.value = broken ? 0 : Math.max(grown, jake.change * 0.5);
    this.heat.value = broken ? 0 : 0.3 + 1.1 * aim + 1.6 * kick + 0.7 * grown + 3 * flare;
    this.ash.value = Number(broken);
    this.hurt.value = Math.exp(-jake.tail.sinceHit * 9);
    spine.at(LENGTH, _root, spine.shown);
    _way.lerpVectors(jake.gun.before, jake.gun.way, alpha).normalize();
    gun.quaternion.setFromUnitVectors(Z, _way);
    // It rattles while it lines up a shot, and harder while it is being remade; it kicks when it fires.
    const changing = phase === 'enrage' && !broken ? jake.change : 0;
    this.spin += dt * (2 + 26 * aim + 18 * kick + 5 * grown + 34 * changing) * Number(!broken);
    gun.rotateZ(Math.max(aim * 0.14, changing * 0.2) * Math.sin(this.spin * 9));
    gun.scale.setScalar(spine.girth);
    gun.position.copy(_root).addScaledVector(_way, -3.2 * kick);
    this.barrels.rotation.z = broken ? 0.4 : this.spin;
    this.barrels.position.z = broken ? -2.5 : 0;
    this.launcher.visible = this.flame.visible = this.halo.visible = armed;
    if (armed) {
      const flicker = 0.85 + 0.15 * Math.sin(this.spin * 23);
      this.launcher.scale.set(Math.max(0.05, grown), Math.max(0.05, grown), 1);
      this.launcher.rotation.z = -this.spin * 0.12;
      this.flame.scale.set(1, 1, 1).multiplyScalar(0.001 + grown).setZ(1);
      this.flame.material.opacity = (0.28 + 0.4 * aim + flare) * flicker;
      this.halo.material.uniforms.size!.value = 21 + 5 * aim + 26 * flare;
      this.halo.material.uniforms.strength!.value = (0.42 + 0.3 * aim + 0.58 * flare) * flicker;
    }

    const muzzle = _root.addScaledVector(_way, GUN * spine.girth);
    const reach = this.shots.update(jake, muzzle, _way, size, alpha);
    // A rocket needs no line: the mark under their feet says who it is for.
    line.visible = aim > 0 && !jake.enraged;
    if (!line.visible) return;
    line.position.copy(muzzle);
    line.quaternion.copy(gun.quaternion);
    const wide = 0.05 + 0.2 * aim * aim;
    line.scale.set(wide, wide, reach);
    line.material.opacity = 0.2 + 0.6 * aim * aim;
  }
}
