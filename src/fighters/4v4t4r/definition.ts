import { createPortraitSubject } from '../../presentation/portraitSubject';
import type { FighterDefinition } from '../types';
import { FOUR_AVATAR_RULES } from './actionRules';
import { AvatarStateAbility } from './avatar/AvatarStateAbility';
import { ElementMotion } from './ElementMotion';
import { ELEMENT_TINT, ElementSelection } from './ElementSelection';
import { FourAvatarPresenter } from './FourAvatarPresenter';
import { RemoteElementEffects } from './RemoteElementEffects';
import { AVATAR_DECOR } from './hud';
import { WaterField } from './water/WaterField';
import { EarthField } from './earth/EarthField';
import { avatarParts, GOLD } from './look';
import { PrimaryAbility } from './PrimaryAbility';
import { SecondaryAbility } from './SecondaryAbility';
import { SoulSight } from './SoulSight';
import { StanceAbility } from './stance/StanceAbility';
import { TechniqueAbility } from './TechniqueAbility';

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
  // Run in this order: Avatar State claims the mouse, then the switch, before every consumer.
  abilities: {
    d4: () => new AvatarStateAbility(),
    d1: () => new ElementSelection(),
    d2: () => new TechniqueAbility(),
    d3: () => new StanceAbility(),
    secondary: () => new SecondaryAbility(),
    primary: () => new PrimaryAbility(),
  },
  actions: { rules: FOUR_AVATAR_RULES, busy: ['4v4t4r.fireDive'] },
  passives: [() => new WaterField(), () => new EarthField(), () => new ElementMotion(), () => new SoulSight()],
  createPortraitSubject: (height) => createPortraitSubject(avatarParts(), GOLD, height),
  createPresenter: (ctx) => new FourAvatarPresenter(ctx),
  createRemoteEffects: (ctx) => new RemoteElementEffects(ctx),
};
