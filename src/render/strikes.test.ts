import { describe, expect, it } from 'vitest';
import type { CombatEvent, UnitSnapshot } from '../combat/index.ts';
import { simulateCombat } from '../combat/simulate.ts';
import { createDemoSetup } from '../sandbox/presets.ts';
import { FLASH_GAP_TICKS, FLASH_TICKS, HIT_TICKS, KO_TICKS, OUTRO_TICKS, createReplay } from './replay.ts';
import { STRIKE_LEAD_TICKS, STRIKE_RECOVER_TICKS, planStrikes, strikePhase } from './strikes.ts';
import { CRIT_FLASH, HIT_FLASH } from './token-motion.ts';

function snapshot(uid: number, side: 'player' | 'enemy', range: number): UnitSnapshot {
  return {
    uid,
    defId: 'rathalos',
    name: `Unité ${uid}`,
    side,
    kind: 'monster',
    role: 'dps',
    element: uid === 1 ? 'fire' : 'ice',
    cost: 4,
    rank: 1,
    position: { col: 3, row: side === 'player' ? 4 : 3 },
    maxHp: 500,
    maxEnergy: 100,
    energy: 0,
    equipment: [],
    stats: { hp: 500, attack: 50, elementalPower: 30, critChance: 0, armor: 0, elementalResist: 0, attackSpeed: 1, range, maxEnergy: 100 },
  };
}

/** Combat écrit à la main : l'unité 1 (joueur) contre l'unité 2 (ennemi). */
function fight(range: number, events: readonly CombatEvent[], end = 200): CombatEvent[] {
  return [
    { type: 'combatStart', tick: 0, units: [snapshot(1, 'player', range), snapshot(2, 'enemy', 1)], traits: { player: [], enemy: [] } },
    ...events,
    { type: 'combatEnd', tick: end, winner: 'player', reason: 'elimination' },
  ];
}

const attack = (tick: number): CombatEvent => ({ type: 'attack', tick, uid: 1, targetUid: 2 });
const damage = (tick: number, extra: Partial<Extract<CombatEvent, { type: 'damage' }>> = {}): CombatEvent => ({
  type: 'damage',
  tick,
  sourceUid: 1,
  targetUid: 2,
  amount: 50,
  absorbed: 0,
  damageType: 'physical',
  cause: 'attack',
  isCrit: false,
  hpAfter: 400,
  ...extra,
});

describe('planStrikes', () => {
  it('fait partir l’élan avant le coup, qui porte au tick de l’attaque', () => {
    const [strike] = planStrikes(fight(1, [attack(40)]));
    expect(strike).toMatchObject({ uid: 1, targetUid: 2, tick: 40, ranged: false, lead: STRIKE_LEAD_TICKS, recover: STRIKE_RECOVER_TICKS });
    if (strike === undefined) return;
    expect(strikePhase(strike, 40 - STRIKE_LEAD_TICKS - 0.1)).toBeNull();
    expect(strikePhase(strike, 40 - STRIKE_LEAD_TICKS)).toBeCloseTo(-1);
    expect(strikePhase(strike, 40)).toBe(0);
    expect(strikePhase(strike, 40 + STRIKE_RECOVER_TICKS)).toBeNull();
  });

  it('reconnaît un tireur à sa portée', () => {
    expect(planStrikes(fight(3, [attack(40)]))[0]?.ranged).toBe(true);
  });

  it('ne prend pas d’élan pendant un déplacement, une incantation ou une paralysie', () => {
    const before: CombatEvent[] = [
      { type: 'move', tick: 20, uid: 1, from: { col: 3, row: 5 }, to: { col: 3, row: 4 }, durationTicks: 18 },
      { type: 'skillCast', tick: 20, uid: 1, skillId: 's', skillName: 'S', castTicks: 18 },
      { type: 'status', tick: 20, uid: 1, status: 'paralysis', durationTicks: 18 },
    ];
    for (const event of before) expect(planStrikes(fight(1, [event, attack(40)]))[0]?.lead).toBe(2);
  });

  it('raccourcit le retour si l’unité repart, et partage le temps entre deux attaques rapprochées', () => {
    const leaves: CombatEvent = { type: 'move', tick: 42, uid: 1, from: { col: 3, row: 4 }, to: { col: 3, row: 3 }, durationTicks: 10 };
    expect(planStrikes(fight(1, [attack(40), leaves]))[0]?.recover).toBe(2);
    expect(planStrikes(fight(1, [attack(40), attack(46)]))).toMatchObject([{ recover: 3 }, { lead: 3 }]);
  });

  it('dans un vrai combat, une unité n’a jamais deux élans à la fois et ne bondit pas en se déplaçant', () => {
    const { events } = simulateCombat(createDemoSetup(), 7);
    const replay = createReplay(events);
    expect(planStrikes(events)).toHaveLength(events.filter((event) => event.type === 'attack').length);
    for (let tick = 0; tick < replay.durationTicks; tick += 0.5) {
      const frame = replay.frameAt(tick);
      const strikers = frame.strikes.map((strike) => strike.uid);
      expect(new Set(strikers).size).toBe(strikers.length);
      for (const unit of frame.units) if (unit.moving !== null) expect(strikers).not.toContain(unit.uid);
    }
  });
});

describe('attaques dans le replay', () => {
  const target = (events: readonly CombatEvent[], tick: number) => createReplay(events).frameAt(tick).units[1];

  it('annonce l’attaque avant le coup, avec l’élément de l’attaquant', () => {
    const events = fight(3, [attack(40), damage(40)]);
    const [strike] = createReplay(events).frameAt(38).strikes;
    expect(strike).toMatchObject({ uid: 1, targetUid: 2, ranged: true, element: 'fire' });
    expect(strike?.phase).toBeLessThan(0);
    // Les dégâts n'apparaissent qu'à l'arrivée du projectile.
    expect(target(events, 38)).toMatchObject({ hp: 500, hit: null, flash: 0 });
    expect(target(events, 40)).toMatchObject({ hp: 400, hit: { fromUid: 1, element: 'fire', crit: false, age: 0 }, flash: HIT_FLASH });
    expect(target(events, 40 + HIT_TICKS)?.hit).toBeNull();
  });

  it('réagit aussi aux compétences, mais pas à la brûlure ni au poison', () => {
    expect(target(fight(1, [damage(40, { cause: 'skill' })]), 40)?.hit).not.toBeNull();
    expect(target(fight(1, [damage(40, { cause: 'burn' })]), 40)).toMatchObject({ hit: null, flash: 0 });
    expect(target(fight(1, [damage(40, { cause: 'poison' })]), 40)).toMatchObject({ hit: null, flash: 0 });
  });

  it('un critique brille plus et n’est pas interrompu par un coup normal', () => {
    const unit = target(fight(1, [damage(40, { isCrit: true }), damage(41)]), 41);
    expect(unit?.hit).toMatchObject({ crit: true });
    expect(unit?.flash).toBeCloseTo(CRIT_FLASH * (1 - 1 / FLASH_TICKS));
  });

  it('ne clignote pas sous une pluie de coups', () => {
    const next = 40 + FLASH_GAP_TICKS;
    const events = fight(1, [damage(40), damage(44), damage(next)]);
    expect(target(events, 44)).toMatchObject({ hit: { age: 0 }, flash: 0 });
    expect(target(events, next)?.flash).toBe(HIT_FLASH);
  });

  it('montre un pas de côté sur une esquive, sans impact', () => {
    const events = fight(1, [attack(40), { type: 'dodge', tick: 40, sourceUid: 1, targetUid: 2 }]);
    expect(target(events, 43)).toMatchObject({ dodge: { fromUid: 1, age: 0.5 }, hit: null, flash: 0 });
    expect(target(events, 40 + HIT_TICKS)?.dodge).toBeNull();
  });

  it('fait éclater l’unité K.O., même quand le combat s’arrête à cet instant', () => {
    const events = fight(1, [damage(40, { hpAfter: 0 }), { type: 'death', tick: 40, uid: 2 }], 40);
    const replay = createReplay(events);
    expect(target(events, 40)).toMatchObject({ alive: false, koAge: 0 });
    expect(target(events, 40 + KO_TICKS / 2)?.koAge).toBeCloseTo(0.5);
    expect(replay.durationTicks).toBe(40 + OUTRO_TICKS);
    // Le chrono du combat, lui, s'arrête au K.O.
    expect(replay.frameAt(replay.durationTicks)).toMatchObject({ winner: 'player', tick: 40, texts: [] });
    expect(replay.frameAt(replay.durationTicks).units.map((unit) => unit.koAge)).toEqual([0, 1]);
  });
});
