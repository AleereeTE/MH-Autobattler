# MH Autobattler

Autobattler PvE solo au format roguelike, dans l'univers de Monster Hunter, inspiré de Teamfight Tactics et de Guildrun.
Projet personnel, jamais publié : les noms et monstres officiels de la série sont autorisés.

## Règles de travail (à respecter dans chaque session)

- **Répondre en français.** Expliquer les solutions techniques en termes accessibles à quelqu'un qui connaît TypeScript.
- **Avancer par étapes** (voir la feuille de route) et ne pas tout développer en même temps.
- **Ne jamais inventer une décision de game design importante.** Présenter des options avec leurs avantages et inconvénients, éventuellement une tendance clairement signalée, et laisser l'utilisateur trancher.
- **Ne pas ajouter de contenu réel** (unités, traits, objets, valeurs) sans validation. Les valeurs provisoires sont marquées ⚠️ dans le code et listées dans `docs/`.
- **Documenter chaque décision validée** dans `docs/`, avec une entrée dans l'historique en fin de `docs/game-design.md`.
- **Chaque fonctionnalité doit être testée.**
- **Ne commiter ou pousser que sur demande.**

## Feuille de route

1. **Game design** : règles validées ([docs/game-design.md](docs/game-design.md)).
2. **Architecture** : faite ([docs/architecture.md](docs/architecture.md)).
3. **Moteur de combat** : en place, avec tests automatisés.
4. **Prototype jouable** : bac à sable fait ([docs/prototype-content.md](docs/prototype-content.md)).
5. **Extension du gameplay** : en cours. Fait : rangs ★, zones d'effet animées, jetons illustrés, bilan en direct, première version du mode run (30 chasses, boutique, réserve, fusion automatique, économie, récompenses simplifiées), unités de coût 4 à 6 (Dragons anciens, Dragons noirs), éléments Eau et Dragon, paliers 2 / 4 / 6, planificateur d'équipe, carte des stages (chasses, quêtes urgentes, forges, marchands), les 36 objets, premier équilibrage des unités et Guilde partagée, mode infini, talents de chasseur (augments), niveau 10 et compétences secrètes des Dragons noirs ★3, Lea (chasseuse de coût 5), récompenses complètes et capture, version boss (rage à mi-vie), sauvegarde de la run, cases Événement, 4 nouvelles unités (Wyvernes à crocs, Nadia). À venir : rien de prévu pour l'instant (questions ouvertes de la section 14).
6. **Intégration graphique** : en cours, sur le plateau 2D. Fait : attaques animées (élan, projectile, impacts, critiques, esquives, K.O.). À venir : compétences et effets d'éléments. ⏸️ Le plateau 3D est mis de côté (2026-11-29) : le jeu s'affiche en 2D, le code 3D reste dans `src/render3d/` (pour le remettre : `BOARD_3D_ENABLED` dans `src/ui/shared/render-mode.ts`, puis `createBoardView`). Déjà fait en 3D : plateau (Three.js) avec pions, préparation et replay, 2D en option, modèles 3D chargés à la place des pions (25 monstres sur 26 ; il manque Dire Miralis et les chasseurs), animation d'attente (respiration, et vraies animations des 4 modèles de Rise). À la reprise : attaques et impacts.

Les questions de game design encore ouvertes sont dans la section 14 de `docs/game-design.md`. Les choix techniques provisoires sont dans la section 8 de `docs/architecture.md`.

## Documentation

| Fichier | Contenu |
|---|---|
| `docs/game-design.md` | Règles du jeu : la référence pour toute décision |
| `docs/architecture.md` | Organisation du code, événements de combat, choix provisoires |
| `docs/prototype-content.md` | Unités, traits, matériaux, objets et escouades du prototype |

## Commandes

| Commande | Effet |
|---|---|
| `npm install` | Installe les dépendances |
| `npm run dev` | Lance le jeu dans le navigateur (onglets « Mode run » et « Bac à sable ») |
| `npm test` | Lance les tests (Vitest) |
| `npm run typecheck` | Vérifie les types |
| `npm run build` | Vérifie les types et construit l'application |
| `npm run simulate -- 42 hard` | Simule l'équipe de démo dans le terminal (graine 42, escouade `easy`, `medium` ou `hard`) |
| `blender -b -P scripts/blender/convert-models.py -- assets-src src/assets/models` | Convertit les modèles 3D extraits dans `assets-src/` en `.glb` (Blender 4.5 LTS pour les `.dae`) ; les `.glb` restent hors de Git (voir `src/assets/models/LISEZ-MOI.md`) |

Avant de considérer un travail terminé : `npm run typecheck` et `npm test` doivent passer.

## Principes d'architecture

- **Technologies** : TypeScript, Vite, HTML/CSS et Canvas 2D, plus **Three.js** pour le plateau 3D (étape 6, seulement dans `src/render3d/`, mis de côté pour le moment). Pas de React, de framework ni de backend tant qu'ils n'apportent pas d'avantage concret.
- **Dépendances à sens unique** : `core → data → rules → combat → render → render3d → ui`, avec `run` entre `combat` et `ui`. Un module n'importe jamais un module situé à sa droite. L'extérieur n'utilise le moteur qu'à travers `src/combat/index.ts`, et le mode run qu'à travers `src/run/index.ts`.
- **Le moteur ne touche jamais au DOM.** Il fonctionne sans affichage et produit des événements que le rendu rejoue. La logique de combat et les animations ne se mélangent pas.
- **Déterminisme** : le moteur n'utilise jamais `Math.random()`. Tout le hasard passe par le générateur à graine (`src/core/rng.ts`).
- **Les données de gameplay** (`src/data/`) sont séparées de la logique.
- **Petits fichiers**, une seule responsabilité chacun.

## Conventions de code

- Identifiants en anglais, commentaires et textes affichés en français.
- Imports relatifs avec l'extension `.ts`, pour que `scripts/simulate.ts` tourne directement avec Node.
- L'option `erasableSyntaxOnly` est activée : pas d'`enum`, pas de `namespace`, pas de propriétés déclarées dans le constructeur (`constructor(private x: X)`).
- TypeScript strict, avec `noUncheckedIndexedAccess`.
- Les tests sont placés à côté du fichier testé (`hex.ts` → `hex.test.ts`) ; les aides de test sont dans `src/test-utils/`.
