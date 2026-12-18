// J Christ: a floaty, ability-driven fighter (docs/characters/j-christ.md). His abilities arrive
// task by task; for now he is the movement profile and his look.
import type { FighterDefinition } from '../types';
import { RemoteFlaskEffects } from './RemoteFlaskEffects';
import { createPortraitSubject } from '../../presentation/portraitSubject';
import { JCHRIST_DECOR } from './hud';
import { AscendAbility } from './ascend/AscendAbility';
import { BreakdanceAbility } from './breakdance/BreakdanceAbility';
import { SurfAbility } from './surf/SurfAbility';
import { BookAbility } from './book/BookAbility';
import { FlaskAbility } from './flask/FlaskAbility';
import { WaterToWineAbility } from './flask/WaterToWineAbility';
import { JCHRIST_RULES } from './actionRules';
import { JChristPresenter } from './JChristPresenter';
import { JCHRIST_COLORS, jchristParts } from './look';
import { ascendSection } from './ascend/tuning';
import { swordSection } from './ascend/swordTuning';
import { waterToWineSection } from './flask/tuning';
import { breakdanceSection } from './breakdance/tuning';
import { surfSection } from './surf/tuning';

export const jchrist: FighterDefinition = {
  id: 'jchrist',
  displayName: 'J Christ',
  ui: {
    accent: '#f2c14e', accent2: '#f5ead0', decor: JCHRIST_DECOR,
    portrait: { height: 1.85, distance: 1.5 },
  },
  body: { radius: 0.4, standingHeight: 2.0, lowHeight: 1.0, tetherOrigin: 1.5 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: {
    ground: {
      runSpeed: 7.5, sprintSpeed: 15, groundAccel: 55, sprintAccel: 18, groundDecel: 40,
      groundTurnGrip: 70, reverseAngle: 140, rotationSpeed: 720,
    },
    air: {
      gravity: 14, fallGravityMultiplier: 1.3, jumpCutGravityMultiplier: 2, maxFallSpeed: 30,
      jumpVelocity: 10, maxAirJumps: 1, airJumpVelocity: 15, airJumpRedirect: 0.8,
      airJumpBoost: 1, airAccel: 40, airControl: 0.75, airFriction: 0.4, coyoteTime: 0.14,
    },
    slide: {
      slideEntryBoost: 6, slideBoostMaxSpeed: 18, slideFriction: 3, slideSteering: 30,
      slideMaxDuration: 1.8, slideExitSpeed: 6, slideJumpVelocity: 11, slideJumpBoost: 3,
    },
    roll: {
      rollSpeed: 24, rollDuration: 0.24, rollSteering: 40, airRollSpeed: 22, airRollDownSpeed: 3,
    },
  },
  actions: { rules: JCHRIST_RULES, busy: ['roll', 'airRoll'], busyExempt: ['toggle'] },
  abilities: {
    // Order matters: the sword claims 1 and 3 before Surf and Breakdance see them.
    d4: () => new AscendAbility(),
    d3: () => new BreakdanceAbility(),
    d1: () => new SurfAbility(),
    d2: () => new WaterToWineAbility(),
    primary: () => new BookAbility(),
    secondary: () => new FlaskAbility(),
  },
  createPortraitSubject: (height) => createPortraitSubject(
    jchristParts(), JCHRIST_COLORS.gold, height,
  ),
  createPresenter: (ctx) => new JChristPresenter(ctx),
  createRemoteEffects: (ctx) => new RemoteFlaskEffects(ctx),
  remotePresenterSections: [ascendSection, swordSection, breakdanceSection, surfSection, waterToWineSection],
};
