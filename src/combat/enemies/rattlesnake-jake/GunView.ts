// Draws the tail gun: its sleeves and spinning barrels, the line it draws on the player before it
// fires, and the flare as the rocket launcher breaks out of it. Render only.
import * as T from 'three';
import { GUN, LENGTH } from './anatomy';
import { barrelGeometry, gunGeometry } from './gearMesh';
import { LauncherView } from './LauncherView';
import type { RattlesnakeJake } from './RattlesnakeJake';
import { rattlesnakeJakeFragment, rigidVertex } from './rattlesnakeJakeShader';
import { halo, ShotsView } from './ShotsView';

type Uniforms = Record<string, T.IUniform>;
/** The burn in his eyes, as it looks spilling out over sky and sand. */
const FLARE = 0xff6412;
const Z = new T.Vector3(0, 0, 1);
/** How long the launcher takes to burst out (s). */
const SPROUT = 0.45;
const _way = new T.Vector3(), _root = new T.Vector3();

export class GunView {
  readonly root = new T.Group();
  private readonly gun = new T.Group();
  private readonly barrels: T.Mesh;
  private readonly launcher: LauncherView;
  /** In the mouth of the gun, and all round it. */
  private readonly flame = halo(FLARE, 6, 0.5);
  private readonly halo = halo(FLARE, 20, 0.2);
  private readonly heat = { value: 0 };
  private readonly ash = { value: 0 };
  private readonly hurt = { value: 0 };
  private readonly line = new T.Mesh(
    new T.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    new T.MeshBasicMaterial({ color: 0xff1e08, transparent: true, depthWrite: false }),
  );
  private readonly shots: ShotsView;
  private spin = 0;
  /** Seconds since the launcher burst out. */
  private sprouted = 0;

  constructor(shared: Uniforms) {
    const metal = (uniforms: Uniforms): T.ShaderMaterial => new T.ShaderMaterial({
      vertexShader: rigidVertex, fragmentShader: rattlesnakeJakeFragment, vertexColors: true, side: T.DoubleSide, uniforms: { ...shared, ...uniforms },
    });
    const iron = metal({ heat: this.heat, ash: this.ash, hurt: this.hurt });
    this.barrels = new T.Mesh(barrelGeometry(), iron);
    this.launcher = new LauncherView(iron);
    this.flame.position.z = GUN + 0.6;
    this.halo.position.z = GUN * 0.5;
    this.gun.add(new T.Mesh(gunGeometry(), iron), this.barrels, this.launcher.root, this.flame, this.halo);
    this.shots = new ShotsView(metal({ hurt: { value: 0 } }));
    this.root.add(this.gun, this.line, this.launcher.steam, this.shots.root);
  }

  update(jake: RattlesnakeJake, size: number, alpha: number, dt: number): void {
    const { gun, line } = this, { spine, phase, armed } = jake, { aim, sinceShot, broken } = jake.gun;
    const kick = Math.exp(-sinceShot * 7);
    this.sprouted = armed ? this.sprouted + dt : 0;
    // They overshoot, then settle.
    const out = Math.min(1, this.sprouted / SPROUT), grown = armed ? 1 + 0.5 * Math.exp(-out * 3) * Math.sin(out * 7) * (1 - out) - (1 - out) ** 3 : 0;
    const flare = armed ? Math.exp(-this.sprouted * 2.2) : 0;
    gun.visible = phase !== 'dead';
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
    this.flame.visible = this.halo.visible = armed;
    gun.updateMatrixWorld();
    this.launcher.update(grown, aim + kick + flare, dt);
    if (armed) {
      const flicker = 0.85 + 0.15 * Math.sin(this.spin * 23);
      this.flame.material.uniforms.size!.value = 4 + 3 * aim + 9 * kick + 8 * flare;
      this.flame.material.uniforms.strength!.value = Math.min(1, 0.6 + 0.4 * aim + kick) * flicker;
      this.halo.material.uniforms.size!.value = 17 + 5 * aim + 28 * flare;
      this.halo.material.uniforms.strength!.value = (0.16 + 0.16 * aim + 0.7 * flare) * flicker;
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
