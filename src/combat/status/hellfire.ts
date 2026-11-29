import { hexDistance } from '../../core/hex.ts';
import { dealDamage } from '../actions/damage.ts';
import { findUnitByUid, isTargetable, type CombatState, type CombatUnit } from '../state.ts';

/**
 * Feu infernal (trait propre à Magnamalo) : ses coups marquent la cible ; au bout du délai, la marque explose
 * et inflige des dégâts élémentaires à la cible et aux ennemis proches. Une cible déjà marquée garde sa marque.
 */

/** Pose la marque sur la cible si elle n'en a pas déjà une. Renvoie true si une marque a été posée. */
export function applyHellfireMark(target: CombatUnit, source: CombatUnit): boolean {
  const spec = source.onHit.hellfire;
  if (spec === undefined || target.hellfireMark !== null) return false;
  target.hellfireMark = { sourceUid: source.uid, remainingTicks: spec.delayTicks };
  return true;
}

/** Fait avancer la marque d'une unité ; à zéro, elle explose sur elle et sur ses voisins. */
export function tickHellfire(state: CombatState, unit: CombatUnit): void {
  const mark = unit.hellfireMark;
  if (mark === null) return;
  mark.remainingTicks -= 1;
  if (mark.remainingTicks > 0) return;
  unit.hellfireMark = null;

  const source = findUnitByUid(state, mark.sourceUid);
  const spec = source?.onHit.hellfire;
  if (source === undefined || spec === undefined) return;
  const amount = spec.base + spec.ratio * source.stats.elementalPower;
  const center = { ...unit.position };
  state.events.push({ type: 'skillArea', tick: state.tick, uid: source.uid, effect: 'damage', center, radius: spec.radius });
  const victims = state.units.filter((other) => other.side === unit.side && isTargetable(other) && hexDistance(other.position, center) <= spec.radius);
  for (const victim of victims) dealDamage(state, source, victim, { amount, type: 'elemental', isCrit: false, cause: 'hellfire' });
}
