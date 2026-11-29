import type { Hex } from '../../core/hex.ts';
import { BoardView, type BoardDisplay } from './board-view.ts';

/**
 * Plateau du jeu.
 *
 * ⏸️ Le plateau 3D est mis de côté (2026-11-29) : la vue 3D n'est pas importée ici, pour que ni Three.js ni les
 * modèles `.glb` n'entrent dans l'application. Pour la remettre : passer `BOARD_3D_ENABLED` à true
 * (`render-mode.ts`), puis importer `Board3DView` (`board-view-3d.ts`) et la renvoyer quand `renderMode()` vaut '3d' :
 *
 *     return renderMode() === '3d' ? new Board3DView(onCellClick, onCellContextMenu) : new BoardView(…);
 */
export function createBoardView(
  onCellClick: (hex: Hex) => void,
  onCellContextMenu?: (hex: Hex, clientX: number, clientY: number) => void,
): BoardDisplay {
  return new BoardView(onCellClick, onCellContextMenu);
}
