import { AnimationClip, AnimationMixer, Box3, Group, Mesh, PropertyBinding, Vector3, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { modelYaw } from './model-tuning.ts';

/**
 * Modèles 3D des unités (étape 6) : un fichier `src/assets/models/<identifiant>.glb` remplace le pion de l'unité
 * (préparé par scripts/blender/convert-models.py). Vite trouve les fichiers tout seul ; une unité sans modèle
 * garde son pion. Chaque modèle est chargé une fois, ramené à la taille d'une case et posé au sol.
 */

const FILES = import.meta.glob<string>('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' });

/** Identifiant d'unité d'après le chemin d'un fichier : « …/models/tobi-kadachi.glb » → « tobi-kadachi ». */
export function modelId(path: string): string {
  return (path.split('/').pop() ?? path).replace(/\.glb$/i, '');
}

/** Adresse de chaque modèle trouvé à la compilation, par identifiant d'unité. */
export function modelUrls(files: Readonly<Record<string, string>> = FILES): Map<string, string> {
  return new Map(Object.entries(files).map(([path, url]) => [modelId(path), url]));
}

/**
 * ⚠️ Emprise au sol d'un modèle (sa plus grande dimension horizontale, queue comprise), en rayons d'hexagone :
 * un peu plus qu'une case, la queue peut déborder sur les voisines.
 */
export const MODEL_FOOTPRINT = 2.2;

/**
 * Facteur d'échelle et décalage qui posent une boîte englobante au sol, centrée sur la case,
 * avec la bonne emprise. Calcul pur (testé), appliqué par `normalize`.
 */
export function fitToTile(min: { x: number; y: number; z: number }, max: { x: number; y: number; z: number }, footprint = MODEL_FOOTPRINT) {
  const span = Math.max(max.x - min.x, max.z - min.z, 1e-6);
  const scale = footprint / span;
  return {
    scale,
    offset: { x: (-(min.x + max.x) / 2) * scale, y: -min.y * scale, z: (-(min.z + max.z) / 2) * scale },
    height: (max.y - min.y) * scale,
  };
}

/** Modèle prêt à poser : ramené à la taille d'une case, les pieds au sol, avec sa hauteur et son animation d'attente. */
export interface FittedModel {
  readonly object: Object3D;
  readonly height: number;
  /** Vraie animation d'attente (modèles de Rise), ou null : le pion le fait alors respirer. */
  readonly idle: AnimationClip | null;
}

/** Animation d'attente d'un modèle : celle qui s'appelle « idle », sinon la première. */
export function idleClip(clips: readonly AnimationClip[]): AnimationClip | null {
  return clips.find((clip) => clip.name === 'idle') ?? clips[0] ?? null;
}

/**
 * Ne garde que les pistes qui font bouger des os : certaines animations déplacent aussi le squelette entier
 * (position, rotation, échelle), ce qui défait l'orientation et la taille données au modèle.
 */
export function boneTracksOnly(clip: AnimationClip, root: Object3D): AnimationClip {
  const tracks = clip.tracks.filter((track) => {
    const target = root.getObjectByName(PropertyBinding.parseTrackName(track.name).nodeName);
    return target !== undefined && (target as { isBone?: boolean }).isBone === true;
  });
  return new AnimationClip(clip.name, clip.duration, tracks);
}

/** Boîte englobante du modèle, dans la pose du début de son animation d'attente s'il en a une. */
function boundingBox(scene: Object3D, idle: AnimationClip | null): Box3 {
  if (idle === null) return new Box3().setFromObject(scene);
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(idle).play();
  mixer.update(0);
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene, true);
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  return box;
}

function normalize(scene: Object3D, unitId: string, clip: AnimationClip | null): FittedModel {
  const idle = clip === null ? null : boneTracksOnly(clip, scene);
  // D'abord l'orientation propre au modèle (il doit regarder vers l'avant), puis la mise à la taille d'une case.
  scene.rotation.y = modelYaw(unitId);
  scene.updateMatrixWorld(true);
  const box = boundingBox(scene, idle);
  const fit = fitToTile(box.min, box.max);
  scene.scale.setScalar(fit.scale);
  scene.position.set(fit.offset.x, fit.offset.y, fit.offset.z);
  const holder = new Group();
  holder.add(scene);
  return { object: holder, height: fit.height, idle };
}

/**
 * Copie indépendante d'un modèle : son squelette (pour qu'il s'anime seul) et ses matériaux (pour que la transparence
 * d'un K.O. reste propre à l'unité).
 */
function cloneModel(model: FittedModel): FittedModel {
  const object = cloneSkinned(model.object);
  object.traverse((child) => {
    if (child instanceof Mesh) {
      child.material = Array.isArray(child.material)
        ? child.material.map((material: Material) => material.clone())
        : (child.material as Material).clone();
    }
  });
  return { object, height: model.height, idle: model.idle };
}

/** Bibliothèque des modèles : charge chaque fichier une fois, à la demande, et prévient quand il est prêt. */
export class ModelLibrary {
  private readonly loaded = new Map<string, FittedModel>();
  private readonly pending = new Set<string>();
  private readonly loader = new GLTFLoader();
  private readonly urls: ReadonlyMap<string, string>;
  private readonly onLoad: () => void;

  constructor(onLoad: () => void, urls: ReadonlyMap<string, string> = modelUrls()) {
    this.onLoad = onLoad;
    this.urls = urls;
  }

  /** L'unité a-t-elle un modèle (chargé ou non) ? */
  has(unitId: string): boolean {
    return this.urls.has(unitId);
  }

  /** Une copie du modèle de l'unité s'il est chargé ; sinon lance son chargement et renvoie null. */
  instance(unitId: string): FittedModel | null {
    const model = this.loaded.get(unitId);
    if (model !== undefined) return cloneModel(model);
    const url = this.urls.get(unitId);
    if (url !== undefined && !this.pending.has(unitId)) {
      this.pending.add(unitId);
      this.loader.load(
        url,
        (gltf) => {
          this.loaded.set(unitId, normalize(gltf.scene, unitId, idleClip(gltf.animations)));
          this.onLoad();
        },
        undefined,
        () => undefined, // modèle illisible : l'unité garde son pion
      );
    }
    return null;
  }
}

/** Hauteur du point le plus haut d'un objet posé au sol (pour placer les barres au-dessus d'un modèle). */
export function topOf(object: Object3D): number {
  return new Box3().setFromObject(object).getSize(new Vector3()).y;
}
