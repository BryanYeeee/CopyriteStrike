import type { FighterDefinition } from '../types';
import { createPortraitSubject } from '../../presentation/portraitSubject';
import { PALETTE } from '../../render/atmosphere';
import { ConcussiveBlastAbility } from './concussive/ConcussiveBlastAbility';
import { SpiderDroneAbility } from './drone/SpiderDroneAbility';
import { ElectricWebAbility } from './electricWeb/ElectricWebAbility';
import { SPIDASS_DECOR } from './hud';
import { spidassParts } from './look';
import { RemoteWebEffects } from './RemoteWebEffects';
import { SpidassPresenter } from './SpidassPresenter';
import { WallCrawlAbility } from './wallCrawl/WallCrawlAbility';
import { WebBombAbility } from './webBomb/WebBombAbility';
import { WebShooterAbility } from './webShooter/WebShooterAbility';
import { WebSwingAbility } from './webSwing/WebSwingAbility';

export const spidass: FighterDefinition = {
  id: 'spidass',
  displayName: 'Spidass',
  ui: {
    accent: '#e11d2a', accent2: '#1746c9', decor: SPIDASS_DECOR,
    portrait: { height: 1.82, distance: 1.4 },
  },
  body: { radius: 0.4, standingHeight: 2.05, lowHeight: 1, tetherOrigin: 1.55 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: {
    ground: {
      runSpeed: 9, sprintSpeed: 28.2, groundAccel: 70, sprintAccel: 25, groundDecel: 50,
      groundTurnGrip: 94, reverseAngle: 113, rotationSpeed: 900,
    },
    air: {
      gravity: 18, fallGravityMultiplier: 2, jumpCutGravityMultiplier: 3, maxFallSpeed: 90,
      airAccel: 58, jumpVelocity: 8.8, airJumpVelocity: 17.6, airJumpBoost: 3,
    },
    slide: {
      slideEntryBoost: 15, slideBoostMaxSpeed: 36.5, slideFriction: 3.5, slideExitSpeed: 9.3,
      slideJumpVelocity: 13, slideJumpBoost: 9.5,
    },
    roll: { rollSpeed: 48, rollDuration: 0.2, rollSteering: 87, airRollSpeed: 38 },
  },
  abilities: { // order matters: the web line claims LMB before the shooter sees it
    secondary: () => new WebSwingAbility(),
    primary: () => new WebShooterAbility(),
    d1: () => new ElectricWebAbility(),
    d2: () => new ConcussiveBlastAbility(),
    d3: () => new SpiderDroneAbility(),
    d4: () => new WebBombAbility(),
  },
  passives: [() => new WallCrawlAbility()],
  createPortraitSubject: (height) => createPortraitSubject(spidassParts(), PALETTE.accent, height),
  createPresenter: (ctx) => new SpidassPresenter(ctx),
  createRemoteEffects: (ctx, vfx) => new RemoteWebEffects(ctx, vfx),
};
