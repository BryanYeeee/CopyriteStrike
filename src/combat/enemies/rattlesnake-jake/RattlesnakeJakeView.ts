// Draws Rattlesnake Jake: body, head, hat, the shield round his head and his shadow. His gun and
// its shells are in GunView. It reads the sim and changes nothing.
import * as T from 'three';
import { clamp, damp } from '../../../core/math';
import { BELTS, HEAD } from './anatomy';
import { bodyGeometry, shadowGeometry } from './bodyMesh';
import { hatGeometry } from './gearMesh';
import { GunView } from './GunView';
import { EYES, fangGeometry, headGeometry, HINGE, jawGeometry, LOW, ROOTS, SKULL, tongueGeometry } from './headMesh';
import { chinUp, jawRoom } from './jawRoom';
import { NeckBend } from './neckBend';
import { DYING, type RattlesnakeJake } from './RattlesnakeJake';
import type { Pose, Spine } from './Spine';
import {
  auraFragment, auraVertex, bodyVertex, glareFragment, glareVertex, rattlesnakeJakeFragment, rigidVertex, SAMPLES, shadowFragment, shadowVertex,
  SPACING, spineTexture,
} from './rattlesnakeJakeShader';

/** How long the shield takes to fly apart (s). */
const SHATTER = 0.9;
/** How far he turns his head to keep his eyes on the player (rad): to the side, and up or down. */
const TURN = 0.7, NOD = 0.55;
const _at = new T.Vector3(), _way = new T.Vector3(), _up = new T.Vector3(), _side = new T.Vector3(), _m = new T.Matrix4(), _q = new T.Quaternion(), _top = new T.Vector3();
const Y = new T.Vector3(0, 1, 0);

export class RattlesnakeJakeView {
  readonly root = new T.Group();
  private readonly spine = spineTexture();
  private readonly shared = {
    night: { value: 0 }, clock: { value: 0 }, hurt: { value: 0 }, fury: { value: 0 }, heat: { value: 1 }, ash: { value: 0 },
    surge: { value: 0 }, smoulder: { value: 0 },
    power: { value: 1 }, end: { value: 0 }, spine: { value: this.spine }, belts: { value: BELTS.map(() => new T.Vector3(1, 0, 1)) },
  };
  private readonly rigid = new T.ShaderMaterial({
    vertexShader: rigidVertex, fragmentShader: rattlesnakeJakeFragment, vertexColors: true, side: T.DoubleSide,
    // Only the head goes red when it is hit.
    uniforms: this.shared,
  });
  private readonly head = new T.Group();
  private readonly neck = new NeckBend();
  private readonly jaw = new T.Mesh(jawGeometry(), this.rigid);
  private readonly fangs = new T.Mesh(fangGeometry(), this.rigid);
  private readonly tongue = new T.Mesh(tongueGeometry(), this.rigid);
  private readonly glare = { size: { value: 1 }, strength: { value: 1 } };
  private readonly aura = new T.Mesh(new T.IcosahedronGeometry(1, 5), new T.ShaderMaterial({
    vertexShader: auraVertex, fragmentShader: auraFragment, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      clock: this.shared.clock, power: this.shared.power, struck: { value: new T.Vector3() }, since: { value: 9 }, burst: { value: 0 },
    },
  }));
  private readonly gun = new GunView(this.shared);
  /** Where he is looking, off straight ahead. */
  private turn = 0;
  private nod = 0;

  constructor() {
    const body = new T.Mesh(bodyGeometry(), new T.ShaderMaterial({
      vertexShader: bodyVertex, fragmentShader: rattlesnakeJakeFragment, vertexColors: true,
      uniforms: { ...this.shared, hurt: { value: 0 } },
    }));
    const shadow = new T.Mesh(shadowGeometry(), new T.ShaderMaterial({
      vertexShader: shadowVertex, fragmentShader: shadowFragment, transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: this.shared,
    }));
    this.jaw.name = 'jaw';
    this.jaw.position.set(...HINGE);
    this.fangs.position.set(...ROOTS);
    this.tongue.position.set(0, -0.08, 0.3);
    const hat = new T.Mesh(hatGeometry(), this.rigid);
    hat.position.set(0, 1.075 * LOW - 0.05, -0.1);
    hat.rotation.set(-0.03, 0, -0.05);
    this.head.add(new T.Mesh(headGeometry(), this.rigid), this.jaw, this.fangs, this.tongue, hat);
    const disc = new T.PlaneGeometry(2, 2), burn = new T.ShaderMaterial({
      vertexShader: glareVertex, fragmentShader: glareFragment, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: this.glare,
    });
    for (const [x, y, z] of EYES) {
      const eye = new T.Mesh(disc, burn);
      eye.position.set(x * 1.08, y, z + 0.16);
      eye.renderOrder = 2;
      this.head.add(eye);
    }
    this.aura.renderOrder = 3;
    this.root.add(body, shadow, this.head, this.aura, this.gun.root);
    this.root.traverse((o) => { o.frustumCulled = false; });
    this.root.visible = false;
  }

  /** Hands the line of his body to the GPU, the neck bent to meet his head. Call once the head is placed. */
  private drawSpine(spine: Spine, pose: Pose): void {
    const data = this.spine.image.data as Float32Array, { head, neck } = this;
    neck.aim(spine, head.position, _way.set(0, 0, 1).applyQuaternion(head.quaternion), head.scale.z, pose);
    for (let i = 0; i < SAMPLES; i++) {
      const back = i * SPACING;
      spine.at(back, _at, pose);
      neck.place(back, _at);
      data[i * 4] = _at.x;
      data[i * 4 + 1] = _at.y;
      data[i * 4 + 2] = _at.z;
      data[i * 4 + 3] = spine.radius(back) * neck.thickness(back);
    }
    this.spine.needsUpdate = true;
  }

  /** Something bounced off the shield at `(x, y, z)`. */
  block(x: number, y: number, z: number): void {
    const { struck, since } = this.aura.material.uniforms;
    (struck!.value as T.Vector3).set(x, y, z);
    since!.value = 0;
  }

  update(jake: RattlesnakeJake, alpha: number, dt: number, night: boolean): void {
    this.root.visible = jake.alive;
    if (!jake.alive) return;
    const { shared, head } = this, { spine, phase } = jake, pose = spine.interpolate(alpha);
    const dying = phase === 'dead' ? Math.min(1, jake.time / DYING) : 0;
    const hunting = phase === 'warn' || phase === 'rush' || phase === 'enrage';
    shared.surge.value = jake.surge;
    shared.smoulder.value = phase === 'enrage' ? 1.6 : damp(shared.smoulder.value, jake.change < 1 ? 0 : 0.7, 2, dt);
    shared.night.value = Number(night);
    shared.clock.value += dt;
    shared.end.value = jake.end;
    shared.hurt.value = Math.max(Math.exp(-jake.head.sinceHit * 9), dying * (0.6 + 0.4 * Math.sin(jake.time * 40)));
    shared.fury.value = damp(shared.fury.value, hunting ? 1 : jake.enraged && phase !== 'stunned' ? 0.75 : 0, 6, dt);
    shared.power.value = damp(shared.power.value, jake.beltsLeft / BELTS.length, 4, dt);
    jake.belts.forEach((belt, i) => {
      shared.belts.value[i]!.set(Number(!belt.defeated && phase !== 'dead'), Math.exp(-belt.sinceHit * 11), belt.left);
    });

    // The head, turned to keep both eyes on the player.
    spine.heading(0, _way, pose);
    _side.crossVectors(Y, _way).normalize();
    _up.crossVectors(_way, _side);
    head.quaternion.setFromRotationMatrix(_m.makeBasis(_side, _up, _way));
    spine.at(0, head.position, pose);
    head.scale.setScalar(HEAD * SKULL * spine.girth);
    _at.subVectors(jake.watched, head.position);
    const ahead = _at.dot(_way), aside = _at.dot(_side), above = _at.dot(_up);
    const looking = phase !== 'stunned' && phase !== 'dead' && phase !== 'erupt' && ahead > -Math.abs(aside) * 0.7;
    this.turn = damp(this.turn, looking ? clamp(Math.atan2(aside, ahead), -TURN, TURN) : 0, 5, dt);
    this.nod = damp(this.nod, looking ? clamp(Math.atan2(-above, Math.hypot(ahead, aside)), -0.2, NOD) * (1 - 0.9 * jake.gape) : 0, 5, dt);
    head.rotateY(this.turn);
    head.rotateX(this.nod);
    if (phase === 'stunned') head.rotateZ(0.12 * Math.sin(jake.time * 5) * Math.exp(-jake.time * 0.4));
    if (phase === 'warn') head.rotateX(0.08 + 0.02 * Math.sin(jake.time * 46));
    if (phase === 'enrage') {
      // He throws his head back and shakes with it.
      head.rotateX(-0.35 * Math.sin(Math.PI * Math.min(1, jake.change * 1.1)) + 0.03 * Math.sin(jake.time * 52));
      head.rotateZ(0.07 * Math.sin(jake.time * 37) * jake.change);
    }
    head.visible = phase !== 'dead' || jake.time < DYING - 0.05;
    const shut = (1 - Math.min(1, jake.gape * 4)) * Number(phase !== 'dead');
    this.jaw.position.y = HINGE[1] + 0.03 * shut;
    // The upper jaw lifts too, so the fangs swing forward.
    head.rotateX(-0.5 * jake.gape * (phase === 'warn' ? 0.7 : 1));
    // Whatever he is looking at, he tips his chin up off the sand, and opens no wider than there is room for.
    const room = Math.max(0, head.position.y / head.scale.y - 0.07);
    for (let i = 0; i < 3; i++) head.rotateX(-chinUp(_top.copy(Y).applyQuaternion(_q.copy(head.quaternion).invert()), room));
    this.jaw.rotation.x = jawRoom(_top.copy(Y).applyQuaternion(_q.copy(head.quaternion).invert()), room, 0.93 * jake.gape);
    // Folded flat along the roof of his mouth until he opens it.
    this.drawSpine(spine, pose);
    const bared = T.MathUtils.smoothstep(this.jaw.rotation.x, 0.25, 0.72);
    this.fangs.rotation.x = 1.42 * (1 - bared);
    this.fangs.scale.setScalar(0.72 + 0.28 * bared);
    const flick = Math.max(0, Math.sin(shared.clock.value * 1.7)) ** 6;
    this.tongue.scale.z = 0.25 + Math.max(0.65 * jake.gape, flick);
    this.tongue.rotation.x = 0.1 + 0.55 * jake.gape + 0.14 * Math.sin(shared.clock.value * 23) * Math.max(flick, jake.gape);
    const alight = phase === 'dead' ? 1 - dying : phase === 'stunned' ? 0.4 : 1;
    this.glare.strength.value = alight * (1 + 1.3 * Number(phase === 'enrage') * jake.change) * (0.75 + 0.75 * shared.fury.value) * (0.92 + 0.08 * Math.sin(shared.clock.value * 9));
    this.glare.size.value = HEAD * spine.girth * (0.5 + 0.28 * shared.fury.value);

    // His shield.
    const { since, burst } = this.aura.material.uniforms;
    since!.value += dt;
    burst!.value = jake.enraged && phase === 'stunned' ? Math.min(1, jake.time / SHATTER) : 0;
    this.aura.visible = !jake.enraged || (phase === 'stunned' && jake.time < SHATTER);
    this.aura.quaternion.copy(head.quaternion);
    this.aura.position.copy(head.position).addScaledVector(_way, HEAD * spine.girth * 0.05).addScaledVector(_up, HEAD * spine.girth * 0.3);
    this.aura.scale.set(2.1, 1.65, 2.5).multiplyScalar(HEAD * spine.girth);
    this.gun.update(jake, jake.shells.size, alpha, dt);
  }
}
