import type { Hex } from '../../core/hex.ts';
import type { BoardScene, BoardTheme } from '../../render/board-canvas.ts';
import { Board3D } from '../../render3d/board3d.ts';
import { readTheme, type BoardDisplay } from './board-view.ts';

/** Le plateau en 3D : dessine les scènes et signale les clics sur les cases (le clic sur une unité vise sa case). */
export class Board3DView implements BoardDisplay {
  readonly element: HTMLElement;
  private readonly board = new Board3D();
  private theme: BoardTheme | null = null;
  private readonly onSchemeChange = (): void => {
    this.theme = null;
  };
  private readonly scheme = window.matchMedia('(prefers-color-scheme: dark)');

  constructor(onCellClick: (hex: Hex) => void, onCellContextMenu?: (hex: Hex, clientX: number, clientY: number) => void) {
    this.element = this.board.element;
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', 'Plateau de combat en 3D : 7 colonnes, 4 rangées par camp');
    this.element.addEventListener('click', (event) => {
      const hex = this.board.hexAt(event.clientX, event.clientY);
      if (hex !== null) onCellClick(hex);
    });
    this.element.addEventListener('contextmenu', (event) => {
      if (onCellContextMenu === undefined) return;
      event.preventDefault();
      const hex = this.board.hexAt(event.clientX, event.clientY);
      if (hex !== null) onCellContextMenu(hex, event.clientX, event.clientY);
    });
    this.scheme.addEventListener('change', this.onSchemeChange);
  }

  render(scene: BoardScene): void {
    this.theme ??= readTheme(this.element);
    this.board.render(scene, this.theme);
  }

  dispose(): void {
    this.scheme.removeEventListener('change', this.onSchemeChange);
    this.board.dispose();
  }
}
