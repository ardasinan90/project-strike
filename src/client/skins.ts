/**
 * Apparence 3D de chaque skin : uniquement des couleurs et des accessoires
 * du même personnage de base. Aucune incidence sur le gameplay.
 */
import { CharacterLook, PLAYER_LOOK } from './render/character';

const base = (over: Partial<CharacterLook>): CharacterLook => ({ ...PLAYER_LOOK, ...over });

export const SKIN_LOOKS: Record<string, CharacterLook> = {
  shadow: base({ suit: 0x101217, armor: 0x20232b, accent: 0xff2638, skin: 0x17191e, headgear: 'hood', mask: true, headphones: false, eyes: 0xff2038, limbLights: true, cloak: true, shoulderStyle: 'angular', backRig: true }),
  phoenix: base({ suit: 0x30130f, armor: 0xa92a19, accent: 0xff762b, headgear: 'helmet', visor: 0xff6a00, mask: false, headphones: false, pattern: 'ember', trim: 0xffb05a, limbLights: true, chestCore: true, shoulderStyle: 'angular', helmetStripe: true, spikes: true }),
  frost: base({ suit: 0xcbd8e4, armor: 0xf0f5fa, accent: 0x50caff, skin: 0xd9b8a0, headgear: 'helmet', visor: 0x1f7ad6, mask: false, headphones: false, trim: 0x9fb3c4, scarf: true, backRig: true, shoulderStyle: 'heavy', helmetStripe: true }),
  cyber: base({ suit: 0x101019, armor: 0x252338, accent: 0xb35cff, headgear: 'helmet', visor: 0x7a2cff, mask: false, headphones: false, pattern: 'circuit', limbLights: true, chestCore: true, shoulderStyle: 'angular', helmetStripe: true }),
  ghost: base({ suit: 0x343b44, armor: 0x69717a, accent: 0xc8d4df, headgear: 'hood', skull: true, mask: false, headphones: false, trim: 0x9ba7b1, cloak: true, utilityPouches: true, shoulderStyle: 'standard' }),
  viper: base({ suit: 0x293a25, armor: 0x465b2b, accent: 0xb4e34c, skin: 0x8a6448, headgear: 'helmet', mask: true, gasMask: true, headphones: true, pattern: 'camo', trim: 0x81934b, utilityPouches: true, backRig: true }),
  titan: base({ suit: 0x111317, armor: 0x282b30, accent: 0xffca43, headgear: 'helmet', visor: 0xffb020, mask: false, headphones: false, trim: 0xe2b53c, heavy: true, shoulderStyle: 'heavy', backRig: true, chestCore: true, helmetStripe: true }),
  spectre: base({ suit: 0x0b0d16, armor: 0x1d2032, accent: 0x7df5ff, headgear: 'hood', eyes: 0xa16cff, mask: true, headphones: false, holo: true, limbLights: true, cloak: true, chestCore: true, shoulderStyle: 'angular' }),
  elite: base({ suit: 0x11151c, armor: 0x252b35, accent: 0xff3434, headgear: 'helmet', visor: 0xd61818, mask: false, headphones: true, trim: 0xb92b31, limbLights: true, utilityPouches: true, shoulderStyle: 'angular', helmetStripe: true, backRig: true }),
  dragon: base({ suit: 0x0b0b0e, armor: 0x17191d, accent: 0xffb52e, headgear: 'helmet', visor: 0xff9a00, mask: false, headphones: false, trim: 0xe6a923, heavy: true, horns: true, pattern: 'dragon', spikes: true, shoulderStyle: 'heavy', backRig: true, chestCore: true, helmetStripe: true }),
};

export const lookFor = (skinId: string | null): CharacterLook => (skinId && SKIN_LOOKS[skinId]) || PLAYER_LOOK;
