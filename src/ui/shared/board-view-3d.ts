import type { Hex } from '../../core/hex.ts';
import type { BoardScene, BoardTheme } from '../../render/board-canvas.ts';
import { Board3D } from '../../render3d/board3d.ts';
import { readTheme, type BoardDisplay } from './board-view.ts';

/** Le plateau en 3D : dessine les scènes et signale les clics sur les cases (le clic sur une unité vise sa case). */
export class Board3DView implements BoardDisplay {
  readonly element: HTMLElement;
  // Un modèle 3D qui finit de se charger : on redessine la dernière scène pour l'afficher.
  private readonly board = new Board3D(() => this.redraw());
  private theme: BoardTheme | null = null;
  private lastScene: BoardScene | null = null;
  private readonly onSchemeChange = (): void => {
    this.theme = null;
  };
  private readonly scheme = window.matchMedia('(prefers-color-scheme: dark)');
  /** Boucle d'images (animations d'attente) ; le navigateur la met en pause quand l'onglet est caché. */
  private frameRequest: number | null = null;
  private readonly loop = (now: number): void => {
    this.board.frame(now);
    this.frameRequest = window.requestAnimationFrame(this.loop);
  };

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
    this.frameRequest = window.requestAnimationFrame(this.loop);
  }

  render(scene: BoardScene): void {
    this.lastScene = scene;
    this.theme ??= readTheme(this.element);
    this.board.render(scene, this.theme);
  }

  private redraw(): void {
    if (this.lastScene !== null) this.render(this.lastScene);
  }

  dispose(): void {
    if (this.frameRequest !== null) window.cancelAnimationFrame(this.frameRequest);
    this.scheme.removeEventListener('change', this.onSchemeChange);
    this.board.dispose();
  }
}
