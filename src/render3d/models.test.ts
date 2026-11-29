import { describe, expect, it } from 'vitest';
import { MODEL_FOOTPRINT, fitToTile, modelId, modelUrls } from './models.ts';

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
});
