# Modèles 3D des unités

Ce dossier reçoit un fichier `.glb` par unité, nommé d'après son identifiant (`rathalos.glb`, `tobi-kadachi.glb`…).
Le plateau 3D les trouve tout seul : une unité avec un modèle l'affiche à la place de son pion ; sans modèle, elle garde son pion.

**Ces fichiers ne sont pas dans Git** : ils viennent de modèles extraits des jeux Monster Hunter et restent sur la machine.
Sur une autre machine, il faut les régénérer :

1. Extraire chaque archive de modèle dans `assets-src/<identifiant>/` (dossier ignoré par Git), par exemple `assets-src/rathalos/`.
2. Lancer le script de conversion avec Blender, depuis la racine du projet :

   ```
   blender -b -P scripts/blender/convert-models.py -- assets-src src/assets/models
   ```

   Blender 4.5 LTS lit tous les formats (`.dae`, `.fbx`, `.obj`) ; Blender 5 ne lit plus le Collada (`.dae`).
   On peut ne convertir que quelques unités en ajoutant leurs identifiants à la fin de la commande.

Si un modèle regarde dans la mauvaise direction, ajouter sa rotation dans `src/render3d/model-tuning.ts`.

Les monstres listés dans `ANIMATED` (en haut du script) gardent leur squelette et leur vraie animation d'attente ; il faut alors leur `.fbx` et, sauf pour Magnamalo, leur fichier d'animation `.smd`. Les autres respirent, animés par le jeu.
