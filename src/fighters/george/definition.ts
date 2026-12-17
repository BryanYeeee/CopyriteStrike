// George Pig: a small, chaotic mud-and-recoil fighter who bounces instead of running
// (docs/characters/george-pig.md). His moves arrive task by task; for now he is the movement
// profile, the bunny-hop run and his look.
import { createPortraitSubject } from '../../presentation/portraitSubject';
import type { FighterDefinition } from '../types';
import { GEORGE_RULES } from './actionRules';
import { GeorgeBody } from './GeorgeBody';
import { RemoteGeorgeEffects } from './RemoteGeorgeEffects';
import { GeorgePresenter } from './GeorgePresenter';
import { BunnyHopAbility } from './hop/BunnyHopAbility';
import { GroundPatchesAbility } from './mud/GroundPatchesAbility';
import { MudAbility } from './mud/MudAbility';
import { DinoSmashAbility } from './dino/smash/DinoSmashAbility';
import { createDinoPortraitSubject } from './dino/dinoPortrait';
import { GEORGE_DINO_UI, GEORGE_UI } from './hud';
import { CryAbility } from './cry/CryAbility';
import { DashAbility } from './dash/DashAbility';
import { DinoAttacksAbility } from './dino/attacks/DinoAttacksAbility';
import { DinoModeAbility } from './dino/DinoModeAbility';
import { MeteorAbility } from './meteor/MeteorAbility';
import { OinkAbility } from './oink/OinkAbility';
import { GEORGE_COLORS, georgeParts } from './look';
import { hopSection } from './hop/tuning';
import { mudSection } from './mud/tuning';
import { dinoSection } from './dino/tuning';
import { dinoAttackSection } from './dino/attacks/tuning';

export const george: FighterDefinition = {
  id: 'george',
  displayName: 'George Pig',
  ui: GEORGE_UI,
  forms: { dino: { ui: GEORGE_DINO_UI, createPortraitSubject: createDinoPortraitSubject } },
  body: { radius: 0.42, standingHeight: 1.45, lowHeight: 0.85, tetherOrigin: 0.95 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: {
    ground: {
      runSpeed: 6.5, sprintSpeed: 22, groundAccel: 70, sprintAccel: 40, groundDecel: 55,
      groundTurnGrip: 80, rotationSpeed: 1080,
    },
    air: {
      gravity: 30, fallGravityMultiplier: 1.6, jumpCutGravityMultiplier: 2.2, maxFallSpeed: 50,
      jumpVelocity: 12, maxAirJumps: 1, airJumpVelocity: 11.5, airJumpRedirect: 0.8,
      airJumpBoost: 2, airAccel: 38, airControl: 0.7, airFriction: 0.3, coyoteTime: 0.12,
    },
    slide: {
      slideMinEntrySpeed: 4, slideEntryBoost: 9, slideBoostMaxSpeed: 28, slideBoostCooldown: 0.6,
      slideFriction: 5, slideSteering: 45, slideMaxDuration: 1.6, slideExitSpeed: 5,
      slideJumpVelocity: 12, slideJumpBoost: 4,
    },
    roll: {
      rollSpeed: 26, rollDuration: 0.22, rollRampTime: 0.02, rollSteering: 35,
      rollRecoveryTime: 0.12, airRollSpeed: 22, airRollDownSpeed: 4, airRollDuration: 0.18,
    },
  },
  actions: { rules: GEORGE_RULES, busy: ['roll', 'airRoll', 'george.transform'] },
  abilities: {
    primary: () => new MudAbility(),
    secondary: () => new OinkAbility(),
    d1: () => new CryAbility(),
    d2: () => new DashAbility(),
    d3: () => new MeteorAbility(),
    d4: () => new DinoModeAbility(),
  },
  passives: [
    () => new GeorgeBody(), () => new GroundPatchesAbility(), () => new BunnyHopAbility(),
    () => new DinoAttacksAbility(), () => new DinoSmashAbility(),
  ],
  createPortraitSubject: (height) => createPortraitSubject(
    georgeParts(), GEORGE_COLORS.yellow, height,
  ),
  createPresenter: (ctx) => new GeorgePresenter(ctx),
  createRemoteEffects: (ctx) => new RemoteGeorgeEffects(ctx),
  remotePresenterSections: [hopSection, mudSection, dinoSection, dinoAttackSection],
};
