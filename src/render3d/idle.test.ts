import { describe, expect, it } from 'vitest';
import { BREATH_AMPLITUDE, SWAY_RADIANS, breathing, idlePhase } from './idle.ts';

describe('animation d’attente', () => {
  it('donne à chaque unité sa propre phase, toujours la même', () => {
    expect(idlePhase('e3')).toBe(idlePhase('e3'));
    expect(idlePhase(12)).not.toBe(idlePhase(13));
    for (const key of ['p1', 'e0', 7, 'rathalos']) {
      expect(idlePhase(key)).toBeGreaterThanOrEqual(0);
      expect(idlePhase(key)).toBeLessThan(1);
    }
  });

  it('respire sans dépasser l’amplitude prévue, en gardant à peu près le volume', () => {
    for (let t = 0; t < 10; t += 0.1) {
      const pose = breathing(t, 0.37);
      expect(Math.abs(pose.scaleY - 1)).toBeLessThanOrEqual(BREATH_AMPLITUDE + 1e-9);
      expect(Math.abs(pose.sway)).toBeLessThanOrEqual(SWAY_RADIANS + 1e-9);
      expect((pose.scaleY - 1) * (pose.scaleXZ - 1)).toBeLessThanOrEqual(0); // l'un gonfle quand l'autre se resserre
    }
  });

  it('deux unités de phases différentes ne respirent pas ensemble', () => {
    expect(breathing(1, 0.1).scaleY).not.toBeCloseTo(breathing(1, 0.6).scaleY, 3);
  });
});
