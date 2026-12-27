# Monster Hunter Autobattler — Architecture technique

> Étape 2. Dernière mise à jour : 2026-11-20.
> Les règles de jeu sont décrites dans [game-design.md](game-design.md) ; ce document décrit comment le code est organisé.

---

## 1. Principes

1. **Le moteur ne connaît pas l'affichage.** Le code de combat est du TypeScript pur : aucun accès au DOM ni au Canvas. Il tourne aussi bien dans le navigateur que dans les tests ou dans un script Node.
2. **Les dépendances vont dans un seul sens** (de gauche à droite, un module n'importe jamais un module situé à sa droite) :

   ```
   core  →  data  →  rules  →  combat  →  render  →  render3d  →  ui
                                  └──────→  run  ──────────────────────↗
   ```

   `run` (le mode run : boutique, réserve, fusion, chasses) utilise le moteur de combat ; seule l'interface utilise `run`. `render3d` (plateau 3D, étape 6) réutilise le rendu 2D (scènes, dessin des jetons et des textes) ; seule l'interface l'utilise.

   Exemple : `combat` peut utiliser `rules`, mais `rules` n'importe jamais `combat`. Ainsi, on peut remplacer tout le rendu sans toucher au moteur.
3. **Déterminisme.** Le moteur n'utilise jamais `Math.random()`. Le hasard vient d'un générateur à graine (seed) stocké dans l'état du combat : *même équipe + même graine = même combat*, à l'identique. C'est ce qui rend les tests fiables et les replays possibles.
4. **Le combat produit des événements.** Chaque action (déplacement, attaque, dégâts, compétence, K.O.…) est enregistrée comme un événement daté. Le moteur simule le combat entier d'un coup, puis l'affichage *rejoue* les événements à la vitesse voulue (×1, ×2…).
5. **Les données sont séparées du code.** Les fiches d'unités sont de simples objets TypeScript ; les modifier ne demande pas de toucher au moteur.
6. **Petits fichiers, une seule responsabilité chacun.**

---

## 2. Arborescence

```
src/
  core/                 Outils génériques, sans notion de jeu
    rng.ts              Générateur aléatoire à graine
    hex.ts              Grille hexagonale : coordonnées, distances, voisins
  data/                 Données de gameplay (aucune logique)
    definitions.ts      Formes des fiches : unité, statistiques, compétence, bonus
    balance.ts          Constantes de règles (durée de combat, critique…)
    energy-profiles.ts  Génération d'énergie par rôle
    traits.ts           Traits, paliers et effets
    items.ts            Matériaux et objets
    units/              Les 12 unités du prototype (chasseurs, monstres)
    squads.ts           Escouades ennemies et équipe de démonstration
  rules/                Calculs purs (entrée → sortie, sans état)
    damage.ts           Réduction par la défense, critique, montants des compétences
    stats.ts            Statistiques de combat = fiche + bonus
    ranks.ts            Rangs ★ : multiplicateur des PV et de l'attaque, valeur de base par rang
    equipment.ts        Emplacements, fusion des matériaux, objets
    traits.ts           Comptage des traits et paliers actifs
    sudden-death.ts     Multiplicateurs de la mort subite
  combat/               Moteur de combat
    index.ts            API publique du moteur (seul point d'entrée pour l'extérieur)
    constants.ts        Ticks par seconde, limite de sécurité
    state.ts            État d'un combat en cours
    events.ts           Liste des événements de combat
    setup.ts            Création et validation d'un combat (équipement, traits)
    step.ts             Un tick de simulation
    unit-turn.ts        Ce que fait une unité pendant un tick
    simulate.ts         Simule un combat complet
    energy.ts           Gain d'énergie (avec blocage pendant une compétence)
    actions/            Actions : attaque, dégâts, soin, déplacement, bond, effets à l'impact
    behaviors/          Comportements : choix de cible, recherche de chemin
    skills/             Compétences : incantation et effets (dégâts, bouclier, soin, bonus)
    status/             Effets temporaires : bonus/ralentissements, boucliers, brûlure
    traits/             Effets des traits en combat (bonus, éclairs de Foudre)
  render/               Affichage d'un combat à partir de ses événements
    replay.ts           Reconstitue l'état visible à n'importe quel instant
    board-canvas.ts     Dessin Canvas 2D temporaire (hexagones, jetons, zones d'effet)
    skill-area.ts       Animation des zones d'effet (onde du centre vers l'extérieur)
    strikes.ts          Durée de l'élan et du retour de chaque attaque
    token-motion.ts     Mouvement des jetons (élan, reculs, esquive, K.O.)
    impact-canvas.ts    Dessin des projectiles, étincelles et éclats de K.O.
    hex-layout.ts       Passage cases ↔ pixels
    combat-summary.ts   Bilan par unité (dégâts, soins, K.O.)
    text-log.ts         Journal texte
    labels.ts           Libellés français
  render3d/             Plateau en 3D (Three.js, étape 6, ⏸️ mis de côté), qui dessine les mêmes scènes que le plateau 2D
    board-space.ts      Position des cases dans l'espace 3D
    board3d.ts          Scène : cases en relief, caméra, lumières, pions, calque 2D des textes et bandeaux, clics
    pawn.ts             Pion d'une unité (socle, anneaux, face du jeton ou modèle 3D, barres)
    models.ts           Modèles 3D des unités (.glb) : chargement, mise à la taille d'une case
    model-tuning.ts     Orientation propre à certains modèles
    idle.ts             Respiration des modèles sans animation (rythme propre à chaque unité)
    token-textures.ts   Face du jeton et barres dessinées en 2D, posées sur le pion
  run/                  Mode run (logique pure, sans affichage)
    index.ts            API publique du mode run (seul point d'entrée pour l'interface)
    state.ts            État d'une run : chasse, zennys, niveau, unités, stock, inventaire
    structure.ts        30 chasses en 3 stages, boss aux chasses 10, 20 et 30
    flow.ts             Déroulement : début de tour, combat, résultat, récompense, fin de run
    economy.ts          Revenus, intérêts, revente, prix des niveaux
    pool.ts             Stock commun des exemplaires et tirage selon le niveau de boutique
    shop.ts             Boutique : relance, achat, amélioration
    roster.ts           Réserve et plateau : réception, déplacement, vente
    merge.ts            Fusion automatique de 3 exemplaires et regroupement de l'équipement
    inventory.ts        Équiper depuis l'inventaire, retirer (retire-objet pour un objet)
    enemies.ts          Escouades ennemies générées selon un budget
    rewards.ts          Récompenses « 1 parmi 3 » : capture, puis choix tirés au hasard
    capture.ts          Monstres capturables d'une escouade vaincue
    save.ts             Sauvegarde : état de la run en JSON (générateur aléatoire compris) et reconstruction
    events.ts           Cases Événement : tirage, choix possibles et effets
  ui/                   Interface HTML/CSS
    app.ts              Coquille : titre et onglets (« Mode run », « Bac à sable »), choisis par l'adresse (#run, #sandbox)
    run/                Page « Mode run » (bandeau, boutique, réserve, inventaire, fin de combat)
    sandbox/            Page « bac à sable » (composition, équipement)
    planner/            Planificateur d'équipe : plan (modèle et stockage), fenêtre du planificateur, encadré du mode run
    shared/             Éléments communs : plateau, lecteur de replay, bilan, portraits, jetons, fiche d'unité, synergies
                        (couleurs des paliers), insignes des traits, filtre par coût, aperçus au clic droit
    dom.ts              Petit utilitaire de création d'éléments
    styles.css          Styles (thème clair et sombre)
  assets/portraits/     Images des jetons, une par unité (voir la section 5)
  sandbox/              Conversion des compositions prédéfinies en combats
  test-utils/           Aides pour les tests (unités de test, runs de test)
  main.ts               Point d'entrée du navigateur
scripts/
  simulate.ts           Simule un combat dans le terminal
```

Les tests sont placés à côté du fichier testé (`hex.ts` → `hex.test.ts`).

### Correspondance avec les responsabilités demandées

| Responsabilité | Emplacement |
|---|---|
| 1. Moteur de combat | `src/combat/` (`state`, `step`, `simulate`) |
| 2. Règles et calculs | `src/rules/` |
| 3. Données des chasseurs et des monstres | `src/data/` |
| 4. Compétences et effets | `src/combat/skills/` |
| 5. Comportements des unités | `src/combat/behaviors/` |
| 6. Progression et récompenses | `src/run/` (à venir) |
| 7. Interface utilisateur | `src/ui/` |
| 8. Rendu graphique et animations | `src/render/` |

---

## 3. Déroulement d'un combat

1. **Préparation** : un `CombatSetup` liste les unités de chaque camp et leur case. `createCombatState` vérifie ce placement et crée l'état du combat.
2. **Simulation** : `step` est appelé en boucle. **Un tick = 1/20 de seconde** de combat.
3. **Résultat** : `simulateCombat` renvoie le vainqueur, la durée et la liste complète des événements.

### Ordre des opérations dans un tick

1. Le compteur de ticks avance. À 60 s, un événement « mort subite » est émis.
2. Chaque unité vivante agit, dans l'ordre de son identifiant :
   1. elle gagne son énergie passive ;
   2. si elle est en train d'incanter une compétence, l'incantation progresse ;
   3. si elle est en train de se déplacer, le déplacement progresse ;
   4. sinon, elle choisit une cible, puis : se rapproche si la cible est hors de portée, lance sa compétence si son énergie est pleine, ou attaque.
3. **Les K.O. sont résolus tous ensemble, en fin de tick.**
4. On vérifie si le combat est terminé.

Pourquoi résoudre les K.O. en fin de tick ? Deux unités qui se frappent au même instant tombent ensemble : l'ordre de traitement ne favorise personne, et l'égalité (qui compte comme une victoire du joueur) devient possible.

### Fiche et état

- Une **fiche** (`UnitDefinition`, dans `data/`) décrit une unité : nom, rôle, élément, statistiques de base, compétence. Elle ne change jamais.
- Un **état de combat** (`CombatUnit`, dans `combat/`) décrit une unité pendant un combat : position, PV restants, énergie, cible, action en cours.

Les statistiques de combat sont calculées au début du combat : statistiques de la fiche ajustées au rang ★ (PV et attaque brute ×1,8 par rang), puis bonus des matériaux, des objets et des traits. Le rang (`rank` du placement, ★1 par défaut) choisit aussi la valeur de base de la compétence.

---

## 4. Événements de combat

| Événement | Signification | Utilité pour le rendu |
|---|---|---|
| `combatStart` | Liste des unités, de leurs positions et de leur énergie de départ | Placer les unités |
| `move` | Une unité part vers une case voisine (avec la durée du trajet) | Animer le déplacement |
| `leap` | Une unité bondit à côté de sa cible | Animation de bond |
| `attack` | Une unité attaque sa cible | Animation d'attaque |
| `damage` | Dégâts subis (montant, part absorbée, type, cause — attaque, compétence, brûlure, éclair ou effet d'objet —, critique, PV restants) | Chiffres de dégâts, barre de vie |
| `heal` | PV rendus | Chiffres de soin |
| `shield` | Bouclier gagné | Barre de bouclier |
| `status` | Brûlure, ralentissement ou bonus appliqué (avec sa durée) | Icônes d'état |
| `lightning` | Éclair du trait Foudre | Effet d'éclair |
| `skillCast` | Début d'incantation d'une compétence | Animation de préparation |
| `skillResolve` | La compétence prend effet | Effet visuel de la compétence |
| `enrage` | Un boss passe sous la mi-vie et s'enrage : sa compétence de boss remplace la sienne | Bandeau « … s'enrage ! », anneau rouge |
| `skillArea` | Zone touchée par un effet de compétence : centre (cible principale ou lanceur), rayon et type d'effet | Animation de la zone d'effet |
| `dodge` | Une attaque de base est esquivée (Léviathan) | Texte « Esquive » |
| `energy` | Relevé de l'énergie des unités en vie, toutes les 2 ticks (0,1 s) : elle change presque à chaque tick, un événement par changement serait trop lourd | Barre d'énergie (remise à 0 dès le `skillCast`, sans attendre le relevé suivant) |
| `death` | Une unité est K.O. | Animation de K.O. |
| `suddenDeath` | Début de la mort subite | Alerte visuelle |
| `combatEnd` | Vainqueur et raison de la fin | Écran de résultat |

---

## 5. Jetons des unités

| Partie du jeton | Signification |
|---|---|
| Fond | Coût : gris (1), vert (2), bleu (3), violet (4), doré (5), prismatique (6) |
| Image | Portrait de l'unité, ou ses initiales s'il n'y en a pas |
| Anneau | Élément (gris = sans élément) |
| Barre de vie | Camp : bleue pour le joueur, rouge pour l'ennemi |
| Barre fine sous la barre de vie | Énergie (en combat seulement) : jaune, grise quand elle est bloquée (bouclier, compétence en cours). Pleine, la compétence part |
| Pastille du bas | Rang : ★ bronze, ★★ argent, ★★★ or |
| Points sur le côté gauche | États : brûlure, ralentissement, accélération, poison (violet), paralysie (jaune pâle) |

Les couleurs sont des variables CSS (`--cost-1` à `--cost-6`, `--side-player`, `--side-enemy`, `--board-energy`…) dans `src/ui/styles.css`, avec une variante pour le thème sombre.

### Insignes et aperçus

- **Insignes des traits** (`ui/shared/trait-badges.ts`, symboles et couleurs dans `trait-styles.ts`) : un symbole et une couleur par trait, affichés sur les cartes (liste du bac à sable, boutique) et dans les fiches. Un test vérifie que chaque trait a le sien.
- **Aperçu d'un trait** (`ui/shared/trait-preview.ts`) : clic droit sur une synergie ou sur un insigne (cartes, fiches, unité sélectionnée). Il montre tous les paliers avec leur couleur (bronze, argent, or) et leur effet, et la liste des unités qui portent le trait. Depuis une synergie, il met en avant le palier actif de l'équipe et coche ses unités. Sur un insigne placé dans une carte, c'est l'aperçu du trait qui s'ouvre, pas la fiche de l'unité.
- **Clic droit** (`ui/shared/popover.ts`, `previews.ts`) : fiche d'une unité (liste, boutique, réserve, plateau), état d'une unité en plein combat (PV, bouclier, états, statistiques de début de combat), recettes d'un matériau (les 8 objets possibles et leurs statistiques, en signalant ceux qu'on peut faire avec l'inventaire) ou statistiques d'un objet.
- Pour l'aperçu en combat, l'événement `combatStart` contient l'équipement et les statistiques de combat de chaque unité (rang, objets et traits compris). L'aperçu montre aussi l'énergie (« Énergie : 45 / 100 », avec une barre, et la raison si elle est bloquée).

### Liste du bac à sable et bilan des combats

- **Filtre par coût** (`ui/shared/palette-groups.ts`, `cost-filter.ts`, partagés avec le planificateur) : la liste des unités reste groupée par coût croissant ; des boutons « Tous », 1 à 6 (aux couleurs des jetons) n'affichent qu'un coût. Recliquer sur le coût actif réaffiche tout. Le filtre ne touche que l'affichage : il ne relance pas la composition et n'arrête pas un replay.
- **Bilan par camp** (`render/combat-summary.ts` → `summariesBySide`, `ui/shared/results-view.ts`) : le tableau a une section « Alliés » puis une section « Ennemis », chacune ouverte par une ligne de titre à la couleur du camp avec le nombre d'unités encore debout, et triée par dégâts infligés. Commun au bac à sable et au mode run, il suit le replay en direct.

### Objets

- Chaque effet d'objet est un champ de bonus (`StatBonus`), comme les effets des traits : il s'additionne si l'unité porte deux fois le même objet. `computeCombatStats` les range dans les statistiques de combat.
- Le moteur les applique à des moments précis :
  - `combat/items/item-stats.ts` : ce qui change pendant le combat — chance de critique (Pouvoir latent, Faiblesse exploitée), vitesse d'attaque (Furie, Ressentiment, Pouvoir latent), dégâts des compétences (Coalescence), soins et boucliers (Bonus soin) ;
  - `combat/items/on-attack.ts` : effets d'une attaque de base qui touche (Éveil élémentaire, Briseur, Attaque explosion) ;
  - `actions/damage.ts` : à chaque coup — armure ignorée (Œil de l'esprit), Garde, Bénédiction divine, Garde offensive, Contre-attaque, vol de vie (Soif de sang) ;
  - `status/tick-statuses.ts` : chaque tick — Récupération (un soin par seconde), poison et paralysie (`status/ailments.ts`), fin du bonus de Garde renforcée ;
  - `skills/cast.ts` : à la fin d'une compétence — Coalescence, Garde renforcée, Grand rayon ;
  - énergie : Récupération d'endurance (attaque de base), Coups en chaîne (critique), Intimidateur (attaque qui touche).
- Statuts des objets (`status/ailments.ts`) : poison (dégâts élémentaires chaque seconde, cause `poison`, soins reçus −40 %) et paralysie (l'unité n'agit plus, son incantation est suspendue). Anti-fléaux en protège, comme de la brûlure et des ralentissements. Le replay les affiche en pastilles, le journal et l'aperçu en combat les nomment.
- Les tirages au hasard d'un objet (Bénédiction divine) n'ont lieu que si l'unité le porte : sans lui, un combat reste identique à graine égale.
- Les dégâts d'un objet ont la cause `item` : ils ne déclenchent ni les effets d'élément ni la Source de vie, mais comptent pour le vol de vie.

### Synergies

- `ui/shared/traits-view.ts` : chaque synergie porte l'insigne hexagonal de son trait (symbole de `trait-badges.ts`), sur fond **bronze, argent ou or** selon le palier atteint (`trait-medals.ts` : le dernier palier est toujours or), gris s'il n'est pas atteint. Les paliers (« 2 / 4 / 6 ») suivent, le palier actif sur fond de sa couleur.
- `traitList(units)` affiche les synergies d'une seule équipe : il sert aussi au planificateur.

### Planificateur d'équipe

- `ui/planner/plan-model.ts` : le plan (9 unités au plus, 1 Dragon noir au plus, trié par coût puis par nom), avec un message quand un ajout est refusé. `sanitizePlan` nettoie un plan relu du stockage (unités inconnues, doublons, excédent).
- `ui/planner/team-plan.ts` : le plan unique du joueur, gardé dans le navigateur (`localStorage`, clé `mh-autobattler:plan`) d'une run à l'autre.
- `ui/planner/planner-dialog.ts` : fenêtre modale (`<dialog>`) : liste des unités filtrable par coût à gauche, les 9 places du plan et ses synergies à droite. Les deux colonnes défilent chacune de leur côté et gardent leur position quand le plan change. Les aperçus au clic droit s'ouvrent dans la fenêtre (une fenêtre modale passe au-dessus de toute la page).
- `ui/planner/plan-panel.ts` : encadré « Plan » du mode run (unités possédées cochées) ; la boutique signale les unités du plan (« 📌 Plan »).

### Portraits

- Déposer une image dans `src/assets/portraits/`, nommée d'après l'identifiant de l'unité : `barroth.png`, `tobi-kadachi.webp`… (formats acceptés : png, webp, jpg, svg).
- Une image carrée est idéale : elle est recadrée dans le cercle. Les parties transparentes laissent voir le fond de la couleur du coût.
- Vite trouve les images à la compilation (`import.meta.glob`), donc aucune liste à tenir à jour.

### Attaques, impacts et K.O. (plateau 2D)

| Moment | Animation |
|---|---|
| Attaque au corps à corps | Élan : le jeton prend appui, bondit vers sa cible, puis revient |
| Attaque à distance (portée de plus d'une case) | Projectile de la couleur de l'élément du tireur, avec une traînée ; le tireur recule un peu |
| Coup reçu | Recul, éclat blanc discret et quelques étincelles |
| Coup critique | Recul plus fort, éclat franc, étincelles dorées tout autour |
| Esquive | Pas de côté, sans impact |
| K.O. | Le jeton éclate en 0,5 s et disparaît de sa case |

- **Anticipation** : le moteur n'a pas changé. Les événements d'un replay sont tous connus d'avance, donc `render/strikes.ts` (`planStrikes`) fait partir l'élan ou le projectile ⚠️ 5 ticks avant l'événement `attack`, pour qu'il arrive en même temps que les dégâts. L'élan est raccourci si l'unité vient de bouger, d'incanter ou d'être paralysée, ou si elle attaque très vite.
- **Mouvements** : `render/token-motion.ts` calcule la position des jetons (courbes pures, testées, toutes les distances ⚠️). `render/impact-canvas.ts` dessine projectiles, étincelles et éclats.
- **Lisibilité** : les barres de vie et les textes restent fixes sur la case. La brûlure et le poison n'animent pas la cible (trop fréquents). Une même unité ne reçoit pas deux éclats blancs à moins de ⚠️ 8 ticks d'écart (sauf critique) : elle ne clignote pas quand toute une équipe la vise.
- **Fin de combat** : le replay dure 0,8 s de plus que le combat (`OUTRO_TICKS`), le temps de finir les dernières animations ; `Frame.tick`, le chrono, s'arrête à la vraie fin.
- Le plateau 3D reçoit ces informations dans la même `BoardScene` (`strikes`, `hit`, `dodge`, `koAge`), mais ne s'en sert pas encore.

### Compétences secrètes et cris des Dragons noirs ★3

- **Données** : `UnitDefinition.masterSkill` (facultatif) remplace `skill` au ★3 ; `skillForRank` (`rules/ranks.ts`) choisit la bonne compétence pour le moteur et les fiches.
- **Moteur** : l'événement `skillCast` porte `master: true` pour une compétence secrète. Le replay en tire `Frame.ultimate` (2,5 s), que `scenes.ts` transforme en bandeau dessiné par `board-canvas.ts` (portrait, nom de l'unité, nom du sort).
- **Cri** : déposer un son dans `src/assets/sounds/`, nommé d'après l'identifiant de l'unité (`fatalis.mp3`, `alatreon.ogg`, `dire-miralis.wav`). `ui/shared/roars.ts` les trouve avec `import.meta.glob` et `UltimateCue` joue le cri une fois, au début du bandeau. Sans fichier, pas de son.

### Traits propres et nouvelles mécaniques de trait

- **Trait principal propre** : `UnitDefinition.elementTrait` remplace le trait d'élément dans `unitTraitIds` (`rules/traits.ts`). Magnamalo garde l'élément Feu pour ses dégâts et sa couleur, mais compte pour Feu infernal.
- **Instinct de meute** (Wyverne à crocs) : `dealDamage` retient l'auteur du dernier coup (`CombatUnit.lastHitBy`). À la résolution des K.O. (`combat/step.ts`), si c'est une unité de la meute, toutes les unités de la meute de son camp gagnent un cumul (`packStacks`), compté dans `attackSpeedOf`.
- **Marque infernale** (Feu infernal) : effet sur coup (`OnHitEffects.hellfire`), posé par `combat/status/hellfire.ts`, qui fait aussi exploser la marque au bout de son délai (cause de dégâts `hellfire`, zone animée comme une compétence). Statut `hellfire` dans le replay : pastille violette sur le jeton.

### Version boss

- **Données** : `UnitDefinition.bossSkill` (facultatif), dans `data/units/boss-skills.ts` ; réglages communs (mi-vie, escorte) dans `data/boss-version.ts` ; bonus de statistiques par stage dans `BossRule.bonus` (`data/run-balance.ts`).
- **Escouades** : `run/enemies.ts` pose le boss avec `Placement.boss` et son bonus (ajouté au renforcement du mode infini), puis une escorte réduite.
- **Moteur** : `CombatUnit.boss` et `enraged`. `combat/skills/enrage.ts` vérifie à chaque tick, après les actions et avant les K.O., si un boss est passé sous la mi-vie : il s'enrage, son énergie se remplit, et l'événement `enrage` part. `currentSkill` (`combat/skills/current-skill.ts`) choisit la compétence : celle de l'incantation en cours (mémorisée dans `cast.skill`, elle ne change pas en route), sinon la compétence de boss d'un boss enragé, sinon celle du rang.
- **Rendu** : le replay marque `FrameUnit.boss` et `enraged`, et réutilise `Frame.ultimate` pour le bandeau de rage (`headline` : « Rathalos s'enrage ! »). Le jeton du boss porte un anneau et une couronne (`drawBossMark`). Le cri du monstre se joue s'il est fourni.

---

## 6. Mode run

- **Toute la logique est dans `src/run/`**, sans affichage : les fonctions modifient un `RunState` et renvoient `{ ok: true }` ou `{ ok: false, reason }` (raison affichée telle quelle).
- **Déterminisme** : une run a sa propre graine. Boutique, escouades, récompenses et graines des combats en découlent ; seule la graine de départ vient de l'interface.
- **Sauvegarde** : `run/save.ts` convertit l'état en JSON (les fiches d'unités deviennent leur identifiant, le stock une liste, le générateur son état grâce à `Rng.state()`) et le reconstruit ; une sauvegarde d'une autre version (`SAVE_VERSION`) ou qui cite une unité disparue est ignorée. Le contrôleur (`ui/run/controller.ts`) sauvegarde après chaque changement dans `localStorage` (`ui/run/run-save.ts`), sauf tant qu'une sauvegarde trouvée à l'ouverture attend le choix du joueur (`pendingSave`) ; `ui/run/resume-view.ts` affiche l'écran de choix. Après une reprise, le panneau des récompenses s'affiche même sans combat regardé.
- **Carte** (`run/map.ts`) : chaque stage a sa carte, générée avec la graine de la run, escouades des cases de combat comprises (pour afficher le monstre cible). L'état garde la carte et le chemin parcouru (`path`) ; la phase `map` sert à choisir la case suivante (`chooseNode`), puis la préparation commence sur cette case. Forge (`run/forge.ts`), marchand (`run/merchant.ts`) et événement se quittent avec `leaveNode`. Côté interface : `ui/run/map-view.ts` (carte en SVG et cases proposées) et `ui/run/stop-views.ts` (panneaux de la forge et du marchand, et de l'événement via `ui/run/event-view.ts`).
- **Événements** : les 10 événements et leurs choix sont des données (`data/events.ts`, un effet typé par choix). `run/events.ts` tire l'événement en arrivant sur la case (parmi ceux pas encore vus, `seenEvents`), vérifie qu'un choix est possible (`eventChoiceBlocker`) et l'applique (`chooseEvent` dans `run/flow.ts`), avec un compte rendu (`state.event.result`). Effets différés : `nextHuntReinforced` (la prochaine chasse hors boss est tirée de nouveau comme une quête urgente dans `startRound`) et `nextCombatBonus` (ajouté aux placements du joueur dans `combatSetup`, effacé après le combat). La Stèle ancienne ouvre un choix de talent sans relance (`openTalentChoice` avec rareté imposée), qui ramène ensuite sur la case.
- **Talents de chasseur** : données dans `data/talents.ts` ; choix (tirage, reroll, effets immédiats) dans `run/talents.ts`, effets durables (revenus, relances, plateau, bonus de combat, traits) dans `run/talent-effects.ts`. Une phase `talent` précède la carte au début des stages 1 à 3. Les bonus de combat passent par `Placement.bonus` ; les unités de trait en plus par `CombatSetup.traitBonus`, que `countTraits` n'ajoute qu'aux traits présents. Côté interface : `ui/run/talent-view.ts` (choix et talents possédés).
- **Mode infini** (`run/infinite.ts`, `continueInfinite` dans `run/flow.ts`) : `RunState.infinite` passe à vrai après une run gagnée ; les étapes continuent au-delà de 30 (stages 4 et plus). Le renforcement des ennemis passe par un champ facultatif `bonus` des placements de combat (`Placement.bonus`, un `StatBonus` ajouté aux objets et aux traits), rempli par `generateSquad` ; la fiche d'unité l'affiche. Le record (plus haute étape atteinte) est gardé dans le navigateur par `ui/run/infinite-record.ts`, le contrôleur le met à jour à la fin du mode infini.
- **Le combat est simulé d'un coup** au clic sur « Lancer la chasse » : la run avance aussitôt, puis l'interface rejoue le combat. Pendant le replay, le bandeau affiche les valeurs d'avant le combat, et le résultat n'apparaît qu'à la fin.
- **Fusion** : après chaque arrivée d'unité (achat, récompense), `resolveMerges` cherche 3 exemplaires identiques du même rang. Un achat réserve pleine passe par une place d'attente, consommée par la fusion. `canReceive` vérifie la place en simulant l'arrivée sur une copie de l'état.
- **Stock** : les unités affichées en boutique sont retirées du stock ; une relance les y remet, une vente y rend ses exemplaires.
- La run en cours est gardée en mémoire quand on change d'onglet, mais pas encore sauvegardée (question ouverte n°9).

---

## 7. Commandes

| Commande | Effet |
|---|---|
| `npm install` | Installe les dépendances (une seule fois) |
| `npm test` | Lance tous les tests |
| `npm run test:watch` | Relance les tests à chaque modification |
| `npm run typecheck` | Vérifie les types TypeScript |
| `npm run simulate` | Simule l'équipe de démo contre l'escouade Moyenne (`npm run simulate -- 42 hard` : graine 42, escouade Difficile) |
| `npm run dev` | Lance le bac à sable dans le navigateur |

---

## 8. Choix provisoires à valider

Ces choix ont été nécessaires pour faire tourner le moteur. Ils sont isolés dans le code pour pouvoir être changés facilement.

| Choix | Valeur actuelle | Où le changer |
|---|---|---|
| Formule des compétences (question ouverte n°5) | base + Σ (ratio × statistique) | `rules/damage.ts` |
| Précision de la simulation | 20 ticks par seconde | `combat/constants.ts` |
| Vitesse de déplacement | 2 hexagones par seconde | `data/balance.ts` |
| Mort subite | +20 % de dégâts et −5 % de soins par seconde après 60 s | `data/balance.ts` |
| Énergie reçue en subissant un coup | Valeur fixe par coup, quel que soit le montant | `data/energy-profiles.ts` |
| Profils d'énergie | Tank 0 / 8 / 2 · Bruiser 8 / 0 / 4 · DPS 10 / 0 / 1 · Support 8 / 0 / 4 (par attaque / par coup subi / par seconde) | `data/energy-profiles.ts` |
| Lancement d'une compétence | Seulement quand la cible est à portée | `combat/unit-turn.ts` |
| Incantation | Ni attaque ni déplacement ; effet appliqué à la fin du temps d'incantation | `combat/skills/cast.ts` |
| Première attaque | Après un intervalle complet (1 / vitesse d'attaque) | `combat/unit-turn.ts` |
| Égalités de distance | L'unité garde sa cible actuelle si elle fait partie des plus proches, sinon l'ennemi au plus petit identifiant est choisi | `combat/behaviors/targeting.ts` |
| Limite de sécurité | 10 minutes de combat simulé | `combat/constants.ts` |
| Comptage des traits | Deux exemplaires de la même unité ne comptent qu'une fois | `rules/traits.ts` |
| Ralentissement maximal | La vitesse d'attaque ne descend pas sous 25 % | `data/balance.ts` |
| Réduction de dégâts maximale | 75 % | `data/balance.ts` |
| Brûlure | Un nouveau coup relance la durée sans décaler le prochain tic de dégâts | `combat/status/burn.ts` |
| Éclairs de Foudre | Attribués à la première unité Foudre debout ; plus d'éclairs si toutes sont K.O. | `combat/traits/lightning.ts` |
| Animation des zones d'effet | 0,7 s, chaque anneau s'allume avec un léger retard | `render/replay.ts`, `render/skill-area.ts` |

---

### Plateau 3D (étape 6)

- ⏸️ **Mis de côté** (2026-11-29) : le jeu s'affiche en 2D, sans bouton pour passer en 3D. `BOARD_3D_ENABLED` (`ui/shared/render-mode.ts`) vaut false, et `createBoardView` n'importe plus `Board3DView` : ni Three.js ni les modèles `.glb` n'entrent dans l'application (220 Ko de JavaScript au lieu de 770 Ko). Le code de `render3d/` reste dans le projet, vérifié par le typage et les tests. Pour le remettre : passer `BOARD_3D_ENABLED` à true et rebrancher `Board3DView` dans `createBoardView` (la ligne est rappelée dans son commentaire). Tout ce qui suit décrit le plateau 3D tel qu'il fonctionnera alors.
- ✅ **Three.js** (validé le 2026-11-29) : seule bibliothèque ajoutée au projet, parce qu'écrire de la 3D directement en WebGL n'aurait aucun intérêt. Elle ne sert qu'à `render3d/`.
- **Mêmes scènes qu'en 2D** : `Board3D.render(scene, theme)` reçoit la `BoardScene` que dessine le plateau 2D. Préparation, replay et bac à sable n'ont donc rien changé ; ils créent leur plateau avec `createBoardView` (`ui/shared/create-board-view.ts`), qui choisit la 2D ou la 3D, et le libèrent (`dispose`) quand on quitte la page.
- **Pions** : en attendant les modèles, un pion est un socle de la couleur du coût, un anneau de la couleur de l'élément (et un anneau de boss), la face du jeton dressée face à la caméra (même dessin qu'en 2D, `drawTokenFace`) et ses barres au-dessus. Les textures ne sont redessinées que si ce qu'elles montrent change.
- **Textes et bandeaux** : un calque 2D superposé reprend `drawOverlay` (textes flottants, bandeau de fin, bandeau de compétence secrète ou de rage), placé d'après la position des pions projetée à l'écran.
- **Clics** : un rayon partant de la caméra (`Raycaster`) trouve la face d'unité ou la case visée.
- **Modèles 3D** : un fichier `src/assets/models/<identifiant>.glb` remplace le pion de l'unité (Vite les trouve avec `import.meta.glob`). `ModelLibrary` charge chaque fichier une fois, le tourne vers l'avant (`model-tuning.ts`), le ramène à la taille d'une case (`fitToTile`, emprise ⚠️ 2,2 rayons, queue comprise) et le pose au sol ; chaque pion en reçoit une copie, matériaux compris (transparence des K.O.). Les unités du joueur regardent vers l'ennemi, et inversement. La face du jeton devient un petit médaillon au-dessus du modèle, sous les barres. Sans modèle, l'unité garde son pion.
- **Conversion des modèles** : `scripts/blender/convert-models.py`, lancé avec Blender sans interface, lit les archives extraites dans `assets-src/<identifiant>/` (ignoré par Git), fige la pose du squelette, réunit et allège les maillages (⚠️ 12 000 triangles au plus), ne garde que la texture de couleur réduite à 1024 pixels, puis exporte un `.glb` (0,3 à 1,4 Mo, environ 20 Mo pour les 25 monstres). ✅ Les `.glb` ne sont pas versionnés (extraits de jeux du commerce) : ils restent sur la machine, et `src/assets/models/LISEZ-MOI.md` explique comment les régénérer. Chaque morceau ne garde qu'un jeu de coordonnées de texture avant d'être réuni aux autres : sans ça, un modèle de World en gardait jusqu'à 75 et pesait 10 fois plus. Le format Collada (`.dae`) n'est lu que par Blender 4.5 LTS ; Blender 5 se limite aux `.fbx` et `.obj`.
- **Animation d'attente** : `Board3D.render` met la scène à jour, et `Board3D.frame` la dessine. L'interface appelle `frame` à chaque image (`requestAnimationFrame`, en pause quand l'onglet est caché), ce qui anime le plateau même pendant la préparation. Un modèle avec une animation « idle » la joue en boucle (`AnimationMixer`, chaque unité décalée dans le temps) ; les autres respirent (`idle.ts` : léger gonflement et balancement, rythme tiré de la clé de l'unité, sans hasard). Une unité K.O. ne bouge plus. Seules les pistes qui animent des os sont gardées (`boneTracksOnly`), et la taille d'un modèle animé est mesurée dans sa pose d'attente.
- **Modèles animés** : les 4 modèles de Rise (`ANIMATED` dans le script de conversion) gardent leur squelette et leur attente : celle du `.fbx` (Magnamalo), ou l'animation « 00001 » lue dans un `.smd` par le script lui-même (Khezu, Lunagaron, Mizutsune). Pour chaque os, la pose de Blender vaut repos_local⁻¹ × pose_locale du `.smd`. Ces modèles se copient avec `SkeletonUtils.clone`.
- **Réglage** (quand la 3D est active) : bouton « Plateau 3D / 2D » dans l'en-tête, gardé dans le navigateur (`ui/shared/render-mode.ts`) ; la page se recharge (run sauvegardée, bac à sable mémorisé). Sans WebGL, la 2D s'impose.

## 9. Prochaines étapes techniques

- **Les 36 objets** : codés (prototype-content.md) ; leurs valeurs restent à équilibrer en jouant.
- **Mode run, suite** : rien de prévu pour l'instant (voir les questions ouvertes de game-design.md).
- **Étape 6, suite (plateau 2D)** : animer les compétences et les effets d'éléments. Le plateau 3D reste en pause.
