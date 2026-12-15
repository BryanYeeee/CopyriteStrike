// The props he carries (docs/j-christ-kit.md §5): where each one rests, and the temporary
// controls that stand in for the abilities until they exist. Render only.
import type * as THREE from 'three';
import { defineSection, num, type SectionValues } from '../../config/params';
import { Prop, type SocketSource } from '../../presentation/Prop';
import { CrossBoard } from './CrossBoard';
import { createBook, createStrap, FlaskProp } from './props';

/** A debug stand-in: the morph goes with Surf Mode (T45). */
export const propsSection = defineSection({
  id: 'props', label: 'Props (debug)', scope: 'fighter', order: 80, collapsed: false,
  params: {
    crossMorph: num('Cross → board', 0, 0, 1, 0.01, undefined, { hint: 'Temporary, until Surf Mode' }),
  },
});

export type PropsTuning = SectionValues<typeof propsSection>;

export class JChristProps {
  private readonly bookParts = createBook();
  readonly book = this.bookParts.prop;
  readonly bookView = this.bookParts.view;
  readonly flask = new FlaskProp();
  /** Flasks in the air, one per slot of the flask ability. */
  readonly flying: FlaskProp[] = Array.from({ length: 10 }, () => new FlaskProp());
  readonly strap = createStrap();
  readonly board = new CrossBoard();
  readonly cross = new Prop();

  constructor(
    private readonly source: SocketSource,
    private readonly tuning: PropsTuning,
  ) {
    this.cross.content.add(this.board.root);
    this.holdBook(0);
    this.holdFlask(0);
    for (const f of this.flying) f.prop.hide(0);
    this.strap.held(this.source, 'chest', { offset: [0, 0.03, -0.155] });
    this.cross.held(this.source, 'back', { offset: [0, -0.3, 0.08] });
  }

  /** The book in his left hand, cover out; blends in from wherever it is. */
  holdBook(blendTime: number): void {
    this.book.held(this.source, 'handL', {
      offset: [0, -0.1, -0.06], rotation: [0.2, 0, 0], blendTime,
    });
  }

  /** The flask in his right hand, neck in the fist; blends in from wherever it is. */
  holdFlask(blendTime: number): void {
    this.flask.prop.held(this.source, 'handR', { offset: [0, -0.14, -0.02], blendTime });
  }

  /** Respawn: everything back where it lives, with no animation. */
  reset(): void {
    this.holdBook(0);
    this.book.snap();
    this.holdFlask(0);
    this.flask.prop.show(0);
    this.flask.prop.snap();
    for (const f of this.flying) f.prop.hide(0);
  }

  private get props(): Prop[] {
    return [this.book, this.flask.prop, ...this.flying.map((f) => f.prop), this.strap, this.cross];
  }

  update(frameDt: number, scene: THREE.Object3D | null): void {
    if (scene) {
      for (const prop of this.props) if (prop.root.parent !== scene) scene.add(prop.root);
    }
    this.board.setMorph(this.tuning.crossMorph);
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
