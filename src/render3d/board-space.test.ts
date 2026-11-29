import { describe, expect, it } from 'vitest';
import { BOARD_COLS, BOARD_ROWS } from '../core/hex.ts';
import { BOARD_DEPTH, BOARD_WIDTH, allHexes, hexWorld, lerpHexWorld } from './board-space.ts';

describe('plateau dans l’espace 3D', () => {
  it('centre le plateau à l’origine', () => {
    const points = allHexes().map(hexWorld);
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0); // le décalage des rangées impaires est compris dans la largeur
    expect(Math.min(...zs) + Math.max(...zs)).toBeCloseTo(0);
    expect(points).toHaveLength(BOARD_COLS * BOARD_ROWS);
    expect(BOARD_WIDTH).toBeGreaterThan(Math.max(...xs) - Math.min(...xs));
    expect(BOARD_DEPTH).toBeGreaterThan(Math.max(...zs) - Math.min(...zs));
  });

  it('place le camp du joueur (rangées du bas) du côté des Z positifs', () => {
    expect(hexWorld({ col: 3, row: 7 }).z).toBeGreaterThan(0);
    expect(hexWorld({ col: 3, row: 0 }).z).toBeLessThan(0);
  });

  it('garde des voisins à √3 rayons l’un de l’autre', () => {
    const a = hexWorld({ col: 2, row: 2 });
    for (const neighbour of [{ col: 3, row: 2 }, { col: 2, row: 3 }, { col: 1, row: 3 }]) {
      const b = hexWorld(neighbour);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(Math.sqrt(3));
    }
  });

  it('interpole un déplacement entre deux cases', () => {
    const middle = lerpHexWorld({ col: 0, row: 0 }, { col: 1, row: 0 }, 0.5);
    const a = hexWorld({ col: 0, row: 0 });
    expect(middle.x).toBeCloseTo(a.x + Math.sqrt(3) / 2);
    expect(middle.z).toBeCloseTo(a.z);
  });
});
