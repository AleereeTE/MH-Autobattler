import { CanvasTexture, SRGBColorSpace } from 'three';
import { drawTokenFace, type BoardTheme, type SceneUnit } from '../render/board-canvas.ts';

/**
 * Textures dessinées en 2D et posées sur les pions 3D : la face du jeton (comme sur le plateau 2D)
 * et les barres de PV, de bouclier et d'énergie. Elles ne sont redessinées que si ce qu'elles montrent change.
 */

const FACE_SIZE = 128;
const FACE_RADIUS = 46;
const BARS_WIDTH = 128;
const BARS_HEIGHT = 28;

/** Ce que montre la face d'un jeton : si rien ne change, la texture reste la même. */
export function faceSignature(unit: SceneUnit): string {
  return [
    unit.label,
    unit.portrait ? 'portrait' : 'initiales',
    unit.cost,
    unit.element,
    unit.rank,
    unit.boss,
    unit.enraged,
    unit.selected,
    unit.casting,
    unit.burning,
    unit.chilled,
    unit.hasted,
    unit.poisoned,
    unit.paralyzed,
    unit.hellfire,
  ].join('|');
}

/** Ce que montrent les barres, arrondi au centième : les petites variations ne redessinent rien. */
export function barsSignature(unit: SceneUnit): string {
  const round = (value: number | undefined) => (value === undefined ? '-' : Math.round(value * 100));
  return [unit.side, round(unit.hpRatio), round(unit.shieldRatio), round(unit.energyRatio), unit.energyBlocked].join('|');
}

function canvas(width: number, height: number): HTMLCanvasElement {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function texture(source: HTMLCanvasElement): CanvasTexture {
  const result = new CanvasTexture(source);
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** Face du jeton, dessinée comme sur le plateau 2D (sans les barres). */
export function faceTexture(theme: BoardTheme, unit: SceneUnit): CanvasTexture {
  const source = canvas(FACE_SIZE, FACE_SIZE);
  const ctx = source.getContext('2d');
  if (ctx !== null) drawTokenFace(ctx, theme, { ...unit, alive: true }, { x: FACE_SIZE / 2, y: FACE_SIZE / 2 }, FACE_RADIUS);
  return texture(source);
}

/** Barres de PV (couleur du camp), de bouclier et d'énergie. */
export function barsTexture(theme: BoardTheme, unit: SceneUnit): CanvasTexture {
  const source = canvas(BARS_WIDTH, BARS_HEIGHT);
  const ctx = source.getContext('2d');
  if (ctx !== null) {
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    ctx.fillStyle = theme.hpBack;
    ctx.fillRect(0, 8, BARS_WIDTH, 11);
    ctx.fillStyle = unit.side === 'player' ? theme.player : theme.enemy;
    ctx.fillRect(0, 8, BARS_WIDTH * clamp(unit.hpRatio), 11);
    const shield = clamp(unit.shieldRatio ?? 0);
    if (shield > 0) {
      ctx.fillStyle = theme.shield;
      ctx.fillRect(0, 1, BARS_WIDTH * shield, 6);
    }
    if (unit.energyRatio !== undefined) {
      ctx.fillStyle = theme.hpBack;
      ctx.fillRect(0, 21, BARS_WIDTH, 6);
      ctx.fillStyle = unit.energyBlocked === true ? theme.energyBlocked : theme.energy;
      ctx.fillRect(0, 21, BARS_WIDTH * clamp(unit.energyRatio), 6);
    }
  }
  return texture(source);
}

/** Proportions de la texture des barres (largeur / hauteur), pour la taille du panneau 3D. */
export const BARS_ASPECT = BARS_WIDTH / BARS_HEIGHT;
