/** Constantes de déplacement, identiques sur PC et mobile (aucun avantage par plateforme). */
export const MOVE = {
  walkSpeed: 5.2,
  sprintSpeed: 7.0,
  crouchSpeed: 2.6,
  adsSpeedFactor: 0.72,
  groundAccel: 60,
  airAccel: 12,
  friction: 10,
  jumpVelocity: 6.6,
  gravity: 20,
  maxFall: 40,
  stepHeight: 0.45,
} as const;

export const BODY = {
  radius: 0.34,
  height: 1.8,
  crouchHeight: 1.3,
  eye: 1.62,
  crouchEye: 1.15,
} as const;

export const PLAYER_MAX_HEALTH = 100;
