// One button, four elements: each slot routes to the current element's handler.
import { Group, InstancedMesh, Mesh, type Object3D } from 'three';
import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../types';
import { ELEMENT_TINT, selection } from './ElementSelection';
import { AVATAR_ICONS } from './icons';
import { ELEMENTS, type Element } from './movementProfiles';
import { PressGesture, type GesturePhase } from '../PressGesture';

export interface ElementMove {
  /** Every tick, whichever element is selected: cooldowns, and anything already thrown. */
  tick?(ctx: AbilityContext, dt: number): void;
  /** Added to the scene. */
  readonly visual?: Object3D;
  update(ctx: AbilityContext, phase: GesturePhase, button: Readonly<ButtonState>, dt: number): void;
  /** True while it is in the middle of something that keeps the button, on any element. */
  captured?(): boolean;
  /** Her element was switched away: drop whatever was being held or cast. */
  cancel?(ctx: AbilityContext): void;
  present?(ctx: PresentContext, frameDt: number): void;
  /** Respawn. */
  reset?(): void;
  status(): Readonly<AbilityStatus>;
}

export type ElementMoves = Record<Element, ElementMove>;

/** An empty slot. */
export function inertMove(element: Element): ElementMove {
  const shown: AbilityStatus = {
    label: '—', cooldown: 0, active: false, icon: AVATAR_ICONS.disabled, tint: ELEMENT_TINT[element],
  };
  return { update() {}, status: () => shown };
}

export abstract class ElementDispatcher implements AbilityModule {
  abstract readonly id: string;
  readonly visual = new Group();
  private readonly gesture = new PressGesture();
  private moves!: ElementMoves;
  private context!: AbilityContext;
  private element: Element = 'air';

  protected abstract createMoves(ctx: AbilityContext): ElementMoves;

  init(ctx: AbilityContext): void {
    this.context = ctx;
    this.moves = this.createMoves(ctx);
    for (const element of ELEMENTS) {
      const { visual } = this.moves[element];
      if (visual) this.visual.add(visual);
    }
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const selected = selection(ctx);
    if (selected.element !== this.element) {
      this.moves[this.element].cancel?.(ctx);
      this.element = selected.element;
    }
    for (const element of ELEMENTS) this.moves[element].tick?.(ctx, dt);
    const phase = this.gesture.update(button, selected.tuning.hold, selected.revision);
    this.current().update(ctx, phase, button, dt);
  }

  status(): Readonly<AbilityStatus> {
    return this.current().status();
  }

  private current(): ElementMove {
    for (const element of ELEMENTS) {
      if (this.moves[element].captured?.()) return this.moves[element];
    }
    return this.moves[selection(this.context).element];
  }

  present(ctx: PresentContext, frameDt: number): void {
    for (const element of ELEMENTS) this.moves[element].present?.(ctx, frameDt);
  }

  reset(): void {
    this.element = 'air';
    this.gesture.reset();
    for (const element of ELEMENTS) this.moves[element].reset?.();
  }

  dispose(): void {
    // Each move owns its visual tree, including effects for unselected elements.
    this.visual.traverse(node => {
      if (!(node instanceof Mesh)) return;
      if (node instanceof InstancedMesh) node.dispose();
      node.geometry.dispose();
      if (Array.isArray(node.material)) {
        for (const material of node.material) material.dispose();
      } else node.material.dispose();
    });
  }
}
