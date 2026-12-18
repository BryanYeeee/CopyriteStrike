// Attachments for the book, flasks and the cross shared by Ascend and Surf.
import type * as THREE from 'three';
import { Prop, type SocketSource } from '../../presentation/Prop';
import type { SwordClock } from './ascend/HolySword';
import type { SurfFeed } from './surf/SurfRider';
import { CrossBoard } from './CrossBoard';
import { createBook, createStrap, FlaskProp } from './props';

const PRAYER_BLEND = 0.15;

export class JChristProps {
  readonly backOffset = [0, -0.3, 0.08] as const;
  swordMorph = 0;
  swordLength = 0;
  swordScale = 1;
  swordTime = 0;
  /** The blade's air charge, 0..1: it burns brighter as it fills. */
  swordCharge = 0;
  private prayer = false;
  private readonly bookParts = createBook();
  readonly book = this.bookParts.prop;
  readonly bookView = this.bookParts.view;
  readonly flask = new FlaskProp();
  /** Flasks in the air, one per slot of the flask ability. */
  readonly flying: FlaskProp[] = Array.from({ length: 10 }, () => new FlaskProp());
  readonly strap = createStrap();
  readonly board = new CrossBoard();
  readonly cross = new Prop();
  swordClock?: SwordClock;
  /** While set, the board's shape; otherwise the cross (0). */
  boardMorph: number | null = null;
  /** What the surf ability tells the board's rider each frame (see SurfRider). */
  readonly surfFeed: SurfFeed = { phase: 'off', mountProgress: 0, resets: 0 };

  constructor(
    private readonly source: SocketSource,
  ) {
    this.cross.content.add(this.board.root);
    this.holdBook(0);
    this.holdFlask(0);
    for (const f of this.flying) f.prop.hide(0);
    this.strap.held(this.source, 'chest', { offset: [0, 0.03, -0.155] });
    this.stowCross(0);
  }

  /** The cross in his right hand, from wherever it is. */
  crossToHand(blendTime: number): void {
    this.cross.held(this.source, 'handR', { offset: [0, 0.45, 0], blendTime });
  }

  /** The cross on his back; blends in from wherever it is. */
  stowCross(blendTime: number): void {
    this.cross.held(this.source, 'back', { offset: this.backOffset, blendTime });
  }

  /** The book in his left hand, cover out; blends in from wherever it is. */
  holdBook(blendTime: number): void {
    if (this.prayer) {
      // Flat against his chest between the heels of his palms, spine down.
      this.book.held(this.source, 'chest', { offset: [0, -0.1, -0.2], rotation: [-0.2, 0, 0], blendTime });
      return;
    }
    this.book.held(this.source, 'handL', {
      offset: [0, -0.1, -0.06], rotation: [0.2, 0, 0], blendTime,
    });
  }

  /** The flask in his right hand, neck in the fist; blends in from wherever it is. */
  holdFlask(blendTime: number): void {
    if (this.prayer) {
      // Hanging at his right hip from a cord.
      this.flask.prop.held(this.source, 'chest', { offset: [0.3, -0.55, 0.02], blendTime });
      return;
    }
    this.flask.prop.held(this.source, 'handR', { offset: [0, -0.14, -0.02], blendTime });
  }

  /**
   * Prayer: the book and flask ride his chest and hip instead of his hands. Only a prop that is
   * in his keeping moves; one in the air is left alone.
   */
  setPrayer(on: boolean): void {
    if (on === this.prayer) return;
    this.prayer = on;
    if (this.book.isHeld) this.holdBook(PRAYER_BLEND);
    if (this.flask.prop.isHeld) this.holdFlask(PRAYER_BLEND);
  }

  /** Respawn: everything back where it lives, with no animation. */
  reset(): void {
    this.holdBook(0);
    this.book.snap();
    this.holdFlask(0);
    this.flask.prop.show(0);
    this.flask.prop.snap();
    for (const f of this.flying) f.prop.hide(0);
    this.boardMorph = null;
    this.swordMorph = 0;
    this.stowCross(0);
    this.cross.snap();
  }

  private get props(): Prop[] {
    return [this.book, this.flask.prop, ...this.flying.map((f) => f.prop), this.strap, this.cross];
  }

  update(frameDt: number, scene: THREE.Object3D | null): void {
    if (scene) {
      for (const prop of this.props) if (prop.root.parent !== scene) scene.add(prop.root);
    }
    this.board.setMorph(this.boardMorph ?? 0, this.swordMorph, this.swordLength, this.swordTime, this.swordScale, this.swordCharge);
    this.flask.update(frameDt);
    for (const f of this.flying) f.update(frameDt);
    this.bookView.update(frameDt);
    for (const prop of this.props) prop.update(frameDt);
  }

  dispose(): void {
    for (const prop of this.props) prop.dispose();
    this.flask.dispose();
    for (const f of this.flying) f.dispose();
    this.board.dispose();
  }
}
