import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type CanvasTexture,
  type Material,
} from 'three';
import type { BoardTheme, SceneUnit } from '../render/board-canvas.ts';
import { hexWorld, lerpHexWorld } from './board-space.ts';
import { BARS_ASPECT, barsSignature, barsTexture, faceSignature, faceTexture } from './token-textures.ts';

/**
 * Pion 3D d'une unité, en attendant les modèles : un socle de la couleur du coût, un anneau de la couleur
 * de l'élément (et un anneau de boss), la face du jeton dressée face à la caméra, et ses barres au-dessus.
 */

const BASE_HEIGHT = 0.16;
const FACE_HEIGHT = 1.2;
const FACE_SCALE = 1.55;
const BARS_HEIGHT = 2.15;
const BARS_WIDTH = 1.4;
/** Hauteur où s'affichent les textes flottants (dégâts, soins) au-dessus du pion. */
export const PAWN_HEAD_HEIGHT = 2.4;
/** Opacité d'une unité K.O. */
const KO_OPACITY = 0.25;

export class Pawn {
  readonly group = new Group();
  private readonly baseMaterial = new MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 });
  private readonly ringMaterial = new MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 });
  private readonly bossMaterial = new MeshStandardMaterial({ roughness: 0.3, metalness: 0.5 });
  private readonly faceMaterial = new SpriteMaterial({ transparent: true });
  private readonly barsMaterial = new SpriteMaterial({ transparent: true, depthTest: false });
  private readonly bossRing: Mesh;
  /** Face du jeton : sert aussi à repérer un clic sur l'unité. */
  readonly face: Sprite;
  private readonly bars: Sprite;
  private faceKey = '';
  private barsKey = '';

  constructor() {
    const base = new Mesh(new CylinderGeometry(0.5, 0.56, BASE_HEIGHT, 32), this.baseMaterial);
    base.position.y = BASE_HEIGHT / 2;
    const ring = new Mesh(new TorusGeometry(0.56, 0.05, 12, 48), this.ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = BASE_HEIGHT;
    this.bossRing = new Mesh(new TorusGeometry(0.7, 0.06, 12, 48), this.bossMaterial);
    this.bossRing.rotation.x = Math.PI / 2;
    this.bossRing.position.y = 0.04;
    this.face = new Sprite(this.faceMaterial);
    this.face.position.y = FACE_HEIGHT;
    this.face.scale.set(FACE_SCALE, FACE_SCALE, 1);
    this.bars = new Sprite(this.barsMaterial);
    this.bars.position.y = BARS_HEIGHT;
    this.bars.scale.set(BARS_WIDTH, BARS_WIDTH / BARS_ASPECT, 1);
    this.bars.renderOrder = 10;
    this.group.add(base, ring, this.bossRing, this.face, this.bars);
  }

  /** Met le pion à jour d'après l'unité de la scène (position, couleurs, face, barres, K.O.). */
  update(unit: SceneUnit, theme: BoardTheme): void {
    const point = unit.moving ? lerpHexWorld(unit.position, unit.moving.to, unit.moving.progress) : hexWorld(unit.position);
    this.group.position.set(point.x, 0, point.z);
    this.face.userData = { hex: unit.moving && unit.moving.progress >= 0.5 ? unit.moving.to : unit.position };

    this.baseMaterial.color = new Color(unit.cost === 6 ? (theme.prismatic[0] ?? theme.costs[6]) : theme.costs[unit.cost]);
    this.ringMaterial.color = new Color(theme.elements[unit.element ?? 'none']);
    this.bossRing.visible = unit.boss === true;
    if (unit.boss === true) this.bossMaterial.color = new Color(unit.enraged === true ? theme.enraged : theme.boss);

    const faceKey = faceSignature(unit);
    if (faceKey !== this.faceKey) {
      this.faceKey = faceKey;
      this.replaceMap(this.faceMaterial, faceTexture(theme, unit));
    }
    this.bars.visible = unit.alive;
    const barsKey = barsSignature(unit);
    if (unit.alive && barsKey !== this.barsKey) {
      this.barsKey = barsKey;
      this.replaceMap(this.barsMaterial, barsTexture(theme, unit));
    }
    this.setOpacity(unit.alive ? 1 : KO_OPACITY);
  }

  /** Point au-dessus du pion, dans l'espace 3D (textes flottants). */
  headPosition(): Vector3 {
    return new Vector3(this.group.position.x, PAWN_HEAD_HEIGHT, this.group.position.z);
  }

  /** Oublie les textures dessinées (changement de thème clair ou sombre). */
  invalidate(): void {
    this.faceKey = '';
    this.barsKey = '';
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (object instanceof Mesh) object.geometry.dispose();
    });
    for (const material of this.materials()) material.dispose();
    this.faceMaterial.map?.dispose();
    this.barsMaterial.map?.dispose();
  }

  private replaceMap(material: SpriteMaterial, map: CanvasTexture): void {
    material.map?.dispose();
    material.map = map;
    material.needsUpdate = true;
  }

  private setOpacity(opacity: number): void {
    for (const material of this.materials()) {
      material.transparent = opacity < 1 || material instanceof SpriteMaterial;
      material.opacity = opacity;
    }
  }

  private materials(): Material[] {
    return [this.baseMaterial, this.ringMaterial, this.bossMaterial, this.faceMaterial, this.barsMaterial];
  }
}
