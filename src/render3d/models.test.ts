import { describe, expect, it } from 'vitest';
import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { MODEL_FOOTPRINT, boneTracksOnly, fitToTile, idleClip, modelId, modelUrls } from './models.ts';

describe('modèles 3D des unités', () => {
  it('retrouve l’identifiant d’unité d’après le nom du fichier', () => {
    expect(modelId('../assets/models/tobi-kadachi.glb')).toBe('tobi-kadachi');
    expect(modelUrls({ '../assets/models/rathalos.glb': '/rathalos.glb' }).get('rathalos')).toBe('/rathalos.glb');
  });

  it('pose un modèle au sol, centré sur la case, à la taille d’une case', () => {
    // Un monstre long de 40 (queue comprise), large de 10 et haut de 12, décalé de son origine.
    const fit = fitToTile({ x: -15, y: 3, z: 0 }, { x: 25, y: 15, z: 10 });
    expect(fit.scale).toBeCloseTo(MODEL_FOOTPRINT / 40);
    expect(fit.offset.y).toBeCloseTo(-3 * fit.scale); // les pieds à y = 0
    expect(fit.offset.x).toBeCloseTo(-5 * fit.scale); // centré en x
    expect(fit.offset.z).toBeCloseTo(-5 * fit.scale); // centré en z
    expect(fit.height).toBeCloseTo(12 * fit.scale);
  });

  it('choisit l’animation d’attente : celle qui s’appelle « idle », sinon la première, sinon aucune', () => {
    const walk = new AnimationClip('walk', 1, []);
    const idle = new AnimationClip('idle', 1, []);
    expect(idleClip([walk, idle])).toBe(idle);
    expect(idleClip([walk])).toBe(walk);
    expect(idleClip([])).toBeNull();
  });

  it('ne garde que les pistes qui font bouger des os, pas le squelette entier', () => {
    const root = new Group();
    const armature = new Group();
    armature.name = 'Armature';
    const bone = new Bone();
    bone.name = 'Spine_00';
    armature.add(bone);
    root.add(armature);
    const clip = new AnimationClip('idle', 1, [
      new QuaternionKeyframeTrack('Spine_00.quaternion', [0], [0, 0, 0, 1]),
      new VectorKeyframeTrack('Armature.scale', [0], [1, 1, 1]),
      new VectorKeyframeTrack('Inconnu.position', [0], [0, 0, 0]),
    ]);
    expect(boneTracksOnly(clip, root).tracks.map((track) => track.name)).toEqual(['Spine_00.quaternion']);
  });
});
