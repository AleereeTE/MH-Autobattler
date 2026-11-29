/**
 * Affichage du plateau (étape 6) : la 3D, avec la 2D gardée en option (machines modestes, transition).
 * Le choix est gardé dans le navigateur ; sans WebGL, la 2D s'impose.
 */

export type RenderMode = '2d' | '3d';

/**
 * ⏸️ Plateau 3D mis de côté (2026-11-29) : le jeu s'affiche en 2D, sans bouton, et Three.js n'est pas inclus dans
 * l'application. Le code 3D (`src/render3d/`) reste testé ; passer à `true` pour le remettre.
 */
export const BOARD_3D_ENABLED: boolean = false;

const STORAGE_KEY = 'mh-autobattler:render-mode';

/** Lit un choix enregistré ; tout contenu illisible donne la 3D, l'affichage par défaut. */
export function parseRenderMode(raw: string | null): RenderMode {
  return raw === '2d' ? '2d' : '3d';
}

/** Le navigateur sait-il afficher de la 3D (WebGL) ? */
export function supportsWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null || canvas.getContext('webgl') !== null;
  } catch {
    return false;
  }
}

/** Affichage à utiliser : la 2D si la 3D est mise de côté ou impossible (sans WebGL), sinon le choix enregistré. */
export function resolveRenderMode(stored: string | null, webGl: boolean, enabled = BOARD_3D_ENABLED): RenderMode {
  if (!enabled || !webGl) return '2d';
  return parseRenderMode(stored);
}

/** Affichage choisi, ou la 2D si la 3D n'est pas possible. */
export function renderMode(): RenderMode {
  if (!BOARD_3D_ENABLED) return '2d';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Stockage indisponible : affichage par défaut.
  }
  return resolveRenderMode(stored, supportsWebGl());
}

export function saveRenderMode(mode: RenderMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Stockage indisponible : le choix ne sera pas retenu.
  }
}
