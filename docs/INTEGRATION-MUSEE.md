# Défi « Un café, deux sucres, trois erreurs dans les logs » : configuration dans MUSEUM 2046

> Copie de `docs/KAFE.md` du dépôt du musée (https://github.com/taghle24226/NI-2026-DP, branche `main`), pour que le jury puisse la lire même si ce dépôt est privé. Les chemins et lignes se réfèrent au dépôt du musée.

Le musée envoie ses erreurs à **Kafé**, le projet annexe du défi (dépôt séparé : console d'administration, API de réception, base Postgres). Ce document décrit tout ce qui a été ajouté au musée pour cela, fichier par fichier et ligne par ligne.

Principe : un petit fichier sans dépendance (`src/shared/lib/kafe.ts`) écoute les erreurs du navigateur et les envoie à Kafé. Les limites d'erreur React (`SceneBoundary`, `AppBoundary`) y ajoutent le **nom du composant** et montrent au visiteur un **code d'incident** `K-XXXXX`, que l'admin colle dans la recherche de Kafé.

**Sans `VITE_KAFE_URL`, rien n'est envoyé** : le musée se construit et fonctionne exactement comme avant.

## Configuration

Variables d'environnement, lues au moment du build (Vite) :

| Variable | Exemple | Rôle |
| --- | --- | --- |
| `VITE_KAFE_URL` | `https://<kafe>/api/kafe/ingest` | Adresse de réception de Kafé. Vide : Kafé désactivé |
| `VITE_KAFE_KEY` | `kafe-public-key` | Clé publique, identique à `NEXT_PUBLIC_KAFE_KEY` côté Kafé |
| `VITE_KAFE_RELEASE` | `62c08fe` | Version du musée (commit Git), pour la piste « apparue après la version X » |

En local : copier `.env.example` vers `.env.local`. Sur Vercel : Settings → Environment Variables (le commit est disponible dans `VERCEL_GIT_COMMIT_SHA`).

Côté Kafé : ajouter l'adresse du musée dans `KAFE_ALLOWED_ORIGINS`.

## Fichiers et lignes

### Démarrage

| Fichier:ligne | Rôle |
| --- | --- |
| `src/main.tsx:10` | `initKafe({...})` : démarre la capture avant le premier affichage, avec l'adresse, la clé, la version et l'environnement |
| `src/main.tsx:23` | `<AppBoundary>` autour de toute l'application |

### Capture et transmission (`src/shared/lib/kafe.ts`)

| Ligne | Niveau | Ce qui est enregistré |
| --- | --- | --- |
| 142 | Exécution du code | Erreurs JavaScript non rattrapées (événement `error`, phase de capture) |
| 255 | Serveur web | Images, scripts, styles qui ne se chargent pas (`<img>`, `<script>`, `<link>`…) |
| 143 | Exécution du code | Promesses rejetées sans `catch` (ex. Safari qui refuse de lancer le son sans geste) |
| 149 | 3D | `webglcontextlost` : la carte graphique a interrompu une scène |
| 303 | Serveur web / API | Chaque requête `fetch` du même site reçoit un identifiant de requête ; toute réponse ≥ 400 devient un événement |
| 323 | Serveur web | Fichier demandé (modèle `.glb`, texture, JSON) mais page HTML reçue à la place : fichier absent derrière un repli SPA |
| 368 | Serveur web | Ressources de plus de 5 s (`PerformanceObserver`) |
| 184 | Composant | `kafe.capture(erreur, { component })` : appelé par les limites d'erreur, renvoie le code `K-XXXXX` |
| 241 | Transmission | Envoi groupé toutes les 2 s, en `text/plain` (pas de pré-requête CORS), `sendBeacon` à la fermeture de l'onglet |
| 169 | Démonstration | `?kafe=test` dans l'adresse déclenche une vraie erreur, pour la preuve en direct |

Chaque événement emporte les 30 dernières actions du visiteur (clics avec la salle concernée, navigation `#salle`, requêtes, avertissements de la console), la version, le navigateur, et un identifiant de visiteur aléatoire que Kafé hache avant de le stocker.

### Limites d'erreur (nom du composant + code pour le visiteur)

| Fichier:ligne | Composant dans Kafé | Effet pour le visiteur |
| --- | --- | --- |
| `src/shared/ui/SceneBoundary.tsx:18` | (prop `name`) | Envoie l'erreur avec le nom de la scène, affiche « Incident signalé · code K-XXXXX » (ligne 33) sous la version de repli |
| `src/shared/ui/AppBoundary.tsx:10` | `MUSEUM 2046 (application)`, niveau **fatal** | Page « Le musée a rencontré un problème », code d'incident, bouton Recharger, au lieu d'une page blanche |
| `src/features/exhibits/ExhibitDialog.tsx:72` et `:200` | `Inspecteur 3D` | **Nouveau** : avant, un modèle 3D introuvable faisait disparaître toute la page. Maintenant la fiche reste lisible (`Unavailable3D`, ligne 332) |
| `src/features/cabinet-gallery/CabinetGallery.tsx:176` | `Cabinet des hasards heureux` | Vitrines à plat |
| `src/features/immersive/ImmersiveMuseum.tsx:217` | `Exploration immersive` | Message de sortie existant |
| `src/features/portal/Threshold.tsx:416` | `Seuil (portail 3D)` | Portail sans WebGL |
| `src/features/rooms/HorizonsRoom.tsx:39` | `Horizons (globe 3D)` | Carte de repli |
| `src/features/stage/MuseumStage.tsx:131` | `Décor 3D du musée` | Décor masqué (le portail de la galerie, `GalleryPortal`, est dans ce décor) |

### Attribution des clics (`data-kafe-component`)

Un clic dans une zone marquée est rattaché à ce composant ; une erreur qui suit le clic de près hérite de son nom.

| Fichier:ligne | Composant |
| --- | --- |
| `src/features/rooms/RoomSection.tsx:195` | Nom de chaque salle (`Les Fondements de l'Humanité`, `Le Livre d'or`…) |
| `src/features/chronoscope/Chronoscope.tsx:120` | `Chronoscope` |
| `src/features/timeline/PresentLine.tsx:78` | `Ligne du présent` |
| `src/features/portal/Threshold.tsx:402` | `Le Seuil` |
| `src/features/exhibits/ExhibitDialog.tsx:67` | `Fiche d'œuvre` |
| `src/features/guide/ArchiveGuide.tsx:185` | `Guide ARCHIVE` |
| `src/features/settings/SettingsPanel.tsx:107` | `Paramètres` |
| `src/features/immersive/ImmersiveMuseum.tsx:213` | `Exploration immersive` |

## Consulter les erreurs

1. Ouvrir la console Kafé (`/kafe`, identifiant et mot de passe fournis avec la démo).
2. **Ctrl+K** et taper la phrase de l'admin : « ça a planté hier après-midi », « inspecteur hier vers 14h », ou le code `K-XXXXX` donné par un visiteur.
3. Ouvrir le problème en tête de liste (trié par impact) : pistes de cause, fil d'actions du visiteur, événements liés par la même requête, pile d'appels.

## Vérifié le 4 déc. 2026 (sur la version FINAL GOLD UNIVERSAL, `d9c2fd9`)

Musée construit avec Kafé en local, ouvert dans Chromium sans fenêtre, `nasa-webb.glb` retiré du build pour reproduire une panne :

- `?kafe=test` : l'erreur arrive dans Kafé.
- Chronoscope → 2021 → « Examiner l'objet et sa fiche » → « Examiner l'objet en 3D » : la fiche affiche « Objet 3D momentanément indisponible » et « Incident signalé · code K-… » ; la page reste en place. Kafé reçoit `FichierIntrouvable` (serveur web) et `Inspecteur 3D` avec le même identifiant de requête, et propose « Causée par un fichier introuvable dans serveur web ».
- Fonctionne avec `base: './'` (chemins relatifs) : l'identifiant de requête relie bien `./models/nasa-webb.glb` à l'erreur de l'inspecteur.
- Avant `d9c2fd9`, Kafé avait signalé `ips.placeholder.svg` introuvable (image cassée dans « La Science de Demain ») ; corrigé par l'équipe dans cette version : plus aucune erreur de chargement.
- Sous Windows, `npm run build` échoue avant Vite : `scripts/build-collection.mjs:30` cherche `/${année}/` dans des chemins écrits avec `\`. Sans effet sur Vercel (Linux) ; sous Windows, `npx vite build` construit le musée.
