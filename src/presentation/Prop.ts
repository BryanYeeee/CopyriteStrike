// A prop that leaves a character and comes back (docs/characters/j-christ.md §5). Render only: it
// reads sim state and events, and sim code never touches it. World-space; the owner adds
// `root` to the scene. Three modes, with blended hand-offs so nothing ever pops:
//   held(socket, …)  follows a presenter socket
//   free()           the owner places it each frame with `place`
// and independently, `hide(fade)` / `show(fade)` scale it out and in.
import * as THREE from 'three';

export type SocketName = 'handL' | 'handR' | 'chest' | 'back';

/** Where sockets come from: a presenter. */
export interface SocketSource {
  getSocketFrame?(name: SocketName, pos: THREE.Vector3, quat: THREE.Quaternion): boolean;
}

export interface HeldOptions {
  /** From the socket, in the socket's frame (m). */
  offset?: readonly [number, number, number];
  /** XYZ Euler relative to the socket (rad). */
  rotation?: readonly [number, number, number];
  scale?: number;
  /** Seconds to blend in from wherever it is now. 0 snaps. */
  blendTime?: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _local = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _offset = new THREE.Vector3();

interface Transform {
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  scale: number;
}

const transform = (): Transform => ({
  position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: 1,
});

export class Prop {
  /** The prop itself: add this to the scene. Put the model in `content`. */
  readonly root = new THREE.Group();
  readonly content = new THREE.Group();
  private mode: 'held' | 'free' = 'free';
  private socket: SocketName = 'handR';
  private source: SocketSource | null = null;
  private options: Required<HeldOptions> = {
    offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1, blendTime: 0,
  };
  /** Where the current mode wants it. */
  private readonly target = transform();
  /** Where it was when the mode last changed. */
  private readonly from = transform();
  private blend = 1;
  private blendTime = 0;
  private placed = false;
  /** 0 hidden … 1 shown. */
  private visible = 1;
  private visibleGoal = 1;
  private fadeTime = 0;

  constructor() {
    this.root.add(this.content);
  }

  get isHeld(): boolean {
    return this.mode === 'held';
  }

  /** 0..1: how far the blend into the current mode has run. */
  get settled(): number {
    return this.blend;
  }

  held(source: SocketSource, socket: SocketName, options: HeldOptions = {}): void {
    this.begin();
    this.mode = 'held';
    this.source = source;
    this.socket = socket;
    this.options = {
      offset: options.offset ?? [0, 0, 0],
      rotation: options.rotation ?? [0, 0, 0],
      scale: options.scale ?? 1,
      blendTime: options.blendTime ?? 0,
    };
    this.blendTime = this.options.blendTime;
  }

  free(blendTime = 0): void {
    this.begin();
    this.mode = 'free';
    this.blendTime = blendTime;
  }

  /** In free mode, where it is now. */
  place(position: THREE.Vector3, quaternion: THREE.Quaternion, scale = 1): void {
    this.target.position.copy(position);
    this.target.quaternion.copy(quaternion);
    this.target.scale = scale;
    if (!this.placed) this.snap(true);
  }

  hide(fadeTime = 0): void {
    this.visibleGoal = 0;
    this.fadeTime = fadeTime;
    if (fadeTime <= 0) this.visible = 0;
  }

  show(fadeTime = 0): void {
    this.visibleGoal = 1;
    this.fadeTime = fadeTime;
    if (fadeTime <= 0) this.visible = 1;
  }

  get shown(): boolean {
    return this.visibleGoal === 1;
  }

  /** Jumps to the target at once, with no blend (and `false` forgets where it was). */
  snap(placed = false): void {
    this.blend = 1;
    this.placed = placed;
  }

  update(frameDt: number): void {
    if (this.mode === 'held') this.readSocket();
    if (this.visible !== this.visibleGoal) {
      const step = this.fadeTime > 0 ? frameDt / this.fadeTime : 1;
      this.visible = this.visibleGoal > this.visible
        ? Math.min(1, this.visible + step) : Math.max(0, this.visible - step);
    }
    this.root.visible = this.visible > 0 && this.placed;
    if (!this.root.visible) return;

    if (this.blend < 1) {
      this.blend = this.blendTime > 0 ? Math.min(1, this.blend + frameDt / this.blendTime) : 1;
    }
    const k = ease(this.blend);
    this.root.position.lerpVectors(this.from.position, this.target.position, k);
    this.root.quaternion.slerpQuaternions(this.from.quaternion, this.target.quaternion, k);
    const scale = (this.from.scale + (this.target.scale - this.from.scale) * k) * ease(this.visible);
    this.root.scale.setScalar(Math.max(scale, 1e-4));
  }

  dispose(): void {
    this.root.removeFromParent();
  }

  /** Remembers where it is, so the next mode blends from there. */
  private begin(): void {
    this.from.position.copy(this.root.position);
    this.from.quaternion.copy(this.root.quaternion);
    this.from.scale = this.root.scale.x / Math.max(ease(this.visible), 1e-4);
    this.blend = 0;
  }

  private readSocket(): void {
    const o = this.options;
    if (!this.source?.getSocketFrame?.(this.socket, _pos, _quat)) return;
    _offset.set(...o.offset).applyQuaternion(_quat);
    this.target.position.copy(_pos).add(_offset);
    _local.setFromEuler(_euler.set(...o.rotation));
    this.target.quaternion.copy(_quat).multiply(_local);
    this.target.scale = o.scale;
    // A prop that has never been shown has nowhere to blend from.
    if (!this.placed) this.snap(true);
  }
}
