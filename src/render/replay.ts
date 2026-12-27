import { TICKS_PER_SECOND, type CombatEvent, type DamageCause, type Side, type SkillEffectKind, type SnapshotStats, type UnitSnapshot, type Winner } from '../combat/index.ts';
import type { Equipment } from '../data/items.ts';
import type { Hex } from '../core/hex.ts';
import type { Element, StarRank, UnitCost } from '../data/definitions.ts';
import { planStrikes, strikePhase } from './strikes.ts';
import { CRIT_FLASH, HIT_FLASH } from './token-motion.ts';

/**
 * Reconstitue l'état visible du combat à n'importe quel instant, à partir des seuls événements.
 * C'est ce qui permet au rendu de rejouer un combat déjà simulé, à la vitesse voulue.
 */

export interface FrameUnit {
  readonly uid: number;
  /** Identifiant de la fiche (« barroth »), utile pour retrouver le portrait. */
  readonly defId: string;
  readonly name: string;
  readonly side: Side;
  readonly element: Element | null;
  readonly cost: UnitCost;
  readonly rank: StarRank;
  /** Version boss : il s'enrage à mi-vie. */
  readonly boss: boolean;
  enraged: boolean;
  readonly maxHp: number;
  readonly equipment: Equipment;
  /** Statistiques de combat au début du combat (pour l'aperçu au clic droit). */
  readonly stats: SnapshotStats;
  position: Hex;
  /** Déplacement en cours : case d'arrivée et avancement (0 → 1). */
  moving: { readonly to: Hex; readonly progress: number } | null;
  hp: number;
  /** Énergie (dernier relevé du moteur, remise à 0 au lancement d'une compétence) et son maximum. */
  energy: number;
  readonly maxEnergy: number;
  alive: boolean;
  casting: boolean;
  shield: number;
  burning: boolean;
  chilled: boolean;
  hasted: boolean;
  poisoned: boolean;
  paralyzed: boolean;
  /** Marque infernale en attente d'explosion. */
  hellfire: boolean;
  /** Dernier coup reçu, pendant sa courte animation (recul, étincelles). */
  hit: FrameHit | null;
  /** Éclat blanc du dernier coup (0 = aucun, 1 = blanc). */
  flash: number;
  /** Attaque esquivée, pendant le pas de côté. */
  dodge: { readonly fromUid: number; readonly age: number } | null;
  /** 0 tant que l'unité est en vie ou vient de tomber, 1 = elle a disparu. */
  koAge: number;
}

export interface FrameHit {
  readonly fromUid: number;
  /** Élément de l'attaquant (couleur des étincelles). */
  readonly element: Element | null;
  readonly crit: boolean;
  /** 0 = le coup porte, 1 = fin de l'animation. */
  readonly age: number;
}

/** Attaque de base en cours d'animation : élan au corps à corps, projectile à distance. */
export interface FrameStrike {
  readonly uid: number;
  readonly targetUid: number;
  readonly ranged: boolean;
  readonly element: Element | null;
  /** −1 = début de l'élan, 0 = le coup porte, 1 = retour en place. */
  readonly phase: number;
}

export interface FloatingText {
  readonly uid: number;
  readonly text: string;
  readonly kind: 'damage' | 'crit' | 'heal' | 'skill' | 'dodge';
  /** 0 = vient d'apparaître, 1 = va disparaître. */
  readonly age: number;
}

/** Zone d'effet d'une compétence en train d'être animée. */
export interface FrameArea {
  /** Lanceur de la compétence. */
  readonly uid: number;
  readonly side: Side;
  readonly element: Element | null;
  readonly effect: SkillEffectKind;
  readonly center: Hex;
  readonly radius: number;
  /** 0 = la compétence vient de prendre effet, 1 = l'animation se termine. */
  readonly age: number;
}

/**
 * Bandeau qui traverse le plateau : compétence secrète d'un Dragon noir ★3 qui vient d'être lancée,
 * ou boss qui s'enrage (avec le nom de sa compétence de boss).
 */
export interface FrameUltimate {
  readonly uid: number;
  readonly defId: string;
  readonly unitName: string;
  /** Petite ligne au-dessus du nom du sort : « Fatalis ★★★ », « Rathalos s'enrage ! ». */
  readonly headline: string;
  readonly skillName: string;
  readonly side: Side;
  /** Tick du lancement : identifie le bandeau (le cri ne se joue qu'une fois). */
  readonly startTick: number;
  /** 0 = lancement, 1 = le bandeau disparaît. */
  readonly age: number;
}

export interface Frame {
  /** Instant du combat (il s'arrête à la fin du combat, même si les dernières animations continuent). */
  readonly tick: number;
  readonly units: readonly FrameUnit[];
  readonly texts: readonly FloatingText[];
  readonly areas: readonly FrameArea[];
  readonly strikes: readonly FrameStrike[];
  readonly ultimate: FrameUltimate | null;
  readonly suddenDeath: boolean;
  readonly winner: Winner | undefined;
}

export interface Replay {
  /** Durée du replay : celle du combat, plus le temps de finir les dernières animations. */
  readonly durationTicks: number;
  frameAt(tick: number): Frame;
}

const TEXT_LIFETIME_TICKS = 16;
/** Durée d'affichage d'une zone d'effet (0,7 s à vitesse normale). */
export const AREA_LIFETIME_TICKS = 14;
/** Durée du bandeau d'une compétence secrète (2,5 s). */
export const ULTIMATE_BANNER_TICKS = Math.round(2.5 * TICKS_PER_SECOND);
/** ⚠️ Recul et étincelles d'un coup, pas de côté d'une esquive (0,3 s). */
export const HIT_TICKS = 6;
/** ⚠️ Éclat blanc d'un coup (0,15 s), et temps minimal entre deux éclats sur la même unité (pas de clignotement). */
export const FLASH_TICKS = 3;
export const FLASH_GAP_TICKS = 8;
/** ⚠️ Éclatement d'une unité K.O. (0,5 s) ; elle n'est plus affichée ensuite. */
export const KO_TICKS = 10;
/** Temps ajouté après la fin du combat, pour finir le dernier K.O., les zones d'effet et les textes (0,8 s). */
export const OUTRO_TICKS = Math.max(KO_TICKS, AREA_LIFETIME_TICKS, TEXT_LIFETIME_TICKS);
/** Dégâts trop fréquents pour animer la cible : seul leur montant s'affiche. */
const QUIET_CAUSES: ReadonlySet<DamageCause> = new Set<DamageCause>(['burn', 'poison']);

interface Tracker {
  unit: FrameUnit;
  move: { from: Hex; to: Hex; start: number; duration: number } | null;
  castingUntil: number;
  shieldUntil: number;
  burningUntil: number;
  chilledUntil: number;
  hastedUntil: number;
  poisonedUntil: number;
  paralyzedUntil: number;
  hellfireUntil: number;
  hit: (Omit<FrameHit, 'age'> & { readonly tick: number }) | null;
  flash: { readonly tick: number; readonly crit: boolean } | null;
  dodge: { readonly fromUid: number; readonly tick: number } | null;
  diedAt: number | null;
}

function createTracker(snapshot: UnitSnapshot): Tracker {
  return {
    unit: {
      uid: snapshot.uid,
      defId: snapshot.defId,
      name: snapshot.name,
      side: snapshot.side,
      element: snapshot.element,
      cost: snapshot.cost,
      rank: snapshot.rank,
      boss: snapshot.boss === true,
      enraged: false,
      maxHp: snapshot.maxHp,
      equipment: snapshot.equipment,
      stats: snapshot.stats,
      position: snapshot.position,
      moving: null,
      hp: snapshot.maxHp,
      energy: snapshot.energy,
      maxEnergy: snapshot.maxEnergy,
      alive: true,
      casting: false,
      shield: 0,
      burning: false,
      chilled: false,
      hasted: false,
      poisoned: false,
      paralyzed: false,
      hellfire: false,
      hit: null,
      flash: 0,
      dodge: null,
      koAge: 0,
    },
    move: null,
    castingUntil: -1,
    shieldUntil: -1,
    burningUntil: -1,
    chilledUntil: -1,
    hastedUntil: -1,
    poisonedUntil: -1,
    paralyzedUntil: -1,
    hellfireUntil: -1,
    hit: null,
    flash: null,
    dodge: null,
    diedAt: null,
  };
}

/** Retient un coup à animer sur sa cible. */
function registerHit(target: Tracker, hit: NonNullable<Tracker['hit']>): void {
  // Un coup normal n'interrompt pas l'animation d'un critique.
  const critRunning = target.hit !== null && target.hit.crit && hit.tick - target.hit.tick < HIT_TICKS;
  if (hit.crit || !critRunning) target.hit = hit;
  // Une unité prise pour cible par toute une équipe ne clignote pas : les éclats rapprochés sont sautés.
  const { flash } = target;
  if (flash === null || hit.tick - flash.tick >= FLASH_GAP_TICKS || (hit.crit && !flash.crit)) {
    target.flash = { tick: hit.tick, crit: hit.crit };
  }
}

export function createReplay(events: readonly CombatEvent[]): Replay {
  const last = events.at(-1);
  const combatTicks = last?.tick ?? 0;
  const durationTicks = combatTicks + (last?.type === 'combatEnd' ? OUTRO_TICKS : 0);
  const planned = planStrikes(events);

  function frameAt(tick: number): Frame {
    const trackers = new Map<number, Tracker>();
    const texts: FloatingText[] = [];
    const areas: FrameArea[] = [];
    let ultimate: FrameUltimate | null = null;
    let suddenDeath = false;
    let winner: Winner | undefined;

    for (const event of events) {
      if (event.tick > tick) break;
      const tracker = 'uid' in event ? trackers.get(event.uid) : undefined;
      const age = (tick - event.tick) / TEXT_LIFETIME_TICKS;

      switch (event.type) {
        case 'combatStart':
          for (const snapshot of event.units) trackers.set(snapshot.uid, createTracker(snapshot));
          break;
        case 'move':
          if (tracker !== undefined) {
            tracker.unit.position = event.from;
            tracker.move = { from: event.from, to: event.to, start: event.tick, duration: event.durationTicks };
          }
          break;
        case 'leap':
          if (tracker !== undefined) {
            tracker.unit.position = event.to;
            tracker.move = null;
          }
          break;
        case 'damage': {
          const target = trackers.get(event.targetUid);
          if (target !== undefined) {
            target.unit.hp = event.hpAfter;
            target.unit.shield = Math.max(0, target.unit.shield - event.absorbed);
            if (age < 1) {
              texts.push({ uid: event.targetUid, text: String(Math.round(event.amount)), kind: event.isCrit ? 'crit' : 'damage', age });
            }
            if (event.amount > 0 && !QUIET_CAUSES.has(event.cause)) {
              const element = trackers.get(event.sourceUid)?.unit.element ?? null;
              registerHit(target, { fromUid: event.sourceUid, element, crit: event.isCrit, tick: event.tick });
            }
          }
          break;
        }
        case 'heal': {
          const target = trackers.get(event.targetUid);
          if (target !== undefined) {
            target.unit.hp = event.hpAfter;
            if (age < 1 && event.amount > 0) texts.push({ uid: event.targetUid, text: `+${Math.round(event.amount)}`, kind: 'heal', age });
          }
          break;
        }
        case 'shield':
          if (tracker !== undefined) {
            tracker.unit.shield += event.amount;
            tracker.shieldUntil = Math.max(tracker.shieldUntil, event.tick + event.durationTicks);
          }
          break;
        case 'status':
          if (tracker !== undefined) {
            const until = event.tick + event.durationTicks;
            if (event.status === 'burn') tracker.burningUntil = until;
            if (event.status === 'chill') tracker.chilledUntil = Math.max(tracker.chilledUntil, until);
            if (event.status === 'haste') tracker.hastedUntil = until;
            if (event.status === 'poison') tracker.poisonedUntil = until;
            if (event.status === 'hellfire') tracker.hellfireUntil = until;
            if (event.status === 'paralysis') tracker.paralyzedUntil = Math.max(tracker.paralyzedUntil, until);
          }
          break;
        case 'dodge': {
          const target = trackers.get(event.targetUid);
          if (target !== undefined) {
            target.dodge = { fromUid: event.sourceUid, tick: event.tick };
            if (age < 1) texts.push({ uid: event.targetUid, text: 'Esquive', kind: 'dodge', age });
          }
          break;
        }
        case 'energy':
          for (const level of event.levels) {
            const unit = trackers.get(level.uid)?.unit;
            if (unit !== undefined) unit.energy = level.energy;
          }
          break;
        case 'skillCast':
          if (tracker !== undefined) {
            // L'énergie retombe à 0 au lancement, sans attendre le relevé suivant.
            tracker.unit.energy = 0;
            tracker.castingUntil = event.tick + event.castTicks;
            if (age < 1.5) texts.push({ uid: event.uid, text: event.skillName, kind: 'skill', age: age / 1.5 });
            const bannerAge = (tick - event.tick) / ULTIMATE_BANNER_TICKS;
            if (event.master === true && bannerAge < 1) {
              const { defId, name, side } = tracker.unit;
              const headline = `${name} ${'★'.repeat(tracker.unit.rank)}`;
              ultimate = { uid: event.uid, defId, unitName: name, headline, skillName: event.skillName, side, startTick: event.tick, age: bannerAge };
            }
          }
          break;
        case 'enrage':
          if (tracker !== undefined) {
            tracker.unit.enraged = true;
            const bannerAge = (tick - event.tick) / ULTIMATE_BANNER_TICKS;
            if (bannerAge < 1) {
              const { defId, name, side } = tracker.unit;
              const headline = `${name} s’enrage !`;
              ultimate = { uid: event.uid, defId, unitName: name, headline, skillName: event.skillName, side, startTick: event.tick, age: bannerAge };
            }
          }
          break;
        case 'skillArea': {
          const areaAge = (tick - event.tick) / AREA_LIFETIME_TICKS;
          if (tracker !== undefined && areaAge < 1) {
            const { side, element } = tracker.unit;
            const { uid, effect, center, radius } = event;
            areas.push({ uid, side, element, effect, center, radius, age: areaAge });
          }
          break;
        }
        case 'death':
          if (tracker !== undefined) {
            tracker.unit.alive = false;
            tracker.unit.hp = 0;
            tracker.diedAt = event.tick;
          }
          break;
        case 'suddenDeath':
          suddenDeath = true;
          break;
        case 'combatEnd':
          winner = event.winner;
          break;
        default:
          break;
      }
    }

    const strikes: FrameStrike[] = [];
    for (const strike of planned) {
      const phase = strikePhase(strike, tick);
      if (phase === null) continue;
      const { uid, targetUid, ranged } = strike;
      strikes.push({ uid, targetUid, ranged, element: trackers.get(uid)?.unit.element ?? null, phase });
    }

    for (const tracker of trackers.values()) finalize(tracker, tick);
    return { tick: Math.min(tick, combatTicks), units: [...trackers.values()].map((tracker) => tracker.unit), texts, areas, strikes, ultimate, suddenDeath, winner };
  }

  return { durationTicks, frameAt };
}

/** Calcule les états qui dépendent du temps écoulé (déplacement, effets temporaires). */
function finalize(tracker: Tracker, tick: number): void {
  const { unit, move } = tracker;
  if (move !== null) {
    const progress = move.duration <= 0 ? 1 : (tick - move.start) / move.duration;
    if (progress >= 1) unit.position = move.to;
    unit.moving = progress >= 1 ? null : { to: move.to, progress };
  }
  unit.casting = unit.alive && tick < tracker.castingUntil;
  if (tick >= tracker.shieldUntil) unit.shield = 0;
  unit.burning = unit.alive && tick < tracker.burningUntil;
  unit.chilled = unit.alive && tick < tracker.chilledUntil;
  unit.hasted = unit.alive && tick < tracker.hastedUntil;
  unit.poisoned = unit.alive && tick < tracker.poisonedUntil;
  unit.paralyzed = unit.alive && tick < tracker.paralyzedUntil;
  unit.hellfire = unit.alive && tick < tracker.hellfireUntil;

  const { hit, flash, dodge, diedAt } = tracker;
  const hitAge = hit === null ? 1 : (tick - hit.tick) / HIT_TICKS;
  unit.hit = hit === null || hitAge >= 1 ? null : { fromUid: hit.fromUid, element: hit.element, crit: hit.crit, age: hitAge };
  const flashAge = flash === null ? 1 : (tick - flash.tick) / FLASH_TICKS;
  unit.flash = flash === null || flashAge >= 1 ? 0 : (flash.crit ? CRIT_FLASH : HIT_FLASH) * (1 - flashAge);
  const dodgeAge = dodge === null ? 1 : (tick - dodge.tick) / HIT_TICKS;
  unit.dodge = dodge === null || dodgeAge >= 1 ? null : { fromUid: dodge.fromUid, age: dodgeAge };
  unit.koAge = diedAt === null ? 0 : Math.min(1, (tick - diedAt) / KO_TICKS);
}
