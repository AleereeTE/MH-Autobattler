import { describe, expect, it } from 'vitest';
import { parseRenderMode } from './render-mode.ts';

describe('affichage du plateau', () => {
  it('la 3D par défaut, la 2D seulement si elle a été choisie', () => {
    expect(parseRenderMode(null)).toBe('3d');
    expect(parseRenderMode('3d')).toBe('3d');
    expect(parseRenderMode('2d')).toBe('2d');
    expect(parseRenderMode('n’importe quoi')).toBe('3d');
  });
});
