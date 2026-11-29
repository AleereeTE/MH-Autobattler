/**
 * Animation d'attente des modèles 3D sans animation propre : une respiration (léger gonflement) et un lent
 * balancement, chaque unité à son propre rythme pour que le plateau ne respire pas d'un seul bloc.
 * Calculs purs (testés) : le pion les applique à son modèle à chaque image.
 */

/** ⚠️ Durée d'une respiration, en secondes (elle varie de ±15 % d'une unité à l'autre). */
export const BREATH_SECONDS = 3.2;
/** ⚠️ Gonflement en hauteur au plus fort de la respiration (0,03 = +3 %). */
export const BREATH_AMPLITUDE = 0.03;
/** ⚠️ Balancement latéral maximal, en radians (environ 2°). */
export const SWAY_RADIANS = 0.035;

/** Nombre entre 0 et 1 tiré de la clé d'une unité : toujours le même pour la même unité (pas de hasard). */
export function idlePhase(key: string | number): number {
  let hash = 2166136261;
  for (const char of String(key)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export interface BreathPose {
  /** Échelle en hauteur. */
  readonly scaleY: number;
  /** Échelle en largeur et en profondeur (un peu l'inverse : le volume reste à peu près le même). */
  readonly scaleXZ: number;
  /** Inclinaison latérale, en radians. */
  readonly sway: number;
}

/** Pose de respiration au temps `seconds`, pour une unité de phase `phase` (voir idlePhase). */
export function breathing(seconds: number, phase: number): BreathPose {
  const period = BREATH_SECONDS * (0.85 + 0.3 * phase);
  const angle = (2 * Math.PI * seconds) / period + phase * 2 * Math.PI;
  const breath = Math.sin(angle);
  return {
    scaleY: 1 + BREATH_AMPLITUDE * breath,
    scaleXZ: 1 - (BREATH_AMPLITUDE / 2) * breath,
    sway: SWAY_RADIANS * Math.sin(angle / 2),
  };
}
