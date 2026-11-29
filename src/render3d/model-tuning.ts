/**
 * Réglages propres à certains modèles 3D, quand leur fichier d'origine n'a pas la même orientation que les autres.
 * Par défaut, un modèle converti regarde vers les Z positifs (sa tête vers l'avant).
 */

/** Rotation à ajouter (en radians, autour de l'axe vertical) pour qu'un modèle regarde vers l'avant. */
export const MODEL_YAW: Readonly<Record<string, number>> = {
  // Modèles de Monster Hunter Tri (Wii) : ils regardent vers les X positifs.
  'royal-ludroth': -Math.PI / 2,
  lagiacrus: -Math.PI / 2,
  barioth: -Math.PI / 2,
};

export function modelYaw(unitId: string): number {
  return MODEL_YAW[unitId] ?? 0;
}
