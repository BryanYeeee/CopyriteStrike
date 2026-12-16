import type { AbilityModule } from '../types';

/** Movement the elements add on their own (jet, hover, ice). Empty until those land. */
export class ElementMotion implements AbilityModule {
  readonly id = '4v4t4r.motion';

  init(): void {}
  fixedUpdate(): void {}
  dispose(): void {}
}
