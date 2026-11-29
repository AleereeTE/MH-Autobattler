import { describe, expect, it } from 'vitest';
import { findUnit } from '../../data/units/index.ts';
import { countTraits } from '../../rules/traits.ts';
import { makeUnit, place } from '../../test-utils/factories.ts';
import { dealDamage } from '../actions/damage.ts';
import { createCombatState } from '../setup.ts';
import type { CombatState, CombatUnit } from '../state.ts';
import { attackSpeedOf } from '../status/modifiers.ts';
import { tickStatuses } from '../status/tick-statuses.ts';
import { step } from '../step.ts';

function unit(state: CombatState, id: string): CombatUnit {
  const found = state.units.find((candidate) => candidate.def.id === id);
  if (found === undefined) throw new Error(`unité ${id} manquante`);
  return found;
}

const hit = (amount: number) => ({ amount, type: 'physical' as const, isCrit: false, cause: 'attack' as const });
const wolf = (id: string) => makeUnit({ id, kind: 'monster', traits: ['fanged-wyvern'] });

describe('Wyverne à crocs — Instinct de meute', () => {
  function packState(members: number) {
    const player = [wolf('loup-1'), wolf('loup-2'), wolf('loup-3'), wolf('loup-4')].slice(0, members).map((u, i) => place(u, i, 7));
    const enemy = [place(makeUnit({ id: 'proie', stats: { hp: 10 } }), 3, 0), place(makeUnit({ id: 'temoin', stats: { hp: 100_000 } }), 5, 0)];
    return createCombatState({ player: [...player, place(makeUnit({ id: 'chasseur' }), 6, 7)], enemy }, 1);
  }

  it('un ennemi mis K.O. par la meute donne +8 % de vitesse d’attaque à toutes les Wyvernes à crocs (palier 2)', () => {
    const state = packState(2);
    const [first, second] = [unit(state, 'loup-1'), unit(state, 'loup-2')];
    expect(first.packBonusPerKill).toBeCloseTo(0.08);
    expect(unit(state, 'chasseur').packBonusPerKill).toBe(0);
    const before = attackSpeedOf(second, 0);
    dealDamage(state, first, unit(state, 'proie'), hit(1000));
    step(state);
    expect([first.packStacks, second.packStacks, unit(state, 'chasseur').packStacks]).toEqual([1, 1, 0]);
    expect(attackSpeedOf(second, 0)).toBeCloseTo(before * 1.08);
  });

  it('+15 % par K.O. au palier 4, cumulable', () => {
    const state = packState(4);
    const first = unit(state, 'loup-1');
    expect(first.packBonusPerKill).toBeCloseTo(0.15);
    first.packStacks = 2;
    expect(attackSpeedOf(first, 0)).toBeCloseTo(1.3);
  });

  it('un K.O. fait par une unité hors meute ne compte pas', () => {
    const state = packState(2);
    dealDamage(state, unit(state, 'chasseur'), unit(state, 'proie'), hit(1000));
    step(state);
    expect(unit(state, 'loup-1').packStacks).toBe(0);
  });
});

describe('Feu infernal — Marque infernale', () => {
  const found = findUnit('magnamalo');
  if (found === undefined) throw new Error('Magnamalo manquant');
  const magnamalo = found;

  function markState() {
    return createCombatState(
      {
        player: [place(magnamalo, 3, 7)],
        enemy: [
          place(makeUnit({ id: 'cible', stats: { hp: 100_000 } }), 3, 1),
          place(makeUnit({ id: 'voisin', stats: { hp: 100_000 } }), 4, 1),
          place(makeUnit({ id: 'loin', stats: { hp: 100_000 } }), 0, 0),
        ],
      },
      1,
    );
  }

  it('Magnamalo compte pour Feu infernal, pas pour Feu', () => {
    const counts = countTraits([magnamalo]);
    expect(counts.get('hellfire')).toBe(1);
    expect(counts.has('fire')).toBe(false);
  });

  it('ses coups marquent la cible ; 3 s plus tard, la marque explose sur elle et ses voisins', () => {
    const state = markState();
    const source = unit(state, 'magnamalo');
    const target = unit(state, 'cible');
    dealDamage(state, source, target, hit(10));
    expect(target.hellfireMark).toMatchObject({ sourceUid: source.uid });
    expect(state.events.some((event) => event.type === 'status' && event.status === 'hellfire' && event.uid === target.uid)).toBe(true);

    // Un nouveau coup ne relance pas le compte à rebours.
    for (let i = 0; i < 30; i++) tickStatuses(state, target);
    dealDamage(state, source, target, hit(10));
    for (let i = 0; i < 29; i++) tickStatuses(state, target);
    expect(state.events.some((event) => event.type === 'damage' && event.cause === 'hellfire')).toBe(false);
    tickStatuses(state, target);

    const explosion = state.events.filter((event) => event.type === 'damage' && event.cause === 'hellfire');
    const victims = explosion.map((event) => (event.type === 'damage' ? event.targetUid : 0));
    expect(victims.sort()).toEqual([unit(state, 'cible').uid, unit(state, 'voisin').uid].sort());
    const expected = 40 + 0.6 * source.stats.elementalPower;
    expect(explosion[0]?.type === 'damage' ? explosion[0].amount : 0).toBeCloseTo(expected);
    expect(target.hellfireMark).toBeNull();
  });

  it('une explosion ne pose pas de nouvelle marque', () => {
    const state = markState();
    const target = unit(state, 'cible');
    dealDamage(state, unit(state, 'magnamalo'), target, hit(10));
    for (let i = 0; i < 60; i++) tickStatuses(state, target);
    expect(target.hellfireMark).toBeNull();
    expect(unit(state, 'voisin').hellfireMark).toBeNull();
  });
});
