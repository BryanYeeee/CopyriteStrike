import * as T from 'three';
import type { FighterDefinition, PortraitSubject } from '../../../../fighters/types';
import { makeF, makeJ } from '../../../../fighters/fnj/view/look';
import { createPose, setJoint } from '../../../../presentation/pose';
import { ProceduralRig } from '../../../../presentation/ProceduralRig';
import { type BreakerGrab, ESCAPE_TAPS, GRAB_TIME } from './Breaker';
import { giantGnasher } from './model';
import './breaker.css';

const smooth = T.MathUtils.smoothstep;

/** A separate close-up keeps other enemies and arena columns out of the shot.
 * Each hand carries a full-body fighter rig, leaving gameplay transforms alone. */
export class BreakerCutscene {
  readonly scene = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(44, 1, 0.1, 70);
  private readonly monster = giantGnasher('Breaker', true);
  private readonly jaw = this.monster.getObjectByName('Jaw')!;
  private readonly arms = ['Left', 'Right'].map((side) => {
    const arm = this.monster.getObjectByName(side)!;
    return {
      shoulder: arm.getObjectByName('Grasp shoulder')!,
      forearm: arm.getObjectByName('Grasp forearm')!,
      hand: arm.getObjectByName('Grasp claw')!,
    };
  });
  private readonly pose = createPose();
  private actors: PortraitSubject[] = [];
  private cast = '';
  private readonly hud = document.createElement('div');
  private readonly title = document.createElement('strong');
  private readonly count = document.createElement('b');
  private readonly timer = document.createElement('i');
  private readonly steps = Array.from({ length: ESCAPE_TAPS }, () => document.createElement('span'));
  private readonly key = document.createElement('div');

  constructor(private readonly ui: HTMLElement) {
    const light = new T.DirectionalLight(0xffedcc, 3.2);
    light.position.set(-5, 8, 6);
    const rim = new T.DirectionalLight(0xff2448, 6);
    rim.position.set(2, 4, -4);
    const fill = new T.HemisphereLight(0xdceaff, 0x9f5168, 1.45);
    this.scene.add(this.monster, light, rim, fill);
    this.scene.background = new T.Color(0x460c22);
    this.hud.className = 'breaker-grab';
    this.hud.hidden = true;
    const meter = document.createElement('div');
    meter.className = 'breaker-meter';
    meter.append(...this.steps);
    this.key.className = 'breaker-key';
    this.key.innerHTML = 'Mash <kbd>Space</kbd> to escape';
    const panel = document.createElement('div');
    panel.className = 'breaker-prompt';
    panel.append(this.key, meter, this.count);
    this.hud.append(this.title, this.timer, panel);
    ui.append(this.hud);
  }

  hide(): void {
    if (this.hud.hidden) return;
    this.hud.hidden = true;
    this.ui.classList.remove('in-grab');
  }

  private prepare(def: FighterDefinition): void {
    if (this.cast === def.id) return;
    for (const actor of this.actors) {
      actor.root.removeFromParent();
      actor.dispose();
    }
    this.cast = def.id;
    this.actors = def.id === 'fnj' ? [makeF(), makeJ()] : [def.createPortraitSubject(def.body.standingHeight)];
    this.actors.forEach((actor, i) => {
      const hand = this.arms[i].hand;
      actor.root.scale.divideScalar(hand.scale.x * this.monster.scale.x);
      hand.add(actor.root);
    });
  }

  update(grab: BreakerGrab, def: FighterDefinition, aspect: number): void {
    this.prepare(def);
    this.hud.hidden = false;
    this.ui.classList.add('in-grab');
    const t = grab.time + grab.outro;
    const lift = smooth(t, 0, 0.52),
      tension = grab.time / GRAB_TIME;
    const tap = Math.max(0, 1 - (t - grab.lastTap) / 0.15);
    const finish = smooth(grab.outro, 0, 0.38);
    const escape = grab.result === 'escaped';
    const squeeze = grab.result === 'crushed' ? Math.sin(finish * Math.PI) : 0;
    this.title.textContent = grab.result ? (escape ? 'Escaped!' : 'Crushed!') : 'Breaker grip';
    this.count.textContent = grab.taps + ' / ' + ESCAPE_TAPS;
    this.steps.forEach((step, i) => step.classList.toggle('filled', i < grab.taps));
    this.timer.style.transform = 'scaleX(' + Math.max(0, 1 - tension) + ')';
    this.key.style.transform = 'scale(' + (1 + tap * 0.1) + ')';
    this.hud.dataset.result = grab.result ?? '';
    this.jaw.rotation.x = 0.17 + 0.25 * tension + 0.13 * Math.sin(10 * t) + squeeze * 0.7;
    this.monster.rotation.y = 0.055 * Math.sin(t * 2);
    const duo = this.actors.length === 2;
    this.arms.forEach(({ shoulder, forearm, hand }, i) => {
      const actor = this.actors[i];
      const wave = Math.sin(t * 15 + i * 2);
      shoulder.rotation.set(
        (actor ? -0.49 : 0.12) * lift + 0.025 * wave - 0.045 * tap,
        0.04 - lift * (actor ? 0.26 : 0.11),
        0,
        'YXZ',
      );
      forearm.rotation.set(0, 0, 0);
      hand.quaternion.copy(shoulder.quaternion).invert();
      hand.rotateX(-0.16 - squeeze * 0.16);
      hand.rotateZ(0.09 * wave);
      if (!actor) return;
      const struggle = wave * (0.25 + tap);
      const h = duo ? (i === 0 ? 2.05 : 1.3) : def.body.standingHeight;
      const jump = escape ? finish : 0;
      actor.root.position.set(0.015 + struggle * 0.08, -1.91 - h * 0.44 + 0.065 * wave + jump * 0.9, 1.32 + jump * 3.2);
      actor.root.rotation.set(-0.12 - 0.46 * jump, Math.PI + struggle * 0.22, 0.13 * wave + struggle * 0.18);
      if (actor instanceof ProceduralRig) {
        const pose = this.pose;
        pose.pitch = 0.1 * wave;
        setJoint(pose, 'head', -0.15 + struggle * 0.3, Math.sin(t * 7) * 0.24);
        setJoint(pose, 'upperArmL', 0.42, 0, -1.95 - struggle);
        setJoint(pose, 'upperArmR', 0.42, 0, 1.95 - struggle);
        setJoint(pose, 'foreArmL', 0.8);
        setJoint(pose, 'foreArmR', 0.8);
        setJoint(pose, 'thighL', 0.5 + wave * 0.62);
        setJoint(pose, 'thighR', 0.5 - wave * 0.62);
        setJoint(pose, 'shinL', -0.7 + wave * 0.4);
        setJoint(pose, 'shinR', -0.7 - wave * 0.4);
        actor.apply(pose, 1, 1);
      }
    });
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = 44 + 10 * (1 - lift) - 4 * tension + 6 * tap;
    cam.updateProjectionMatrix();
    const y = 2.4 + lift * 4.7;
    const distance = Math.max(duo ? 7.65 : 6.75, (duo ? 9.6 : 6.8) / aspect);
    const center = duo ? 0 : -1.35;
    cam.position.set(
      center + Math.sin(t * 2) * 0.25 + tap * 0.16,
      y - 0.45,
      9.4 + distance + 1.6 * (1 - lift) - squeeze * 0.55,
    );
    cam.lookAt(center, y - 0.24, 8);
  }

  readonly draw = (webgl: T.WebGLRenderer): void => webgl.render(this.scene, this.camera);
}
