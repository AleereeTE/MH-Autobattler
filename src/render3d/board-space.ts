import { BOARD_COLS, BOARD_ROWS, type Hex } from '../core/hex.ts';
import { createLayout, hexCenter } from '../render/hex-layout.ts';

/**
 * Plateau dans l'espace 3D : le sol est le plan XZ (Y vers le haut), une unité de longueur vaut le rayon d'un
 * hexagone. Les cases gardent la disposition du plateau 2D (pointe en haut, rangées impaires décalées) ;
 * le centre du plateau est à l'origine, le camp du joueur (rangées 4 à 7) du côté des Z positifs, face à la caméra.
 */

/** Disposition 2D de référence, avec un rayon d'hexagone de 1 et sans marge. */
const LAYOUT = createLayout(1, 0);

/** Taille du plateau dans l'espace 3D (largeur sur X, profondeur sur Z). */
export const BOARD_WIDTH = LAYOUT.width;
export const BOARD_DEPTH = LAYOUT.height;

export interface WorldPoint {
  readonly x: number;
  readonly z: number;
}

/** Centre d'une case sur le sol. */
export function hexWorld(hex: Hex): WorldPoint {
  const center = hexCenter(LAYOUT, hex);
  return { x: center.x - BOARD_WIDTH / 2, z: center.y - BOARD_DEPTH / 2 };
}

/** Point situé à `progress` (0 → 1) entre deux cases, pour un déplacement. */
export function lerpHexWorld(from: Hex, to: Hex, progress: number): WorldPoint {
  const a = hexWorld(from);
  const b = hexWorld(to);
  return { x: a.x + (b.x - a.x) * progress, z: a.z + (b.z - a.z) * progress };
}

/** Toutes les cases du plateau, rangée par rangée. */
export function allHexes(): Hex[] {
  return Array.from({ length: BOARD_ROWS }, (_, row) => Array.from({ length: BOARD_COLS }, (_, col) => ({ col, row }))).flat();
}
