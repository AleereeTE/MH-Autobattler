import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer,
} from 'three';
import { ROWS_PER_SIDE, hexKey, type Hex } from '../core/hex.ts';
import { areaColor, drawOverlay, type BoardScene, type BoardTheme } from '../render/board-canvas.ts';
import type { BoardLayout, Point } from '../render/hex-layout.ts';
import { areaCells } from '../render/skill-area.ts';
import { allHexes, hexWorld } from './board-space.ts';
import { ModelLibrary } from './models.ts';
import { Pawn } from './pawn.ts';

/**
 * Plateau en 3D (étape 6) : il dessine la même scène que le plateau 2D (`BoardScene`), avec des cases en relief,
 * des pions 3D et, par-dessus, un calque 2D pour les textes flottants et les bandeaux.
 * Il ne gère ni les clics ni le thème : l'interface les lui fournit (voir ui/shared/board-view-3d.ts).
 */

/** Proportions de l'affichage (largeur / hauteur). */
export const BOARD_3D_ASPECT = 4 / 3;

const TILE_RADIUS = 0.95;
const TILE_HEIGHT = 0.25;

interface Tile {
  readonly mesh: Mesh;
  readonly material: MeshStandardMaterial;
  readonly hex: Hex;
}

export class Board3D {
  /** Conteneur à insérer dans la page : la scène 3D et son calque 2D superposé. */
  readonly element: HTMLDivElement;
  private readonly renderer: WebGLRenderer;
  private readonly overlay: HTMLCanvasElement;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(36, BOARD_3D_ASPECT, 0.1, 100);
  private readonly tiles = new Map<string, Tile>();
  private readonly pawns = new Map<string | number, Pawn>();
  private readonly raycaster = new Raycaster();
  private themeUsed: BoardTheme | null = null;
  private readonly models: ModelLibrary;
  private current: { readonly scene: BoardScene; readonly theme: BoardTheme } | null = null;
  private lastFrame: number | null = null;

  /** @param onModelLoaded un modèle 3D vient d'être chargé : il faut redessiner la scène pour l'afficher. */
  constructor(onModelLoaded: () => void = () => undefined) {
    this.models = new ModelLibrary(onModelLoaded);
    this.element = document.createElement('div');
    this.element.className = 'board board-3d';
    this.element.style.aspectRatio = String(BOARD_3D_ASPECT);
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.domElement.className = 'board-3d-scene';
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'board-3d-overlay';
    this.element.append(this.renderer.domElement, this.overlay);

    // Caméra du côté du joueur, en hauteur, tournée vers le centre du plateau (comme dans TFT).
    this.camera.position.set(0, 13.5, 11.5);
    this.camera.lookAt(0, 0, 1.1);
    this.scene.add(new HemisphereLight(0xffffff, 0x51483a, 1.6));
    const sun = new DirectionalLight(0xffffff, 1.6);
    sun.position.set(-6, 12, 8);
    this.scene.add(sun);

    const geometry = new CylinderGeometry(TILE_RADIUS, TILE_RADIUS, TILE_HEIGHT, 6);
    for (const hex of allHexes()) {
      const material = new MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
      const mesh = new Mesh(geometry, material);
      const point = hexWorld(hex);
      mesh.position.set(point.x, -TILE_HEIGHT / 2, point.z);
      mesh.userData = { hex };
      this.scene.add(mesh);
      this.tiles.set(hexKey(hex), { mesh, material, hex });
    }
  }

  /**
   * Met la scène à jour : cases (sélection, zones d'effet) et pions. Elle se dessine à la prochaine image (`frame`),
   * appelée en continu par l'interface pour animer les modèles.
   */
  render(scene: BoardScene, theme: BoardTheme): void {
    if (theme !== this.themeUsed) {
      this.themeUsed = theme;
      for (const pawn of this.pawns.values()) pawn.invalidate();
    }
    this.current = { scene, theme };
    this.paintTiles(scene, theme);
    this.syncPawns(scene, theme);
  }

  /** Une image : anime les pions (attente), dessine la scène, puis les textes et bandeaux par-dessus. */
  frame(nowMs: number): void {
    const delta = this.lastFrame === null ? 0 : Math.min(0.1, (nowMs - this.lastFrame) / 1000);
    this.lastFrame = nowMs;
    if (this.current === null) return;
    const { width, height, ratio } = this.resize();
    if (width === 0 || height === 0) return;
    for (const pawn of this.pawns.values()) pawn.animate(delta, nowMs / 1000);
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(this.current.scene, this.current.theme, width, height, ratio);
  }

  /** Case sous un point de l'écran : celle de l'unité visée s'il y en a une, sinon la case du sol ; null hors du plateau. */
  hexAt(clientX: number, clientY: number): Hex | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const pointer = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(pointer, this.camera);
    // Un clic sur n'importe quelle partie d'un pion (socle, modèle, médaillon) vise la case de son unité.
    let nearest: { distance: number; hex: Hex } | null = null;
    for (const pawn of this.pawns.values()) {
      const hit = this.raycaster.intersectObject(pawn.group, true)[0];
      if (hit !== undefined && (nearest === null || hit.distance < nearest.distance)) nearest = { distance: hit.distance, hex: pawn.hex };
    }
    if (nearest !== null) return nearest.hex;
    const tileHit = this.raycaster.intersectObjects([...this.tiles.values()].map((tile) => tile.mesh), false)[0];
    return tileHit === undefined ? null : ((tileHit.object.userData as { hex?: Hex }).hex ?? null);
  }

  /** Libère la carte graphique (à appeler quand on quitte la page). */
  dispose(): void {
    for (const pawn of this.pawns.values()) pawn.dispose();
    this.pawns.clear();
    const first = this.tiles.values().next().value;
    first?.mesh.geometry.dispose();
    for (const tile of this.tiles.values()) tile.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** Taille d'affichage : la scène suit la largeur du conteneur, en restant nette sur les écrans denses. */
  private resize(): { width: number; height: number; ratio: number } {
    const width = this.element.clientWidth;
    const height = this.element.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    const canvas = this.renderer.domElement;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
      this.overlay.width = Math.round(width * ratio);
      this.overlay.height = Math.round(height * ratio);
      this.camera.aspect = height > 0 ? width / height : BOARD_3D_ASPECT;
      this.camera.updateProjectionMatrix();
    }
    return { width, height, ratio };
  }

  /** Couleur de chaque case : son camp, la case sélectionnée, puis les zones d'effet en cours. */
  private paintTiles(scene: BoardScene, theme: BoardTheme): void {
    const player = new Color(theme.cellPlayer);
    const enemy = new Color(theme.cellEnemy);
    for (const tile of this.tiles.values()) {
      tile.material.color.copy(tile.hex.row >= ROWS_PER_SIDE ? player : enemy);
      tile.material.emissive.setRGB(0, 0, 0);
    }
    const highlight = scene.highlight ?? null;
    if (highlight !== null) {
      const tile = this.tiles.get(hexKey(highlight));
      tile?.material.color.lerp(new Color(theme.highlight), 0.55);
    }
    for (const area of scene.areas ?? []) {
      const color = new Color(areaColor(theme, area));
      for (const cell of areaCells(area.center, area.radius, area.age)) {
        const tile = this.tiles.get(hexKey(cell.hex));
        if (tile === undefined) continue;
        tile.material.color.lerp(color, 0.6 * cell.intensity);
        tile.material.emissive.copy(color).multiplyScalar(0.35 * cell.intensity);
      }
    }
  }

  /** Crée, met à jour ou retire les pions pour qu'ils suivent les unités de la scène. */
  private syncPawns(scene: BoardScene, theme: BoardTheme): void {
    const seen = new Set<string | number>();
    for (const unit of scene.units) {
      seen.add(unit.key);
      let pawn = this.pawns.get(unit.key);
      if (pawn === undefined) {
        pawn = new Pawn(unit.key);
        this.pawns.set(unit.key, pawn);
        this.scene.add(pawn.group);
      }
      pawn.update(unit, theme, this.models);
    }
    for (const [key, pawn] of this.pawns) {
      if (seen.has(key)) continue;
      this.scene.remove(pawn.group);
      pawn.dispose();
      this.pawns.delete(key);
    }
  }

  /** Calque 2D : textes flottants au-dessus des pions (projetés à l'écran), bandeaux de fin et de compétence. */
  private drawOverlay(scene: BoardScene, theme: BoardTheme, width: number, height: number, ratio: number): void {
    const ctx = this.overlay.getContext('2d');
    if (ctx === null) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const centers = new Map<string | number, Point>();
    for (const [key, pawn] of this.pawns) {
      const projected = pawn.headPosition().project(this.camera);
      centers.set(key, { x: ((projected.x + 1) / 2) * width, y: ((1 - projected.y) / 2) * height });
    }
    // Les textes et bandeaux sont dimensionnés d'après la taille d'une case, comme sur le plateau 2D.
    const layout: BoardLayout = { size: width / 16, padding: 0, width, height };
    drawOverlay(ctx, layout, theme, scene, centers);
  }
}
