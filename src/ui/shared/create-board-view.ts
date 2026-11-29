import type { Hex } from '../../core/hex.ts';
import { BoardView, type BoardDisplay } from './board-view.ts';
import { Board3DView } from './board-view-3d.ts';
import { renderMode } from './render-mode.ts';

/** Plateau selon l'affichage choisi : 3D par défaut, 2D en option (ou sans WebGL). */
export function createBoardView(
  onCellClick: (hex: Hex) => void,
  onCellContextMenu?: (hex: Hex, clientX: number, clientY: number) => void,
): BoardDisplay {
  return renderMode() === '3d' ? new Board3DView(onCellClick, onCellContextMenu) : new BoardView(onCellClick, onCellContextMenu);
}
