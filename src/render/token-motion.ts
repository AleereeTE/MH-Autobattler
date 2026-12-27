import type { BoardScene, SceneUnit } from './board-canvas.ts';
import type { Point } from './hex-layout.ts';

/**
 * Mouvement des jetons pendant les attaques : élan, recul du tireur, recul de la cible, esquive et éclatement au K.O.
 * Calculs purs (testés) : `board-canvas.ts` place les jetons avec, `impact-canvas.ts` dessine les effets autour.
 */

/** ⚠️ Élan : part de la distance jusqu'à la cible (les jetons se touchent sans se recouvrir). */
export const LUNGE_REACH = 0.34;
/** ⚠️ Reculs et esquive, en part de la taille d'une case. */
export const SHOT_KICK = 0.14;
export const HIT_RECOIL = 0.15;
export const CRIT_RECOIL = 0.34;
export const DODGE_STEP = 0.4;
/** ⚠️ Éclat blanc sur la cible : discret sur un coup normal, franc sur un critique (0 → 1). */
export const HIT_FLASH = 0.45;
export const CRIT_FLASH = 0.8;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** Élan d'un corps à corps : léger recul pour prendre appui, bond (1 au moment du coup), puis retour. */
export function lungeCurve(phase: number): number {
  if (phase >= 0) return 1 - clamp01(phase);
  const p = phase + 1;
  if (p < 0.55) return -0.22 * Math.sin((Math.PI * Math.max(0, p)) / 0.55);
  return ((p - 0.55) / 0.45) ** 2;
}

/** Recul du tireur au départ du projectile. */
export function kickCurve(phase: number): number {
  return Math.sin(Math.PI * clamp01((phase + 1) / 0.8));
}

/** Recul de la cible : un aller-retour, plus long sur un critique. */
export function recoilCurve(age: number, crit: boolean): number {
  return Math.sin(Math.PI * clamp01(crit ? age : age * 1.5));
}

/** Éclatement au K.O. : le jeton encaisse le coup, puis grossit et s'efface. */
export function burstPose(koAge: number): { readonly scale: number; readonly alpha: number; readonly progress: number } {
  const progress = clamp01((koAge - 0.2) / 0.8);
  return { scale: 1 + 0.35 * progress, alpha: 1 - progress, progress };
}

/** Vecteur de longueur 1 de `from` vers `to` (nul si les deux points sont confondus). */
export function direction(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return length < 1e-6 ? { x: 0, y: 0 } : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/**
 * Centre de chaque jeton, élans et reculs compris.
 * @param centers position de chaque unité sur sa case (ou entre deux cases si elle se déplace)
 * @param size taille d'une case
 */
export function tokenCenters(
  scene: Pick<BoardScene, 'units' | 'strikes'>,
  centers: ReadonlyMap<SceneUnit['key'], Point>,
  size: number,
): Map<SceneUnit['key'], Point> {
  const tokens = new Map(centers);
  const push = (key: SceneUnit['key'], along: Point, distance: number): void => {
    const token = tokens.get(key);
    if (token !== undefined) tokens.set(key, { x: token.x + along.x * distance, y: token.y + along.y * distance });
  };

  for (const strike of scene.strikes ?? []) {
    const from = centers.get(strike.from);
    const to = centers.get(strike.to);
    if (from === undefined || to === undefined) continue;
    const toward = direction(from, to);
    if (strike.ranged) push(strike.from, toward, -SHOT_KICK * size * kickCurve(strike.phase));
    else push(strike.from, toward, LUNGE_REACH * Math.hypot(to.x - from.x, to.y - from.y) * lungeCurve(strike.phase));
  }

  for (const unit of scene.units) {
    const center = centers.get(unit.key);
    if (center === undefined) continue;
    const { hit, dodge } = unit;
    const hitFrom = hit ? centers.get(hit.from) : undefined;
    if (hit && hitFrom !== undefined) {
      push(unit.key, direction(hitFrom, center), (hit.crit ? CRIT_RECOIL : HIT_RECOIL) * size * recoilCurve(hit.age, hit.crit));
    }
    const dodgeFrom = dodge ? centers.get(dodge.from) : undefined;
    if (dodge && dodgeFrom !== undefined) {
      const away = direction(dodgeFrom, center);
      // Un pas de côté, perpendiculaire au coup.
      push(unit.key, { x: -away.y, y: away.x }, DODGE_STEP * size * Math.sin(Math.PI * clamp01(dodge.age)));
    }
  }
  return tokens;
}
