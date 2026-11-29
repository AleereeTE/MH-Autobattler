import type { Hex } from '../core/hex.ts';
import type { Rng } from '../core/rng.ts';
import type { SkillDefinition, StarRank, UnitDefinition } from '../data/definitions.ts';
import type { Equipment } from '../data/items.ts';
import type { CombatStats } from '../rules/stats.ts';
import { ticksToSeconds } from './constants.ts';
import type { CombatEvent } from './events.ts';

export type Side = 'player' | 'enemy';
export const SIDES: readonly Side[] = ['player', 'enemy'];

/** Modification temporaire de la vitesse d'attaque (bonus ou ralentissement), avec parfois du vol de vie. */
export interface TimedModifier {
  /** Une nouvelle application avec la même clé remplace l'ancienne (pas de cumul). */
  readonly key: string;
  readonly attackSpeedPercent: number;
  /** Vol de vie pendant la durée (compétence de Lea). */
  readonly lifesteal?: number;
  remainingTicks: number;
}

export interface Shield {
  amount: number;
  remainingTicks: number;
}

export interface Burn {
  readonly sourceUid: number;
  readonly damagePerSecond: number;
  remainingTicks: number;
  ticksUntilDamage: number;
}

/** Effets appliqués à chaque coup porté (attaque ou compétence), venant des traits d'élément. */
export interface OnHitEffects {
  readonly burn?: { readonly damagePerSecond: number; readonly durationTicks: number };
  readonly chill?: { readonly attackSpeedPercent: number; readonly durationTicks: number };
  /** Marque infernale (Feu infernal) : explosion différée de base + ratio × puissance élémentaire. */
  readonly hellfire?: { readonly delayTicks: number; readonly base: number; readonly ratio: number; readonly radius: number };
}

/** Éclairs du trait Foudre, propres à un camp. */
export interface LightningState {
  readonly damage: number;
  readonly intervalTicks: number;
  ticksUntilStrike: number;
}

/** État d'une unité pendant un combat (sa fiche, elle, ne change pas). */
export interface CombatUnit {
  /** Identifiant unique dans ce combat ; fixe aussi l'ordre d'action dans un tick. */
  readonly uid: number;
  readonly def: UnitDefinition;
  /** Rang ★ : il augmente PV et attaque brute, et choisit la valeur de base de la compétence. */
  readonly rank: StarRank;
  readonly side: Side;
  /** Version boss (game-design §9) : s'enrage à mi-vie et lance alors sa compétence de boss. */
  readonly boss: boolean;
  /** Boss enragé : sa compétence de boss remplace la sienne jusqu'à la fin du combat. */
  enraged: boolean;
  readonly equipment: Equipment;
  /** Statistiques de combat : fiche + matériaux, objets et traits. `stats.hp` = PV max. */
  readonly stats: CombatStats;
  readonly onHit: OnHitEffects;
  position: Hex;
  hp: number;
  energy: number;
  /** Passe à false quand l'unité est K.O. (résolu en fin de tick). */
  alive: boolean;
  targetUid: number | null;
  /** Avancement vers la prochaine attaque : une attaque part quand il atteint 1. */
  attackProgress: number;
  /** Déplacement en cours vers une case voisine. */
  move: { readonly to: Hex; remainingTicks: number } | null;
  /** Incantation de compétence en cours, avec la compétence lancée (elle ne change pas en cours de route). */
  cast: { remainingTicks: number; readonly skill: SkillDefinition } | null;
  modifiers: TimedModifier[];
  shields: Shield[];
  burn: Burn | null;
  /** Armure retirée à cette unité par les attaques de Briseur (pour tout le combat). */
  armorShred: number;
  /** Coups critiques portés (Furie). */
  critStacks: number;
  /** Attaques de base qui ont touché (Attaque explosion). */
  landedAttacks: number;
  /** Coups subis, hors brûlure (Ressentiment). */
  hitsTaken: number;
  /** Compétences déjà lancées jusqu'au bout (Coalescence). */
  skillsResolved: number;
  /** Armure et résistance en plus pour un temps, après une compétence (Garde renforcée). */
  defenseBuff: { readonly amount: number; remainingTicks: number } | null;
  /** Poison en cours (Attaque poison) : mêmes règles de tic que la brûlure. */
  poison: Burn | null;
  /** Ticks de paralysie restants (Attaque paralysie) : l'unité n'agit pas tant qu'il en reste. */
  paralyzedTicks: number;
  /** Instinct de meute (Wyverne à crocs) : vitesse d'attaque gagnée par ennemi mis K.O. par la meute (0 = hors meute). */
  readonly packBonusPerKill: number;
  /** Ennemis mis K.O. par la meute depuis le début du combat. */
  packStacks: number;
  /** Dernière unité à lui avoir infligé des dégâts : elle compte comme l'auteur du K.O. */
  lastHitBy: number | null;
  /** Marque infernale posée sur l'unité (Feu infernal), qui explosera au bout de son délai. */
  hellfireMark: { readonly sourceUid: number; remainingTicks: number } | null;
}

export interface CombatState {
  tick: number;
  readonly units: CombatUnit[];
  readonly rng: Rng;
  readonly events: CombatEvent[];
  readonly lightning: Record<Side, LightningState | null>;
  /** Terreur (Dragon noir) : réduction des dégâts que ce camp impose au camp adverse (0 = aucune). */
  readonly terror: Record<Side, number>;
}

/** Une unité peut être ciblée tant qu'elle n'est pas K.O. et qu'il lui reste des PV. */
export function isTargetable(unit: CombatUnit): boolean {
  return unit.alive && unit.hp > 0;
}

export function elapsedSeconds(state: CombatState): number {
  return ticksToSeconds(state.tick);
}

export function findUnitByUid(state: CombatState, uid: number): CombatUnit | undefined {
  return state.units.find((unit) => unit.uid === uid);
}
