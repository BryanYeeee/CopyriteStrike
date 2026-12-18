// The two effects that follow his hands and shoulders: the cloud-jump wings and the Water to
// Wine toss. The presenter starts them; this keeps their per-frame glue out of it.
import * as THREE from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { BottleToss } from '../flask/BottleToss';
import type { JChristProps } from '../JChristProps';
import type { WingsTuning } from './rideTuning';
import { Wings } from './Wings';

const _handR = new THREE.Vector3();
const _handL = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _back = new THREE.Quaternion();
const _frame = new THREE.Quaternion();

export class BodyFx {
  readonly wings: Wings;
  readonly toss = new BottleToss();

  constructor(tuning: WingsTuning) {
    this.wings = new Wings(tuning);
  }

  mount(scene: THREE.Object3D): void {
    if (this.wings.root.parent !== scene) scene.add(this.wings.root, this.toss.root);
  }

  /** `interrupted`: a launch, roll, Breakdance or the sword ends the toss early. */
  update(rig: ProceduralRig, props: JChristProps, dt: number, size: number, interrupted: boolean): void {
    // The wings follow the chest, so they lean and turn with the body.
    rig.socketFrame('back', _origin, _back);
    rig.socketFrame('chest', _chest, _frame);
    this.wings.update(dt, _origin, _frame, size);
    if (interrupted) this.toss.cancel(props);
    rig.socket('handR', _handR);
    rig.socket('handL', _handL);
    this.toss.update(dt, props, _handR, _handL, size);
  }

  dispose(): void {
    this.wings.dispose();
    this.toss.dispose();
  }
}
