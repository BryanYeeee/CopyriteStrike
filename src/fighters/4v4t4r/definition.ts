import { createPortraitSubject } from '../../presentation/portraitSubject';
import type { FighterDefinition } from '../types';
import { ELEMENT_TINT, ElementSelection } from './ElementSelection';
import { FourAvatarPresenter } from './FourAvatarPresenter';
import { SecondaryAbility } from './SecondaryAbility';
import { TechniqueAbility } from './TechniqueAbility';
import { SoulVisionAbility } from './SoulVisionAbility';
import { GangAbility } from './GangAbility';
import { RemoteElementEffects } from './RemoteElementEffects';
import { PrimaryAbility } from './PrimaryAbility';
import { AVATAR_DECOR } from './hud';
import { avatarParts, GOLD } from './look';

// The rig scales uniformly from standingHeight. Keep the capsule and portrait in step.
const SCALE = 1.2;

export const fourAvatar: FighterDefinition = {
  id: '4v4t4r',
  displayName: '4V4T4R',
  tier: 'Unfair Level',
  ui: {
    accent: ELEMENT_TINT.air, accent2: '#fff3df', decor: AVATAR_DECOR,
    portrait: { height: 1.85 * SCALE, distance: 1.55 * SCALE },
  },
  body: { radius: 0.4 * SCALE, standingHeight: 2 * SCALE, lowHeight: 1 * SCALE, tetherOrigin: 1.5 * SCALE },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: {
    ground: { runSpeed: 8, sprintSpeed: 16, groundAccel: 55, sprintAccel: 22, groundTurnGrip: 72 },
    air: { gravity: 18, jumpVelocity: 9, airJumpVelocity: 11, maxAirJumps: 1 },
    slide: { slideJumpVelocity: 9 },
  },
  abilities: {
    d4: () => new ElementSelection(),
    d1: () => new TechniqueAbility(),
    d2: () => new SoulVisionAbility(),
    d3: () => new GangAbility(),
    secondary: () => new SecondaryAbility(),
    primary: () => new PrimaryAbility(),
  },
  createPortraitSubject: (height) => createPortraitSubject(avatarParts(), GOLD, height),
  createPresenter: (ctx) => new FourAvatarPresenter(ctx),
  createRemoteEffects: (ctx) => new RemoteElementEffects(ctx),
};
