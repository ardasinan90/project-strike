/**
 * État des commandes d'un joueur (pur, sans DOM) : partagé par le client,
 * qui le remplit depuis le clavier, la souris ou le tactile, et par le serveur,
 * qui rejoue les entrées reçues.
 */
export interface InputState {
  moveX: number; // -1 gauche … +1 droite
  moveY: number; // -1 arrière … +1 avant
  lookYaw: number; // radians accumulés depuis la dernière image
  lookPitch: number;
  fire: boolean;
  ads: boolean;
  sprint: boolean;
  crouch: boolean;
  jump: boolean; // impulsion
  reload: boolean; // impulsion
  toggleCam: boolean; // impulsion
  switchTo: number | null; // impulsion (1, 2)
  cycleWeapon: boolean; // impulsion
  scoreboard: boolean;
  buy: boolean; // impulsion : rouvrir l'armurerie
}

export function createInput(): InputState {
  return {
    moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0,
    fire: false, ads: false, sprint: false, crouch: false,
    jump: false, reload: false, toggleCam: false, switchTo: null, cycleWeapon: false,
    scoreboard: false,
    buy: false,
  };
}

/** Remet à zéro les impulsions après leur lecture par le jeu. */
export function consumeImpulses(i: InputState) {
  i.lookYaw = 0;
  i.lookPitch = 0;
  i.jump = false;
  i.reload = false;
  i.toggleCam = false;
  i.switchTo = null;
  i.cycleWeapon = false;
  i.buy = false;
}
