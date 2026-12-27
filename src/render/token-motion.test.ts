import { describe, expect, it } from 'vitest';
import type { SceneStrike, SceneUnit } from './board-canvas.ts';
import { DODGE_STEP, LUNGE_REACH, SHOT_KICK, burstPose, direction, kickCurve, lungeCurve, recoilCurve, tokenCenters } from './token-motion.ts';

const SIZE = 34;
const unit = (key: string, extra: Partial<SceneUnit> = {}): SceneUnit => ({
  key,
  label: key,
  side: 'player',
  element: null,
  cost: 1,
  rank: 1,
  position: { col: 0, row: 0 },
  hpRatio: 1,
  alive: true,
  ...extra,
});
const centers = new Map<string | number, { x: number; y: number }>([
  ['a', { x: 0, y: 0 }],
  ['b', { x: 60, y: 0 }],
]);
const strike = (phase: number, ranged = false): SceneStrike => ({ from: 'a', to: 'b', ranged, element: null, phase });

describe('courbes', () => {
  it('l’élan part de sa case, prend appui en arrière, touche au moment du coup, puis revient', () => {
    expect(lungeCurve(-1)).toBeCloseTo(0);
    expect(lungeCurve(-0.7)).toBeLessThan(0);
    expect(lungeCurve(-0.001)).toBeCloseTo(1, 1);
    expect(lungeCurve(0)).toBe(1);
    expect(lungeCurve(1)).toBe(0);
  });

  it('les reculs commencent et finissent sur place', () => {
    for (const curve of [(t: number) => recoilCurve(t, false), (t: number) => recoilCurve(t, true)]) {
      expect(curve(0)).toBeCloseTo(0);
      expect(curve(1)).toBeCloseTo(0);
    }
    expect(kickCurve(-1)).toBeCloseTo(0);
    expect(kickCurve(0)).toBeCloseTo(0);
  });

  it('l’unité K.O. encaisse le coup, puis s’efface en grossissant', () => {
    expect(burstPose(0)).toMatchObject({ scale: 1, alpha: 1 });
    expect(burstPose(0.6).alpha).toBeCloseTo(0.5);
    expect(burstPose(1).alpha).toBe(0);
  });

  it('pas de direction entre deux points confondus', () => {
    expect(direction({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 0, y: 0 });
  });
});

describe('tokenCenters', () => {
  const units = [unit('a'), unit('b')];

  it('le corps à corps bondit vers sa cible, sans la recouvrir', () => {
    const tokens = tokenCenters({ units, strikes: [strike(0)] }, centers, SIZE);
    expect(tokens.get('a')?.x).toBeCloseTo(60 * LUNGE_REACH);
    expect(tokens.get('b')).toEqual({ x: 60, y: 0 });
  });

  it('le tireur reste en place, avec un léger recul au départ', () => {
    expect(tokenCenters({ units, strikes: [strike(-0.6, true)] }, centers, SIZE).get('a')?.x).toBeCloseTo(-SHOT_KICK * SIZE);
    expect(tokenCenters({ units, strikes: [strike(0, true)] }, centers, SIZE).get('a')?.x).toBeCloseTo(0);
  });

  it('la cible recule à l’opposé de l’attaquant, plus fort sur un critique', () => {
    const recoil = (crit: boolean): number => {
      const hit = { from: 'a', element: null, crit, age: 0.4 };
      return (tokenCenters({ units: [unit('a'), unit('b', { hit })] }, centers, SIZE).get('b')?.x ?? 0) - 60;
    };
    expect(recoil(false)).toBeGreaterThan(0);
    expect(recoil(true)).toBeGreaterThan(recoil(false));
  });

  it('une esquive fait un pas de côté', () => {
    const dodge = { from: 'a', age: 0.5 };
    const token = tokenCenters({ units: [unit('a'), unit('b', { dodge })] }, centers, SIZE).get('b');
    expect(token?.x).toBeCloseTo(60);
    expect(Math.abs(token?.y ?? 0)).toBeCloseTo(DODGE_STEP * SIZE);
  });

  it('sans attaque, chaque jeton reste sur sa case', () => {
    expect([...tokenCenters({ units }, centers, SIZE)]).toEqual([...centers]);
  });
});
