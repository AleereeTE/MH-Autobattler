import type { StatBonus, TraitId, UnitDefinition } from '../../data/definitions.ts';
import type { TraitTier } from '../../data/traits.ts';
import { scaleBonus } from '../../rules/stats.ts';
import { unitTraitIds } from '../../rules/traits.ts';
import { secondsToTicks } from '../constants.ts';
import type { LightningState, OnHitEffects } from '../state.ts';

export interface TraitLoadout {
  /** Bonus de statistiques que les traits actifs donnent à cette unité. */
  readonly bonuses: readonly StatBonus[];
  /** Effets que ses coups appliqueront (brûlure, ralentissement, marque infernale). */
  readonly onHit: OnHitEffects;
  /** Instinct de meute : vitesse d'attaque gagnée par ennemi mis K.O. par la meute (0 = aucun). */
  readonly packPerKill: number;
}

/**
 * Ce que les traits actifs de son camp apportent à une unité membre de ces traits.
 * `traitObjects` : objets portés par les unités de chaque trait de son camp (voir objectsWornByTrait).
 */
export function traitLoadout(
  unit: UnitDefinition,
  active: ReadonlyMap<TraitId, TraitTier>,
  traitObjects: ReadonlyMap<TraitId, number>,
): TraitLoadout {
  const bonuses: StatBonus[] = [];
  let onHit: OnHitEffects = {};
  let packPerKill = 0;

  for (const id of unitTraitIds(unit)) {
    const effect = active.get(id)?.effect;
    if (effect === undefined) continue;
    switch (effect.kind) {
      case 'statBonus':
        bonuses.push(effect.bonus);
        break;
      case 'sharedObjectBonus':
        bonuses.push(scaleBonus(effect.bonus, Math.min(effect.maxObjects, traitObjects.get(id) ?? 0)));
        break;
      case 'burn':
        onHit = { ...onHit, burn: { damagePerSecond: effect.damagePerSecond, durationTicks: secondsToTicks(effect.duration) } };
        break;
      case 'chill':
        onHit = {
          ...onHit,
          chill: { attackSpeedPercent: effect.attackSpeedPercent, durationTicks: secondsToTicks(effect.duration) },
        };
        break;
      case 'pack':
        packPerKill = effect.attackSpeedPerKill;
        break;
      case 'hellfire':
        onHit = {
          ...onHit,
          hellfire: { delayTicks: secondsToTicks(effect.delay), base: effect.base, ratio: effect.ratio, radius: effect.radius },
        };
        break;
      case 'lightning':
      case 'terror':
        break; // effets de camp : voir lightningFor et terrorFor
    }
  }
  return { bonuses, onHit, packPerKill };
}

/** Éclairs du trait Foudre si ce camp l'a activé, sinon null. */
export function lightningFor(active: ReadonlyMap<TraitId, TraitTier>): LightningState | null {
  for (const tier of active.values()) {
    if (tier.effect.kind === 'lightning') {
      const intervalTicks = secondsToTicks(tier.effect.interval);
      return { damage: tier.effect.damage, intervalTicks, ticksUntilStrike: intervalTicks };
    }
  }
  return null;
}

/** Réduction des dégâts ennemis due à la Terreur (Dragon noir) si ce camp l'a activée, sinon 0. */
export function terrorFor(active: ReadonlyMap<TraitId, TraitTier>): number {
  for (const tier of active.values()) {
    if (tier.effect.kind === 'terror') return tier.effect.enemyDamageReduction;
  }
  return 0;
}
