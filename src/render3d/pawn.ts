import {
  AnimationMixer,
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
import type { Hex } from '../core/hex.ts';
import { hexWorld, lerpHexWorld } from './board-space.ts';
import { breathing, idlePhase } from './idle.ts';
import type { FittedModel, ModelLibrary } from './models.ts';
import { BARS_ASPECT, barsSignature, barsTexture, faceSignature, faceTexture } from './token-textures.ts';

/**
 * Pion 3D d'une unité : un socle de la couleur du coût, un anneau de la couleur de l'élément (et un anneau de boss),
 * la face du jeton dressée face à la caméra, et ses barres au-dessus. Si l'unité a un modèle 3D (models.ts),
 * le modèle se dresse sur le socle et la face devient un petit médaillon au-dessus de lui, sous les barres.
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
/** Avec un modèle : taille du médaillon, et écarts au-dessus du modèle (médaillon, barres, textes). */
const MEDALLION_SCALE = 0.7;
const MEDALLION_GAP = 0.45;
const MODEL_BARS_GAP = 0.95;
const MODEL_HEAD_GAP = 1.2;
/**
 * ⚠️ Orientation des modèles : angle qui tourne un modèle exporté face aux Z positifs vers le camp adverse.
 * Les unités du joueur regardent vers les Z négatifs (l'ennemi), celles de l'ennemi vers les Z positifs.
 */
const FACING = { player: Math.PI, enemy: 0 } as const;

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
  private model: FittedModel | null = null;
  /** Lecteur de la vraie animation d'attente du modèle, s'il en a une. */
  private mixer: AnimationMixer | null = null;
  private alive = true;
  private readonly phase: number;
  private headHeight = PAWN_HEAD_HEIGHT;
  /** Case de l'unité (ou d'arrivée, passé la moitié d'un déplacement) : un clic sur le pion vise cette case. */
  hex: Hex = { col: 0, row: 0 };

  /** @param key clé de l'unité : elle fixe son rythme de respiration (toujours le même). */
  constructor(key: string | number) {
    this.phase = idlePhase(key);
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

  /** Met le pion à jour d'après l'unité de la scène (position, couleurs, face, barres, modèle, K.O.). */
  update(unit: SceneUnit, theme: BoardTheme, models: ModelLibrary): void {
    const point = unit.moving ? lerpHexWorld(unit.position, unit.moving.to, unit.moving.progress) : hexWorld(unit.position);
    this.group.position.set(point.x, 0, point.z);
    this.hex = unit.moving && unit.moving.progress >= 0.5 ? unit.moving.to : unit.position;
    this.face.userData = { hex: this.hex };
    if (this.model === null && unit.unitId !== undefined) this.attachModel(models.instance(unit.unitId));
    if (this.model !== null) this.model.object.rotation.y = FACING[unit.side];

    this.baseMaterial.color = new Color(unit.cost === 6 ? (theme.prismatic[0] ?? theme.costs[6]) : theme.costs[unit.cost]);
    this.ringMaterial.color = new Color(theme.elements[unit.element ?? 'none']);
    this.bossRing.visible = unit.boss === true;
    if (unit.boss === true) this.bossMaterial.color = new Color(unit.enraged === true ? theme.enraged : theme.boss);

    const faceKey = faceSignature(unit);
    if (faceKey !== this.faceKey) {
      this.faceKey = faceKey;
      this.replaceMap(this.faceMaterial, faceTexture(theme, unit));
    }
    this.alive = unit.alive;
    this.bars.visible = unit.alive;
    const barsKey = barsSignature(unit);
    if (unit.alive && barsKey !== this.barsKey) {
      this.barsKey = barsKey;
      this.replaceMap(this.barsMaterial, barsTexture(theme, unit));
    }
    this.setOpacity(unit.alive ? 1 : KO_OPACITY);
  }

  /**
   * Animation d'attente, à chaque image : la vraie animation du modèle s'il en a une, sinon une respiration.
   * Une unité K.O. ne bouge plus.
   * @param delta secondes écoulées depuis l'image précédente
   * @param seconds temps écoulé depuis le début, en secondes
   */
  animate(delta: number, seconds: number): void {
    if (this.model === null) return;
    if (this.mixer !== null) {
      if (this.alive) this.mixer.update(delta);
      return;
    }
    const pose = this.alive ? breathing(seconds, this.phase) : { scaleY: 1, scaleXZ: 1, sway: 0 };
    this.model.object.scale.set(pose.scaleXZ, pose.scaleY, pose.scaleXZ);
    this.model.object.rotation.z = pose.sway;
  }

  /** Point au-dessus du pion, dans l'espace 3D (textes flottants). */
  headPosition(): Vector3 {
    return new Vector3(this.group.position.x, this.headHeight, this.group.position.z);
  }

  /** Pose le modèle sur le socle : la face devient un médaillon au-dessus de lui, sous les barres. */
  private attachModel(model: FittedModel | null): void {
    if (model === null) return;
    this.model = model;
    model.object.position.y = BASE_HEIGHT;
    this.group.add(model.object);
    if (model.idle !== null) {
      // Chaque unité commence son animation à un moment différent, pour ne pas bouger en même temps que ses voisines.
      this.mixer = new AnimationMixer(model.object);
      const action = this.mixer.clipAction(model.idle);
      action.play();
      action.time = this.phase * model.idle.duration;
    }
    const top = BASE_HEIGHT + model.height;
    this.face.scale.set(MEDALLION_SCALE, MEDALLION_SCALE, 1);
    this.face.position.y = top + MEDALLION_GAP;
    this.bars.position.y = top + MODEL_BARS_GAP;
    this.headHeight = top + MODEL_HEAD_GAP;
  }

  /** Oublie les textures dessinées (changement de thème clair ou sombre). */
  invalidate(): void {
    this.faceKey = '';
    this.barsKey = '';
  }

  dispose(): void {
    // La géométrie des modèles est partagée par toutes les copies : seuls leurs matériaux (copiés) sont libérés.
    this.model?.object.traverse((object) => {
      if (object instanceof Mesh) for (const material of [object.material].flat() as Material[]) material.dispose();
    });
    this.mixer?.stopAllAction();
    if (this.model !== null) this.group.remove(this.model.object);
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
    const modelMaterials: Material[] = [];
    this.model?.object.traverse((object) => {
      if (object instanceof Mesh) modelMaterials.push(...([object.material].flat() as Material[]));
    });
    for (const material of [...this.materials(), ...modelMaterials]) {
      const transparent = opacity < 1 || material instanceof SpriteMaterial;
      if (material.transparent !== transparent) material.needsUpdate = true;
      material.transparent = transparent;
      material.opacity = opacity;
    }
  }

  private materials(): Material[] {
    return [this.baseMaterial, this.ringMaterial, this.bossMaterial, this.faceMaterial, this.barsMaterial];
  }
}
