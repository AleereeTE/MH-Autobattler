import { describe, expect, it } from 'vitest';
import { BOARD_3D_ENABLED, parseRenderMode, resolveRenderMode } from './render-mode.ts';

describe('affichage du plateau', () => {
  it('la 3D par défaut, la 2D seulement si elle a été choisie', () => {
    expect(parseRenderMode(null)).toBe('3d');
    expect(parseRenderMode('3d')).toBe('3d');
    expect(parseRenderMode('2d')).toBe('2d');
    expect(parseRenderMode('n’importe quoi')).toBe('3d');
  });

  it('reste en 2D tant que la 3D est mise de côté, même si elle avait été choisie', () => {
    expect(BOARD_3D_ENABLED).toBe(false);
    expect(resolveRenderMode('3d', true)).toBe('2d');
    expect(resolveRenderMode(null, true)).toBe('2d');
  });

  it('une fois remise, suit le choix enregistré, sauf sans WebGL', () => {
    expect(resolveRenderMode(null, true, true)).toBe('3d');
    expect(resolveRenderMode('2d', true, true)).toBe('2d');
    expect(resolveRenderMode('3d', false, true)).toBe('2d');
  });
});
