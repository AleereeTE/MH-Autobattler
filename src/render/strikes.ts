import type { CombatEvent } from '../combat/index.ts';

/**
 * Prépare l'animation des attaques de base. Les événements d'un replay sont tous connus d'avance : l'élan
 * (ou le projectile) peut donc partir un peu avant le coup, pour arriver à l'instant où les dégâts s'affichent.
 * Le moteur n'est pas concerné : rien ne change dans le combat.
 */

/** ⚠️ Élan ou vol du projectile avant le coup, au plus (0,25 s à vitesse normale). */
export const STRIKE_LEAD_TICKS = 5;
/** ⚠️ Retour en place après le coup, au plus (0,3 s). */
export const STRIKE_RECOVER_TICKS = 6;

export interface Strike {
  readonly uid: number;
  readonly targetUid: number;
  /** Tick du coup : celui de l'événement `attack`. */
  readonly tick: number;
  /** Tir (portée de plus d'une case) : un projectile vole au lieu d'un élan. */
  readonly ranged: boolean;
  /** Durée de l'élan et du retour, raccourcies si l'unité attaque vite, vient de bouger ou repart. */
  readonly lead: number;
  readonly recover: number;
}

interface Attacker {
  readonly ranged: boolean;
  /** Fin du dernier déplacement, de la dernière incantation ou de la dernière paralysie. */
  busyUntil: number;
  last: { -readonly [K in keyof Strike]: Strike[K] } | null;
}

/** Toutes les attaques du combat, dans l'ordre, avec la durée de leur animation. */
export function planStrikes(events: readonly CombatEvent[]): Strike[] {
  const attackers = new Map<number, Attacker>();
  const strikes: Strike[] = [];

  /** L'unité est occupée : l'élan suivant attendra, et le retour en cours s'arrête là. */
  function occupy(uid: number, tick: number, duration: number): void {
    const attacker = attackers.get(uid);
    if (attacker === undefined) return;
    attacker.busyUntil = Math.max(attacker.busyUntil, tick + duration);
    if (attacker.last !== null) attacker.last.recover = Math.min(attacker.last.recover, tick - attacker.last.tick);
  }

  for (const event of events) {
    switch (event.type) {
      case 'combatStart':
        for (const unit of event.units) attackers.set(unit.uid, { ranged: unit.stats.range > 1, busyUntil: 0, last: null });
        break;
      case 'move':
        occupy(event.uid, event.tick, event.durationTicks);
        break;
      case 'leap':
        occupy(event.uid, event.tick, 0);
        break;
      case 'skillCast':
        occupy(event.uid, event.tick, event.castTicks);
        break;
      case 'status':
        if (event.status === 'paralysis') occupy(event.uid, event.tick, event.durationTicks);
        break;
      case 'attack': {
        const attacker = attackers.get(event.uid);
        if (attacker === undefined) break;
        const { last } = attacker;
        // Deux attaques rapprochées se partagent le temps qui les sépare.
        const half = last === null ? Infinity : (event.tick - last.tick) / 2;
        if (last !== null) last.recover = Math.min(last.recover, half);
        const strike = {
          uid: event.uid,
          targetUid: event.targetUid,
          tick: event.tick,
          ranged: attacker.ranged,
          lead: Math.max(0, Math.min(STRIKE_LEAD_TICKS, half, event.tick - attacker.busyUntil)),
          recover: STRIKE_RECOVER_TICKS,
        };
        attacker.last = strike;
        strikes.push(strike);
        break;
      }
      default:
        break;
    }
  }
  return strikes;
}

/** Avancement d'une attaque : de −1 (début de l'élan) à 0 (le coup porte), puis à 1 (retour en place). Null hors animation. */
export function strikePhase(strike: Strike, tick: number): number | null {
  const elapsed = tick - strike.tick;
  if (elapsed < 0) return -elapsed <= strike.lead && strike.lead > 0 ? elapsed / strike.lead : null;
  return elapsed < strike.recover ? elapsed / strike.recover : null;
}
