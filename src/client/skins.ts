/**
 * Apparence 3D de chaque skin : uniquement des couleurs et des accessoires
 * du même personnage de base. Aucune incidence sur le gameplay.
 */
import { CharacterLook, PLAYER_LOOK } from './render/character';

const base = (over: Partial<CharacterLook>): CharacterLook => ({ ...PLAYER_LOOK, ...over });

export const SKIN_LOOKS: Record<string, CharacterLook> = {
  shadow: base({ suit: 0x121316, armor: 0x18191c, accent: 0xff1e1e, skin: 0x0c0c0e, headgear: 'hood', mask: true, headphones: false, eyes: 0xff2020, limbLights: true }),
  phoenix: base({ suit: 0x2a1410, armor: 0xb3260f, accent: 0xff7a1a, headgear: 'helmet', visor: 0xff6a00, mask: false, headphones: false, pattern: 'ember', trim: 0xff8a2a, limbLights: true }),
  frost: base({ suit: 0xdfe6ec, armor: 0xf4f7fa, accent: 0x38b6ff, skin: 0xd9b8a0, headgear: 'helmet', visor: 0x1f7ad6, mask: false, headphones: false, trim: 0x9fb3c4 }),
  cyber: base({ suit: 0x111117, armor: 0x1b1b24, accent: 0xa64dff, headgear: 'helmet', visor: 0x7a2cff, mask: false, headphones: false, pattern: 'circuit', limbLights: true }),
  ghost: base({ suit: 0x4a4e52, armor: 0x5b6066, accent: 0x8a9099, headgear: 'hood', skull: true, mask: false, headphones: false }),
  viper: base({ suit: 0x3a4628, armor: 0x2e3a20, accent: 0x9be15d, skin: 0x8a6448, headgear: 'helmet', mask: true, headphones: true, pattern: 'camo' }),
  titan: base({ suit: 0x141416, armor: 0x1d1d20, accent: 0xffc43a, headgear: 'helmet', visor: 0xffb020, mask: false, headphones: false, trim: 0xd6a21e, heavy: true }),
  spectre: base({ suit: 0x0d0e14, armor: 0x161827, accent: 0x6ff0ff, headgear: 'hood', eyes: 0x9a6bff, mask: true, headphones: false, holo: true, limbLights: true }),
  elite: base({ suit: 0x15161a, armor: 0x1c1d22, accent: 0xff2a2a, headgear: 'helmet', visor: 0xd61818, mask: false, headphones: true, trim: 0x8c1010, limbLights: true }),
  dragon: base({ suit: 0x0e0e10, armor: 0x141414, accent: 0xffb020, headgear: 'helmet', visor: 0xff9a00, mask: false, headphones: false, trim: 0xd4a017, heavy: true, horns: true, pattern: 'dragon' }),
};

export const lookFor = (skinId: string | null): CharacterLook => (skinId && SKIN_LOOKS[skinId]) || PLAYER_LOOK;
