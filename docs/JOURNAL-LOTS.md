# Journal des lots

Claude Code complète ce fichier à la fin de chaque lot. Le porteur le relit avant de lancer le lot suivant.

## Modèle d'entrée

```
## Lot NN — Titre — jj/mm/aaaa

### Fait
- …

### Critères d'acceptation
- [x] Critère 1
- [ ] Critère 2 — raison si non coché

### Écarts par rapport au prompt
- …

### Dette technique
- …

### Questions ouvertes pour le porteur
- …
```

---

<!-- Les entrées commencent ici -->

## Lot 00 — Maquettes cliquables (sans backend) — 07/11/2026

### Fait
- Documents de référence ajoutés au dépôt : `CLAUDE.md`, `docs/` (cadrage, décisions, lots, interrupteurs, journal) et `prompts/lot-00-maquettes.md`.
- Projet SvelteKit seul dans `maquette/` (pas de monorepo) : Svelte 5 (runes), Tailwind CSS 4, composants au format shadcn-svelte, `adapter-static` avec page de repli `index.html`.
- Données fictives (`src/lib/fixtures.ts`) : agence Immo Démo, 6 propriétaires, 12 biens (Ouaga 2000, Tampouy, Pissy, Patte d'Oie, Dassasgho, Gounghin, Wemtenga, Zogona, Somgandé, Saaba centre, Saaba — Kouanda), 20 unités (15 louées, 3 libres, 2 réservées), 15 locataires. 3 mois d'échéances calculés à partir de la date du jour, avec 4 impayés, un paiement partiel, deux échéances du jour, un Mobile Money à rapprocher et des dépenses.
- 12 écrans : Accueil, Encaisser (choix du locataire), Encaisser (montant et moyen), Reçu, Encaissements, Impayés, Biens, Fiche bien avec feuille de publication, Plus, Propriétaires, Relevé propriétaire, Vitrine (liste et annonce).
- Barre de 4 onglets (Accueil, Biens, Encaissements, Plus), chaque pictogramme accompagné de son libellé, cibles ≥ 44 px, texte ≥ 16 px, clavier numérique pour les montants.
- Liens `wa.me` pré-remplis : reçu, relance polie, relevé propriétaire, contact depuis l'annonce, partage d'une annonce.
- Reçu avec numéro continu, QR code et impression. Paiement partiel imputé sur l'échéance la plus ancienne. Mobile Money déclaré : référence obligatoire et statut « à rapprocher ».
- Publication : 4 conditions vérifiées et affichées (unité libre, mandat actif qui l'autorise, 3 photos ou plus, loyer). Refus expliqué sinon. Une unité louée, réservée ou retirée n'a pas d'annonce.
- Les actions faites pendant la démo sont gardées dans le navigateur (`localStorage`) et effacées par « Réinitialiser la démo » (onglet Plus, avec confirmation).
- PWA : manifeste, icônes 192 et 512 (dont une icône masquable), service worker qui met l'application en cache (ouverture hors connexion).
- `GUIDE-ENTRETIEN.md` : préparation, déroulé en 10 minutes, les 8 questions, grille du test « sans explication ».
- Tests : 34 tests Vitest (formats FCFA, téléphone et date ; imputation ; publication ; relevé ; cohérence des données, y compris en fin et début de mois) et 15 tests Playwright en 360 × 800 (un fichier par parcours, plus PWA, hors ligne et 3G).

### Critères d'acceptation
- [ ] Les 6 parcours se font au doigt sur un Android d'entrée de gamme sans explication préalable — **à faire par le porteur** avec une personne extérieure ; la grille est dans `maquette/GUIDE-ENTRETIEN.md`. Les 6 parcours passent en émulation mobile tactile (Playwright, 360 × 800).
- [x] L'encaissement se fait en 3 gestes au plus avant la validation : choisir le locataire, puis **Valider** (montant pré-rempli, espèces par défaut). En Mobile Money : choisir le locataire, choisir le moyen, saisir la référence, puis **Valider**.
- [x] Aucun écran ne met plus de 1 seconde à s'afficher en 3G simulée après le premier chargement : 7 écrans enchaînés en 995 ms au total, avec le profil « Fast 3G » de Chrome (`e2e/07-pwa-performance.spec.ts`). Mesure faite en Chromium sur serveur, à confirmer sur un vrai téléphone.
- [x] La maquette s'installe comme application : manifeste `standalone`, icônes, service worker actif et ouverture hors connexion vérifiés par test. L'installation réelle sur Android reste à constater par le porteur.
- [x] `GUIDE-ENTRETIEN.md` est rédigé.

### Écarts par rapport au prompt
- **PWA** : le service worker est celui intégré à SvelteKit (`src/service-worker.ts`), pas le plugin PWA de Vite prévu par `CLAUDE.md` §2. La seule version du plugin compatible avec SvelteKit ≥ 2.63 (`@vite-pwa/sveltekit` 2.0.0, fondé sur `@unplugin-pwa` 0.0.3) ne passait pas le build : modules internes non résolus avec pnpm, adaptateur ignoré. **À trancher au lot 01.**
- **shadcn-svelte** : le CLI n'a pas pu télécharger les composants (`shadcn-svelte.com` est refusé par la politique réseau de l'environnement). Button, Badge, Card et Input sont écrits à la main au format shadcn-svelte (`tailwind-variants`, `clsx`, `tailwind-merge`, icônes `@lucide/svelte`), et `components.json` est en place.
- **Versions** : SvelteKit 2.70.4 et non 3.1.1, la dernière publiée, car `CLAUDE.md` fige SvelteKit 2. Vite 8, Svelte 5.57, Tailwind 4.3, Vitest 4.1, Playwright 1.63 (version du Chromium préinstallé).
- **Dépendance hors liste** : `qrcode`, pour un QR code lisible sur le reçu. Elle a été proposée avant le code.
- **`pnpm lint`** = `svelte-check` avec les avertissements bloquants. ESLint et Prettier ne sont pas installés : ils relèvent du socle (lot 01).
- **Textes** : ils ne sont pas centralisés dans `i18n/fr.ts`, car le code est jetable. Les libellés de statut sont dans `src/lib/labels.ts`.
- **Ajouts mineurs** : le moyen « Virement », en plus d'espèces et Mobile Money (il est cité au cadrage) ; une liste de la vitrine et une liste des propriétaires, pour la navigation ; un bouton « Retirer » sur une annonce publiée.
- **Aperçu** : `pnpm preview` lance un petit serveur statique Node (`scripts/serve-static.mjs`), parce que `vite preview` ne sert pas `/index.html`, dont le service worker a besoin.

### Dette technique
- Code jetable : rien n'est à reprendre tel quel au lot 01, seulement l'ergonomie et les règles de `rules.ts`, qui préfigurent `packages/shared`.
- La vitrine de la maquette est rendue côté client. La vraie vitrine (lot 12) sera rendue serveur. La page d'annonce de la maquette charge environ 70 Ko de JavaScript compressé (101 Ko pour toute l'application) : ce n'est pas représentatif.
- Le QR code et les liens envoyés pointent vers les pages de la maquette. Un reçu créé pendant la démo n'existe que sur le téléphone qui l'a créé.
- Le statut « à rapprocher » ne peut pas être levé dans la maquette : pas d'écran de rapprochement.

### Questions ouvertes pour le porteur
1. **Reçu d'un Mobile Money déclaré** : la maquette émet tout de suite un « reçu provisoire — paiement Mobile Money à rapprocher », avec un numéro. Faut-il plutôt ne rien émettre avant le rapprochement ? Cela touche les règles §5.6 et §5.9 (numéro attribué par le serveur à la validation), à trancher avant le lot 09.
2. **Base du relevé propriétaire** : la maquette calcule la commission sur les loyers **encaissés** dans le mois. Les agences calculent-elles sur l'encaissé ou sur le dû ? À demander pendant les entretiens.
3. **Hébergement de la maquette** : Cloudflare Pages est recommandé (gratuit, cohérent avec la pile). Le déploiement demande l'accès au compte du porteur.
4. **Plugin PWA pour le lot 01** : attendre une version stable de `@vite-pwa/sveltekit`, ou garder le service worker natif de SvelteKit ? Une décision écrite dans `docs/DECISIONS.md` est nécessaire si la pile change.
5. **Réseau de l'environnement de développement** : ouvrir l'accès à `shadcn-svelte.com` pour que le lot 01 utilise le CLI shadcn-svelte.

## Lot 00 bis — Maquette multiprofil et multiplateforme — 07/11/2026

Demande du porteur après test de la maquette : une expérience adaptée à chaque profil et à chaque appareil, et non un écran de téléphone étiré ; icônes professionnelles, aucune émoji. Décision D11, spécification `docs/UX.md`.

### Fait
- **Évaluation** : sur tablette et ordinateur, la maquette affichait l'écran du téléphone sur une colonne de 512 px avec la barre d'onglets ; un seul profil (gestionnaire). Les icônes étaient déjà toutes Lucide, sans émoji.
- **7 profils** (`src/lib/profiles.ts`) avec espace, navigation et périmètre de données propres (`scopeDataset`, qui préfigure les règles de synchronisation) : directeur, gestionnaire, agent de terrain (3 biens affectés, espèces « à valider »), bailleur particulier, propriétaire, locataire, visiteur ou acheteur. Sélecteur « Voir en tant que » pour la démonstration.
- **3 coques** (`src/lib/components/shell/`) : téléphone (onglets en bas), tablette (rail à gauche), ordinateur (menu latéral par sections, barre du haut, recherche Ctrl+K). Store `device` et rendu conditionnel, sans doubler les composants.
- **Écrans repensés par appareil** : tableau de bord en grille d'indicateurs et tableaux ; encaissements et impayés en tableaux avec sélection multiple, validation groupée et relances en série ; menus d'actions par ligne (clavier : flèches, Entrée, Échap) ; vues liste-détail pour les biens et l'encaissement dès 1024 px ; reçu et relevé avec panneau d'actions collant ; feuille du bas sur téléphone, boîte de dialogue sur tablette, tiroir sur ordinateur.
- **Nouveaux espaces** : propriétaire (revenus, biens, relevés), locataire (solde, échéances, reçus, contact et signalement, paiement Mobile Money affiché désactivé), vitrine avec Louer et Acheter, filtres et annonce en deux colonnes.
- **Tests** : 40 tests Vitest (dont `scopeDataset`, type d'appareil et test anti-émoji) ; 24 tests Playwright, dont `e2e/08-multiplateforme.spec.ts` (ordinateur 1440 × 900, tablette 820 × 1180 et 1180 × 820, profils, absence de débordement horizontal sur téléphone). Les 15 tests d'origine passent sans modification.

### Écarts
- Le back-office plateforme n'est pas maquetté : il relève du lot 04 (ordinateur d'abord).
- Les biens à vendre (`src/lib/sales.ts`) sont des fiches simples, sans lien avec le registre.

### Questions ouvertes pour le porteur
- Le libellé « Bailleur particulier » et son périmètre (formule Découverte, sans équipe) conviennent-ils ? À vérifier en entretien.

## Audit fonctionnel et décisions D12 à D19 — 08/11/2026

Demande du porteur avant le lot 01 : un audit fonctionnel et UX/UI complet (cautions et sortie du locataire, espace locataire, propriétaire multi-agences, ajout de biens et statuts, cycle de location, dépenses, modèle SaaS, direction artistique), sans modifier le code avant validation. Rapport : `docs/AUDIT.md`.

### Décisions validées par le porteur
- **D12** organisation (agence ou bailleur particulier) comme unité de cloisonnement ; **D13** comptes de personne et espaces propriétaire et locataire regroupant toutes les organisations, **dès le lancement** ; **D14** statut d'unité en quatre dimensions, occupation calculée ; **D15** compte de caution et décompte de sortie unique ; **D16** un seul mandat de gestion actif par unité ; **D17** aucune information transmise d'une organisation à une autre (le locataire suit son propre historique, rien n'est partagé entre agences) ; **D18** moyens de paiement en réglage d'organisation ; **D19** direction artistique, pas de 3D.

### Fait (documentation seulement, aucun code)
- `CLAUDE.md` : vocabulaire `organization_id`, modules `organizations` et `portals`, règles 12 à 16, glossaire.
- `docs/DECISIONS.md`, `docs/FEATURE-FLAGS.md` (clé `payments.mobile_money_manual` retirée, clés `portals.*` et `listings.facebook_publish` ajoutées), `docs/UX.md` (§2, §9, §10), `docs/LOTS.md`.
- Prompts révisés : lots 01 à 04, 06 à 14. Nouveaux prompts : `lot-00ter-maquette-audit.md` (en parallèle des lots 01 à 05), `lot-10bis-sortie-locataire.md`, `lot-10ter-espaces-personnels.md`.

### Écarts par rapport au rapport
- La sortie du locataire est placée au lot **10 bis** (et non « 08 bis ») : le décompte a besoin des encaissements (lot 09) et des dépenses (lot 10).
- La génération du bail en PDF n'est faite que si un modèle validé par un juriste est fourni avant le lot 08 ; la signature électronique est écartée (article 5 de la loi n° 103-2015/CNT), sans décision écrite à ce stade.

### Questions ouvertes
Voir `docs/DECISIONS.md` : lecture juridique de la loi n° 103-2015/CNT, réparations locatives (article 25), détenteur de la caution, légalisation des baux, nouvelle loi sur les données personnelles (ARCOD), prestataire SMS.

## Lot 00 ter — Maquette des écrans de l'audit — 08/11/2026

Prompt : `prompts/lot-00ter-maquette-audit.md`. Seul `maquette/` est modifié (exception à D10 limitée à ce lot), plus ce journal.

### Fait
- **Données de démonstration** : trois organisations, chacune avec son propre jeu de données isolé et sa propre numérotation de reçus (`src/lib/fixtures.ts`, `src/lib/fixtures-orgs.ts`) :
  - Immo Démo (inchangée en volume : 12 biens, 20 unités, 15 locataires) ; bail de Mme Mariétou Sorgho **en préavis** (caution de 100 000 FCFA, libre à la fin du mois) ; baux signés qui rendent « réservées » les deux unités qui l'étaient déjà.
  - **Horizon Immo**, deuxième agence : 2 biens, 3 unités, dont la Maison Kossodo de M. Issouf Sawadogo ; l'ancien bail de M. Rodrigue Yaméogo, clos avec le décompte du porteur (100 000 − 10 000 − 5 000 = 85 000 FCFA).
  - **Bailleur particulier** M. Issouf Sawadogo (Résidence Larlé, 2 logements, dont un **à remettre en état**). Le profil « Bailleur particulier » utilise désormais cette organisation, et non plus des biens d'Immo Démo (qui contredisaient D16).
  - Personnes et liens vérifiés (code SMS et acceptation) : M. Issouf Sawadogo, propriétaire dans les trois organisations ; M. Rodrigue Yaméogo, passé d'Horizon Immo à Immo Démo.
- **Statut en quatre dimensions** (`src/lib/unit-status.ts`) : occupation **calculée à partir des baux** (y compris le statut simplifié du lot 00) ; fiche unité `/biens/[bien]/[unité]` avec une pastille par dimension, le bail, le préavis, le compte de caution et une chronologie ; pastille de synthèse dans les listes, les cartes et les tableaux ; la publication et la vitrine suivent la disponibilité (libre ou en préavis, et prête).
- **Assistant d'ajout de bien** `/biens/nouveau` : cinq étapes (type et propriétaire, localisation avec repère et point GPS, unités, photos et médias, documents privés), brouillon enregistré à chaque étape et repris, fiche active seulement avec un mandat ; « Enregistrer n'est jamais publier ».
- **Sortie du locataire** `/sorties` et `/sorties/[bail]` : préavis ; état des lieux guidé pièce par pièce, comparé à l'entrée, signé des deux parties ; décompte unique et ses trois variantes (restitution après réparations ; caution imputée sur le dernier loyer par accord écrit daté avant le mois ; réparations faites par le locataire après accord et contre-visite) ; refus d'une retenue sans constat imputable, montant ou justificatif ; validation qui ajoute les mouvements au compte de caution et fait passer l'unité « à remettre en état », puis « en travaux », puis « disponible ».
- **Espace propriétaire** : patrimoine groupé par gestionnaire avec filtre, fiche bien (statut, loyers, bail et caution sans l'identité du locataire, dépenses, rendement brut sur valeur déclarée), revenus par mois et par gestionnaire, relevés de chaque agence, compte (gestionnaires, liens vérifiés, lectures journalisées).
- **Espace locataire** : historique des deux baux (chaque élément porte son organisation), caution et décompte avec justificatifs, reçus des deux agences, signalements suivis (reçue, planifiée, faite).
- **Back-office** `/admin` (ordinateur d'abord, utilisable sur tablette et téléphone) : organisations et état effectif des fonctionnalités avec la raison ; formules et abonnements avec paiement saisi à la main ; interrupteurs à trois positions avec motif, confirmation qui compte les organisations touchées et couleur d'alerte ; exceptions par organisation ; accès d'assistance motivé, en lecture seule et limité à deux heures ; journal.
- **Choix de l'espace** `/espaces`, et « Changer d'espace » dans le menu du compte.
- **Composants** (`docs/UX.md` §10) : assistant pas à pas, chronologie, circuit d'accord, pastilles de statut, grosses réponses (ChoiceGroup).
- **Présentation aux pilotes** : déroulé, questions et fiche de remarques ajoutés à `maquette/GUIDE-ENTRETIEN.md`.
- **Tests** : 78 tests Vitest (dont `unit-status`, `deposit`, `portals` et `platform` : occupation calculée, décompte et variantes, retenues refusées, plafond des sorties, lecture une organisation à la fois et seulement sur lien accepté, aucune donnée d'une autre organisation) ; 48 tests Playwright, dont `e2e/09-audit.spec.ts` (7 parcours × 3 appareils, refus d'une retenue sans justificatif, débordement horizontal sur téléphone des 19 nouvelles pages, onglets des espaces personnels). Les 15 tests d'origine et ceux du lot 00 bis passent sans modification ; le test anti-émoji couvre les nouveaux fichiers.

### Critères d'acceptation
- [ ] Le porteur a présenté la sortie du locataire et l'espace propriétaire aux trois agences pilotes ; leurs remarques sont consignées ici, et les écarts avec D14 à D17 sont signalés avant le lot 06 — **à faire par le porteur** ; déroulé, questions et fiche de remarques dans `maquette/GUIDE-ENTRETIEN.md` (section « Lot 00 ter »).
- [ ] Les réponses des pilotes aux questions ouvertes (détenteur de la caution, légalisation des baux) sont reportées dans `docs/DECISIONS.md` — **à faire après les rendez-vous** ; les deux questions figurent dans le guide. Claude Code ne modifie `docs/DECISIONS.md` que sur demande du porteur.

### Écarts par rapport au prompt
- **Préavis et sortie** : la remise des clés et l'état des lieux se font « aujourd'hui » dans la démo, avant la fin du préavis (30/11), pour pouvoir dérouler la sortie à toute date ; le loyer du dernier mois reste dû jusqu'à la fin du préavis.
- **Variante B** : la maquette impute la caution sur le loyer du mois où finit le préavis, s'il n'est pas payé ; l'accord du locataire est daté du 22 du mois précédent. L'imputation n'est pas encore transformée en encaissement avec reçu (lot 10 bis).
- **Contestation du décompte** et **transfert de gestion** : non maquettés (lot 10 bis), seulement mentionnés.
- **Rendement** : calculé sur une valeur déclarée par le propriétaire dans son espace (donnée fictive), jamais vue par les agences.
- **Préavis donné par le locataire en ligne** : non maquetté ; l'espace locataire renvoie vers l'agence.
- **Lecture de la loi n° 103-2015/CNT** (délais de préavis de 2 ou 3 mois, état des lieux, usure normale, plafond de deux mois) : appliquée telle que retenue par l'audit, à confirmer par un juriste.

### Dette technique
- Code jetable, comme aux lots 00 et 00 bis. Les règles pures (`unit-status.ts`, `deposit.ts`, `portals.ts`) préfigurent `packages/shared` et le module `portals`.
- Le back-office n'a pas de rôles plateforme distincts (administrateur général, assistance, commercial, finances) ni de simulateur ; la résolution des interrupteurs n'y traite pas les exceptions par personne ni le réglage du directeur.
- Les textes restent dans les composants (pas de `i18n/fr.ts`).
- Les biens créés avec l'assistant et les sorties validées ne vivent que dans le navigateur qui les a saisis.

### Questions ouvertes pour le porteur
1. **Détenteur de la caution** et **légalisation des baux** : à poser aux trois pilotes (questions 1 et 2 du guide).
2. **Variante B** : faut-il permettre de garder une partie de la caution pour les dégâts, comme le recommande l'audit, ou laisser l'agence refuser l'accord ? La maquette affiche seulement ce qu'il restera.
3. **Remise des clés avant la fin du préavis** : les agences rendent-elles la caution dès la remise des clés, ou seulement à la fin du préavis ?
4. **Rendement** : les propriétaires accepteraient-ils de déclarer la valeur de leur bien ? Sinon, afficher seulement le taux d'occupation et le net.
## Complément de l'audit : contrats de bail et documents — 08/11/2026

Demande du porteur : une vraie gestion contractuelle intégrée à la gestion locative (`docs/AUDIT.md` §C7), analysée à partir du modèle de contrat d'une agence pilote.

### Décisions validées
- **D20** contrat = document du bail, cycle distinct ; modèle Word de l'organisation rempli automatiquement ; légalisation et enregistrement suivis sans bloquer ; bail en vigueur possible sans contrat signé, avec alerte.
- **D21** signature manuscrite et scan au MVP ; un PDF déposé n'est jamais une signature électronique.
- **D22** registre de documents avec matrice de confidentialité par type.
- **D23** docxtemplater (cœur MIT) et Gotenberg (MIT) ajoutés à la pile.
- **D24** bailleur désigné par le contrat ; préavis, reconduction, pénalité, garantie des factures et délai de restitution en paramètres du bail.

### Fait (documentation seulement)
`CLAUDE.md` (pile, module `documents`, règle 17, glossaire), `docs/DECISIONS.md`, `docs/LOTS.md`, `docs/UX.md` §10 (écrans, matrice), `docs/AUDIT.md` ; nouveau prompt `lot-08bis-contrats.md` ; prompts 00 ter, 03, 06, 07, 08, 09, 10 bis, 10 ter et 11 complétés.

### Questions ouvertes
Agence qui signe comme bailleur ; reconduction tacite et clauses de pénalité et de préavis ; délai et coût de la légalisation ; conservation des pièces d'identité ; modèles des deux autres pilotes.

### Décision ajoutée le 08/11/2026
- **D25** : modèle de contrat par défaut conforme à la loi n° 103-2015/CNT, pour toute organisation sans modèle (deux des trois pilotes, bailleurs particuliers) ; relu par un juriste avant la première signature réelle. Clauses listées dans `prompts/lot-08bis-contrats.md`.
- Les écrans de contrats ajoutés au prompt du lot 00 ter après sa réalisation ne sont pas maquettés ; ils le seront au lot 08 bis ou dans une reprise de la maquette si le porteur la demande.

## Lot 01 — Socle technique — 08/11/2026

Prompt : `prompts/lot-01-socle.md`. Décisions du porteur avant le lot : porte 0 franchie (3 agences pilotes engagées), SvelteKit 3 (D26), dépendances hors liste validées, Express, SeaweedFS à la place de MinIO (D27), préparation à la montée en charge dans le périmètre.

### Fait
- **Monorepo** pnpm 10 + Turborepo : `apps/api`, `apps/web`, `packages/shared`, `infra/`, `scripts/`. TypeScript 6.0.3 `strict` partout (avec `noUncheckedIndexedAccess`), ESLint 10 (`typescript-eslint`, `eslint-plugin-svelte`) et Prettier communs. `maquette/` reste hors du workspace (D10).
- **`packages/shared`** (ESM, compilé dans `dist/`) : `money.ts` (`formatFcfa`, `parseFcfa`, `fcfaSchema` ; décimales, négatifs et valeurs non sûres refusés), `phone.ts` (E.164 `+226`, formatage, `phoneSchema`), `ids.ts` (UUIDv7 par `uuid`), `dates.ts` (jj/mm/aaaa, heure de Ouagadougou).
- **API NestJS 12 sur Express** :
  - configuration validée par Zod au démarrage, qui refuse de démarrer en nommant chaque variable manquante ;
  - journaux pino en JSON avec identifiant de requête (`x-request-id`, repris s'il est sûr, sinon UUIDv7) ;
  - erreurs uniformes `{ code, message, details }`, sans jamais exposer une erreur interne ;
  - Sentry désactivable (vide = coupé), sans données personnelles.
- **Montée en charge** (demande du porteur) :
  - deux points d'entrée, `main.ts` (HTTP) et `worker.ts` (BullMQ), lancés comme deux processus ;
  - API sans état ;
  - `DATABASE_POOL_MAX` et `DATABASE_STATEMENT_TIMEOUT_MS` réglables, le délai étant appliqué par `SET LOCAL` dans chaque transaction (compatible PgBouncer en mode transaction) ;
  - `/health/live` et `/health/ready` (base, Redis, stockage ; 503 dès le début d'un arrêt) ;
  - arrêt propre sur SIGTERM et SIGINT avec délai maximal (`SHUTDOWN_TIMEOUT_MS`).
- **Base** : Drizzle ORM 0.45 et drizzle-kit, migrations SQL versionnées. Migration `0000_socle` : rôles `app_api` et `app_admin` sans `BYPASSRLS` ni superutilisateur, privilèges par défaut sur les futures tables, fonction `current_organization_id()`. Les mots de passe des rôles sont lus dans les URL de `.env` par `pnpm db:migrate`, jamais écrits dans une migration. `withOrganization(organizationId, fn)` ouvre une transaction et fixe `app.organization_id` par `set_config(…, true)`, l'équivalent paramétré de `SET LOCAL`.
- **Files de tâches** : BullMQ 6 sur Redis (`ioredis` 6, conforme à la dépendance paire `>=5` de BullMQ), processeur d'exemple dans le worker seulement, concurrence réglable (`WORKER_CONCURRENCY`), tableau de bord bull-board sur `/admin/queues` coupé en production.
- **Stockage** derrière une interface : S3 (`@aws-sdk/client-s3`, SeaweedFS en développement) ou dossier local (tests et sessions sans Docker, refusé en production).
- **Web SvelteKit 3** :
  - `adapter-node`, Tailwind 4, thème de la maquette, composants au format shadcn-svelte, icônes Lucide ;
  - configuration dans `vite.config.ts`, alias `#lib`, textes dans `src/lib/i18n/fr.ts` ;
  - manifeste PWA et service worker natif (`src/service-worker/index.ts`, `$app/manifest`, ouverture hors connexion) ;
  - coque responsive (onglets, rail, menu latéral et barre du haut) avec le store `device` et un rendu `{#if}` ;
  - navigation déclarée pour les 8 profils, écrans vides avec le lot qui les construit, espaces `/espace/proprietaire` et `/espace/locataire`, choix de l'espace `/espace`, back-office `/admin`, vitrine rendue côté serveur ;
  - composants `Sheet`, `ActionMenu`, `PageHeader`, `page` et `page-narrow` ; test anti-émoji.
- **Infrastructure locale** : `infra/docker-compose.dev.yml` (PostgreSQL 16.15 avec `wal_level=logical`, Redis 7.4, SeaweedFS 4.51) ; `pnpm infra:up` attend que les services soient sains et crée le compartiment S3.
- **Sessions Claude Code en ligne** : `.claude/settings.json` appelle `scripts/session-start.sh`. Le script ne fait rien hors session cloud. Il saute `pnpm install` si les manifestes et le fichier de verrouillage n'ont pas changé, démarre les services, puis applique les migrations. Mesures : 10 s depuis des services arrêtés, 6 s ensuite.
- **CI** GitHub Actions (`.github/workflows/ci.yml`) :
  - un job installation, lint, typecheck et tests unitaires et d'intégration, avec PostgreSQL 16 et Redis en services ;
  - un job Playwright séparé.
- **Tests** : 82 tests Vitest et 35 tests Playwright.
  - 35 tests de `packages/shared` : formats, arrondi refusé, négatifs refusés, 10 milliards de FCFA, numéros du Burkina dans des formats variés, UUIDv7.
  - 20 tests unitaires de l'API : configuration et refus de démarrer, erreurs uniformes, arrêt propre et délai, santé, stockage, identifiant de requête.
  - 17 tests d'intégration sur une vraie base `ziga_test` recréée à chaque exécution :
    - `app_api` et `app_admin` sans `BYPASSRLS` ;
    - `withOrganization` visible dans la transaction et absente en dehors (même connexion) ;
    - `statement_timeout` appliqué puis effacé ;
    - migrations rejouables ;
    - `/health` complet, et 503 quand PostgreSQL est injoignable ;
    - tâche traitée par le worker.
  - 10 tests unitaires du web : navigation par profil, type d'appareil, anti-émoji.
  - 35 tests Playwright sur 360 × 800, 820 × 1180 et 1440 × 900 :
    - bonne navigation pour chaque profil, et aucune autre ;
    - « Plus » ;
    - aucun débordement horizontal sur téléphone ;
    - vitrine ;
    - choix de l'espace ;
    - manifeste et service worker ;
    - ouverture hors connexion.

### Critères d'acceptation
- [ ] `pnpm install && pnpm dev` démarre tout depuis un clone neuf, en suivant uniquement le `README.md`. **Vérifié en partie** : dans la session en ligne, `pnpm dev:apps` démarre l'API, le worker et le web sur PostgreSQL et Redis natifs, et `/health/ready` répond. La partie Docker (`pnpm infra:up`) n'a pas pu être exécutée ici : Docker Hub refuse les téléchargements anonymes (429) et les miroirs sont bloqués par le proxy. À constater par le porteur sur son poste.
- [x] `pnpm lint`, `pnpm typecheck` et `pnpm test` passent en local. **La CI est écrite mais n'a pas encore tourné** : elle se déclenche sur `main` et sur les pull requests.
- [x] La barre d'onglets s'affiche en émulation mobile et l'application est installable : manifeste `standalone` avec icônes 192, 512 et masquable, service worker actif, ouverture hors connexion vérifiée par Playwright.
- [x] `docs/JOURNAL-LOTS.md` contient l'entrée du lot.

### Écarts par rapport au prompt
- ~~**Porte 0**~~ : les 3 agences pilotes sont engagées. Écart clos le 08/11/2026 sur la réponse du porteur : aucun entretien formel ; les démonstrations aux trois agences pilotes en tiendront lieu (au lieu des 10 entretiens prévus par D04).
- **SeaweedFS au lieu de MinIO** (D27), l'image MinIO n'étant plus publiée.
- **Guide de migration vers SvelteKit 3** : svelte.dev est bloqué par le réseau de la session. La configuration suit les sources officielles distribuées par npm, et pas le site :
  - le modèle de projet de `sv` 1.3.0 ;
  - les tâches de la migration `sveltekit-3` de `sv` ;
  - les types et les messages d'erreur de `@sveltejs/kit` 3.1.1.

  Points appliqués : `vite.config.ts` sans `svelte.config.js` ; `#lib` avec extensions explicites ; `$app/env`, `$app/manifest` et `resolve()` ; `paths.origin` à la place d'`ORIGIN` ; `tsconfig` du service worker.
- **`paths.relative: false`** dans le web : sinon la coquille hors ligne `/app` charge ses fichiers sous `/app/_app/` quand elle sert une autre page.
- **Session en ligne** : le script utilise Docker seulement si les images sont déjà présentes ; sinon PostgreSQL 16 et Redis de la machine, avec `STORAGE_DRIVER=local` écrit dans `.env` (fichier local, ignoré par git).
- **Profil de l'espace de gestion** : avant l'authentification (lot 02) et les rôles (lot 03), il se choisit par `?profil=` (aperçu des navigations), avec un sélecteur visible en développement seulement. Les espaces propriétaire, locataire et back-office ont un profil fixe.
- **Écrans vides** : une route générique par espace (`[...path]`) affiche l'écran déclaré dans la navigation, ou « Écran introuvable ». La réponse HTTP reste 200, puisque l'application est rendue côté client (`ssr = false` sur `/app`, `/espace` et `/admin`).
- **Composants shadcn-svelte** écrits au format shadcn (le registre `shadcn-svelte.com` est bloqué par le réseau) ; `bits-ui` n'est pas installé tant qu'aucun composant ne l'utilise.
- **Outillage ESLint** ajouté : `@eslint/js`, `eslint-config-prettier`, `globals` (configuration ESLint commune demandée par le prompt).
- **Deux composants génériques** (`Button`, `ActionMenu`) désactivent localement la règle `svelte/no-navigation-without-resolve` : ils reçoivent des liens déjà résolus par l'appelant. Tous les autres liens passent par `resolve()`.

### Dette technique
- `app_admin` n'a pas encore de politiques ni de journalisation de ses accès : lot 04.
- `pnpm db:seed` n'a rien à semer avant les tables métier (lot 03).
- La recherche globale (Ctrl+K) de la maquette n'est pas reprise : elle arrivera avec les premiers écrans métier.
- ~~Nom de l'application provisoire~~ : réglé par D28 (Ziga).
- Le test d'intégration du worker vérifie le traitement ; l'attente des tâches en cours à l'arrêt est couverte par les tests unitaires de l'arrêt et par le comportement de BullMQ, pas par un test de bout en bout.

### Questions ouvertes pour le porteur
1. ~~Nombre d'entretiens de la phase 0~~ : clos au lot 03 (aucun entretien formel ; démonstrations aux trois agences pilotes).
2. ~~Nom de la plateforme pour le manifeste et l'interface~~ : Ziga (D28).
3. ~~Ouvrir `svelte.dev` et `shadcn-svelte.com` dans le réseau de l'environnement en ligne~~ : fait le 08/11/2026.

## Lot 02 — Authentification — 08/11/2026

Prompt : `prompts/lot-02-authentification.md`. Plan validé par le porteur avec ses compléments : domaines dans D28, `@node-rs/argon2` et `jose` ajoutées à `CLAUDE.md` §2, SMS de développement hors des journaux, délai de grâce de 10 s, réponse à une inscription sur un numéro déjà vérifié, et corrections a à e (numéros de tout pays, hors connexion, limite par IP, délai progressif, RLS par personne).

### Fait
- **`packages/shared`** :
  - `phone.ts` accepte tout numéro E.164, de tout pays (diaspora), avec une liste de pays proposés (Burkina Faso en tête, `+226` par défaut) et une vérification plus fine des numéros burkinabè ;
  - `auth.ts` : schémas Zod d'inscription, de vérification, de connexion, de mot de passe oublié et de réinitialisation, réutilisés par l'API et les formulaires ; rôles plateforme ; messages qui ne révèlent pas si un numéro existe.
- **Base** (migration `0001_identity`) :
  - tables `users`, `sessions`, `refresh_tokens` et `otp_codes` ;
  - mots de passe en argon2id, codes en HMAC-SHA256, jetons de rafraîchissement en SHA-256 : rien en clair ;
  - RLS sur `sessions` et `refresh_tokens` par `SET LOCAL app.user_id` (fonction `current_user_id()`, aide `withUser`) ; `app_api` ne peut ni supprimer un jeton de rafraîchissement ni le modifier, sauf sa date d'usage.
- **Module `identity`** :
  - inscription, vérification du numéro par code à 6 chiffres (10 min, 5 essais, usage unique), connexion, déconnexion, mot de passe oublié (toutes les sessions révoquées) ;
  - jeton d'accès JWT EdDSA de 15 min (`jose`), clés publiques en JWKS avec identifiant de clé sur `/.well-known/jwks.json`, rotation des clés par `AUTH_JWT_KEYS` (la première signe, les suivantes vérifient) ;
  - jeton de rafraîchissement de 30 jours dans le cookie `__Host-ziga_rt` (httpOnly, Secure, SameSite=Lax), renouvelé à chaque usage ; une réutilisation dans le délai de grâce de 10 s est refusée (409), au-delà toutes les sessions de la personne sont révoquées ;
  - vérification de l'origine et corps JSON exigés sur `/auth/refresh` et `/auth/logout` ; CORS limité à `CORS_ORIGINS` ;
  - limites de débit en Redis : par numéro (connexion, envoi de code) et plafond par IP (300 par minute, réglable) ;
  - délai progressif après un échec (1 s, 2 s, 4 s… jusqu'à 60 s), par numéro et par IP, appliqué aussi aux numéros inconnus ; la réinitialisation par SMS reste toujours possible ;
  - inscription sur un numéro déjà vérifié : même réponse à l'écran, et un SMS « Un compte Ziga existe déjà pour ce numéro. Utilisez « Mot de passe oublié ». », sous les mêmes limites ;
  - garde global : toute route exige un jeton, sauf les exceptions marquées `@Public()` (authentification, JWKS, santé) ;
  - appareils connectés (`GET /sessions`) et déconnexion d'un appareil (`DELETE /sessions/:id`) ;
  - premier super administrateur par la commande `admin:create-super-admin`, jamais par l'interface ; clés par `auth:keygen`.
- **Module `notifications`** : interface `SmsSender`, implémentations `console` (ligne à part sur la sortie standard, hors des journaux pino), `file` (tests de bout en bout) et `memory` (tests d'intégration).
- **Web** :
  - écrans `/connexion`, `/inscription`, `/verification`, `/mot-de-passe-oublie` et `/espace/appareils` ;
  - numéro avec indicatif (`+226` affiché par défaut, autre pays au choix) et clavier téléphonique ; code avec clavier numérique et remplissage automatique ;
  - jeton d'accès en mémoire seulement ; rafraîchissements sérialisés entre onglets (Web Locks), 409 réessayé ;
  - repère non secret de la dernière personne connectée (identifiant, nom, rôle, date), valable 30 jours glissants : hors connexion, la coque s'affiche ; seul un 401 renvoie vers `/connexion` ;
  - gardes de `/app` et `/espace` (session) et de `/admin` (rôle plateforme) ; retour à l'écran demandé après connexion, sans redirection ouverte ;
  - une personne sans organisation arrive sur `/espace`, avec ses espaces personnels vides ;
  - « Mes appareils » et « Se déconnecter » dans chaque coque (menu latéral, rail, écran « Plus », choix de l'espace) ; nom de la personne dans la barre du haut.
- **CI** : le job Playwright tourne désormais contre la vraie API, avec PostgreSQL et Redis en services.
- **Tests** : 143 tests Vitest et 51 tests Playwright.
  - 54 tests de `packages/shared` (numéros de tout pays, schémas d'authentification).
  - 22 tests unitaires de l'API (configuration d'authentification, refus de démarrer en production sans clés ni prestataire SMS).
  - 49 tests d'intégration, dont 36 pour le lot :
    - inscription, vérification, connexion, rafraîchissement, déconnexion ;
    - rotation, délai de grâce et révocation sur réutilisation ;
    - code expiré, code déjà utilisé, 6e essai refusé ;
    - limites par numéro, par envoi de SMS et par IP ; délai progressif puis levée ;
    - même message pour un numéro inconnu et un mauvais mot de passe ;
    - appareils d'une autre personne invisibles ; RLS vérifiée en SQL avec `app_api` ;
    - garde global sur toutes les routes ; JWKS ; super administrateur ;
    - journaux capturés sans mot de passe, code ni jeton.
  - 18 tests unitaires du web, dont 8 pour le repère de 30 jours, la règle « seul un 401 déconnecte » et le chemin de retour.
  - 51 tests Playwright (35 de la coque, désormais connectés, et 16 nouveaux) :
    - inscription puis connexion sur téléphone, en moins d'une minute ;
    - personne sans organisation sur son espace personnel ;
    - même message d'erreur, numéro invalide, autre pays ;
    - gardes et retour à l'écran demandé, back-office refusé sans rôle plateforme ;
    - session conservée au rechargement, cookie httpOnly, aucun jeton dans le stockage du navigateur ;
    - connexion, coupure du réseau, rechargement : la coque s'affiche sans redirection ;
    - cookie refusé (401) : renvoi vers la connexion et repère effacé ;
    - mot de passe oublié ;
    - deux appareils, déconnexion de l'un depuis l'autre ;
    - écrans d'authentification en 360 × 800, 820 × 1180 et 1440 × 900, sans débordement, cibles de 44 px.

### Critères d'acceptation
- [x] Un nouvel utilisateur s'inscrit et se connecte en moins d'une minute : mesuré par le test Playwright (inscription, code lu dans le fichier des SMS, vérification, déconnexion, connexion), quelques secondes.
- [x] Aucune donnée sensible en clair en base ni dans les journaux : empreintes seulement en base (vérifié par les tests), journaux capturés pendant un parcours complet sans mot de passe, code ni jeton.
- [x] Toutes les routes de l'API hors authentification et `/health` exigent un jeton valide par défaut : garde global, exceptions `@Public()` explicites, test qui parcourt toutes les routes déclarées.
- [x] Journal des lots mis à jour.

### Écarts par rapport au prompt
- **Verrouillage après 5 échecs remplacé par un délai progressif** (correction d du porteur) : il ne bloque pas un compte qu'un tiers viserait exprès. Le test « verrouillage puis déverrouillage » devient « délai qui s'allonge, puis levé après le délai ».
- **Marge par IP** (`AUTH_IP_FAILURE_ALLOWANCE`, 20) : interprétation à confirmer. Une adresse IP partagée (réseau mobile, cybercafé) cumule les échecs de plusieurs personnes ; elle n'a son propre délai qu'au-delà de 20 échecs, alors que chaque numéro a le sien dès le premier.
- **Code SMS de développement** : affiché sur la sortie de l'API, sur une ligne à part, et non dans les journaux comme le dit le prompt (validé par le porteur).
- **Table `refresh_tokens`** en plus de `sessions` : une session garde la suite de ses jetons, ce qui permet de reconnaître une réutilisation et le délai de grâce.
- **Production bloquée** tant qu'il n'y a pas de vrai prestataire SMS : la configuration refuse `console`, `file` et `memory` en production.
- **Révocation** : un jeton d'accès déjà émis reste valable jusqu'à son expiration (15 min au plus), puisque l'API est sans état ; la révocation agit au rafraîchissement suivant.
- **Déconnexion hors connexion** : refusée avec un message, car elle laisserait la session ouverte côté serveur.
- **`/app` ouvert à toute personne connectée** jusqu'au lot 03, qui vérifiera l'appartenance à une organisation ; l'aperçu `?profil=` reste en développement. `/espace` propose encore les quatre espaces (lot 10 ter : seulement ceux de la personne).
- **Écrans d'authentification rendus côté client** (`ssr = false`) : ils parlent directement à l'API, qui pose le cookie.
- **Avertissement SvelteKit `window_fetch_in_load`** dans la console : les gardes appellent l'API (autre origine, avec cookie) par `fetch` du navigateur, volontairement.
- **Tests de bout en bout** : l'API de test (`apps/api/scripts/e2e-server.mjs`) recrée la base `ziga_e2e`, utilise la base Redis n° 2, écrit les SMS dans un fichier et relève les limites de débit du compte de test partagé par les tests.
- **`/verification`, « Renvoyer le code »** : l'inscription en cours reste en mémoire de l'onglet (jamais dans le stockage du navigateur) ; après un rechargement, l'écran invite à se connecter, ce qui renvoie un code.

### Dette technique
- ~~Pas encore de journal d'audit des événements d'authentification~~ : fait au lot 03.
- Pas de tâche de nettoyage des codes et des jetons de rafraîchissement expirés.
- Pas de vrai prestataire SMS (hors périmètre).
- Les rôles plateforme `sales` et `finance` existent sans usage avant le lot 04.

### Questions ouvertes pour le porteur
1. ~~Nombre d'entretiens de la phase 0~~ : clos au lot 03 (aucun entretien formel ; démonstrations aux trois agences pilotes).
2. ~~Préproduction~~ : `ziga-staging.com`, D28 inchangée (réponse du 08/11/2026).
3. ~~Marge d'échecs par IP~~ : 20 échecs, validée (réponse du 08/11/2026).

## Lot 03 — Organisations, rôles, cloisonnement et journal d'audit — 08/11/2026

Prompt : `prompts/lot-03-agences-roles-audit.md`. Plan validé par le porteur avec ses réponses et compléments :
- membres `active` et `removed` seulement ;
- le gestionnaire voit l'équipe en lecture (`member.read`), le rôle `viewer` ne la voit pas ;
- l'envoi du logo est fait dans ce lot ;
- liste des pièces d'identité validée, « Autre » demande une précision ;
- compléments a (paramètres de l'organisation avec aperçu de l'en-tête des reçus), b (D29) et c (« Mon compte ») ;
- événements d'authentification du lot 02 au journal ;
- retrait de `?profil=`.

### Fait
- **Documentation** :
  - D29 dans `docs/DECISIONS.md` : un document émis fige les données de l'organisation ;
  - `docs/UX.md` : profil « Lecture et comptabilité », section Agence (équipe, paramètres, journal), « Mon compte » ;
  - gabarit de cloisonnement dans `apps/api/src/db/README.md`.
- **`packages/shared`** :
  - `permissions.ts` : rôles, matrice des actions (8 avec endpoint au lot 03, 13 déclarées pour les lots suivants), `can()`, profil de navigation d'un membre ;
  - `organizations.ts` : création, paramètres, représentant légal (D24), invitation, logo, « Mon compte », vues de l'API.
- **Migration `0002_organizations_audit`** :
  - fonction `enable_organization_rls(table)` : RLS activée **et forcée**, politique `organization_id = current_organization_id()` ;
  - `organizations` avec le représentant légal, contrainte RCCM et IFU pour une agence vérifiée, `plan_id` nullable ;
  - `organization_members` : triggers « bailleur à un seul membre directeur » et « dernier directeur », sous verrou de l'organisation ;
  - `organization_invitations` : empreinte du lien, 7 jours, usage unique, refusée pour un bailleur ;
  - `organization_logos` : versions jamais écrasées, clé composite `(id, logo_id)` depuis `organizations` ;
  - `audit_log` en ajout seul : triggers sur `UPDATE`, `DELETE` et `TRUNCATE`, droits retirés aux rôles applicatifs.
- **Événements de plateforme** : `audit_log` a deux portées.
  - Avec `organization_id` : l'événement est visible dans le seul contexte de son organisation, par la politique du gabarit, inchangée.
  - Sans organisation : l'événement est visible par la personne concernée (`subject_user_id`), en contexte personnel seulement, et par `app_admin`.
  - Une transaction a soit `app.organization_id`, soit `app.user_id`, jamais les deux. Les aides SQL le garantissent, et les politiques personnelles exigent `current_organization_id() IS NULL`.
- **API** :
  - `RequestContext` (AsyncLocalStorage) : identifiant de requête, adresse IP, origine (`app` si l'origine est celle du web) ;
  - garde `@OrganizationScoped()` : en-tête `X-Organization-Id`, appartenance relue à chaque requête, intercepteur qui ouvre `withOrganization` autour du handler ;
  - `@Can('action')` : 403 `FORBIDDEN_ACTION` ;
  - `AuditService.record(tx, …)` toujours dans la transaction de l'action ; tâches lancées seulement après validation (`afterCommit`) ;
  - règles de la base traduites en erreurs 409 claires (`LANDLORD_SINGLE_MEMBER`, `LAST_DIRECTOR`).
- **Endpoints** :
  - `GET /me/organizations`, `POST /organizations` ;
  - `GET` et `PATCH /organization`, `PUT /organization/logo` ;
  - membres : liste, changement de rôle, retrait ;
  - invitations : liste, création, révocation ; aperçu public `GET /invitations/:token` et acceptation ;
  - `GET /organization/audit` (curseur) ;
  - logos publics `GET /logos/:org/:logo/web.webp|print.png`, sans lecture en base, cache permanent ; l'original n'est jamais servi ;
  - « Mon compte » : `PATCH /me`, `POST /me/password`, `POST /me/phone` et `/me/phone/confirm`, `GET /me/activity`.
- **Logo** :
  - PNG, JPEG ou WebP de 2 Mo au plus, type vérifié sur le contenu ; SVG refusé ;
  - traité par sharp 0.35.5 dans une tâche BullMQ du worker : WebP de 512 px pour le web, PNG de 1 000 px pour les PDF, métadonnées retirées, jamais agrandi ;
  - une image illisible est marquée en échec sans remplacer le logo en place.
- **Journal** :
  - toute action du lot écrit sa ligne avec avant et après (seuls les champs qui changent) ;
  - événements de plateforme : `auth.account_created`, `login`, `logout`, `session_revoked`, `refresh_reuse_detected`, `password_reset`, `password_change`, `phone_change`, `profile_update`.
- **`pnpm db:seed`** :
  - agences Faso Immobilier (A) et Sahel Habitat (B), chacune avec un membre par rôle ;
  - un bailleur particulier dirigé par la gestionnaire de A ;
  - une personne sans organisation ;
  - mot de passe dans `SEED_DEMO_PASSWORD`, refusé en production, rejouable.
- **Web** :
  - organisation active gardée sur l'appareil (pour la coque hors connexion), envoyée dans `X-Organization-Id`, effacée à la déconnexion ;
  - profil déduit du rôle ; `?profil=` et le sélecteur d'aperçu retirés ;
  - écrans :
    - `/espace` : vraies organisations, espaces personnels, compte ;
    - `/espace/nouvelle-organisation` ;
    - `/app/organisation` : paramètres, logo, aperçu de l'en-tête des reçus ;
    - `/app/equipe` : cartes sur téléphone, tableau et menu d'actions sur ordinateur, invitation par WhatsApp ;
    - `/app/journal` ;
    - `/invitation/[token]` ;
    - `/espace/compte` ;
    - activité récente sur « Mes appareils » ;
  - nom de l'organisation active dans la coque ; un membre retiré revient au choix de l'espace avec un message.
- **Correctifs Windows** :
  - dépendances réinstallées avant chaque script (`verifyDepsBeforeRun`) ;
  - `@ziga/shared` compilé avant les commandes de l'API ;
  - saisie du mot de passe du super administrateur sous Git Bash ;
  - message clair quand la base n'est pas migrée.
- **Tests** : 248 tests Vitest et 67 tests Playwright.
  - 67 tests de `packages/shared` : matrice complète par rôle, schémas.
  - 22 tests unitaires de l'API.
  - 136 tests d'intégration, dont 87 pour le lot :
    - accès croisé par l'API et en SQL avec `app_api`, pour chacune des 5 tables : lire, modifier, écrire, référencer, supprimer ;
    - sans contexte, aucune ligne ;
    - contexte personnel ;
    - matrice par rôle sur chaque endpoint du lot ;
    - retrait immédiat ; organisation active ; bailleur ; dernier directeur ;
    - invitations expirée, utilisée, révoquée, d'un autre numéro, altérée ;
    - journal en ajout seul, même pour le propriétaire ; atomicité dans les deux sens ;
    - événements de plateforme invisibles depuis une organisation et pour une autre personne ;
    - « Mon compte » et logo (worker réel).
  - 23 tests unitaires du web, dont l'organisation active et les appartenances gardées.
  - 67 tests Playwright, dont 16 nouveaux (12 dans `organisations.spec.ts`, 4 dans la coque : profil « Lecture et comptabilité » sur trois appareils, back-office sans débordement) :
    - invitation acceptée depuis un autre téléphone, puis retrait ;
    - lien utilisé par un autre numéro ;
    - équipe en lecture pour le gestionnaire ;
    - création des deux types d'organisation ;
    - organisation active ;
    - paramètres et logo avec l'aperçu ;
    - « Mon compte » ;
    - trois tailles d'écran sans débordement, cibles de 44 px ;
    - la coque se connecte désormais avec un compte de démonstration par rôle.

### Critères d'acceptation
- [x] Les tests d'accès croisé couvrent chaque table du lot (`organizations`, `organization_members`, `organization_invitations`, `organization_logos`, `audit_log`) et passent.
- [x] La matrice de permissions est une source unique (`packages/shared/src/permissions.ts`), lue par la garde `@Can` de l'API et par l'interface.
- [x] Le gabarit RLS et clé composite est documenté (`apps/api/src/db/README.md`) et prêt à réutiliser (`enable_organization_rls`, testé sur la clé composite du logo).
- [x] Un directeur invite un gestionnaire, qui accepte depuis un autre téléphone, en moins de 2 minutes : vérifié par le test Playwright, qui échoue au-delà de 2 minutes (toute la suite tourne en moins d'une minute).
- [x] Journal des lots mis à jour.

### Écarts par rapport au prompt
- **Statut des membres** : `active` et `removed` seulement (validé). L'état « invité » est porté par `organization_invitations`.
- **Lecture du journal par le back-office** : la politique `app_admin` est en place et testée en SQL (événements de plateforme oui, ceux d'une organisation non). L'endpoint et l'écran arrivent au lot 04, avec la connexion `app_admin` de l'API et l'accès d'assistance motivé : aujourd'hui l'API n'a qu'une connexion, `app_api`.
- **« Sessions coupées sur l'agence »** : un jeton d'accès ne porte aucune organisation. L'appartenance est relue à chaque requête, donc un membre retiré perd l'accès à sa requête suivante, avec le même jeton. La synchronisation (lot 05) devra appliquer la même règle.
- **Invitation** : acceptée seulement par la personne dont le numéro vérifié est celui de l'invitation. Sans compte, la personne s'inscrit d'abord avec ce numéro.
- **Pagination du journal** par identifiant (UUIDv7, ordonné dans le temps), pour ne sauter aucune ligne à la milliseconde près.
- **Création d'une organisation** dans le contexte de la nouvelle organisation (`WITH CHECK id = current_organization_id()`) : aucune exception au cloisonnement.
- **Dépendance ajoutée** : `sharp` 0.35.5 (dans la pile de `CLAUDE.md` §2), binaires précompilés pour Linux et Windows, sans script d'installation.
- **Gestionnaire** : ajout de l'entrée « Équipe » (lecture) dans sa navigation, conformément à la réponse du porteur.
- **Bailleur particulier** : ses paramètres (logo des reçus) et son journal dans sa navigation, sans équipe.
- **Logo affiché** : l'écran montre le dernier envoi s'il est en cours ou en échec, sinon le logo en place.
- **Lot 08 bis** : le cœur gratuit de docxtemplater n'insère pas d'image (note de D29). Le logo devra venir de l'image déjà présente dans le modèle Word, ou remplacée dans le fichier du modèle.

### Dette technique
- Pas de nettoyage des invitations expirées, des codes ni des jetons de rafraîchissement (tâche planifiée à prévoir).
- Pas de recadrage du logo à l'écran : il est redimensionné en gardant ses proportions.
- `users` reste sans RLS (table de plateforme, lue par l'API pour les noms des membres) ; à revoir quand le back-office aura sa connexion (lot 04).
- Les adresses publiques du logo passent par l'API ; en production, Cloudflare les mettra en cache (fichiers jamais réécrits).

### Questions ouvertes pour le porteur
1. ~~**Porte 0**~~ : aucun entretien formel ; les démonstrations aux trois agences pilotes en tiendront lieu (réponse du 08/11/2026).

## Correctifs après le lot 03 — 08/11/2026

- **Mise en page sur téléphone (échec de la CI sur `main`)** : un bouton au libellé long (`whitespace-nowrap`) faisait 380 px sur `/espace/compte` en 360 × 800. En CI, sans la police Inter, le champ du mot de passe recouvrait le lien « Mes appareils ».
  - `Button` passe à la ligne.
  - Le débordement se mesure contre la largeur de l'écran (`clientWidth`).
  - Nouveau test `e2e/polices.spec.ts` : chaque écran avec une police de secours large.
- **Délai de grâce du rafraîchissement (D28 mise à jour, validée par le porteur)** : une réponse de rafraîchissement perdue laissait le navigateur avec l'ancien jeton. Il en résultait des 409 en boucle, puis, après 10 s, la révocation de toutes les sessions.
  - Migration `0003_refresh_token_chain` : chaque jeton retient son prédécesseur.
  - Le serveur réémet un jeton aux quatre conditions de D28 et journalise `auth.refresh_grace_reissue`. Dans tous les autres cas, détection de vol, comme avant.
  - Le navigateur ne réessaie un 409 qu'une fois.
  - Tests d'intégration : réponse perdue (une et deux fois), vol quand le successeur a déjà servi, vol au-delà du délai, requêtes simultanées.
  - Le test Playwright hors connexion vérifie l'absence de 409 ; il passe 24 fois sur 24 sous charge (2 échecs sur 12 avant).

## Lot 04 — Interrupteurs de fonctionnalités, formules et back-office minimal — 08/11/2026

Prompt : `prompts/lot-04-interrupteurs-backoffice.md` ; spécification `docs/FEATURE-FLAGS.md`. Plan validé par le porteur, avec ses compléments et réponses :
- route et écran du back-office pour les événements de plateforme, par une connexion `app_admin` distincte ;
- accès d'assistance motivé, 24 heures au plus, chaque lecture visible dans le journal de l'organisation, aucune connexion « en tant que » ;
- moyens de paiement acceptés : un réglage de l'organisation (D18), au moins un actif, pas un interrupteur ;
- abonnements saisis à la main, rôles `sales` et `finance` ;
- écrans pensés d'abord pour l'ordinateur ;
- formules : `notifications.whatsapp_api`, `media.virtual_tour_360` et `listings.facebook_publish` dans Pro seulement ; `payments.direct` en option pour Essentiel, par une exception posée organisation par organisation ; formule « Sur mesure » validée ;
- abonnement échu : rappel 7 jours avant la fin, 15 jours de grâce, puis blocage des créations ;
- organisation suspendue : consultation et export pour ses membres, sans création ni modification, annonces retirées.

### Fait
- **`packages/shared`** :
  - `features.ts` : catalogue des 17 clés (description, dépendances, `plan_bound`, mode par défaut), formules et leurs quotas, résolution pure en 7 étapes puis dépendances (`resolveFeature`, `isEnabled`, `resolveAll`, motif et numéro d'étape) ; 23 tests, un par ligne du tableau de résolution ;
  - `subscriptions.ts` : paliers d'un abonnement (gratuit, actif, rappel, grâce, bloqué) ; 8 tests ;
  - `admin.ts` : schémas Zod du back-office (mode, exception, formule, quota, abonnement, paiement reçu, suspension, accès d'assistance) ;
  - `permissions.ts` : matrice des rôles plateforme (`super_admin`, `support`, `sales`, `finance`) ;
  - `organizations.ts` : moyens de paiement acceptés (au moins un), réglage d'une fonctionnalité par l'organisation.
- **Base** (migration `0004_features_plans_admin`) :
  - `plans`, `features`, `plan_features`, `feature_overrides` (une exception active par cible), `quota_overrides`, `organization_feature_settings` (RLS d'organisation) ;
  - `organizations` : formule (texte, Découverte par défaut), moyens de paiement acceptés (contrainte : au moins un), dates de vérification et de suspension avec motif ;
  - `subscriptions` (lue par l'organisation, écrite par `app_admin`) et `support_accesses` (24 heures au plus, contrainte en base) ;
  - `app_admin` durci : aucune écriture par défaut, aucun droit sur les sessions, les jetons et les codes, pas de lecture du mot de passe ; annuaire des organisations et des membres par fonctions `SECURITY DEFINER` (`platform_*`) ; lecture des données d'une organisation seulement dans son contexte.
- **API** :
  - module `features` : instantané en mémoire et dans Redis, invalidé par publication à chaque modification ; expiration de la mémoire en 15 s (`FEATURES_CACHE_TTL_SECONDS`, 25 au plus), d'où une propagation garantie en moins de 30 s ;
  - gardes `@RequiresFeature(key)` (`403 FEATURE_DISABLED`) et `@Creation()` (`403 SUBSCRIPTION_EXPIRED`), service des quotas (`QUOTA_EXCEEDED`, appelé à l'invitation d'un membre) ;
  - `GET /me/features`, `GET /organization/features`, `PUT /organization/features/:key` (désactiver seulement), `GET /organization/subscription`, `PUT /organization/payment-methods` ;
  - module `admin` : connexion `app_admin` à part (`DATABASE_ADMIN_URL`), garde `@PlatformCan` qui relit le rôle en base à chaque requête ; organisations (liste, fiche, validation, suspension, réintégration, formule), personnes, interrupteurs (mode, impact, exceptions, simulateur), formules, quotas, abonnements et paiement reçu, accès d'assistance (ouverture, fermeture, lecture du compte et du journal), journal de plateforme ;
  - chaque modification écrit au journal d'audit, avec avant et après ; une action sur une organisation est aussi dans le journal de celle-ci.
- **Web** :
  - store `features` (copie locale pour le hors connexion) et `<FeatureGate>` ; 4 tests de composant ;
  - paramètres de l'organisation : moyens de paiement, fonctionnalités (désactiver pour son organisation), formule et abonnement ; bandeau d'abonnement (rappel, grâce, blocage) ;
  - back-office : Organisations (filtres, tableau, panneau latéral avec compte, abonnement et fonctionnalités avec la raison), Personnes (fiche, appartenances, fonctionnalités avec la raison, événements de sécurité), Formules et abonnements, Fonctionnalités (sélecteur à trois positions, confirmation avec le nombre d'organisations touchées et le motif), fiche d'une fonctionnalité (formules, exceptions), simulateur, Journal, Accès d'assistance et lecture d'assistance ;
  - le journal affiche les valeurs en clair : moyens de paiement, formules, modes, dates, montants (`src/lib/audit/format.ts`, partagé).
- **Seed** : comptes plateforme `support` (+226 70 03 00 01), `sales` (+226 70 03 00 02) et `finance` (+226 70 03 00 03) ; Faso Immobilier en Pro avec un abonnement payé, Sahel Habitat en Essentiel échu depuis 10 jours (période de grâce).
- **Tests** :
  - 168 tests d'intégration de l'API, dont 28 pour ce lot : matrice des rôles plateforme, utilisateur sans rôle refusé, accès d'assistance (sans motif, expiré, clos, ouvert par un autre agent), lecture journalisée et visible par l'organisation, abonnement échu (création refusée, consultation et export permis), quota Découverte et exception, moyens de paiement, propagation, accès croisé pour chaque nouvelle table ;
  - 5 tests d'architecture et une règle ESLint : seul le module `features` lit les tables d'interrupteurs, seul le module `admin` utilise la connexion `app_admin` ;
  - Playwright (`e2e/backoffice.spec.ts`) : parcours d'acceptation, rôle commercial en lecture, moyens de paiement, écrans du back-office sur téléphone, tablette et ordinateur sans débordement.

### Critères d'acceptation
- [x] Depuis le back-office, en moins d'une minute : couper `listings.publication` pour tous, l'ouvrir pour une seule agence, la fermer pour une seule personne de cette agence ; chaque état vérifié par le simulateur et par `GET /me/features`. Test Playwright qui échoue au-delà d'une minute (le parcours prend une dizaine de secondes).
- [x] Le simulateur explique chaque résultat : étape (1 à 7, ou dépendance) et motif.
- [x] Aucune lecture directe des tables d'interrupteurs hors du module `features` : règle ESLint d'import et test d'architecture.
- [x] Journal des lots mis à jour.

### Écarts par rapport au prompt
- **Rôles du back-office** : le prompt réserve `/admin` à `super_admin` et `support` ; selon le complément du porteur, `sales` (formules et abonnements) et `finance` (paiements reçus) y accèdent aussi, chacun à sa partie. Tous lisent ; l'accès d'assistance est réservé à `super_admin` et `support`.
- **Prix des formules** : hypothèses du cadrage (Essentiel 15 000 FCFA par mois, Pro 35 000 FCFA, Sur mesure sur devis), modifiables par `sales` depuis l'écran des formules, avec motif ; chaque modification est journalisée.
- **Durées de l'abonnement** réglables sans modifier le code : `SUBSCRIPTION_REMINDER_DAYS` (7) et `SUBSCRIPTION_GRACE_DAYS` (15).
- **Exceptions de quota** par organisation (avec motif et date de fin), en plus des exceptions d'interrupteur : nécessaire pour « sauf exception » du test de quota.
- **Lecture du journal par le back-office** (reportée du lot 03) : endpoint `GET /admin/audit` et écran Journal ; les événements d'une organisation ne se lisent que pendant un accès d'assistance.
- **Inclure ou exclure une fonctionnalité d'une formule** est réservé à `super_admin` (c'est un interrupteur) ; `sales` modifie prix et quotas.
- **Typage des menus** : au-delà de 25 routes, TypeScript ne sait plus vérifier `resolve(item.path)` ; `src/lib/nav.ts` (`resolvePath`) appelle `resolve()` pour un chemin déjà typé. La règle `svelte/no-navigation-without-resolve` est suspendue autour de ces seuls liens, avec un commentaire.
- **Corrections au passage** :
  - le bandeau d'abonnement est une note (`role="note"`), pas une zone annoncée ;
  - les cases des moyens de paiement couvrent toute leur ligne de 48 px ;
  - liste des organisations en cartes sur tablette (le tableau débordait de 41 px) ;
  - espace manquant avant « · » dans la barre du haut.
- **Tests stabilisés** :
  - `newPhone()` des tests d'intégration : deux fichiers en parallèle pouvaient tirer le même numéro (trois chiffres de l'horloge et un compteur par fichier), la seconde inscription recevait « compte existant », sans code. Numéro désormais tiré du processus de Vitest et d'un départ aléatoire, préfixe 6 ;
  - test d'invitation du lot 03 : d'autres tests invitent en parallèle dans la même agence ; il cherche maintenant son invitation par son numéro.

### Dette technique
- Une fois, le test d'audit « une personne ne peut pas écrire un événement au nom d'une autre » a échoué dans une exécution complète, sans que je puisse en lire la cause ; il est passé dans les 10 exécutions suivantes (4 complètes, 4 de l'intégration seule, 2 isolées). Je pense à la même collision de numéros, sans en être sûr. À surveiller en CI.
- Pas de tâche planifiée pour les rappels d'abonnement (le palier est calculé à la lecture ; l'envoi d'un SMS de rappel viendra avec les notifications).
- Les écrans du back-office lisent l'API à l'ouverture : ils ne sont pas hors connexion (choix assumé, le back-office n'est pas local-first).
- La saisie d'une date passe par le champ natif du navigateur ; son format suit la langue du système.

### Questions ouvertes pour le porteur
1. **Lot 10 ter** : quand une organisation est suspendue, propriétaires et locataires gardent l'accès en lecture à leurs données dans leurs espaces personnels (votre réponse au plan) ; à appliquer quand ces espaces seront construits.
2. **Prix des formules** : hypothèses à confirmer après les démonstrations aux agences pilotes ; ils se changent depuis le back-office, sans développement.

## Correctifs après le lot 04 — 09/11/2026

- **Vérification des migrations au démarrage** : après une mise à jour sans `pnpm db:migrate`, l'API répondait 500 à la première requête (« column "parent_id" of relation "refresh_tokens" does not exist », et avant cela « relation "users" does not exist »).
  - L'API et le worker comparent les migrations appliquées au journal du dépôt (`src/db/migration-status.ts`, même règle que le migrateur de Drizzle). S'il en manque, ils s'arrêtent avec la liste et la commande à lancer ; si la base est en avance (branche plus ancienne), ils démarrent avec un avertissement.
  - Migration `0005_migration_status` : `app_api` et `app_admin` lisent la table des migrations (lecture seule). Une base sans ce droit est donc au moins en retard de cette migration, et le message le dit.
  - Tests : 7 cas purs (à jour, en retard, sans droit de lecture, jamais migrée, en avance, base injoignable, lecture du journal) et 4 sur de vraies bases (base de test, base jetable jamais migrée, arrêtée à 0004 sans le droit, en retard d'une migration).

## Lot 05 — Synchronisation hors ligne (socle PowerSync) — 10/11/2026

Prompt : `prompts/lot-05-synchronisation.md` ; modèle à suivre : `docs/SYNC.md`. Quatre étapes, chacune montrée puis validée par le porteur, chacune fusionnée par pull request. Plan validé avec :
- rôle de réplication `app_sync` : lecture seule, sans `BYPASSRLS`, limité aux tables publiées (D30 ; règle 1 de `CLAUDE.md`) ;
- jeton dédié : audience `ziga-sync`, 5 minutes, sans liste d'organisations ;
- colonne `display_name` dans `organization_members` ;
- dépendances `@powersync/web` 2.6.0, `@powersync/service-sync-rules` 0.45.0 (développement de l'API), image `journeyapps/powersync-service:1.28.1`.

### Fait
- **Étape 1, service et réplication** :
  - service PowerSync dans `infra/docker-compose.dev.yml`, avec son stockage PostgreSQL (`ziga_powersync`) ; configuration identique partout (`infra/powersync/service.yaml`), variables `PS_*` ;
  - migration `0006_sync` : rôle `app_sync`, publication `powersync`, droit `SELECT` et politique `sync_read` table par table ;
  - `GET /sync/credentials` : jeton EdDSA signé par la clé des jetons d'accès, vérifié par le même JWKS, refusé comme jeton d'accès.
- **Étape 2, lecture synchronisée** :
  - Sync Streams (`infra/powersync/sync-config.yaml`) partant des appartenances actives de la personne, organisation non suspendue ; représentant légal dans un stream réservé au directeur ;
  - schéma local décrit une fois (`packages/shared/src/sync-schema.ts`) et comparé par un test à celui que PowerSync déduit des streams ;
  - base SQLite du navigateur, indicateur « À jour », « Hors ligne », « Synchronisation… », « N modifications en attente » ; écrans de l'organisation et de l'équipe lus en local ; fonctionnalités calculées sur l'appareil ;
  - base vidée à la déconnexion, au refus de la session (401) et au changement de personne.
- **Étape 3, écriture et idempotence** :
  - `POST /sync/upload` : chaque opération rejouée avec les mêmes contrôles que sa route, par les mêmes fonctions (`requireMembership`, `assertWritable`, `assertCan`, fonctionnalité, `assertCreationAllowed`), audit d'origine `sync` ; toujours 200, un résultat par opération ;
  - migration `0007_sync_operations` : clé d'idempotence par organisation, en ajout seul, cloisonnée ;
  - registre des tables modifiables (`SyncRegistry`), modèle : paramètres de l'organisation et représentant légal (`organizations.sync.ts`) ;
  - côté web : écriture locale avec le schéma Zod partagé (`writes.ts`), envoi par lots de 100 (`connector.ts`).
- **Étape 4, refus et conflits** :
  - le serveur joint l'organisation visée à chaque résultat (`organizationId`) ;
  - chaque refus est gardé dans une table de l'appareil (`sync_rejections`, `localOnly`, vidée à la déconnexion), sans doublon au rejeu ; la valeur du serveur revient par la synchronisation suivante ;
  - notification dans la coque (motif, lien, Échap pour fermer), lien « N modifications non acceptées » tant que la liste n'est pas vide, écran « Modifications non acceptées » (cartes sur téléphone et tablette, tableau sur ordinateur), lu en local pour l'organisation active ;
  - politique de conflits dans `docs/SYNC.md` §6, avec la limite écrite noir sur blanc : « la dernière écriture gagne, champ par champ » ne vaut que pour les champs descriptifs, jamais pour un montant, un statut ou un numéro de reçu, toujours décidés par le serveur (règles 3, 6 et 9) ;
  - procédure complète pour rendre une table modifiable : `docs/SYNC.md` §7.
- **Tests** :
  - intégration : `sync.int.test.ts` (rôle, publication, politiques), `sync-streams.int.test.ts` (configuration validée par le moteur de PowerSync, schéma local identique), `sync-upload.int.test.ts` (application, idempotence en série et en parallèle, champ par champ, chaque refus avec son code et l'organisation visée, deux lignes d'audit d'un même envoi avec le même `request_id`, accès croisé et ajout seul de `sync_operations`) ;
  - web : vues, requêtes par organisation, état de l'indicateur, refus (`rejections.test.ts`), accès de test absent de la version de production ;
  - Playwright contre le vrai service PowerSync (`e2e/sync.spec.ts`) : A ne reçoit rien de B, représentant légal chez le directeur seul, membre retiré, délai, écrans sans appel réseau puis hors ligne, déconnexion, écriture hors ligne avec audit `sync`, et le refus de bout en bout (ci-dessous).

### Tests attendus par le prompt
- [x] Un utilisateur de A ne reçoit aucune ligne de B : `sync.spec.ts`, flux lu auprès du service avec le jeton de l'API.
- [x] Écriture hors ligne puis reconnexion : en base, avec une ligne d'audit d'origine `sync` (`sync.spec.ts`, `sync-upload.int.test.ts`).
- [x] Même opération envoyée deux fois : appliquée une seule fois, aussi en même temps (`sync-upload.int.test.ts`).
- [x] Opération refusée (gestionnaire qui modifie le nom de l'agence) : en intégration, `FORBIDDEN_ACTION` ; de bout en bout, une directrice rétrogradée gestionnaire pendant qu'elle est hors ligne change le nom : à la reconnexion, notification avec le motif, valeur du serveur revenue sur l'appareil, modification dans « Modifications non acceptées » ; écran vérifié sur téléphone, tablette et ordinateur sans débordement.
- [x] Fonctionnalité coupée pendant que l'appareil est hors ligne : `FEATURE_DISABLED` à la reconnexion (`sync-upload.int.test.ts`, table de test gardée par `listings.publication` : aucune table métier synchronisée n'a encore d'interrupteur).
- [x] Membre retiré : ses données locales de l'organisation disparaissent à la synchronisation suivante (`sync.spec.ts`).
- [x] Déconnexion : base locale vide, liste des refus comprise (`sync.spec.ts`).
- [x] Playwright : hors ligne (émulation), modifier, revenir en ligne, constater la synchronisation.

### Critères d'acceptation
- [x] Ouverture d'un écran de l'application sans appel réseau : le test relève les lectures vers l'API pendant l'ouverture de la fiche et de l'équipe (`sync.spec.ts`). La seule est celle des numéros des membres, lus en ligne par choix ; sa réponse est retenue, et l'équipe s'affiche quand même. Hors ligne, les deux écrans s'affichent aussi.
- [x] Délai de synchronisation inférieur à 5 secondes une fois en ligne, en local : test chronométré (`sync.spec.ts`).
- [x] `docs/SYNC.md` décrit le modèle à suivre, étape par étape : lecture (§3), écriture (§5), refus et conflits (§6), procédure complète (§7).
- [x] Journal des lots mis à jour, avec les limites connues de PowerSync rencontrées.

### Limites de PowerSync rencontrées
- **Réplication sans `BYPASSRLS`** : le rôle de réplication ne voit rien d'une table à RLS sans une politique explicite pour lui (`sync_read`) ; il lui faut aussi `USAGE` sur le schéma `public`.
- **Base de développement** : `wal_level=logical` est exigé ; la base de la CI d'intégration ne l'a pas (avertissement à la création de la publication, sans effet sur les tests).
- **Clé de signature** : un `kid` inconnu fait relire le JWKS au service ; après un redémarrage de l'API sans `AUTH_JWT_KEYS` (clé éphémère), la première connexion est refusée, les suivantes passent.
- **Moteur des règles** (`@powersync/service-sync-rules`) : sur Node 22, il exige `--js-explicit-resource-management` ; le test le lance dans un processus à part (`apps/api/scripts/check-sync-config.mjs`). Le service lui-même demande Node 24 hors Docker.
- **Flux toujours ouvert** : `networkidle` n'arrive plus ; les tests attendent `apiIdle` et `synced`.
- **Envoi après une coupure** : PowerSync renvoie la file avec un délai de quelques secondes après le retour du réseau ; les tests de bout en bout attendent jusqu'à 15 secondes la notification d'un refus.
- **Une table locale, une opération** : un enregistrement qui touche deux tables locales (fiche et représentant légal) part en deux opérations, donc deux lignes d'audit.
- **Tables `localOnly`** : jamais envoyées ni reçues ; `disconnectAndClear` les vide aussi (choix par défaut, gardé).

### Écarts par rapport au prompt
- **Jeton sans liste d'organisations** (validé au plan) : la liste se lirait au moment de l'émission et resterait vraie 5 minutes. Les streams lisent les appartenances en direct : un membre retiré ou une organisation suspendue sort à la synchronisation suivante.
- **Deux lignes d'audit pour un enregistrement** (fiche et représentant légal) : validé par le porteur, à condition qu'elles portent le même `request_id`. Le journal renvoie désormais `requestId`, et le test du lot 03 le vérifie.
- **Numéros des membres** : jamais synchronisés ; lus en ligne pour le directeur et le gestionnaire ; hors connexion, « Numéro disponible en ligne ».
- **Refus gardés jusqu'à la déconnexion**, sans bouton pour les retirer de la liste : « rien n'est perdu en silence ». *Corrigé en tête du lot 06* : un bouton « J'ai compris » retire chaque refus de la liste, car sur téléphone on ne se déconnecte presque jamais. Un refus dont le serveur n'a pas pu déterminer l'organisation (table inconnue) n'apparaît dans aucune liste ; aucun écran ne produit une telle opération.
- **Correctif de CI en cours de lot** (pull request séparée) : collision de numéros de téléphone entre fichiers de tests d'intégration ; chaque fichier réserve maintenant son bloc de numéros, et Redis est remis à zéro avant chaque fichier (`apps/api/test/test-isolation.int.test.ts`). C'était aussi, très probablement, la cause de l'échec isolé du test d'audit noté au lot 04.

### Dette technique
- La liste des refus n'est pas paginée : une table par appareil, vidée à la déconnexion, qui ne devrait compter que quelques lignes.
- Les libellés des colonnes refusées sont dans `fr.rejections` : chaque lot qui rend une table modifiable doit les ajouter (`docs/SYNC.md` §7).
- Les valeurs codées (type de pièce d'identité) s'affichent brutes dans la liste des refus.

### Questions ouvertes pour le porteur
1. **Production** : adresse publique du service PowerSync (sous-domaine `sync.` derrière Cloudflare, ou chemin sur le domaine de l'API) ; à décider avec le déploiement.
2. **Rôles de base** : la migration `0006_sync` crée `app_sync` ; en production, le rôle qui applique les migrations doit pouvoir créer un rôle avec `REPLICATION`, ou `app_sync` doit être créé à la main avant la migration.

## Lot 06 — Propriétaires et mandats — 10/11/2026

Prompt : `prompts/lot-06-proprietaires-mandats.md`. Plan validé par le porteur, avec ses réponses et compléments :
- règle 12 : seuls `rental_management` et `self_managed` sont des mandats de gestion (`letting` n'occupe pas l'unité) ;
- commission : colonne `commission_basis` stockée, jamais déduite du type (`percent_of_collected` sur les loyers encaissés, `fixed_per_month`, `fixed_per_operation`) ;
- fiche du bailleur : raison sociale et téléphone de l'organisation ; `LANDLORD_SELF_MANAGED` ; `OWNER_HAS_ACTIVE_MANDATE` ;
- expiration par une fonction `SECURITY DEFINER` qui ne renvoie que des identifiants d'organisation ; origine d'audit `migration` ;
- `can_sign_leases` faux par défaut ; permission `mandate.update` ajoutée ;
- pas d'état `draft` : un mandat naît actif ; statut effectif « à venir » avant la date de début ; expirations dues appliquées avant un nouveau mandat de gestion ;
- organisation jointe aux opérations de synchronisation (`organizationId`), vérifiée par l'appartenance puis par la RLS.

Cinq pull requests : étape 0 (« J'ai compris », correction du lot 05), étape 1 (règles partagées, migration, synchronisation), étape 2 (API, synchronisation, bailleur, expiration), étape 3 (écrans). Chaque étape terminée est aussi envoyée sur `claude/lot06-sauvegarde`.

### Fait
- **Étape 0** : sur l'écran « Modifications non acceptées », chaque refus a un bouton « J'ai compris » qui l'efface de la table locale.
- **`packages/shared/src/owners.ts`** :
  - schémas des propriétaires (personne, société, groupe avec représentant) et des mandats (création, modification, révocation motivée) ;
  - commission : taux entier de 0 à 10 000 points de base ou montant entier en FCFA, jamais les deux ; saisie d'un taux en pourcentage convertie en points de base sans flottant (`parseRatePercent`) ;
  - machine d'états, statut effectif (à venir, en vigueur, expiré dès le lendemain de la fin), autorisations nulles hors vigueur, alerte à 30 jours ;
  - permissions `owner.*` et `mandate.*` ; vues de l'API.
- **Migration `0008_owners_mandates`** :
  - `owners`, `mandates`, `mandate_versions`, `mandate_scopes` : RLS d'organisation, clés composites, aucune suppression ;
  - versions : la base exige la version suivante à chaque modification d'un mandat actif, un trigger en écrit la copie (aucun rôle de l'application n'écrit les versions), un mandat fermé ne change plus ;
  - règle 12 : `management_active` calculé par la base, index uniques partiels par unité et par bien entier ;
  - bailleur : une fiche, un mandat `self_managed` permanent (triggers) ; backfill des bailleurs existants, idempotent ;
  - `due_mandate_organizations`, `uuid_v7()` ; publication PowerSync, Sync Streams, schéma local.
- **API, module `owners`** :
  - routes des propriétaires (liste, fiche, création, modification, archivage) et des mandats (création, modification, révocation, versions) ;
  - synchronisation : création hors ligne, modification, statut traité comme une demande de transition, version et dates décidées par le serveur ; permission et règle de création par opération (registre de synchronisation étendu) ;
  - bailleur : crochet de création d'une organisation (le module `organizations` ne lit pas les tables d'`owners`) ;
  - tâche quotidienne BullMQ (00:10 UTC) ; expirations dues appliquées avant un nouveau mandat de gestion, dans la même transaction ;
  - tables réservées au module (ESLint et test d'architecture).
- **Web** :
  - connecteur : organisation de la ligne jointe à chaque opération d'une table d'organisation (`upload.ts`) ;
  - écrans en lecture locale : liste avec recherche (nom sans accents, numéro) et bandeau des mandats qui se terminent dans les 30 jours ; création rapide de la fiche et du mandat en un écran ; fiche avec coordonnées, mandats (statut effectif, commission, autorisations en vigueur, version), modification (version suivante annoncée), révocation motivée, historique des versions, archivage ;
  - cartes sur téléphone et tablette, tableau sur ordinateur ; le bailleur ne voit ni la liste ni l'écran des mandats.
- **Tests** :
  - intégration : 21 tests SQL (accès croisé A/B en lecture, modification et référence sur les quatre tables, versions, règle 12, bailleur, fonction d'expiration), 3 tests de migration sur une base du lot 05, 20 tests de l'API et de la synchronisation ;
  - unitaires : règles partagées (20), formulaires (8), vues locales (5), connecteur (5) ;
  - Playwright : 5 tests des écrans, et le flux PowerSync (A ne reçoit aucun propriétaire ni mandat de B, `user_id` jamais publié).

### Tests attendus par le prompt
- [x] Accès croisé A/B sur `owners`, `mandates`, `mandate_scopes` (et `mandate_versions`), en SQL, par l'API et par la synchronisation, flux PowerSync compris.
- [x] Un mandat ne peut pas référencer le propriétaire d'une autre organisation (clé composite ; `OWNER_NOT_FOUND` par l'API et la synchronisation).
- [x] Modification d'un mandat actif : nouvelle version, ancienne conservée, audit avec avant et après.
- [x] Organisation bailleur : fiche et mandat `self_managed` créés automatiquement, une seule fois (crochet, index unique, backfill idempotent).
- [x] Expiration automatique à la date de fin (tâche de nuit, statut, autorisations, version, audit d'origine `job`) ; alerte à J-30 (règle pure, bandeau et carte).
- [x] Révocation : autorisations à faux, motif obligatoire.
- [x] Commission : taux de 0 à 10 000 points de base, ou montant entier en FCFA, jamais les deux.
- [x] Création d'un propriétaire hors ligne, synchronisée à la reconnexion.
- [x] `field_agent` ne peut pas créer de mandat (API, synchronisation, écran).

### Critères d'acceptation
- [x] Un gestionnaire crée un propriétaire et son mandat de gestion en moins d'une minute sur téléphone, hors ligne : test Playwright chronométré à 360 × 800 (quelques secondes), puis synchronisation vérifiée côté serveur.
- [x] Aucune invitation n'est envoyée au propriétaire, en aucun cas : aucun SMS ni aucune invitation à la création (intégration et Playwright) ; le module n'a aucun appel aux notifications.
- [x] Journal des lots mis à jour.

### Écarts par rapport au prompt
- **Pas d'état `draft`** (décision du porteur) : un mandat naît actif ; « à venir » est un statut calculé.
- **Permission `mandate.update`** ajoutée (directeur, gestionnaire) : modifier un mandat actif n'est ni une création ni une révocation.
- **Commission** : base stockée en plus du taux ou du montant (`commission_basis`).
- **Organisation jointe aux opérations de synchronisation** (`organizationId`) : un `PATCH` de PowerSync ne porte pas `organization_id`.
- **Bailleur particulier** : l'API lui refuse aussi les autres propriétaires et mandats ; son mandat ne se modifie ni ne se révoque (`MANDATE_PERMANENT`).
- **Agent de terrain** : il lit les propriétaires et les mandats, sans entrée dans sa navigation, qui reste centrée sur sa tournée ; il y accédera depuis la fiche du bien ou de l'unité (lot 07).

### Dette technique
- **Règle 12, mandat « à venir » (limite acceptée par le porteur)** : un mandat de gestion « à venir » compte déjà comme actif pour l'index et occupe l'unité. Un renouvellement ne crée pas de second mandat : il passe par la modification de la date de fin du mandat en cours (nouvelle version). Un changement de gestionnaire passe par le transfert de gestion guidé du lot 10 bis.
- L'historique des versions montre la date de chaque version, pas encore le nom de son auteur (`changed_by` est l'identifiant de la personne).
- Recherche faite sur l'appareil, sans index : suffisant pour quelques centaines de propriétaires par organisation.

### Questions ouvertes pour le porteur
1. **Navigation de l'agent de terrain** : pas d'entrée « Propriétaires » pour l'instant (décision du porteur) ; il y accédera depuis la fiche du bien ou de l'unité au lot 07. Question laissée ouverte pour le pilote : en aura-t-il besoin dans sa navigation ?
2. **Signature des baux par l'agence** (`can_sign_leases`) : la question ouverte des décisions (« une agence peut-elle signer au nom du propriétaire, avec quel mandat ? ») reste à trancher par le juriste avant le lot 08.

## Lot 07 — Biens, unités, médias et documents — 11/11/2026

Prompt : `prompts/lot-07-biens-unites-medias.md`. Plan validé par le porteur, avec ses réponses :
- **Stockage** :
  - envoi par PUT présigné qui signe la taille et le type : Cloudflare R2 n'accepte pas le POST signé ;
  - seule dépendance ajoutée : `@aws-sdk/s3-request-presigner` ;
  - clé décidée par le serveur, URL de 10 minutes ;
  - seconde barrière dans la tâche ; le stockage local imite le même PUT ;
  - test du refus d'une autre taille par SeaweedFS.
- **Variantes WebP** : servies par une route publique, sous une clé aléatoire de 128 bits ; l'original n'est jamais servi et il est effacé après traitement.
- **Quartiers** :
  - la liste du porteur fait foi ;
  - point OSM repris quand le nom correspond (ou pour les lieux désignés par le porteur), point vide sinon, `verified = false` partout ;
  - mention « © les contributeurs d'OpenStreetMap ».
- **Droits** :
  - le profil lecture ne voit aucun document privé ;
  - l'agent de terrain ne voit que ses unités affectées : photos et état technique seulement.
- **Listes fermées** validées : 13 types d'unité, 16 équipements.
- **Assistant** : l'étape « documents privés » exige la connexion.

Quatre pull requests :
- étape 1 : référentiel, règles partagées, schéma, synchronisation (Phataf/ziga#17) ;
- étape 2 : API, synchronisation, portées, back-office (Phataf/ziga#18) ;
- étape 3 : stockage présigné, photos, documents (Phataf/ziga#19) ;
- étape 4 : écrans, Playwright, journal.

Chaque étape terminée est aussi envoyée sur `claude/lot07-sauvegarde`.

### Fait
- **Référentiel géographique** (migration `0009`, puis `0011` pour un droit du back-office) :
  - communes et quartiers de la plateforme, sans organisation ni RLS : app_api lit, le back-office complète, personne ne supprime ;
  - synchronisés vers tous les appareils ;
  - Ouagadougou : 39 quartiers, dont 21 avec un point ; Saaba : 27 villages, tous avec un point ;
  - un nom par commune, accents et casse confondus.
  - `publicLocation` renvoie le centre du quartier, ou celui de la commune, jamais le point GPS du bien.
- **`packages/shared`** :
  - listes fermées ; `occupancyOf` et `isAvailable` (règle 13) ;
  - matrice de confidentialité des documents : une restriction ne fait que réduire les droits ;
  - schémas des biens, unités, photos et documents ; permissions du lot.
  - Correctif du lot 06 : les schémas de modification n'ont plus de valeur par défaut.
- **Migration `0010`** :
  - tables `properties`, `units`, `media`, `documents` : organisation, RLS, clés composites, aucune suppression ;
  - aucune colonne d'occupation ;
  - agent affecté : un agent de terrain actif de l'organisation ;
  - 15 photos au plus par unité ;
  - documents : versions figées avec leur empreinte, chaîne de remplacement ;
  - règle 12 dans les deux sens, par des déclencheurs `SECURITY DEFINER`.
- **Synchronisation** :
  - `managed_properties` : direction, gestion, lecture ;
  - `assigned_units` : l'agent de terrain ne reçoit que ses unités, leur bien, leurs photos ;
  - `organization_documents` : métadonnées seulement ; un document restreint ne descend que chez le directeur ;
  - les règles tenues par la base sont traitées comme des refus, et non plus comme des erreurs passagères.
- **API** :
  - modules `properties` et `documents` ; portées des mandats dans `owners` ;
  - quota d'unités de la formule ;
  - bailleur couvert par son mandat dès la création du bien ;
  - photos : URL d'envoi, tâche `property-media` (contrôles, variantes 320, 800 et 1600 sans métadonnée, original effacé) ;
  - documents : dépôt en ligne, empreinte SHA-256, lecture par URL signée de 5 minutes, chaque consultation journalisée ;
  - back-office des quartiers (super administrateur et assistance), audité.
- **Web** :
  - liste des biens avec filtres (quartier, disponibilité, état technique, propriétaire) ;
  - fiche du bien : une pastille par dimension du statut, état technique, affectation, galerie avec réordonnancement, documents ;
  - assistant en cinq étapes, avec brouillon enregistré à chaque étape et reprise ;
  - photos compressées sur le téléphone (1600 px, JPEG) et file d'envoi hors ligne (IndexedDB), effacée à la déconnexion ;
  - bouton global « Créer » sur tablette et ordinateur ;
  - écran « Quartiers » du back-office.
- **Infrastructure** : SeaweedFS lancé dans la CI, pour vérifier les URL présignées contre un vrai stockage.

### Tests attendus par le prompt
- [x] Accès croisé A/B sur chaque table (SQL, API, synchronisation), fichiers compris : une URL signée est liée à sa clé, un document de B demandé par A est introuvable, une photo de A est introuvable pour B.
- [x] EXIF supprimés des variantes : photo de 4 Mo avec position GPS, variantes sans EXIF ni XMP.
- [x] 16e photo refusée ; quota d'unités de la formule respecté (11e unité en Découverte refusée).
- [x] Écriture de l'occupation refusée (API et synchronisation) ; `isAvailable` testée sur les 48 combinaisons.
- [x] Deux mandats de gestion actifs sur la même unité, directement ou par le bien : refusé, dans les deux sens.
- [x] Point GPS absent des réponses publiques : `publicLocation` testée ; aucun point de bien dans un flux public (vitrine au lot 12).
- [x] Agent de terrain : ne voit et ne modifie que ses unités affectées (API, synchronisation, et contre le vrai service PowerSync).
- [x] Document jamais accessible sans URL signée ; URL expirée refusée (SeaweedFS et stockage local) ; consultation journalisée.
- [x] Photo prise hors ligne envoyée à la reconnexion (Playwright, contre la vraie API et le vrai worker).

### Critères d'acceptation
- [x] **6 appartements avec 3 photos chacun, depuis un téléphone, en moins de 10 minutes.** Test Playwright chronométré à 360 × 800 : le parcours complet de l'assistant prend environ 16 secondes, et les 18 photos sont traitées par le vrai worker. Le temps d'une saisie humaine reste à confirmer au pilote.
- [x] **Variantes WebP d'une photo de 4 Mo sous 200 Ko** (taille moyenne) : vérifié en intégration.
- [x] Journal des lots mis à jour.

### Écarts par rapport au prompt
- **Clôture et garage** : saisis seulement comme équipements, pas en double dans « clôturé » et dans les pièces (une seule source).
- **Usage « professionnel »** ajouté aux deux usages du prompt, pour les boutiques, bureaux et magasins.
- **Photos d'un bien entier** : 15 au plus, comme pour une unité.
- **HEIC** : sharp ne le décode pas ; le téléphone convertit en JPEG en compressant, et le serveur refuse proprement un HEIC illisible.
- **Documents « photo d'un document » et « autre »** : traités comme des notes internes, direction et gestion seulement (hors matrice de `docs/UX.md` §10).
- **Galerie** : réordonnée par « Avancer » et « Reculer » (clavier et 44 px), plutôt que par glisser-déposer.
- **Bouton « Créer »** : un bien seulement au lot 07 ; locataire, bail et dépense viendront avec leurs lots.

### Dette technique
- Point GPS saisi sans carte : coordonnées et précision affichées. La carte interactive est au lot 12.
- Les documents s'affichent sur la fiche du bien. La pièce d'identité du propriétaire y est rattachée aussi à sa fiche ; la liste des documents sur la fiche propriétaire viendra avec l'écran du propriétaire enrichi.
- La file de photos réessaie toutes les 10 secondes tant qu'elle n'est pas vide ; aucun réessai en arrière-plan quand l'onglet est fermé (service worker, plus tard si le besoin apparaît).
- Le compartiment S3 de production doit autoriser en CORS le `PUT` depuis les origines du web (README).

### Questions ouvertes pour le porteur
1. **Tabtenga à Saaba aussi ?** Rangé seulement à Ouagadougou, selon la réponse du porteur ; Saaba compte donc 27 villages et non 28.
2. **Autorisation « prendre des photos » du mandat** : faut-il l'exiger avant d'ajouter une photo ? Elle n'est pas vérifiée au lot 07.
3. **Fichiers ajoutés directement sur `main`** (`osm-neighborhoods.json` et les deux réponses brutes d'Overpass à la racine) : proposition, supprimer `osm-neighborhoods.json` (la migration suit la liste du porteur), ranger ou retirer les deux réponses brutes.
4. **Durée de conservation des documents** : question ouverte du prompt ; rien n'est supprimé automatiquement.

### Réponses du porteur (correction après le lot, 14/11/2026)
1. **Tabtenga** : seulement à Ouagadougou. Ce n'est pas un quartier de Saaba (aucune ligne n'y est créée) ; la migration `0012` le garantit sur toute base.
2. **Photos** : l'autorisation « prendre des photos » est exigée. Une photo n'est acceptée que si un mandat en vigueur de l'organisation couvre le bien (ou l'unité) avec `can_take_photos` ; le mandat `self_managed` d'un bailleur l'accorde toujours. Refus `PHOTOS_NOT_AUTHORIZED` (API et synchronisation), bouton désactivé avec la raison. Les photos existantes ne sont jamais supprimées.
   - **Assistant**, étape des photos : si aucun mandat n'autorise les photos du bien, l'étape propose « Rattacher ce bien à un mandat ». Elle liste les mandats en vigueur du propriétaire qui les autorisent, et le rattachement est enregistré sur l'appareil, hors ligne compris.
   - S'il n'en existe aucun : un message, un lien vers la fiche du propriétaire et « Passer cette étape ».
   - Le rattachement passe par les mêmes contrôles serveur que les autres, dont la règle 12. S'il est refusé, il arrive dans « Modifications non acceptées », et les photos qui en dépendaient sont refusées avec leur raison, sans jamais être renvoyées (test Playwright).
3. **Fichiers déposés sur `main` par erreur** : les deux réponses brutes d'Overpass et `osm-neighborhoods.json` sont retirés du dépôt et ignorés par git ; les extraits de `apps/api/scripts/fixtures` restent.
4. **Conservation des documents** : aucun effacement automatique maintenant ; proposition « durée du mandat ou du bail, puis 5 ans après sa fin », à valider par le juriste avec la nouvelle loi sur les données personnelles (question ouverte des décisions). Effacement automatique au lot 13.

## Lot 08 — Locataires, baux, échéancier et comptes de caution — 15/11/2026

Prompt : `prompts/lot-08-baux-echeancier.md`. Plan validé par le porteur, avec ses réponses :
- **Échéances** : générées par le serveur à la validation du bail, avec une clé d'idempotence bail + période, puis descendues par la synchronisation ; hors connexion, l'écran montre un aperçu calculé par la même fonction pure.
- **Découpage des périodes** : réglage de l'organisation (`rent_billing_mode`), recopié dans chaque bail à sa création, modifiable dans l'assistant, figé ensuite. Trois modes : `calendar_prorata` (par défaut), `calendar_full_first`, `anniversary`.
- **Avance** : N mois entiers. En `calendar_prorata`, le premier mois incomplet n'en fait pas partie : il est dû en plus, à la signature.
- **Jour d'échéance** : un seul champ (`due_day`, de 1 à 28, 5 par défaut) ; en retard le lendemain.
- **Bail repris en cours** : `dues_start_on`.
- **Garde-fous** :
  - un seul bail « à venir » par unité ;
  - un mandat de gestion en vigueur exigé ;
  - la disponibilité (règle 13, prête comprise) exigée seulement pour un bail qui commence aujourd'hui ou plus tard ;
  - un bail déjà en cours n'exige que l'absence d'un autre bail actif.
- **Bailleur particulier** : `organization` comme bailleur désigné et comme détenteur, seule valeur acceptée.
- **Changement de loyer hors connexion** : avec la version attendue.
- **Permissions** : `tenant.read`, `tenant.create`, `tenant.update` ajoutées (écart, ci-dessous).

Quatre pull requests, une par étape, toutes fusionnées après une CI verte, chacune aussi envoyée sur `claude/lot08-sauvegarde` :
- étape 1, fonctions pures (Phataf/ziga#22) ;
- étape 2, migration et synchronisation en lecture (Phataf/ziga#23) ;
- étape 3, API, synchronisation en écriture et tâche quotidienne (Phataf/ziga#24) ;
- étape 4, écrans, Playwright et journal.

### Réponses du porteur aux questions ouvertes du prompt
1. **Caution supérieure à deux mois de loyer** : avertissement explicite et ligne d'audit (`deposit.above_legal_cap`), sans blocage. Le plafond se calcule sur le loyer seul, hors charges, pour le compte `security_deposit` seulement ; la garantie des factures n'y entre pas. Ce point est ajouté à la question ouverte du juriste (`docs/DECISIONS.md`).
2. **Détenteur de la caution** :
   - l'agence ou le propriétaire, selon les cas ; obligatoire pour chaque compte de caution ;
   - proposé par défaut : `organization` si le mandat qui couvre l'unité a `can_collect_funds`, `owner` sinon ;
   - un bailleur particulier : `organization` seulement ;
   - un changement en cours de bail passe par un mouvement `holder_changed`, jamais par une modification.
3. **Modèle de bail validé par un juriste** : toujours en attente. Il ne bloque pas ce lot (le contrat vient au lot 08 bis).
4. **Valeurs légales par défaut**, toutes marquées « à confirmer par le juriste » dans le code (`LEGAL_LEASE_DEFAULTS`) :
   - préavis du locataire : 2 mois en durée déterminée, 3 mois en durée indéterminée ;
   - préavis du bailleur : 3 mois ;
   - restitution sous 30 jours ;
   - reconduction en durée indéterminée ;
   - ni pénalité ni garantie des factures par défaut.

### Fait
- **Échéancier en fonction pure** (`packages/shared/src/rent-schedule.ts`, avant toute table) :
  - trois modes de découpage ;
  - prorata en entiers exacts, arrondi à l'inférieur ;
  - avance due à la signature ;
  - changement de loyer par date d'effet, les échéances émises jamais modifiées (`rentDueUpdates`, `rentChangeBlocker`) ;
  - bail sans fin sur 12 mois glissants ; bail repris en cours.
  - Règles retenues pour chaque mode :
    - `calendar_prorata` : échéance au `due_day` ; dernier mois incomplet au prorata, dû au `due_day` ou à la date de fin si elle tombe avant ;
    - `calendar_full_first` : premier mois facturé en entier, dû au `due_day` ou au jour d'entrée s'il tombe après ; dernier mois au prorata ;
    - `anniversary` : échéance le premier jour de la période. Une entrée le 29, le 30 ou le 31 est ramenée au dernier jour des mois plus courts, et chaque période est recalculée depuis le jour d'entrée, sans glissement. Une dernière période écourtée est due en entier. `dues_start_on` doit tomber un jour anniversaire.
- **Règles des baux et des cautions** (`packages/shared/src/leases.ts`) :
  - statuts et transitions ; statut validé décidé par la date de début ;
  - occupation calculée (`unitOccupancy`) ;
  - garde-fous de création ;
  - statut d'une échéance ;
  - soldes et statut d'un compte de caution, plafond de deux mois, détenteur proposé ;
  - alerte « Contrat non signé » (D20) ;
  - schémas Zod des locataires (état civil à part), des baux (paramètres D24) et des mouvements ;
  - vues partagées.
- **Migration `0013_leases`** :
  - tables `tenants`, `leases`, `lease_versions`, `rent_dues`, `deposit_accounts`, `deposit_movements` : organisation, RLS, clés composites, aucune suppression ;
  - règle 8 : un seul bail en vigueur et un seul à venir par unité ;
  - bail validé : conditions figées, loyer changé par la version suivante, versions copiées par la base seule ;
  - échéances : une par bail et par période, figées une fois émises ;
  - caution :
    - statut et détenteur écrits par la base seule, à partir des mouvements ;
    - mouvements en ajout seul ;
    - versements plafonnés au convenu, sorties plafonnées au reçu ;
    - retenue sans état des lieux ni justificatif refusée (règle 14), comme une imputation sur loyer sans accord ;
  - `organizations.rent_billing_mode` ;
  - documents : `signed_lease_scan` et `tenant_identity`, rattachés au bail ou au locataire ;
  - `due_lease_organizations`.
- **Synchronisation** :
  - Sync Streams : l'état civil et la pièce d'identité du locataire passent par un stream à part (`tenant_identities`), réservé au directeur et au gestionnaire ;
  - l'agent de terrain reçoit les baux, les versions et les échéances de ses unités, et les locataires de ces baux avec leurs coordonnées seulement, sans caution ;
  - le schéma local est identique à celui que déduit PowerSync ;
  - écriture depuis l'appareil : `tenants`, `tenant_identities`, `leases` (statut traité comme une demande, loyer avec la version attendue), `deposit_accounts`, `deposit_movements`.
- **API, module `leases`** :
  - routes des locataires (pagination par curseur), des baux (brouillon, validation, annulation, changement de loyer) et des comptes de caution (versement, changement de détenteur) ;
  - validation : garde-fous, statut décidé par le serveur, échéances générées dans la même transaction ;
  - occupation calculée inscrite auprès du module `properties` (lecteur injecté, sans lecture croisée des tables) ;
  - mandat de gestion en vigueur lu par le service public du module `owners` ;
  - documents du bail ; réglage du découpage (`PUT /organization/rent-billing-mode`) ;
  - tâche BullMQ quotidienne (00:20 UTC) : bail signé qui commence, baux sans fin prolongés, échéances dues puis en retard le lendemain, rejouée sans effet.
- **Web** :
  - liste des locataires (recherche, reste à payer) ;
  - fiche locataire (coordonnées, état civil pour la direction et la gestion, baux, reste à payer) ;
  - assistant de création du bail en cinq étapes depuis une unité disponible, avec brouillon enregistré à chaque étape et reprise ;
  - fiche bail : conditions et paramètres, échéancier (ou son aperçu, hors connexion), compte de caution (versement, changement de détenteur), documents, chronologie et versions, actions (valider, annuler, modifier le loyer) ;
  - occupation calculée sur l'appareil ;
  - « Créer un bail » et lien vers le bail sur la fiche du bien ;
  - menu « Créer » (bien, bail) ;
  - entrée « Locataires » dans la navigation ;
  - réglage du découpage dans les paramètres ;
  - libellés des refus.

### Tests attendus par le prompt
- [x] **Accès croisé A/B sur chaque table** : en SQL (`leases-db.int.test.ts`), par l'API et par l'appareil (`leases.int.test.ts`), et dans le flux du vrai service PowerSync (`leases.spec.ts`).
- [x] **Deux baux actifs sur la même unité, refusés** :
  - en SQL, par l'API, et par l'appareil, en série comme en même temps ;
  - deux appareils hors ligne contre le vrai service PowerSync : le second est refusé à la synchronisation, apparaît dans « Modifications non acceptées » et redevient un brouillon.
- [x] **Occupation calculée** juste pour chaque combinaison de baux ; jamais une colonne, jamais écrite (SQL, API, appareil, flux).
- [x] **Génération des échéances** : bail de 12 mois, bail sans fin, bail commençant le 31 (et le 29, le 30), jour d'échéance 28, changement de loyer en cours de bail.
- [x] **Passage en `overdue` à la bonne date** : règle pure, et tâche du worker à J-1, J et J+1.
- [x] **Compte de caution** :
  - avertissement et audit au-delà de deux mois ;
  - versements partiels et solde restant dû justes ;
  - `UPDATE` et `DELETE` refusés sur `deposit_movements`, même pour le propriétaire du schéma ;
  - détenteur obligatoire.
- [x] **Montants** : uniquement des entiers FCFA (schémas, API, base).

### Critères d'acceptation
- [x] **Bail complet en moins de 3 minutes**, depuis une unité disponible, par un gestionnaire : nouveau locataire, caution et détenteur, avance, bail scanné. Test Playwright chronométré à 360 × 800, contre la vraie API et le vrai PowerSync : 9 secondes environ. Le temps d'une saisie humaine reste à confirmer au pilote.
- [x] **Échéancier juste sur 24 mois**, vérifié par un test de propriété :
  - 700 baux aléatoires par mode, à graine fixe, sans dépendance ;
  - comparés à un oracle qui parcourt chaque bail jour par jour ;
  - contrôlé par deux erreurs injectées volontairement dans le code.
- [x] **Journal des lots mis à jour**, avec les réponses du porteur aux questions ouvertes.
- [x] **Écrans vérifiés par Playwright** sur téléphone, tablette et ordinateur, sans débordement, pour le directeur, le gestionnaire et l'agent de terrain.

### Écarts par rapport au prompt
- **Permissions** :
  - ajoutées : `tenant.read`, `tenant.read_identity`, `tenant.create`, `tenant.update`, `lease.read`, `deposit.read` (validées par le porteur pour `tenant.*`) ;
  - remplacée : `lease.manage`, déclarée au lot 03 et jamais utilisée.
- **Caution convenue** : stockée dans le compte de caution seulement, pas en double dans le bail.
- **Garantie des factures** : un compte de caution à part (`utilities_guarantee`), comme le prévoit le prompt.
- **Jour limite de paiement et jour d'échéance** : un seul champ, `due_day` (réponse du porteur).
- **Types de pièce d'identité du locataire** : la liste du représentant légal (CNIB, passeport, carte consulaire, carte de résident, autre), un peu plus large que « CNIB ou passeport ».
- **Statut `signed`** : le bail validé dont le début est futur (« signé, à venir »). Il ne dit rien du contrat : son cycle viendra au lot 08 bis (D20).
- **Bouton « Créer »** : un menu avec un bien et un bail. Le locataire se crée avec son bail, dans l'assistant, pas seul.
- **Réglage du découpage** : en ligne seulement (directeur), comme les moyens de paiement acceptés.
- **Vente du bien** : tant qu'un mandat de gestion est actif, le propriétaire du bien ne change pas (lot 07). La règle est tenue sans écran : le bail ne copie pas le propriétaire, il suit l'unité. Une fois le mandat terminé, changer de propriétaire ne touche ni le bail, ni ses échéances, ni sa caution (testé). Le transfert de gestion vient au lot 10 bis.
- **Annulation** : seuls un brouillon ou un bail signé à venir s'annulent, et leurs échéances sont abandonnées (`waived`), jamais supprimées. Un bail en vigueur se termine au lot 10 bis.

### Dette technique
- **Avance avant le lot 09** : les mois d'avance sont dus dès la signature. Tant que les encaissements n'existent pas, la tâche de nuit les passe en retard le lendemain s'ils ne sont pas soldés.
- **Bail à venir sur une unité encore louée** : quand son début arrive alors que le bail précédent est encore en vigueur (préavis pas terminé), la tâche le laisse « signé » et le journalise (`lease.activation_waiting`). La fin du bail précédent et la remise en état viennent au lot 10 bis.
- **Encours de la liste des locataires** : calculé sur l'appareil à partir de toutes les échéances de l'organisation, sans pagination. Suffisant pour quelques centaines de baux.
- **Chronologie du bail** : les dates des événements, sans le nom de leur auteur (comme l'historique des mandats au lot 06).

### Questions ouvertes pour le porteur
1. **Juriste** (`docs/DECISIONS.md`, question ouverte complétée) : plafond de la caution sur le loyer seul ; valeurs par défaut des paramètres du bail ; reconduction pour la même durée face au passage légal à durée indéterminée.
2. **Avance non payée** : faut-il la laisser passer « en retard » dès le lendemain de la signature, ou attendre le début du bail ? La règle actuelle suit « dues dès la signature » du prompt.
3. **Locataire sans bail** : faut-il pouvoir enregistrer un locataire seul (prospect, dossier en attente), hors de l'assistant de bail ?

## Lot 08 bis — Contrats et documents contractuels — 16/11/2026

Prompt : `prompts/lot-08bis-contrats.md`. Plan validé par le porteur, avec ses réponses :
- **Jeu d'essai** : le modèle Word de l'agence pilote reste hors de git, même anonymisé. Un modèle synthétique de même structure (mêmes polices, tableaux, cases à cocher, 5 pages selon Word) est versionné et testé en CI (`apps/api/test/fixtures/pilot-like-template.ts`).
- **Dépendances** (D23) : docxtemplater 3.71.1 et pizzip 3.3.0 (MIT), pdf-lib 1.17.1, image `gotenberg/gotenberg:8.40.0-libreoffice` fixée à cette version. pdf-lib n'est chargé que dans `/app`, à la demande, jamais dans la vitrine (vérifié sur la version construite).
- **Avenant de loyer** : appliqué à sa signature par `LeasesService.changeRent`, le mécanisme de `POST /leases/:id/rent-changes`. La route directe du lot 08 reste pour les corrections et les imports ; son audit l'indique « sans avenant ».
- **Scan déposé sur un bail en brouillon** : il le valide par la même fonction que `POST /leases/:id/validate` ; si la validation est refusée, rien n'est enregistré.
- **Liens hypertextes d'un modèle** : seules les relations `hyperlink` externes vers `http`, `https` et `mailto` sont acceptées ; toute autre relation externe (modèle attaché, image liée, objet OLE, cadres, sous-document) et tout lien vers `file:`, un chemin réseau `\\` ou un autre schéma sont refusés. Chaque cas est testé.
- **Profil lecture** : aucune donnée de contrat.
- **Modèle Word de l'agence pilote** : la vérification sur le modèle réel (nombre de pages, capture de chaque page) est **reportée au démarrage du pilote**. Le modèle sera mis en place par le parcours « Modèles de contrat ».
- **Espaces (règle 2)** : corrigées dans une pull request à part, avant l'étape 4.
- **Corrections du modèle par défaut** (a à i), faites à l'étape 4 : voir « Fait ».

Six pull requests, chacune aussi envoyée sur `claude/lot08bis-sauvegarde` :
- étape 1, montant en lettres, catalogue des champs, règles du contrat, matrice des documents (Phataf/ziga#26) ;
- étape 2, migration 0014, reprise des baux scannés, synchronisation en lecture (Phataf/ziga#27) ;
- étape 3a, contrôle des modèles Word, rendu PDF par Gotenberg, modèles par défaut (Phataf/ziga#28) ;
- étape 3b, contrats, modèles et avenants par l'API, génération en tâche de fond, reconduction (Phataf/ziga#29) ;
- règle 2, vraies espaces insécables dans les montants et les téléphones (Phataf/ziga#30) ;
- étape 4, corrections du modèle par défaut, écrans, Playwright et journal.

### Fait
- **Fonctions pures** (`packages/shared`) :
  - montant et nombre en lettres, orthographe traditionnelle (`french-words.ts`) ; dates du contrat en toutes lettres (« 1er janvier 2027 ») ;
  - catalogue des champs (`contract-fields.ts`) : chaque balise, son libellé, sa source et sa valeur ; données figées d'une version (D29) ; blancs ;
  - cycle du contrat (brouillon, vérification, prêt à signer, signé), signataires attendus, contrôles avant génération et figement, alertes calculées, avenants, reconduction (`contracts.ts`) ;
  - matrice des documents du contrat (projet, modèle, scan signé, preuves) par rôle.
- **Base** (`0014_contracts`) :
  - tables `contract_templates`, `lease_contracts`, `contract_versions` (ajout seul), `lease_amendments` : organisation, RLS, clés composites, triggers du cycle ;
  - un contrat par bail et par avenant ; un contrat prêt à signer ne change plus, toute modification crée une version ;
  - reprise des baux du lot 08 : chaque bail signé scanné actif devient un contrat `uploaded_scan`, signé, « Signature manuscrite, scan déposé » ;
  - renouvellement du bail par sa version suivante ; synchronisation en lecture pour la direction et la gestion seulement.
- **API et worker** :
  - contrôle des modèles Word déposés : `.docx` seul, taille et taille décompressée, nombre d'entrées, rapport de compression, macros, relations externes, balises reconnues et inconnues, polices sans équivalent, nombre de pages ;
  - remplissage par docxtemplater (balises du catalogue seulement, jamais une expression), conversion en PDF par Gotenberg, empreinte SHA-256 de chaque fichier ;
  - génération en tâche de fond, dans le contexte de l'organisation et de la personne ;
  - figement, dépôt du scan signé, légalisation, enregistrement, rappel mensuel ; avenants (renouvellement, loyer, autre) appliqués à la signature ; reconduction au terme par la tâche de nuit ;
  - modèles par défaut de la plateforme (bail et avenant), construits depuis leur texte lisible (`default-templates.ts`).
- **Corrections du modèle par défaut demandées par le porteur** (version 2 des modèles de la plateforme) :
  - a. articles 11 et 12, « Fait à… », la mention « lu et approuvé » et le tableau des signatures sur une même page (garder avec le suivant, lignes insécables) ; une case « Le Propriétaire » quand son mandat ne donne pas le pouvoir de signer ;
  - b. pied de page sur chaque page : référence du bail, « Page X sur Y », et une case de paraphe par partie ;
  - c. « né » ou « née » selon la civilité ;
  - d. préavis du bailleur : « trois (3) mois dans les deux cas » ;
  - e. « en trois (3) exemplaires originaux, dont un pour chaque partie et un pour l'enregistrement », selon le nombre choisi ;
  - f. dates du contrat en toutes lettres ; les écrans gardent jj/mm/aaaa ;
  - g. entrée en cours de mois (`calendar_prorata`) : montant du premier mois incomplet, dû à la signature en plus de l'avance ;
  - h. article 5 : détenteur du dépôt de garantie, d'après le compte de caution ;
  - i. propriétaire représenté « en vertu du mandat de gestion du … ».
  - Le texte lisible des clauses et du pied de page est versionné (`default-templates.lease.txt`, `default-templates.amendment.txt`) et comparé au `.docx` construit par un test.
- **Web** :
  - « Contrats » dans la navigation de la direction, de la gestion et du bailleur particulier ;
  - liste des contrats : un bail par ligne, statut du contrat, alertes calculées sur l'appareil, filtres ; cartes sur téléphone, tableau sur ordinateur ;
  - fiche bail : section « Contrat » (générer : lieu, date, exemplaires ; avenants) ;
  - fiche du contrat : aperçu PDF (plein écran sur téléphone, à gauche sur ordinateur), champs vides, actions selon le statut, versions et empreintes, signataires, légalisation et enregistrement, chronologie ;
  - dépôt du scan : photos et PDF réunis en un seul PDF sur l'appareil, date de signature de chaque partie, file d'envoi hors ligne (IndexedDB) ;
  - modèles de contrat : modèle en usage, dépôt et contrôle d'un `.docx`, aperçu avec des données d'exemple, activation, retrait (direction) ;
  - bandeau « modèle par défaut non relu par un juriste » dans l'application seulement, jamais dans le document (D25) ;
  - hors connexion : listes et fiches lues sur l'appareil ; générer, figer, enregistrer une signature « disponibles en ligne » ; scan préparé hors ligne.

### Tests attendus par le prompt
- [x] **Accès croisé A/B** sur chaque nouvelle table et sur les documents générés : SQL (`contracts-db.int.test.ts`), API (`contracts.int.test.ts`), flux du vrai service PowerSync (`contracts.spec.ts`). Un lien signé expiré est refusé.
- [x] **Catalogue** : chaque champ du modèle synthétique de l'agence pilote et du modèle par défaut est résolu, sans blanc. `amountInFrenchWords` sur 0, 1, 21, 80, 81, 100, 1 000, 75 000, 1 250 000, 999 999 999, et les cas du porteur (71, 91, 180, 200, 2 000, 80 000, 1 000 000).
- [x] **Génération** : modèle avec balise inconnue refusé à l'activation ; bail sans mandat actif refusé ; caution au-delà de deux mois : avertissement dans la version et audit, jamais un refus.
- [x] **Figement** : modifier un contrat prêt à signer crée la version suivante ; `UPDATE` et `DELETE` refusés sur `contract_versions`, même au propriétaire du schéma ; empreinte recalculée identique au téléchargement.
- [x] **Dépôt du scan** : statut « signé », libellé exact « Signature manuscrite, scan déposé », bail en brouillon passé à `signed`.
- [x] **Avenant de loyer** : nouvelles échéances à la date d'effet, anciennes inchangées. **Reconduction** : appliquée selon le paramètre du bail, journalisée.
- [x] **Alerte « sans contrat signé »** : présente pour un bail actif sans contrat, absente après le dépôt.
- [x] **Matrice des documents** : l'agent de terrain ne voit pas le projet ; le locataire ne voit pas le mandat.
- [x] **Playwright sur les trois appareils** (360 × 800, 820 × 1180, 1440 × 900), contre la vraie API, le vrai worker et le vrai PowerSync : génération, relecture, figement, dépôt du scan, avenant de loyer signé et appliqué, liste et modèles, sans débordement. Scan préparé hors ligne, envoyé à la reconnexion. Flux : rien pour l'agent de terrain ni le profil lecture, rien de A chez B. Ces 5 tests tournent en CI avec toute la suite Playwright (113 tests), dans la tâche « Playwright (vraie API, PowerSync, Gotenberg) », renommée après le lot (son ancien nom, « Coque et authentification », ne disait pas tout ce qu'elle couvre).

### Critères d'acceptation
- [ ] **Contrat sans blanc en moins de 2 minutes à partir du modèle Word réel de l'agence pilote** : **reporté au pilote** (réponse du porteur). Vérifié sur le modèle synthétique de même structure : chaque balise reconnue et remplie, 5 pages en PDF comme dans Word, polices de même métrique. De la fiche bail au contrat relu, le parcours Playwright prend une vingtaine de secondes avec le modèle par défaut.
- [ ] **Modèle de l'agence pilote mis en place** : reporté au démarrage du pilote, par le parcours « Modèles de contrat ». Le modèle par défaut est actif pour toute organisation sans modèle, dont les bailleurs particuliers.
- [x] **Douze clauses dans l'ordre, sans blanc**, avec le modèle par défaut : bailleur organisation, propriétaire représenté, bailleur particulier, options.
- [ ] **Modèle par défaut relu par un juriste avant la première signature réelle** : pas encore. Écart noté ci-dessous ; la première signature réelle est reportée ; le bandeau le rappelle dans l'application.
- [x] **Aucun écran ni aucun document ne présente un scan déposé comme une signature électronique** : libellé unique « Signature manuscrite, scan déposé par … le … », testé en unitaire, par l'API et par Playwright.
- [x] **Journal des lots mis à jour.** Pas encore de réponse du juriste.

### Écarts par rapport au prompt
- **Juriste** : le modèle par défaut n'est pas relu. Les articles de la loi n° 103-2015/CNT qu'il cite viennent de `docs/AUDIT.md`, à confirmer. Bandeau dans l'application, signature réelle reportée.
- **Modèle réel de l'agence pilote** : vérification reportée au pilote (réponse du porteur).
- **Modèle par défaut versionné en texte** : le `.docx` est construit à la demande depuis le texte lisible des clauses (mêmes entrées, mêmes octets). Le texte, pied de page compris, est versionné et comparé par un test, au lieu d'un `.docx` binaire.
- **Refus supplémentaires au contrôle des modèles** : champs Word qui chargent un contenu extérieur (INCLUDETEXT, INCLUDEPICTURE, LINK, DDE), contrôles ActiveX, documents importés (`altChunk`), en plus des refus du prompt. Les champs de numérotation (PAGE, NUMPAGES) restent acceptés.
- **Alertes calculées, jamais stockées** : sur le serveur comme sur l'appareil, par les mêmes fonctions. Sur l'appareil, « à régénérer » compare la version du bail ; le serveur compare les conditions elles-mêmes et fait foi (fiche du contrat en ligne, refus du figement et de la signature).
- **Étape 3 en deux pull requests** (3a et 3b), sans l'avoir demandé au porteur.
- **Pull request de la règle 2** (Phataf/ziga#30), hors des étapes, à la demande du porteur : U+202F dans les montants, U+00A0 avant « FCFA » et entre les groupes d'un téléphone. Gotenberg rend U+202F sans carré vide dans les quatre familles de polices ; les polices standard de pdf-lib ne l'ont pas : les PDF de pdf-lib reçoivent U+00A0 (`formatFcfaForPdf`).
- **Case « Le Propriétaire »** dans le tableau des signatures quand son mandat ne donne pas le pouvoir de signer, et une case de paraphe par partie : ajoutées avec la correction a, validées par le porteur après le lot.
- **Aides des tests de bout en bout** des lots 08 et 08 bis regroupées dans `apps/web/e2e/agency.ts`.

### Dette technique
- **Aperçu PDF sur téléphone** : un `iframe`, avec « Ouvrir le PDF dans un nouvel onglet » pour les navigateurs qui n'affichent pas un PDF en ligne.
- **Rappel de légalisation** : affiché comme alerte, sans notification (les relances viennent au lot 10).
- **Service PowerSync de test dans une session sans Docker** : installé hors du dépôt pour chaque nouveau conteneur (`docs/SYNC.md`). La CI, elle, utilise l'image Docker.

### Questions ouvertes pour le porteur
1. **Juriste** : relecture du modèle par défaut (bail et avenant), dont les articles cités, le préavis du bailleur et la case du propriétaire signataire.
2. **Agence pilote** : date de mise en place de son modèle Word, pour vérifier le critère des 2 minutes sur le modèle réel.

## Lot 09 — Encaissements, imputations et reçus — 17/11/2026

Prompt : `prompts/lot-09-encaissements-recus.md`.

### Réponses du porteur aux questions du prompt
1. **Numéro des reçus** : un préfixe par organisation, de 2 à 6 lettres majuscules (`AGX-2027-000124`). La direction peut fixer, une seule fois et avant le premier reçu, le premier numéro de l'année en cours (suite d'un carnet papier). Numérotation continue par organisation et par année ; chaque réglage est journalisé.
2. **Titre** : toujours « Reçu de paiement », jamais « quittance ». L'article 4 du modèle de bail par défaut est corrigé dans une nouvelle version (version 3 des modèles de la plateforme), avec un test.
3. **Mentions du reçu** : nom, adresse, RCCM, IFU et logo de l'organisation ; numéro ; date d'émission ; locataire ; unité et adresse ; objet (périodes de loyer, ou caution et son détenteur) ; montant en chiffres et en lettres ; moyen et référence ; solde restant dû ; nom de la personne qui a encaissé ; QR code ; « ANNULÉ » une fois annulé. Les données de l'organisation sont figées à l'émission (D29).

### Réponses du porteur au plan
1. La permission `receipt.cancel` devient `payment.cancel` (directeur).
2. Annulation d'un versement de caution : mouvement `received_cancelled` ; refusée si le solde descendrait sous les sorties déjà faites (testé).
3. La route « versement reçu » du lot 08 est retirée (refus `DEPOSIT_RECEIPT_VIA_PAYMENT`, par l'API et à la synchronisation) : un versement de caution est un encaissement. Les mouvements `received` déjà enregistrés restent tels quels.
4. Un seul objet par encaissement (loyer ou caution). À la signature, l'écran propose « Caution et avance » : une seule saisie, deux encaissements, deux reçus.
5. Deux jetons par reçu (vérification et partage), 32 octets tirés par `crypto.getRandomValues` ; le serveur ne garde que leur empreinte SHA-256 et cherche par empreinte. Pages publiques limitées en débit par adresse IP, `X-Robots-Tag: noindex`, `Cache-Control: no-store` (jamais en cache chez Cloudflare) ; testé.
6. Reçu provisoire jusqu'à la confirmation. Un lien ouvert avant la synchronisation affiche « Reçu en cours d'enregistrement ».
7. Validation, rapprochement et annulation : en ligne seulement.
8. Préfixe par défaut : les initiales de l'organisation, modifiable par la direction jusqu'au premier reçu, figé ensuite ; changement exceptionnel par le back-office seulement, avec motif et audit.
9. Ticket de 58 ou 80 mm, réglage de l'organisation, 80 mm par défaut.
10. Une annulation ne réimpute pas les autres encaissements. Le crédit déjà imputé sur une échéance suivante est contrepassé aussi ; un crédit n'est jamais négatif (test dédié).
11. **Décision** : l'avance est due à la signature, mais une échéance n'est en retard qu'à partir de la date de début du bail (`rentDueOverdueFrom`). Règle mise à jour et testée.
12. Bibliothèque `uqr` 0.1.3 (MIT, sans dépendance) pour la matrice du QR code, validée. Côté web, seul le composant du QR code l'importe (reçu dans `/app` et page du reçu partagé `/recu`) ; aucune page d'annonces de la vitrine ne la charge.

Quatre pull requests, chacune aussi envoyée sur `claude/lot09-sauvegarde` :
- étape 1, machine d'états, imputation, crédit, reçus et permissions en fonctions pures (Phataf/ziga#38) ;
- étape 2, migration 0015 (encaissements, imputations, reçus, compteurs, jetons) et synchronisation en lecture (Phataf/ziga#39) ;
- étape 3, API, worker PDF, pages publiques, réglages des reçus, `docs/PAIEMENTS.md` (Phataf/ziga#40) ;
- étape 4, écrans, retrait de la route « versement reçu », Playwright et journal.

### Fait
- **Fonctions pures** (`packages/shared`) :
  - `payments.ts` : moyens, opérateurs, statuts, transitions autorisées (toute autre est refusée), statut de saisie selon le rôle et le moyen, moyens proposés selon le réglage D18 et le rôle, référence Mobile Money normalisée et doublon, jetons, numéro provisoire, schémas Zod ;
  - `allocation.ts` : imputation sur les échéances les plus anciennes, trop-perçu en crédit du bail, crédit imputé sur les échéances émises ensuite, écritures inverses ; test de propriété sur 1 500 scénarios (somme des imputations = montant) ;
  - `receipts.ts` : numéro, préfixe par défaut, réglages, contenu du reçu (même ordre à l'écran et dans le PDF), vues publiques ;
  - `leases.ts` : `received_cancelled`, échéance en retard à partir du début du bail.
- **Base** (`0015_payments`) :
  - `payments`, `payment_allocations`, `receipts`, `receipt_counters`, `receipt_tokens` : organisation, RLS, clés composites, ajout seul (triggers sur le montant, `DELETE` et `TRUNCATE`, même au propriétaire du schéma) ;
  - transitions vérifiées par la base ; jamais confirmé sans preuve ; doublon Mobile Money refusé par un index unique sur la référence normalisée, par organisation ;
  - le montant payé d'une échéance suit les imputations, jamais saisi ; une échéance ne reçoit jamais plus que son montant ; contraintes différées : un encaissement confirmé impute exactement son montant ;
  - numéro attribué par la base à la validation du reçu, compteur verrouillé ; premier numéro et préfixe figés au premier reçu, sauf par `app_admin` ;
  - versement de caution : mouvement `received` lié à son encaissement ; annulation : `received_cancelled` ;
  - synchronisation en lecture : direction, gestion et lecture reçoivent tout ; l'agent de terrain reçoit les loyers de ses unités, jamais une caution. Jamais un jeton, un compteur ni une clé de PDF dans un flux.
- **API et worker** : encaisser (idempotent), valider ou rapprocher (unitaire ou groupé, un refus n'arrête pas les autres), annuler par contre-écriture, PDF A6 et ticket par BullMQ (pdf-lib, QR code dessiné), URL signées, jetons de partage révocables, réglages des reçus, pages publiques `/public/receipts/verify/:token` et `/public/receipts/shared/:token`, interface `PaymentProvider` et prestataire `manual` (`docs/PAIEMENTS.md`).
- **Web** :
  - **Encaisser** en 3 gestes, hors ligne : locataire trouvé par nom, téléphone ou logement (ponctuation ignorée) ; montant pré-rempli avec le reste dû moins ce qui attend déjà validation ; moyen et référence ; « Valider 80 000 FCFA » ouvre le reçu. Côte à côte sur tablette en paysage et ordinateur ; nom puis Entrée sur ordinateur. Doublon Mobile Money signalé dès l'appareil.
  - **Reçu** : reçu provisoire calculé sur l'appareil (imputation prévisionnelle, mêmes mentions), QR code et lien partagé créés sur l'appareil ; partage natif, WhatsApp, copie du lien, impression (seul le reçu sort sur le papier), PDF A6 et ticket en ligne ; valider, annuler avec motif.
  - **Encaissements** (filtres, cartes sur téléphone, tableau sur tablette et ordinateur) et **À valider** (validation groupée).
  - **Pages publiques** `/r/<jeton>` (vérification : organisation, numéro, date, montant, statut) et `/recu/<jeton>` (reçu partagé, invitation à créer son compte), sans cache ni indexation.
  - **Réglages des reçus** dans « Organisation » (direction ; lecture pour la gestion).
  - **Fiche bail et assistant** : « Encaisser la caution » et « Encaisser un loyer » ouvrent l'écran d'encaissement ; à la validation du bail, l'assistant ouvre « Caution et avance ».
  - Table locale `receipt_drafts` (jamais envoyée telle quelle) : jetons et numéro provisoire joints à l'encaissement à l'envoi.

### Tests attendus par le prompt
- [x] **Accès croisé A/B** sur chaque table, en SQL (`payments-db.int.test.ts`), par l'API (`payments.int.test.ts`) et dans le flux du vrai PowerSync (`payments.spec.ts`) ; un jeton de vérification de A ne révèle rien de B.
- [x] **`UPDATE` du montant et `DELETE` refusés** sur `payments`, `payment_allocations`, `receipts`, même au propriétaire du schéma.
- [x] **Imputation** : exact, partiel, trop-perçu, plusieurs retards, plusieurs paiements pour une échéance ; test de propriété.
- [x] **Numérotation** : 1 000 reçus validés en parallèle par plusieurs connexions, dont des transactions annulées puis rejouées, sans trou ni doublon.
- [x] **Hors ligne rejoué deux fois** : un seul paiement, un seul reçu.
- [x] **Agent de terrain** : `to_validate`, ne confirme pas, le gestionnaire valide (API et Playwright).
- [x] **Annulation** : directeur seul, motif obligatoire, échéances ressoldées, reçu « ANNULÉ » (API et Playwright).
- [x] **Transition interdite refusée** (`to_reconcile` → `failed`).
- [x] **Moyen non accepté** : absent de l'écran, refusé par l'API.
- [x] **Caution en deux fois** : deux reçus, deux mouvements `received`, solde juste.
- [x] **Montant en lettres** sur 0, 1, 80 000, 1 250 000, 21 000 000.
- [x] **Point b** : même opérateur et même référence refusés en ligne et à la synchronisation ; deux appareils hors ligne : le second est rangé dans « Modifications non acceptées » (Playwright).
- [x] **Avance** : dette de bout en bout, due à la signature, en retard seulement au début du bail ; encaissée à la signature, jamais en retard.
- [x] **Playwright sur les trois appareils** (`encaissements.spec.ts`) : direction, gestion, agent de terrain et bailleur particulier ; réglages, encaissement, validation groupée, numéro, impression, QR code vers `/r` (en-têtes vérifiés), annulation, lien partagé, sans débordement horizontal.

### Critères d'acceptation
- [x] **3 gestes et moins de 20 secondes, hors ligne** : mesuré par Playwright sur téléphone (agent de terrain, réseau coupé), de la recherche au reçu affiché.
- [x] **Le QR code d'un reçu imprimé ouvre la page de vérification** : QR code décodé dans le PDF (API) et adresse suivie à l'écran (Playwright).
- [x] **`docs/PAIEMENTS.md`** décrit l'interface d'adaptateur et la machine d'états.
- [x] **Journal des lots mis à jour.**

### Écarts par rapport au prompt
- **Versement de caution reçu avant le lot 09** : la base n'exige pas qu'un nouveau mouvement `received` soit lié à un encaissement (la contrainte aurait réécrit les tests SQL du lot 08). L'API et la synchronisation le refusent (`DEPOSIT_RECEIPT_VIA_PAYMENT`).
- **Tableau de bord** de la direction, de la tournée et du bailleur : pas construit (l'entrée reste marquée pour un lot suivant).
- **Jeton absent sur un autre appareil** : le serveur ne garde que l'empreinte des jetons ; un reçu saisi sur un autre appareil s'affiche sans QR code, et « Nouveau lien » en crée un en ligne.
- **Dépendance `uqr`** ajoutée, validée par le porteur (point 12).

### Note pour le lot 10
- Une échéance qui a des encaissements à valider ou à rapprocher ne doit pas être relancée.

### Dette technique
- **PDF du reçu** : polices standard de pdf-lib (U+00A0 au lieu de U+202F, comme au lot 08 bis).
- **Logo** sur le PDF seulement ; le reçu affiché à l'écran n'a pas le logo.

### Questions ouvertes pour le porteur
Aucune.

### Corrections après le lot (demande du porteur, 17/11/2026)
Une pull request, avant le lot 10 :
1. **Caution** : la migration `0016_deposit_received_via_payment` ajoute un trigger à l'insertion qui refuse tout nouveau mouvement `received` sans `payment_id` (`DEPOSIT_RECEIPT_VIA_PAYMENT`), pour tous les rôles, propriétaire du schéma compris. Les mouvements du lot 08 sans encaissement restent. Testé sur la base de test (rôle de l'API et propriétaire du schéma) et sur une base du lot 09 migrée (`migration-0016.int.test.ts`). Les tests SQL du lot 08 versent désormais la caution par un encaissement ; un versement « d'avant 0016 » s'écrit en coupant le trigger le temps d'une insertion (`insertLegacyReceived`). Cela lève l'écart « versement de caution reçu avant le lot 09 » noté plus haut.
2. **Jetons d'un reçu saisi sur un autre appareil** : `POST /receipts/:id/tokens` (permission `payment.read`, en ligne) crée un nouveau jeton de vérification et un nouveau jeton de partage. Plusieurs jetons de vérification restent valables pour un même reçu, le jeton de partage reste révocable, chaque création est journalisée, et le serveur n'en garde que l'empreinte. Sur la fiche du reçu, « Créer le QR code et le lien » les garde sur l'appareil (table locale `receipt_drafts`). Après « Révoquer les liens », l'appareil oublie aussi son propre lien de partage. Testé par l'API (ancien QR toujours valable) et par Playwright. Cela lève l'écart « jeton absent sur un autre appareil ».
3. **« Plus tard »** sur l'écran « Caution et avance » ouvert après la validation d'un bail : retour à la fiche du bail. Le test `leases.spec.ts` n'ajoute plus de lien à la page.

## Lot 10 — Impayés, relances, dépenses et relevés propriétaires — 17/11/2026

Prompt : `prompts/lot-10-impayes-releves.md`. Règles et calculs : `docs/RELEVES.md`.

### Réponse du porteur au prompt
- **Commission de gestion** : calculée sur le loyer encaissé seul, hors charges.

### Réponses du porteur au plan
1. **Trop-perçu** : pas compté au moment du paiement ; section d'information « Trop-perçus détenus pour vos locataires ». Il entre dans le relevé quand il est imputé, partagé par la règle cumulative, et la commission s'applique alors.
2. **Charges** : dans le net, sans commission.
3. **Commission en taux** : tronquée vers zéro, par mois et par version de mandat.
4. **Commission fixe** : `fixed_per_month` au prorata (arrondi inférieur) le premier et le dernier mois, entière sinon ; `fixed_per_operation` = un bail validé dans le mois.
5. **Confirmation tardive** : sur le relevé suivant, avec une mention ; pas de rectificatif automatique.
6. **Net négatif** : reporté (« Solde du relevé précédent ») jusqu'à être couvert, testé sur 3 mois. **Quota Découverte** : 2 relevés émis par mois civil ; les rectificatifs ne comptent pas.
7. **Dépense réclamée au locataire** : option A — l'encaissement porte l'objet « dépense », imputation exacte, reçu « Remboursement de dépense » ; nouvelle migration et service public du module `payments`.
8. **Agent de terrain** : permission `reminder.record_visit` (visite et appel), sur les locataires de ses unités seulement.
9. **Données des locataires sur le relevé** (écran, PDF, page `/s`) : le nom seulement ; ni téléphone, ni pièce d'identité, ni autre donnée personnelle. Testé (aucun téléphone de locataire sur `/s`).

Quatre pull requests, chacune aussi envoyée sur `claude/lot10-sauvegarde` :
- étape 1, fonctions pures : part du loyer et des charges, relevé, commission, impayés, relances, tableau de bord (Phataf/ziga#43) ;
- étape 2, migrations 0017 et 0018, synchronisation en lecture, tests SQL (Phataf/ziga#44) ;
- étape 3, API, worker des relevés, encaissement d'une dépense, page publique de l'API, `docs/RELEVES.md` (Phataf/ziga#45) ;
- étape 4, écrans, page `/s/<jeton>`, Playwright et journal.

### Fait
- **Fonctions pures** (`packages/shared`) :
  - `statements.ts` : part du loyer et des charges d'une imputation par la règle cumulative entière (⌊P₁·c/d⌋ − ⌊P₀·c/d⌋), éléments datés par le paiement, l'imputation d'un crédit ou l'annulation, paires neutralisées, commission (taux, fixe mensuel au prorata, fixe par opération), dépenses du propriétaire, solde reporté, trop-perçus et cautions en information seulement (jamais dans le net), document du relevé (le même à l'écran, dans le PDF et sur `/s`), cadre du net (« Net à vous reverser », « Rien à reverser », « Solde en faveur de … » avec son explication, jamais un grand montant négatif), émission, quota, reversements, jetons ;
  - `expenses.ts` (six combinaisons de la règle 16), `collections.ts` (impayés groupés, tranches, suggestion J+5, J+15, J+30), `reminders.ts` (trois modèles, lien `wa.me`), `dashboard.ts`.
- **Base** : migration `0017_collections` (relances, réglages des relances, dépenses, relevés, éléments consommés, jetons des liens, reversements ; objet « dépense » des encaissements) et `0018_statement_organizations` ; organisation, RLS, clés composites, ajout seul ; synchronisation en lecture (l'agent de terrain ne reçoit que les relances des locataires de ses unités ; jamais un jeton ni la clé d'un PDF).
- **API et worker** : impayés, relances, modèles, dépenses, brouillon, émission avec empreinte, rectificatif, PDF par BullMQ, lien partagé et révocation, reversements et contre-écriture, page publique avec limite de débit ; tâche du 1er du mois (brouillons du mois écoulé). Relances et dépenses écrites depuis l'appareil (hors ligne).
- **Web** :
  - **Accueil** par profil et par appareil (`docs/UX.md` §4), lu sur l'appareil : loyers encaissés et attendus du mois, taux d'encaissement, impayés, échéances du jour, relevés à émettre (agence) ; téléphone : cartes et bouton Encaisser ; tablette : trois indicateurs et tableau ; ordinateur : quatre indicateurs, tableau et « plus anciens retards ». Agent de terrain : « Ma tournée » (retards et échéances du jour de ses unités).
  - **Impayés** : filtres (tranche, quartier, propriétaire, agent), cartes sur téléphone, tableau ailleurs ; Relancer, Encaisser, Appeler, Noter une visite. Sur ordinateur : sélection multiple et **relances en série** (un message par locataire, progression « 3 sur 5 », « Le message est-il parti ? » au retour, relance enregistrée sur l'appareil).
  - **Modèles de relance** et seuils dans « Organisation » (direction ; en ligne), sous l'interrupteur.
  - **Dépenses** : liste, saisie hors ligne avec les combinaisons en clair (« Avancée par nous pour le propriétaire : déduite de son relevé »…), annulation motivée par la direction en ligne.
  - **Relevés** : mois en pastilles (téléphone) ou en liste, propriétaires sous mandat et état du relevé ; « Préparer le relevé » ; fiche du relevé (document, émission, PDF, envoi par WhatsApp au propriétaire, copie et révocation des liens, rectificatif, reversements et leur annulation). La fiche lit l'API tant que l'appareil n'a pas reçu la dernière version.
  - **Page `/s/<jeton>`** : rendue par le serveur, sans JavaScript ; PDF par redirection vers une URL signée ; invitation à créer son compte. Navigation : Dépenses (agence et bailleur), Relevés propriétaires (agence), plus de marque « lot » sur l'accueil et les impayés.

### Tests attendus par le prompt
- [x] **Accès croisé A/B** sur `reminders`, `expenses`, `owner_statements`, `owner_payouts` (et les tables liées), en SQL (`collections-db.int.test.ts`), par l'API (`collections.int.test.ts`) et dans le flux du vrai PowerSync (`collections.spec.ts`) ; un jeton de A ne donne rien de B ; jeton révoqué ou expiré refusé.
- [x] **Totaux d'un relevé** : plusieurs unités, paiement partiel, paiement annulé dans le mois, dépenses supportées par le locataire ou l'organisation exclues, dépense avancée pour le propriétaire incluse une seule fois, commission en taux et fixe (`statements.test.ts`, `collections.int.test.ts`).
- [x] **Relevé émis non modifiable** (base et API) ; le rectificatif référence l'original.
- [x] **Quota Découverte** : 2 relevés émis par mois civil, rectificatif non compté.
- [x] **Lien WhatsApp encodé** (accents, montant formaté, retours à la ligne) : `reminders.test.ts` et Playwright (5 liens vérifiés, sans « + »).
- [x] **Interrupteur `collections.reminders_whatsapp_link` coupé** : API refusée (`collections.int.test.ts`), bouton et modèles absents (Playwright).
- [x] **Playwright sur les trois appareils** (`impayes-releves.spec.ts`) : accueil, impayés, relance, dépenses, relevés, modèles, sans débordement horizontal ; agent de terrain hors ligne ; dépense hors ligne puis annulée ; relevé préparé, émis, partagé, reversé ; profil lecture.

### Critères d'acceptation
- [x] **5 relances en moins de 2 minutes depuis l'accueil** : gestionnaire, ordinateur, de l'accueil à la cinquième relance enregistrée ; mesuré par Playwright (quelques secondes).
- [x] **Relevé ouvert depuis le lien WhatsApp, sans compte, en 3G, en moins de 3 secondes** : Playwright avec le profil 3G (1,6 Mbit/s, 300 ms de latence, cache vide) sur téléphone : 669 ms à la dernière mesure ; aucune requête de script.
- [x] **Totaux égaux aux reçus valides de la période** : test de rapprochement (`collections.int.test.ts`).
- [x] **Journal des lots mis à jour.**

### Écarts par rapport au prompt
- **Clé du PDF et jeton dans `owner_statements`** : la clé du PDF est dans la table mais jamais synchronisée ; les jetons sont dans `owner_statement_tokens` (empreinte seulement, plusieurs liens par relevé).
- **Justificatif d'une dépense** : la base le prévoit (ajouté une seule fois) et l'API l'accepte à la création (`documentId`) ; l'écran ne propose pas encore de le déposer. Levé au lot 10 bis, étape 0.
- **Indicateur « relevés à émettre »** : sur téléphone et ordinateur ; la tablette garde trois indicateurs (disposition du plan), le nombre reste visible dans « Relevés propriétaires ».

### Dette technique
- **Un paiement annulé avant d'entrer dans un relevé** peut déplacer 1 FCFA entre loyer et charges sur cette échéance (règle cumulative appliquée à la paire neutralisée) ; le total reste exact.
- **Page `/s`** : le serveur web lit l'API par `PUBLIC_API_URL` ; derrière un mandataire inverse devant l'API, la limite de débit verrait l'adresse du serveur web. À régler au déploiement (adresse interne de l'API et mandataire de confiance).
- **PDF du relevé** : polices standard de pdf-lib (U+00A0 au lieu de U+202F, signe moins remplacé par un trait d'union).

### Questions ouvertes pour le porteur
Aucune.

## Lot 10 bis — Sortie du locataire : préavis, états des lieux, décompte de caution, remise en état, transfert de gestion — terminé

Prompt : `prompts/lot-10bis-sortie-locataire.md`.

### Réponses du porteur aux questions ouvertes du prompt
1. **Détenteur de la caution** : l'organisation ou le propriétaire, selon le bail (déjà répondu au lot 08). Quand c'est le propriétaire, c'est lui qui restitue : la restitution est **enregistrée** (montant, date, moyen, référence, qui a restitué), jamais exécutée par la plateforme.
2. **Réparations à la charge du locataire** : liste par défaut, modifiable par chaque organisation, **à valider par le juriste** (le décret prévu à l'article 25 n'est pas disponible) :
   - clés et serrures perdues ou cassées ;
   - vitres cassées ;
   - robinetterie et joints ;
   - interrupteurs, prises et ampoules ;
   - débouchage des évacuations ;
   - peinture abîmée au-delà de l'usure normale ;
   - portes et placards dégradés.

### Points d'attention du porteur
- a. **Trop-perçu** (crédit du bail, lot 10) : c'est l'argent du locataire ; au départ, il s'ajoute au montant à restituer ou réduit le complément réclamé.
- b. **Dépense réclamée au locataire** encore impayée à la sortie : retenue possible sur la caution par une ligne qui pointe vers la dépense elle-même, jamais une copie (règle 16), avec son justificatif ; jamais comptée deux fois (relance et décompte).
- c. **Retenue** : uniquement vers une ligne d'état des lieux `tenant_damage`, avec montant et justificatif (règle 14), refusée aussi par la synchronisation.
- d. **Fin de bail** : à la date de sortie, état technique `to_refurbish` automatiquement ; l'unité ne redevient disponible que déclarée `ready` par le gestionnaire (D14) ; relevé du propriétaire juste pour le dernier mois.
- e. **Transfert de gestion** : rien n'est copié vers une autre organisation (règle 15).
- f. Une pull request par étape, suivie jusqu'au vert ; suite Playwright complète, puis `pnpm lint`, `pnpm typecheck` et `pnpm test` avant chaque envoi ; sauvegarde sur `claude/lot10bis-sauvegarde`.

### Étape 0 — justificatif d'une dépense (écart du lot 10 levé)
- **Écran des dépenses** : à la saisie ou après coup (« Ajouter le justificatif »), photos ou PDF réunis en un seul PDF sur l'appareil (même fonction que le scan d'un contrat, lot 08 bis), gardés dans une file de l'appareil (IndexedDB, `receipt-queue.svelte.ts`) et envoyés dès la connexion : fiche « Justificatif de dépense » rattachée au bien, à l'unité et au bail de la dépense, envoi direct au stockage, réception contrôlée (type, taille, empreinte), puis rattachement. Une dépense saisie hors ligne pas encore reçue par le serveur n'est pas un refus : le rattachement est retenté. « Voir le justificatif » (direction, gestion) ouvre une URL signée de 5 minutes, journalisée ; le profil lecture voit « Justificatif joint » sans pouvoir l'ouvrir (matrice D22) ; la file est vidée à la déconnexion.
- **API** : `POST /expenses/:id/document` (`expense.record`), une seule fois (`EXPENSE_DOCUMENT_ALREADY_SET`, la base le refuse aussi), rejoué sans effet, journalisé (`expense.attach_document`), refusé sur une dépense annulée. Le justificatif, à la saisie comme après coup, doit être un document `expense_receipt` reçu, du même bien et de la même organisation (`EXPENSE_DOCUMENT_INVALID`, `EXPENSE_DOCUMENT_NOT_ACTIVE`), lu par le service public du module documents.
- **Tests** : `collections.int.test.ts` (rattachement, rejeu, refus, base, consultation journalisée, accès croisé A/B) ; `impayes-releves.spec.ts` (photo prise hors ligne sur téléphone puis envoyée et consultée ; PDF ajouté après coup par la gestion sur les trois appareils ; profil lecture ; sans débordement horizontal).

### Réponses du porteur au plan (20/11/2026)
1. **Contradiction entre les points b et c** : nouveau mouvement `applied_to_debt` (« sommes dues et justifiées ») pour les loyers et charges impayés et les dépenses réclamées avec leur justificatif ; `retained` reste réservé aux réparations constatées à l'état des lieux (`tenant_damage`, montant, justificatif). Décision D32 ; règle 14 de `CLAUDE.md` mise à jour : `applied_to_debt` n'existe qu'au décompte de sortie, pointe vers les échéances ou la dépense visées, et n'est pas l'imputation sur loyer par accord (réservée aux mois d'avant le départ).
2. **Imputation de la caution** : encaissement interne de moyen « imputation sur caution » (`deposit_offset`), confirmé par le serveur, imputé exactement, avec un reçu numéroté. Ce n'est pas un moyen de paiement de l'organisation (D18) et il ne se choisit jamais à la main.
3. **Caution détenue par le propriétaire** : loyers couverts par la caution en information sur son relevé (« perçus directement par vous ») ; réparation avancée par l'organisation puis retenue par le propriétaire sur la caution qu'il détient : déduite de son relevé. Un test pour chaque cas.
4. **Dernier mois** au prorata selon le mode du bail, échéances suivantes abandonnées ; **départ anticipé** : loyer dû jusqu'à la fin du préavis (sauf préavis réduit), plus l'indemnité prévue au bail ; marqué « à confirmer par le juriste ». Question ajoutée au juriste : si le logement est reloué avant la fin du préavis, le loyer de l'ancien locataire reste-t-il dû ?
5. **Catalogue des éléments d'état des lieux et liste des réparations à la charge du locataire** : deux choses distinctes ; la liste guide le classement `tenant_damage`, chaque ligne reste le constat de l'agent.

### Étape 1 — fonctions pures (`packages/shared`)
- **`deposit-settlement.ts`** : décompte de sortie. Lignes `rent_by_agreement`, `repair`, `expense_claim`, `utility_bill`, `unpaid_rent`, chacune avec son refus nommé (`settlementLineBlocker`, le même pour l'API, la synchronisation et l'écran). Couverture dans l'ordre validé : mois imputés par accord, réparations, dépenses, loyers. Trop-perçu hors caution : il s'ajoute à la restitution ou réduit le complément (point a). Mouvements de clôture (`settlementMovements`) : `retained`, `applied_to_rent` (mois pas encore imputés), `applied_to_debt`, `refunded`, `additional_claimed`. Restitution de la partie non contestée sans attendre. Plan de l'accord du scénario B (ce qui restera pour les dégâts, part gardée). Délai et alerte de restitution. Statuts et transitions du décompte. Garantie des factures : son propre décompte, factures d'eau et d'électricité seulement.
- **`tenant-exit.ts`** : préavis (délais du bail, préavis réduit, indemnité de départ anticipé, congé du bailleur trop court refusé ; une demande n'est jamais un congé) ; dernières échéances (dernier mois au prorata par le même échéancier, suivantes abandonnées, surplus déjà payé rendu au crédit du bail) ; fin du bail à la date de sortie et état technique `to_refurbish` (D14) ; état des lieux (formules vagues refusées seules, constat obligatoire à la sortie, signatures, transitions, comparaison entrée et sortie) ; catalogue des éléments et liste des sept réparations à la charge du locataire (aide au constat, à valider par le juriste) ; réparations (facture exigée, accord pour le locataire, contre-visite) ; circuit d'accord ; transfert de gestion (fin du mandat ou de ses portées, baux de A terminés, détenteur de la caution nommé en texte, rien vers une autre organisation).
- **Modules existants** : `leases.ts` (`applied_to_debt`, compté comme une sortie) ; `payments.ts` (moyen interne `deposit_offset` : confirmé par le serveur, refusé par le schéma de saisie, absent des moyens proposés, `PAYMENT_METHOD_INTERNAL`) ; `receipts.ts` (« Imputation sur caution ») ; `statements.ts` (loyer imputé sur une caution détenue par le propriétaire en information ; réparation retenue par le propriétaire déduite, une fois, au mois de la retenue) ; `permissions.ts` (`lease.notice`, `inspection.read`, `inspection.create`, `inspection.sign`, `deposit.settle`, `agreement.decide`, `management.transfer`).
- **Tests** : `deposit-settlement.test.ts` (exemple du porteur : deux lignes justifiées et 85 000 FCFA restitués ; caution imputée sur les loyers puis dégâts ; réparation du locataire non vérifiée ; impayés supérieurs à la caution ; points a et b ; refus de la règle 14 ; imputation sans accord ou accord daté après ; propriété sur 2 000 décomptes : sorties égales à la caution reçue, jamais au-delà), `tenant-exit.test.ts`, et des ajouts à `statements.test.ts`, `payments.test.ts`, `leases.test.ts`, `permissions.test.ts`.
- **Écart** : `inspection.read` ajoutée aux six permissions du prompt (lecture des états des lieux par le profil lecture et l'agent de terrain).

### Réponse du porteur après l'étape 1 (20/11/2026)
- Étape 1 relue et validée. Le commit de l'étape 1 est arrivé sur main par un envoi direct, au moment de la fusion de l'étape 0, sans pull request propre ; chaque étape suivante a sa propre pull request.

### Étape 2 — migration 0019, synchronisation en lecture, tests SQL
- **Migration `0019_tenant_exit`** :
  - neuf tables, chacune avec organisation, RLS, clés composites et sans suppression : `lease_notices`, `inspections`, `inspection_items`, `inspection_catalog_entries`, `agreements`, `repairs`, `deposit_settlements`, `deposit_settlement_lines` (ajout seul, par révision du brouillon), `management_transfers` (ajout seul) ;
  - règles en dernier rempart : congé seulement sur un bail en vigueur, préavis seulement avec un congé enregistré (une demande n'en est pas un) ; « bon état » seul refusé (`inspection_description_vague`, mêmes mots que `VAGUE_WORDS`) ; constat obligatoire à la sortie ; état des lieux figé une fois signé des deux parties ; réparation seulement sur une ligne de sortie `tenant_damage`, facture exigée une fois faite, accord accepté pour le locataire ; accord décidé une fois, écrit, accepté avant les mois imputés ; décompte : transitions de `packages/shared`, totaux de `computeSettlement` (contrainte), lignes au brouillon seulement, clôture seulement quand la caution reçue est entièrement sortie et le complément écrit ; compte « en cours de décompte » puis soldé ;
  - caution (D32) : `applied_to_debt` (somme due vers l'échéance ou la dépense elle-même, avec son justificatif, payée par une imputation sur caution) ; retenue vers une ligne de sortie `tenant_damage` de ce bail avec devis ou facture ; imputation sur loyer vers un accord accepté avant le mois ; retenue, somme due et complément seulement au décompte ; restitution enregistrée (qui, moyen, référence) ; détenteur `third_party` (nouveau gestionnaire, nommé en texte, après un transfert ; seulement depuis l'organisation) ;
  - moyen interne `deposit_offset` : confirmé à la saisie, jamais pour une caution, toujours porté par un mouvement de caution du même montant (contrainte différée) ; provenance (`source`) recopiée sur les imputations et les reçus ;
  - dernière période ramenée une fois à la sortie, à la baisse (`exit_adjusted_at`) ; fin de bail : unité prête → « à remettre en état » par la base (sauf transfert de gestion) ; nature de la fin (`end_kind`) ;
  - portée de mandat terminée par un transfert (`ended_on`) : plus active, un nouveau mandat peut couvrir l'unité ;
  - documents : six types du lot (preuve du congé, photo et scan d'état des lieux, devis, accord écrit, issue d'une contestation), rattachés au bail et à l'état des lieux.
- **Synchronisation en lecture** (`infra/powersync/sync-config.yaml`, `sync-schema.ts`, `docs/SYNC.md`) : direction, gestion et lecture reçoivent tout ; l'agent de terrain reçoit les congés enregistrés de ses baux (sans indemnité ni preuve), les états des lieux de ses unités, leurs lignes, leurs photos et scans, jamais rien de la caution (ni compte, mouvement, décompte, ligne, accord, réparation, ni encaissement, imputation ou reçu d'une imputation sur caution) ; le catalogue descend chez tous les membres.
- **`packages/shared`** : types de documents du lot et leur matrice (état des lieux lisible par l'agent de terrain sur ses unités, docs/UX.md §10) ; `VAGUE_WORDS` exporté ; plan de transfert d'une seule unité d'un mandat posé sur le bien entier (sa portée seulement).
- **Tests** :
  - `exit-db.int.test.ts` : accès croisé A/B sur les neuf tables (lire, modifier, référencer) ; ajout seul (lignes, mouvements, transferts ; API et propriétaire du schéma, TRUNCATE compris) ; exemple du porteur jusqu'à la clôture ; refus de la règle 14 et de D32 ; imputation sur caution jamais seule ; états des lieux ; préavis, fin de bail et remise en état ; dernière période ; transfert de gestion sans aucune ligne chez une autre organisation ;
  - `migration-0019.int.test.ts` : base du lot 10 remplie (bail, échéance, loyer, reçu, caution reçue, dépense, relance, relevé émis), migrée, intacte, puis sortie complète jusqu'au décompte clos ; migrations rejouées ;
  - `sync.int.test.ts`, `sync-streams.int.test.ts` (nouvelles tables publiées ; schéma local identique à celui de PowerSync ; agent de terrain) ;
  - `exit-sync.spec.ts` (Playwright, vrai PowerSync) : la direction et la lecture reçoivent tout, l'agent de terrain ni caution ni décompte, une autre organisation rien.
- **Écarts** :
  - deux tests du lot 07 adaptés à la matrice : l'agent de terrain reçoit désormais les photos et scans des états des lieux de ses unités (et rien d'autre) ;
  - `pg` (8.23.1, déjà dans la pile, même version que l'API) en dépendance de développement de `apps/web`, pour écrire en SQL les lignes de la sortie dans le test du flux, les routes n'arrivant qu'à l'étape 3 ;
  - schéma Drizzle : colonnes ajoutées aux tables existantes ; les neuf nouvelles tables y entrent à l'étape 3, avec l'API.


### Étape 3 — API, synchronisation en écriture, tâche du jour, `docs/SORTIE.md`
- **API** (module `leases`, `exit.controller.ts`, `exit.service.ts`) : congé ; vue de la sortie (`GET /leases/:id/exit` : l'agent de terrain n'y voit que les congés sans indemnité ni preuve et les états des lieux de ses unités) ; états des lieux, lignes, signature (case cochée par chaque partie ou scan), contestation et issue ; réparations (facture exigée, dépense créée par le module `collections`, contre-visite) ; accords et décision ; décompte (préparation et révisions du brouillon, proposition, acceptation, contestation, restitution de la part non contestée, clôture) ; transfert de gestion. Migration `0020_exit_api` : auteur de la saisie de la case cochée par le locataire, niveau d'alerte de restitution, organisations dues pour la tâche du jour (baux à sortir, décomptes ouverts). Schéma Drizzle des neuf tables. Codes des refus de la base traduits en refus nommés (`common/db-errors.ts`).
- **Modules sans cycle** : `ExitHooks` (global, comme `RentDueEvents`) ; `payments` y inscrit l'imputation sur caution (`recordDepositOffset` : encaissement interne confirmé, imputé exactement, reçu numéroté par le même chemin que la validation ; idempotent par ligne), le retour d'un surplus au crédit, le crédit et les encaissements en attente ; `collections` y inscrit la dépense d'une réparation et les dépenses réclamées au locataire. Le relevé (`statements.service.ts`) lit par le service de la sortie le détenteur d'une imputation sur caution et les retenues du propriétaire.
- **Synchronisation en écriture** (`exit.sync.ts`) : `inspections` (création, cases cochées avec l'heure de l'appareil), `inspection_items` (création, modification, suppression au brouillon), `deposit_settlement_lines` (proposition d'une ligne, montant du serveur). Refus nommés dans « Modifications non acceptées » ; libellés des tables et colonnes dans `fr.ts`.
- **Tâche du jour** (`leases-daily.ts`) : fin des baux à la date de sortie (dernier mois au prorata selon le mode du bail, échéances suivantes abandonnées, surplus au crédit, unité à remettre en état), puis alerte de restitution (7 jours avant, puis dépassé ; une fois par niveau). Rejouée le même jour : rien ne change.
- **`docs/SORTIE.md`** : référence de la sortie (préavis, tâche du jour, états des lieux, réparations et accords, décompte, imputation sur caution, caution du propriétaire, transfert, synchronisation, permissions, tests).
- **Tests** : `exit.int.test.ts` (API, `POST /sync/upload`, worker) :
  1. synchronisation : retenue sans ligne `tenant_damage`, sans montant, sans justificatif, imputation sur loyer avec un accord seulement proposé ou absent, refusées avec leur code ; ligne justifiée acceptée au montant du serveur ; agent de terrain refusé sur le décompte ; formule vague refusée ;
  2. tâche du jour par la file BullMQ : bail terminé, dernière période arrêtée à la date de sortie, suivantes abandonnées, unité `to_refurbish` ; rejouée, échéances identiques ; alerte « bientôt » puis « dépassé », une fois chacune ;
  3. imputation sur caution confirmée, du montant exact, avec un reçu numéroté ; `POST /payments` avec `deposit_offset` refusé ;
  4. caution du propriétaire : « Restituée par le propriétaire » avec la référence ; relevé du mois généré : loyer couvert en information (perçu directement), réparation avancée par l'organisation déduite (`retenue par vous sur la caution`) ;
  5. cases cochées : « Case cochée par … le … à … sur l'appareil de … », jamais « électronique » ;
  6. contestation : 70 000 restitués sans attendre, 70 001 refusés, clôture exigeant l'issue et son document ;
  7. transfert : mandat, bail et caution traités chez A ; aucune ligne de plus chez B (douze tables comptées, journal compris) ;
  8. accès croisé : B refusé (404 ou 409) sur les dix-huit routes, et par l'appareil en se disant de A ou de B ; agent de terrain non affecté.
- **Points d'inscription `ExitHooks`** (vérification du porteur) : remplis par `payments` et `collections` dans l'API (`AppModule`) et dans le worker (`WorkerModule`, qui charge ces modules par `PaymentsWorkerModule` et `StatementsWorkerModule`). Un point vide n'est plus jamais ignoré : la tâche du jour exige `ExitHooks` (le paramètre facultatif et le `&& hooks` qui sautait en silence le retour au crédit sont retirés) ; un processus dont un point est vide refuse de démarrer (`onApplicationBootstrap`) ; une lecture d'un point vide lève `EXIT_HOOKS_NOT_REGISTERED` ; une seconde inscription est refusée. `exit-worker.int.test.ts` démarre le worker seul (l'API arrêtée) : points remplis ; points vides, démarrage refusé et fin de bail annulée sans aucune écriture ; fin de bail avec dernières échéances, retour au crédit de l'échéance payée d'avance (ligne inverse et crédit sur le même encaissement, journalisés par la tâche), bail terminé, unité à remettre en état, rien de perdu (payé = échéances gardées + crédit), rejouée sans effet. `exit.int.test.ts` vérifie aussi les deux processus côte à côte.
- **Dette technique** :
  - le trop-perçu restitué au départ (`refund_from_credit`) n'est écrit que sur le décompte, pas dans le registre des encaissements : à reprendre avec les reversements (lot 10) si le porteur veut le voir sur le relevé ;
  - le retour d'un surplus au crédit écrit une ligne inverse sur l'échéance : le relevé la lit comme une contre-écriture (ligne négative le mois de la sortie, compensée par le crédit) ; **corrigé à l'étape 4** : cette ligne faisait échouer la préparation du relevé (`splitDueLedger` refusait un cumul payé au-delà du montant ramené au prorata) ; le cumul est maintenant plafonné en cours de rejeu (charges plafonnées, le surplus rendu sort du loyer, net exact) et le registre reste refusé s'il finit au-delà de l'échéance (`statements.test.ts`, `exit.int.test.ts`) ;
  - l'indemnité de départ anticipé est calculée et enregistrée sur le congé, jamais facturée : en attente de la réponse du juriste.

### Réponse du porteur après l'étape 3 (21/11/2026)
- Étape 3 validée (correction d'`ExitHooks` et reconduction rétablie). Étape 4 : les écrans du prompt, Playwright et le journal ; points d'attention : état des lieux hors ligne de l'agent de terrain (4 pièces avec photos en moins de 15 minutes, « bon état » seul refusé) ; cases cochées affichées « Case cochée par … le … sur l'appareil de … » ; décompte avec justificatif ou manque par ligne, retenue non justifiée impossible à l'écran, tableau et panneau des justificatifs sur ordinateur, exemple du porteur (deux lignes, 85 000 FCFA) ; imputation sur loyer avec ce qui restera pour les dégâts et une part gardée ; unités à remettre en état jamais disponibles avant d'être déclarées prêtes ; Playwright sur les trois appareils (sortie complète et cas contesté).

### Étape 4 — écrans, Playwright
- **Écrans** (`docs/SORTIE.md` §9) : bouton « Préavis » de la fiche bail (formulaire du congé partagé, `NoticeForm.svelte`) ; « Préavis et sorties » (`/app/sorties`, dans la navigation de la direction, de la gestion, du profil lecture, du bailleur et de l'agent de terrain) avec la liste des unités à remettre en état ; une sortie (`/app/sorties/[id]`) ; état des lieux guidé pièce par pièce, hors ligne (`/etat-des-lieux/[inspectionId]`) ; comparaison entrée et sortie ; décompte, accords, contestation et restitution (`/decompte`) ; assistant de transfert de gestion (`/app/transferts/[mandateId]`, depuis la fiche propriétaire). Lectures locales (`LOCAL_QUERIES`), écritures locales de l'état des lieux (`writes.ts`) qui n'envoient que les colonnes que le serveur accepte, actions en ligne pour le reste ; textes dans `fr.ts` ; règles de `packages/shared` (rien dans les composants) ; vues pures testées (`lib/exit/views.test.ts`).
- **État des lieux hors ligne** : un élément ne s'écrit sur l'appareil que complet (texte précis, constat à la sortie), pour ne jamais partir vers un refus ; les photos passent par une file de l'appareil (`lib/exit/photo-queue.svelte.ts`, comme les justificatifs de dépense), vidée à la déconnexion ; le scan signé suit la même file puis signe l'état des lieux.
- **Écarts de l'étape 3 comblés** (nécessaires au point 1) :
  - l'agent de terrain n'avait aucun moyen de déposer une photo (pas de `document.upload`, et `POST /documents` ne rattache pas à un état des lieux) : routes `POST /inspections/:id/documents`, `…/:documentId/upload-url` et `…/uploaded` (`inspection.create`, agent sur ses unités), le module documents gardant la fiche, l'envoi signé et le contrôle du fichier (`createForInspection`) ; testées (`exit.int.test.ts` : agent sur ses unités, jamais la route générale, jamais B, jamais un autre état des lieux, désaffecté refusé, scan qui signe) ;
  - hors ligne, cases cochées et photos repartent ensemble au retour du réseau : une photo dont l'heure de prise de vue précède la dernière case cochée est reçue après la signature (30 jours, même tolérance que l'heure d'une case cochée) ; prise après, refusée (`INSPECTION_LOCKED`) ; testé ;
  - synchronisation en lecture : `tenant_signed_recorded_by` (qui a saisi la case du locataire, pour le libellé) et `refund_alert` (alerte de restitution) ajoutées aux flux, au schéma local et à `docs/SYNC.md`.
- **Tâche du jour dans Playwright** : `apps/api/scripts/e2e-leases-daily.mjs` lance la vraie tâche dans le worker des tests (base Redis n° 2) ; aucune dépendance ajoutée au web.
- **Tests** : `e2e/sortie.spec.ts` (voir les critères ci-dessous) ; `profiles.test.ts` (entrée « Préavis et sorties ») ; `exit.int.test.ts` (photos et scan).
- **`e2e/sortie.spec.ts`** (vraie API, vrai PowerSync, vrai worker) :
  - sortie complète sur téléphone, tablette et ordinateur, par la gestion : « Préavis » depuis la fiche bail (délai de 3 mois affiché) ; état des lieux pièce par pièce (« Bon état » refusé et non enregistré) ; cases cochées, « Case cochée par … le … sur l'appareil de … », jamais « électronique » ; figé à la synchronisation ; tâche du jour à la date de sortie (bail terminé, mois de la sortie au prorata) ; décompte : retenue impossible tant que montant et devis manquent (bouton désactivé, message), deux réparations justifiées, **85 000 FCFA restitués** ; sur ordinateur, tableau et panneau des justificatifs, ailleurs des cartes ; proposition, acceptation, restitution (Mobile Money, référence), quatre mouvements ; unité « à remettre en état », « Pas disponible », déclarée prête, puis prête côté serveur ; sans débordement horizontal ;
  - décompte contesté (ordinateur) : part non contestée de 70 000 FCFA, 70 001 refusés par le serveur, 70 000 restitués sans attendre, clôture avec l'issue (accord amiable) et son document ;
  - imputation sur loyer (téléphone) : « il restera … pour couvrir d'éventuels dégâts », 40 000 FCFA gardés, accord proposé ;
  - agent de terrain, téléphone, hors ligne : 4 pièces (32 éléments) avec une photo par pièce et les deux cases cochées, en moins de 15 minutes (mesuré) ; au retour du réseau, état des lieux signé des deux parties avec ses 32 lignes et 4 photos reçues ; jamais le décompte.

### Critères d'acceptation
- [x] Un gestionnaire (ici l'agent de terrain, le profil le plus restreint) réalise sur téléphone un état des lieux de sortie de 4 pièces avec photos, hors ligne, en moins de 15 minutes (`sortie.spec.ts`, durée mesurée).
- [x] L'exemple du porteur produit un décompte de deux lignes justifiées et une restitution de 85 000 FCFA (fonction pure, base, API et écrans sur les trois appareils).
- [x] Une unité ne réapparaît jamais comme disponible tant que le gestionnaire ne l'a pas déclarée prête (base, tâche du jour, liste « À remettre en état », `sortie.spec.ts`).
- [x] Journal des lots mis à jour, avec les réponses du porteur aux questions ouvertes.

### Corrections du porteur avant la pull request de l'étape 4 (22/11/2026)
1. **Le décompte ne dépend jamais de la tâche du jour** (défaut réel) : un décompte préparé le jour de la sortie, avant la tâche de nuit, comptait les échéances postérieures comme impayées. La fin de bail est extraite de la tâche du jour (`endLeaseAtExit`, `exitDuesPlan` dans `leases-daily.ts`) : la préparation du décompte termine le bail si la date de sortie est atteinte (même fonction, idempotente, journalisée une fois) ; avant la date de sortie, elle compte les dernières échéances comme elles seront écrites, sans rien écrire. Tests : `exit.int.test.ts` (jour de la sortie sans la tâche : bail terminé par la préparation, suivantes abandonnées, mois au prorata, surplus au crédit, restitution juste, tâche rejouée sans effet ; avant la sortie : rien d'écrit, aucun mois suivant impayé), `sortie.spec.ts` (tablette : décompte préparé le jour de la sortie, sans lancer la tâche, aucun « Loyer et charges impayés », 85 000 FCFA plus le surplus du mois de la sortie).
2. **Photos reçues après la signature** : délai de 30 jours gardé ; chaque photo garde sa date de prise (appareil, `taken_at`) et de réception (serveur, `created_at`) ; marquée (`received_after_signature`, figée par trigger, migration `0021_inspection_photos_report`), journalisée (`inspection.photo_after_signature`), affichée « Photo reçue après la signature, le … » à l'écran et dans le PDF. Le PDF de l'état des lieux n'existait pas : sur réponse du porteur, il est créé à cette étape (worker, file `inspections`, pdf-lib ; à la signature et à chaque photo tardive ; document `inspection_report`, nouvelle version à chaque génération, jamais écrasée). Tests : `inspection-report-pdf.test.ts` (texte du PDF, mention, cases cochées), `exit.int.test.ts` (dates en base, mention, journal, colonnes figées, PDF en deux versions avec la mention), `sortie.spec.ts` (téléphone : mention à l'écran, PDF en version 2).

### Écarts hors de l'étape (courses relevées par la suite Playwright complète)
- Dépenses (étape 0 de ce lot) : le formulaire ouvert avant l'arrivée des biens de la base locale gardait un bien vide, et la dépense était refusée sur l'appareil ; le premier bien est maintenant choisi dès qu'il arrive.
- Assistant de bail (lot 08) : le détenteur de la caution proposé était fixé une seule fois à l'entrée de l'étape 3, avant parfois la lecture du mandat ; il suit maintenant la proposition tant que la personne n'a pas choisi et qu'aucune caution n'est enregistrée.

### Dette technique et questions ouvertes (étape 4)
- Le catalogue de l'organisation (`inspection_catalog_entries`) n'a pas encore d'écran d'édition : l'état des lieux propose les pièces et éléments par défaut de `packages/shared` (hors périmètre du prompt de l'étape).
- La part non contestée affichée est la restitution proposée moins ce qui a déjà été restitué ; la plateforme n'arbitre pas le montant contesté.
- Une photo arrivée après la signature n'est acceptée que si elle a été prise avant la dernière case cochée (heure de l'appareil, même confiance que l'heure d'une case cochée) ; jamais après un scan signé.

## Lot 10 ter — Espaces propriétaire et locataire avec compte, regroupant toutes les organisations — terminé

Prompt : `prompts/lot-10ter-espaces-personnels.md`.

### Réponses du porteur aux questions ouvertes du prompt (22/11/2026)
1. **Prestataire SMS** : pas encore choisi. L'implémentation `console` reste derrière `SmsSender` ; le choix se fera au lot 13.
2. **Formalités de la loi sur les données personnelles** : à traiter avec le juriste avant la mise en production (lot 13) ; elles ne bloquent pas ce lot.

### Points d'attention du porteur
- a. Aucune requête ne lit deux organisations à la fois : le test d'isolement le prouve, y compris avec le rôle `app_api` en SQL, et il tourne en CI.
- b. Numéro de la fiche différent de celui du compte : liaison refusée. Si un locataire a changé de numéro, l'organisation corrige d'abord sa fiche (modification auditée), puis la liaison se fait.
- c. Le propriétaire ne voit jamais le téléphone ni la pièce d'identité d'un locataire, ni dans l'espace, ni dans un document téléchargé.
- d. Révocation : les données disparaissent de l'espace immédiatement, y compris du cache court du module `portals`.
- e. Une pull request par étape, de la branche de travail vers main, suivie jusqu'au vert ; suite Playwright complète, puis `pnpm lint`, `pnpm typecheck` et `pnpm test` avant chaque envoi ; sauvegarde sur `claude/lot10ter-sauvegarde` ; rien sur main.

### Précision du porteur sur le point c (22/11/2026)
- Conflit entre le point c et D22 : **D22 l'emporte**. Le propriétaire est partie au bail (bailleur, représenté par l'organisation) : il a accès au contrat signé et à ses avenants, qui contiennent l'identité complète du locataire (téléphone, pièce d'identité), comme le prévoit la matrice (`docs/UX.md` §10).
- Le point c s'applique à tout le reste : écrans de l'espace propriétaire, relevés, reçus, décomptes, et tout autre document ou export : jamais le téléphone ni la pièce d'identité du locataire.
- Tests des deux côtés : le contrat signé (et ses avenants) est accessible au propriétaire lié ; aucun autre écran ni document de son espace ne contient le téléphone ou la pièce du locataire.

### Étape 0
- Titre du lot 10 bis : « (étape 4 en relecture) » retiré, le lot est terminé (validé par le porteur le 22/11/2026).

### Plan validé et réponses du porteur (22/11/2026)
1. **Demande par la personne** : seulement auprès d'une **agence vérifiée** (noms seulement), jamais d'un bailleur particulier, qui invite. Même réponse que la fiche existe ou non. Limite par compte et par numéro. Testé.
2. **Bailleur particulier** : sa propre fiche propriétaire se lie automatiquement à son compte seulement si le numéro vérifié du compte est celui de la fiche ; journalisé.
3. **Changement de numéro** (fiche ou compte) : révocation automatique avec son motif journalisé, puis nouvelle liaison.
4. **Signalements** : table `maintenance_requests` (glossaire « Signalement »), périmètre minimal (reçu, planifié, fait).
5. **Nom du locataire** : visible du propriétaire ; jamais son téléphone ni sa pièce d'identité, sauf le contrat signé et ses avenants (D22).
- `my_person_links()` : `search_path` fixé, `EXECUTE` réservé à `app_api`, testé.

### Étape 1 : base, règles pures, test d'isolement (partie SQL)
- **Test d'isolement écrit avant le code** (`apps/api/test/portals-isolation.int.test.ts`, monde commun dans `test/portals.ts`) : commit rouge (la table n'existait pas), puis vert avec la migration. Avec `app_api` dans le contexte de A : aucune ligne de B dans les fiches, baux, encaissements, reçus, documents, biens, unités et liens ; un lien vers une fiche de B refusé (clé composite) ; sans organisation, aucun lien lisible ; `my_person_links()` ne renvoie que les identifiants des liens actifs de la personne connectée ; `person_links` jamais publiée ni lisible par `app_sync` ; une ligne d'audit `portal` d'une organisation jamais lisible ailleurs. La partie API (espaces, 404 d'un membre de A sur les données de B, une organisation par requête, audit par organisation, révocation et cache) entre de la même façon, rouge puis verte, à l'étape 2.
- **Migration 0022** (`0022_person_links_portals.sql`) :
  - `person_links` : RLS forcée, clés composites vers `owners` et `tenants`, un lien non révoqué au plus par fiche, jamais de `DELETE` ; déclencheur : naissance « demandé » (sauf propre fiche du bailleur), transitions, champs figés, numéro du lien égal à celui de la fiche et du compte (à la demande et à l'activation), acceptation et révocation par la direction ou la gestion, la personne ne révoque que ses liens, demande seulement auprès d'une agence vérifiée (réponse 1), propre fiche du bailleur par son directeur (réponse 2).
  - `my_person_links()` : `SECURITY DEFINER`, `search_path = pg_catalog, public`, `EXECUTE` à `app_api` seul ; identifiants seulement.
  - Réponse 3 : changement du numéro d'une fiche (déclencheur sur `owners` et `tenants`) ou d'un compte (`users`, organisation par organisation, chacune dans son contexte, contexte d'origine rétabli) : liens révoqués par la base (`revoked_by_party = system`), motif écrit, une ligne d'audit `person_link.revoke` dans chaque organisation. Les fonctions internes ne sont appelables par aucun rôle de l'application.
  - `maintenance_requests` : RLS, clé composite vers le bail, né « reçu » pendant un bail en vigueur ou en préavis, reçu → planifié → fait, texte figé, traité par la direction ou la gestion, jamais supprimé ; publié vers PowerSync, les flux ne sélectionnent jamais `reported_by` (agent de terrain : ses baux).
  - `otp_codes` : motif `link_record`, lié à la personne et à son lien ; `audit_log` : origine `portal`.
- **Règles pures** (`packages/shared/src/person-links.ts`) : transitions, numéro de la fiche et du compte, activation, agence vérifiée, propre fiche du bailleur, limites des demandes, empreinte des liens actifs (clé du cache), ce que le propriétaire voit d'un locataire, signalements, schémas des routes de l'étape 2. Permissions `person_link.manage`, `maintenance_request.manage` (direction, gestion) et `maintenance_request.read` (tous).
- **Architecture** : schéma `person-links.ts` réservé au module `organizations` (ESLint et `architecture.test.ts`) ; `my_person_links()` appelée par le seul module `portals` ; `maintenance_requests` dans le schéma du module `leases`.
- **Tests** : `portals-db.int.test.ts` (accès croisé sur les deux tables, règles ci-dessus, révocation à un changement de numéro de fiche et de compte avec l'audit de chaque organisation), `migration-0022.int.test.ts` (sur une base du lot 10 bis remplie), `sync-streams.int.test.ts`, `person-links.test.ts`, `permissions.test.ts`.
- **Écarts** : aucun. Les colonnes `owners.user_id` et `tenants.user_id` restent vides (`person_links` est la seule source).

### Étape 2a : API de la liaison
- **Découpage** : l'étape 2 du plan est livrée en deux pull requests, pour rester relisible : 2a (liaison, ici) puis 2b (module `portals` et partie API du test d'isolement, rouge puis verte).
- **Migration 0023** (`0023_person_link_invitations.sql`) : une invitation peut viser une personne qui n'a pas encore de compte (chemin a du diagramme validé ; la 0022 exigeait la personne dès la création, c'était un écart). Le lien naît sans personne, avec l'empreinte SHA-256 de son jeton `<organisation>.<secret>` (comme les invitations des membres : aucune recherche hors organisation) et 7 jours de validité ; la personne le réclame une fois, avec son compte au numéro de la fiche (vérifié par la base). `my_person_link_overview()` (liens demandés et actifs de la personne connectée, nom de l'organisation) et `link_request_organizations()` (agences vérifiées, noms seulement) : `SECURITY DEFINER`, `search_path` fixé, `EXECUTE` à `app_api` seul.
- **Routes** (module `organizations`, `person-links.controller.ts`) :
  - organisation (`@OrganizationScoped`, `@Can('person_link.manage')`, interrupteur de l'espace) : `GET /person-links?recordType&recordId`, `POST /person-links` (invitation ; lien à envoyer par WhatsApp, ou SMS par le serveur), `POST /person-links/:id/accept`, `POST /person-links/:id/revoke` ;
  - invitation : `GET /person-link-invitations/:token` (public, débit limité, numéro masqué), `POST /person-link-invitations/:token/claim` (au numéro de la fiche seulement, sinon `LINK_PHONE_MISMATCH`) ;
  - personne : `GET /me/person-links` (la propre fiche du bailleur se lie d'abord, réponse 2), `GET /me/person-links/organizations`, `POST /me/person-links/requests` (même réponse que la fiche existe ou non ; 5 demandes par compte et 5 par numéro sur 24 heures), `POST /me/person-links/:id/code`, `/verify`, `/revoke`.
- **Fiches** : le module `organizations` ne lit pas les tables des fiches ; `owners` et `leases` inscrivent leurs fonctions de lecture dans `PersonLinkRecords` (même modèle que les crochets de création). Codes SMS par `AuthService.sendLinkCode` et `consumeLinkCode` (module `identity`, motif `link_record`, lié à la personne et au lien).
- **Journal** : `person_link.invite`, `claim`, `verify`, `request`, `accept`, `revoke`, `auto_link` ; origine `portal` pour les actions de la personne ; ni le jeton ni le numéro en entier.
- **Tests** : `person-links.int.test.ts` (14 tests : permissions, fiche sans numéro, fiche déjà liée, SMS, aperçu, numéro différent refusé, code faux puis expiré refusés, invitation expirée, agences proposées, même réponse, lien non accepté sans effet puis accepté, limites, révocations, accès croisé, propre fiche du bailleur, interrupteur coupé).

### Correctif après l'étape 2a : une invitation expirée ne bloque plus la fiche (22/11/2026)
- **Défaut (relevé par le porteur)** : une invitation de l'organisation jamais réclamée restait « demandée » après son expiration ; l'index « un lien non révoqué par fiche » la comptait comme liaison en cours. Réinviter échouait (`PERSON_LINK_EXISTS`), la demande de la personne ne partait pas (pas de code), la liaison automatique du bailleur s'arrêtait.
- **Correction** : juste avant chacune de ces trois écritures, dans la même transaction, le serveur révoque les invitations expirées et jamais réclamées de la fiche : motif « Invitation expirée », une ligne d'audit `person_link.revoke` dans l'organisation (cause `invitation_expired`). Une invitation déjà réclamée (sa personne posée), même expirée, reste en l'état : elle appartient à cette personne, qui peut demander un nouveau code.
- **Auteur de la révocation** : `revoked_by_party = system`, sans personne (`revoked_by` vide), et un acteur `system` au journal. Cette valeur existe déjà depuis la migration 0022 (révocation à un changement de numéro), avec la contrainte « système = sans personne » : aucune nouvelle migration. Ce n'est ni l'organisation (aucun membre n'a agi) ni la personne (elle n'a jamais réclamé l'invitation).
- **Fiches en double au même numéro** (doublon d'import, demande de la personne) : la fiche retenue est la plus récemment modifiée, puis le plus grand identifiant (ordre déterministe) ; les autres sont nommées au journal de la demande (`otherRecordsWithSamePhone`), pour que l'agence corrige le doublon. Un signal à l'écran est à prévoir à l'étape 3.
- **Pour l'étape 3** : le jeton n'est rendu qu'à la création de l'invitation. L'écran de la fiche proposera « Renvoyer l'invitation » : révocation de l'ancienne puis nouvelle invitation, en une seule action.
- **Tests** (écrits d'abord, rouges) : réinviter après expiration, demande de la personne après expiration (le code part), liaison automatique du bailleur après expiration, invitation réclamée laissée intacte, doublon de fiches.

### Étape 2b-1 : module `portals` (cœur, patrimoine, historique du locataire)
- **Découpage** : l'étape 2b est livrée en deux pull requests. 2b-1 (ici) : le cœur du module et la partie API du test d'isolement, écrite avant le code (commit rouge 6ac0b72). 2b-2 : revenus, relevés, reversements et documents du propriétaire (dont le contrat signé et ses avenants, D22), contrats, caution et décompte du locataire, demandes transmises à l'organisation (signalement, demande de préavis, observation sur un décompte).
- **Lecture** : `my_person_links()` (la seule requête hors organisation), puis chaque organisation dans sa propre transaction (`withOrganization`), avec une ligne `portal.read` (origine `portal`, la personne en acteur et en sujet) avant la lecture de la fiche liée, par les services publics : `PropertiesService.partyOwnerAssets` et `partyUnitLabels`, `LeasesService.partyCurrentLeases` et `partyTenantLeases`, `PaymentsService.partyReceipts` et `partyReceiptPdfUrl`, `OrganizationsService.partyOrganization`. Organisation suspendue : lisible.
- **Routes** : `GET /me/portal` (espaces ouverts), `GET /me/portal/owner/assets` (biens groupés par gestionnaire : agence ou gestion directe ; disponibilité, loyer, bail en cours avec le nom et la civilité du locataire seulement, caution convenue et détenteur), `GET /me/portal/tenant/history` (chronologie unique : baux, échéances émises, cautions, reçus, chaque élément avec son organisation ; curseur), `POST /me/portal/tenant/receipts/:organizationId/:receiptId/pdf` (URL signée de 5 minutes, journalisée `receipt.download` dans l'organisation, origine `portal`).
- **Interrupteurs** : l'espace pour la personne (403 `FEATURE_DISABLED`), puis pour chaque organisation lue (une organisation qui l'a coupé n'est pas lue).
- **Cache** (30 s, Redis) : clé = personne, route et empreinte des liens actifs ; une révocation change l'empreinte (jamais l'ancienne réponse), et les clés de la personne sont effacées dès qu'un de ses liens change (`PersonLinksService.onLinkChanged`). Choix : une réponse servie par le cache a été lue et journalisée moins de 30 secondes plus tôt ; elle n'écrit pas de nouvelle ligne `portal.read`. À trancher par le porteur s'il veut une ligne à chaque appel.
- **Test d'isolement** (`portals-api.int.test.ts`, 10 tests) : chaque requête de la base est relevée pendant une lecture d'espace (client pg, organisation de sa transaction, lignes rendues) : une seule organisation par requête, lignes de cette organisation seulement, la seule requête hors organisation est `my_person_links()`. P voit A, B et L avec leur gestionnaire, rien d'un autre propriétaire, jamais le téléphone, la date de naissance ni la pièce de T ; T voit ses deux baux et ses reçus, télécharge le reçu de son ancienne agence ; un membre de A reçoit 404 sur T chez B ; une ligne d'audit par organisation lue ; révocation aussitôt visible, cache compris ; lien non accepté sans effet ; organisation suspendue lisible ; interrupteur coupé.

### Étape 2b-2 : espace du propriétaire (revenus, relevés, reversements, documents)
- **Découpage** : la suite de l'étape 2b est elle-même en deux pull requests : 2b-2 (ici, le propriétaire) puis 2b-3 (le locataire : contrats, caution et décompte, demandes transmises à l'organisation).
- **Réponses du porteur (22/11/2026)** :
  - **Rendement simple par bien** = net ÷ encaissé, sur les 12 derniers mois, en pour cent (le registre ne connaît ni le prix ni la valeur d'un bien).
  - **Scans visibles du propriétaire** (preuve du congé, accord, issue d'une contestation, scan d'état des lieux) : la matrice reste telle quelle (D22). L'organisation sera avertie au dépôt d'un scan visible du propriétaire (règle pure `partiesWhoSee` dans `packages/shared/documents.ts`, écran à l'étape 3). Le test du point c porte sur les réponses et les documents produits par la plateforme.
- **Choix de calcul à valider** : un relevé calcule la commission par mandat, pas par unité ; pour le net par bien, elle est répartie au prorata de l'encaissé de chaque bien, en francs entiers (le dernier bien reçoit le reste) ; une dépense rattachée à une unité reste sur son bien, une dépense sans unité est répartie comme la commission ; le report d'un solde négatif reste au niveau du relevé (`packages/shared/portals.ts`, `ownerIncome`, testé).
- **Lectures « pour une partie »** : `StatementsService.partyStatements` (relevés émis seulement, totaux, encaissé et dépenses par unité de la copie figée, reversé contre-écritures déduites, reste) et `partyStatementPdfUrl` (journalisé `statement.download`, origine `portal`) ; `DocumentsService.partyDocuments` et `partyDownload` (documents en vigueur rattachés à la fiche, à ses biens, unités et baux, filtrés par `canPartyReadDocument`, jamais un document restreint ni la clé de stockage ; téléchargement journalisé `document.download`, origine `portal`) ; `LeasesService.partyLeaseIdsOfUnits` (contrat signé d'un bail passé compris).
- **Routes** : `GET /me/portal/owner/income`, `GET /me/portal/owner/statements`, `POST /me/portal/owner/statements/:organizationId/:statementId/pdf`, `GET /me/portal/owner/documents`, `POST /me/portal/documents/:organizationId/:documentId/download` (corps `{ space }`, aussi pour le locataire à l'étape 2b-3).
- **Tests** (écrits d'abord, rouges : e9815d3) : `portals-owner.int.test.ts` (revenus par mois et par bien, rendement ; relevés émis jamais un brouillon, PDF journalisé, refus hors de son organisation ou sans lien ; documents de la matrice dont le contrat signé de son bail, jamais la pièce du locataire, un document restreint ni celui d'un autre propriétaire ; point c sur toutes les réponses) ; `portals.test.ts` et `documents.test.ts` (règles pures).

### Étape 2b-3 : espace du locataire (logement, contrats, caution et décompte, demandes)
- **Lectures « pour une partie »** : `LeasesService.partyContracts` (contrat de base et avenants : cycle, scan signé, légalisation, enregistrement), `partyMaintenanceRequests` ; `ExitService.partySettlements` (dernier décompte de chaque bail, lignes de sa révision, justificatifs) ; `OwnersService.partyOwnerNames` (bailleur désigné) ; `PropertiesService.partyUnitLabels` (propriétaire du bien en plus).
- **Écritures, toutes dans l'organisation du bail, comme demandes à traiter, journalisées (origine `portal`)** : signalement (`maintenance_request.create`, bail en vigueur ou en préavis vérifié par la base, idempotent par identifiant) ; demande de préavis (`lease.notice_request`, congé « demandé », bail en vigueur ; le bail ne change pas) ; observation sur un décompte proposé (`deposit.settlement_dispute`, le décompte passe « contesté », la part non contestée reste restituable).
- **Routes** : `GET /me/portal/tenant/home` (solde, prochaine échéance, contact de l'organisation ; « Payer par Mobile Money » désactivé avec son explication tant que `payments.direct` est coupée pour l'organisation), `GET /me/portal/tenant/contracts` (en vigueur, à signer, terminés ; organisation, bailleur désigné, dates, loyer, caution, statuts du bail et du contrat, prochaine échéance), `GET /me/portal/tenant/deposits`, `GET /me/portal/tenant/documents` (projet de contrat lisible à partir de « prêt à signer »), `GET` et `POST /me/portal/tenant/requests`, `POST /me/portal/tenant/notice-requests`, `POST /me/portal/tenant/settlements/:organizationId/:settlementId/observation`. Interrupteur de l'espace vérifié pour la personne, puis pour l'organisation à chaque écriture ; réponses en cache effacées après chaque écriture.
- **Monde de test** : la caution de T chez A est reçue pendant le bail (la base n'ouvre plus de compte sur un bail terminé).
- **Tests** (écrits d'abord, rouges : 0526b27) : `portals-tenant.int.test.ts` (logement et paiement direct désactivé, contrats et bailleur désigné, caution et décompte puis observation qui le conteste et son audit, signalement refusé sur un bail terminé ou celui d'un autre, demande de préavis jamais un congé enregistré, documents de la matrice et refus du titre du propriétaire, pièce du locataire jamais au propriétaire).

### Correctif après l'étape 2b-3 et décisions du porteur (22/11/2026)
- **Décisions du porteur** :
  - **Commission au prorata de l'encaissé** (net par bien de l'espace propriétaire) : validée. Une dépense reste sur son bien ; seule la commission, calculée par mandat, est répartie entre les biens au prorata de leur encaissé.
  - **Cache de 30 secondes** des espaces : fonctionnement gardé (une réponse servie par le cache n'écrit pas de nouvelle ligne `portal.read`). Chaque téléchargement (reçu, relevé, document) écrit toujours sa ligne d'audit, même deux fois en moins de 30 secondes : les téléchargements ne passent jamais par le cache (tests).
- **Décompte en brouillon** : jamais montré au locataire (ni montants, ni lignes), comme un relevé en brouillon. Proposé puis remis en brouillon (nouveau calcul) : seulement « en cours de correction par l'organisation », sans chiffres. Le recalcul efface `proposed_at` : la migration 0024 ajoute `deposit_settlements.first_proposed_at`, posée par la base à la première proposition, jamais effacée (reprise des décomptes déjà proposés).
- **Dépense d'un bien sans unité** : elle reste sur ce bien. Le bien de la dépense est celui de la copie figée du relevé s'il y figure, sinon lu par l'identifiant de la dépense (`expenses.property_id`, toujours renseigné) ; à défaut, celui de son unité.
- **Limites des demandes du locataire** : une seule demande de préavis « demandée » à la fois par bail (`NOTICE_REQUEST_PENDING`) ; date de sortie prévue jamais dans le passé (`NOTICE_DATE_PAST`) ; **10 signalements par compte sur 24 heures** (proposition, `MAINTENANCE_REQUEST_LIMITS`, `ThrottleService`, comme les demandes de liaison).
- **Tests** (écrits d'abord, rouges : 9a1d7d7) : brouillon caché, proposé montré, remis en brouillon sans montants ; dépense d'un bien sans unité gardée sur ce bien (règle pure et API) ; une demande de préavis à la fois, jamais dans le passé ; 11e signalement du jour refusé ; reçu, relevé et document téléchargés deux fois : deux lignes d'audit.

### Étape 3a : écrans côté organisation (compte lié, signalements)
- **Découpage** : l'étape 3 est livrée en trois pull requests : 3a (ici, côté organisation), 3b (espace propriétaire), 3c (espace locataire, liaison par la personne, choix de l'espace, liens `/r/` et `/s/`, critères d'acceptation cochés).
- **API** (tests écrits d'abord, rouges : 6ca126b) :
  - `POST /person-links/:id/resend` : « Renvoyer l'invitation », comme convenu avec le porteur (le jeton n'est rendu qu'à la création) : en une action, l'ancienne invitation est révoquée (motif « Invitation renvoyée ») et une nouvelle part, avec un nouveau jeton, par WhatsApp ou par SMS ; jamais pour une invitation déjà ouverte par la personne (`PERSON_LINK_CLAIMED` : elle demande un nouveau code depuis son espace) ni pour un lien actif.
  - `PATCH /maintenance-requests/:id` (`maintenance_request.manage`, direction et gestion) : planifié avec sa date de passage, puis fait, avec un mot visible du locataire ; la base vérifie les transitions ; journalisé `maintenance_request.update`.
- **Écrans** :
  - Section « Compte lié » des fiches locataire et propriétaire (`LinkedAccountSection`, direction et gestion seulement, en ligne) : état de la liaison (règle pure `lib/portals/links.ts`, testée), inviter par WhatsApp ou par SMS, renvoyer l'invitation, accepter une demande, révoquer avec un motif ; fiche sans numéro : invitation impossible, avec l'explication.
  - Fiche du bail : signalements du locataire, lus sur l'appareil (nouvelle requête locale), planifier et marquer fait en ligne (`MaintenanceRequestsSection`).
- **Tests** : `links.test.ts` (état de la liaison, vue d'un signalement), `maintenance.int.test.ts`, `person-links.int.test.ts` (renvoyer l'invitation), Playwright `compte-lie.spec.ts` sur téléphone, tablette et ordinateur (invitation, renvoi, liaison, signalement planifié puis fait, révocation ; sans débordement sur téléphone).

### Étape 3b : espace du propriétaire
- **Écrans** (`/espace/proprietaire`, lecture seule, lus en ligne : ces espaces lisent dans plusieurs organisations et ne sont pas copiés sur l'appareil) :
  - **Patrimoine** : tous ses biens sur un même écran, groupés par gestionnaire (« Géré par <agence> », avec « Contacter le gestionnaire », ou « Géré par vous-même » pour sa propre organisation de bailleur) ; pour chaque unité, sa situation (disponible, louée, en préavis, réservée, pas encore disponible : la disponibilité vient du serveur, règle 13), son loyer, le bail en cours avec le **nom du locataire seulement** (réponse 5) et le détenteur de la caution.
  - **Revenus** : par mois (encaissé, commission, dépenses, net, reversé), toutes organisations additionnées, et par bien avec son rendement (net ÷ encaissé sur douze mois, décision du porteur).
  - **Relevés** : les relevés émis de chaque gestionnaire (net, reversé, reste), PDF par lien signé de 5 minutes, chaque téléchargement journalisé dans l'organisation.
  - **Reversements** : tirés des relevés, une annulation en négatif.
  - **Contrats et documents** (remplace « Approbations » dans la navigation du propriétaire, qui n'a pas d'écran au lot 10 ter) : les documents que la matrice lui ouvre, consultés par lien signé.
  - Téléphone et tablette : cartes ; ordinateur : tableaux (`device`, jamais un composant doublé masqué en CSS). Chargement, erreur et « Réessayer » communs (`RemoteState`).
- **« Approbations » (réponse du porteur)** : `docs/UX.md` (§2, ligne Propriétaire) citait « approbations » dans le menu du propriétaire, hors périmètre et dans aucun lot. L'entrée vide est remplacée par « Contrats et documents » ; le porteur demande de ne pas la construire (l'espace propriétaire reste en lecture seule) : retirée de `docs/UX.md` et ajoutée à `docs/LOTS.md` après le lot 14 (« Approbation d'une dépense par le propriétaire avant engagement »), à l'étape 3d.
- **Règles pures** : `lib/portals/owner.ts` (situation d'une unité, totaux, revenus par mois, biens par rendement, reversements, rendement affiché), testées dans `owner.test.ts`.
- **Tests** : Playwright `espace-proprietaire.spec.ts` sur téléphone, tablette et ordinateur : une personne propriétaire chez deux agences (liées par le vrai parcours : invitation SMS, invitation réclamée, code validé) et bailleur particulier de sa propre organisation (liée d'elle-même) voit ses trois biens sur un même écran avec le gestionnaire de chacun, **en moins de 3 secondes en 3G** (profil « 3G » de Chrome : 1,6 Mbit/s, 300 ms de latence, application déjà chargée ; mesuré en local : 1,19 à 1,24 seconde selon l’appareil) ; le numéro du locataire n'apparaît jamais ; revenus, relevé et son PDF, reversement ; le bail signé est listé, la pièce d'identité du locataire jamais ; aucun débordement sur téléphone. Aides communes des espaces personnels dans `e2e/portals.ts`.

### Correctif découvert sur la PR de l'étape 3b : synchronisation refusée au-delà d'environ 80 organisations
- **Symptôme** : en CI (et en local, suite complète), six tests attendant la synchronisation restaient sur « starting » (`sync.spec.ts`, état des lieux hors ligne de `sortie.spec.ts`) ; seuls, ils passaient.
- **Mesure** : journaux du service PowerSync de la suite complète : `PSYNC_S2305 Too many parameter query results (limit of 1000)`, « Stream … evaluating parameter on organizations » : 85 résultats pour chacun des dix usages. Le plan compilé par le moteur de PowerSync montre une recherche de paramètres sur `organizations` **sans clé** : le filtre `verification_status != 'suspended'` y est constant, et la recherche renvoie toutes les organisations non suspendues, pour chaque stream et chaque connexion ; les membres sont ensuite cherchés par (organisation, personne).
- **Cause** : l'ordre des jointures des requêtes `with` des Sync Streams (depuis le lot 05). Les organisations créées par les tests de l'étape 3b ont fait passer la base de test au-dessus du seuil ; en production, la synchronisation de **tout le monde** se serait arrêtée vers la 84e organisation.
- **Correction** : chaque requête part de la personne : `organizations` joint à `organization_members` (cherché par `user_id`), puis l'organisation par son identifiant ; pour les unités de l'agent de terrain, l'organisation de l'unité d'abord, puis les membres de cette organisation. Mêmes lignes reçues, mêmes règles (membre actif d'une organisation non suspendue). Règle ajoutée à `docs/SYNC.md` §2.
- **Tests** (écrits d'abord, rouges : 0e454c0) : `sync-streams.int.test.ts` refuse toute recherche de paramètres sans clé dans le plan compilé (avec un garde-fou qui vérifie que la détection fonctionne) ; `sync.spec.ts` ajoute 150 organisations à la base de test et vérifie qu'un nouveau directeur se synchronise (la suite entière tourne ensuite au-delà du seuil).
### Étape 3c : espace du locataire
- **Découpage** : la fin de l'étape 3 passe en deux pull requests : 3c (ici, l'espace du locataire) et 3d (liaison par la personne, page `/lier/<jeton>`, choix de l'espace, liens `/r/` et `/s/` qui proposent un compte, avertissement au dépôt d'un scan visible du propriétaire, critères d'acceptation cochés).
- **Écrans** (`/espace/locataire`, lus en ligne, toutes organisations confondues) :
  - **Mon logement** : chaque bail en cours (en vigueur ou en préavis), son loyer, le reste à payer, la prochaine échéance, le contact de l'organisation ; « Payer par Mobile Money » désactivé, avec l'explication, tant que `payments.direct` est coupée pour l'organisation (décidé par le serveur).
  - **Contrats et documents** (nouvelle entrée du menu, demandée par le prompt) : à signer, en vigueur, terminés ; logement, organisation, bailleur désigné, période, loyer, caution et son détenteur, statuts du bail et du contrat, avenants, prochaine échéance ; les documents de chaque bail permis par la matrice (D22), ouverts par un lien signé journalisé.
  - **Historique** : une chronologie unique (baux, échéances, reçus, cautions), chaque élément avec son organisation, par pages (curseur du serveur, « Voir plus »).
  - **Reçus** : tous ses reçus, y compris ceux d'une agence quittée, PDF par lien signé ; un reçu annulé reste affiché « ANNULÉ ». Cartes sur téléphone et tablette, tableau sur ordinateur.
  - **Caution et décompte** : montant, détenteur ; décompte proposé avec ses lignes, leurs justificatifs, la somme restituée ou réclamée ; un brouillon n'est jamais montré, un décompte remis en brouillon s'affiche « en cours de correction » ; tant qu'il est proposé, « Je ne suis pas d'accord » envoie une observation et le décompte passe « contesté ».
  - **Signalements** (objet, description, sur un bail en cours ; reçu, planifié, fait, avec le mot de l'organisation) et **demande de préavis** (date souhaitée, motif ; une demande à traiter, jamais un congé enregistré ; les refus du serveur sont affichés tels quels).
- **Règles pures** : `lib/portals/tenant.ts` (groupes de contrats, reçus de l'historique, pages sans doublon, baux ouverts au préavis, observation possible, libellé du logement, ordre des signalements), testées dans `tenant.test.ts`.
- **Tests** : Playwright `espace-locataire.spec.ts` sur téléphone, tablette et ordinateur : une personne locataire de l'agence A (bail de trois mois, congé, fin par la vraie tâche du jour, décompte proposé) puis de l'agence B (bail en cours), liée aux deux par le vrai parcours, voit son logement de B avec le paiement direct désactivé et expliqué, ses contrats en vigueur et terminé, un historique des deux agences, télécharge le reçu de l'ancienne agence, conteste le décompte avec une observation, envoie un signalement et une demande de préavis (une seconde refusée tant que la première est en cours) ; aucun débordement sur téléphone.

### Étape 3d : liaison par la personne, choix de l'espace, liens publics ; critères du lot
- **Écrans** :
  - **`/lier/<jeton>`** (invitation reçue par WhatsApp ou SMS) : organisation, type de fiche, numéro masqué, validité ; sans session, connexion ou inscription puis retour à la page (`/lier` ajouté aux chemins de retour acceptés, test d'abord rouge) ; connectée avec ce numéro : « Recevoir mon code », le code reçu au numéro de la fiche, liaison active, ouverture de l'espace.
  - **« Mes fiches liées »** (`/espace/liaisons`) : ses liens en cours et actifs (code à saisir, en attente de l'organisation, liée) ; demande à une agence vérifiée (réponse 1 : même réponse que la fiche existe ou non), code, nouveau code ; retrait motivé d'une liaison.
  - **Choix de l'espace** (`/espace`) : seulement les espaces personnels que le serveur ouvre (`GET /me/portal`), après la lecture de ses liens (la propre fiche d'un bailleur particulier s'y lie d'elle-même, réponse 2) ; hors ligne, les deux restent proposés ; « Lier une fiche à mon compte » toujours proposé.
  - **Liens publics** : la page de vérification d'un reçu (`/r/`) propose maintenant de créer un compte, comme le reçu partagé (`/recu/`) et le relevé (`/s/`) ; l'inscription revient sur « Mes fiches liées ».
  - **Avertissement au dépôt** (réponse du porteur au point c) : au dépôt d'un document que la matrice montre au propriétaire ou au locataire lié (bail signé, preuve du congé, devis, accord, issue d'une contestation, scan d'un état des lieux, documents d'un bien), l'organisation lit qu'il leur sera montré tel quel (`DocumentVisibilityNotice`, règle `partiesWhoSee`).
- **Règles pures** : `myLinkStep` et `personalSpaces` dans `lib/portals/links.ts`, testées.
- **Tests** : Playwright `liaison-personne.spec.ts` sur téléphone, tablette et ordinateur (lien `/r/`, invitation `/lier` sans session puis connexion et code, choix de l'espace, demande à une agence vérifiée, code puis acceptation, retrait motivé, avertissement au dépôt du bail signé ; aucun débordement sur téléphone) ; `portals-api.int.test.ts` vérifie qu'un lien de relevé reste valable quand `portals.owner_space` est coupé (attendu par le prompt, jusque-là non couvert) ; `coque.spec.ts` et `auth.spec.ts` suivent le choix de l'espace.
- **Documents** (réponse du porteur) : « approbations » retiré du menu du propriétaire dans `docs/UX.md` (§2 : « contrats et documents » à la place ; l'entrée du locataire ajoutée à l'étape 3c y figure aussi) ; « Approbation d'une dépense par le propriétaire avant engagement (circuit d'accord de `docs/UX.md` §10) » ajoutée à `docs/LOTS.md`, après le lot 14.
- **Écarts et dette** :
  - Jeu de démonstration (`pnpm db:seed`) : il ne créait ni fiche propriétaire, ni fiche locataire, ni lien ; ses comptes n'avaient donc aucun espace personnel. Écart avec `CLAUDE.md` §10, complété à l'étape 3e (PR à part, avant de clore le lot).
  - **Dette rattachée au lot 11 (import Excel)** : le signal à l'écran d'une fiche en double au même numéro (journal de l'étape 2). La détection des doublons au même numéro y sera faite ; d'ici là, le doublon est nommé au journal de la demande de liaison.
  - **Pour le lot 13 (charge)** : surveiller la limite de 1 000 résultats de paramètres par connexion de PowerSync (`PSYNC_S2305`, correctif de l'étape 3b). Elle vaut aussi pour les recherches propres à une personne : les unités, baux, locataires et états des lieux d'un agent de terrain (`assigned_units`), et le nombre d'organisations d'une personne, multiplié par le nombre de streams. Le scénario de charge devra la mesurer (agent de terrain avec beaucoup d'unités, personne membre de plusieurs organisations).

### Étape 3e : jeu de démonstration complet (écart avec `CLAUDE.md` §10)
- **Avant** : `pnpm db:seed` ne créait que les personnes, les organisations, leurs membres et les formules ; aucune fiche, aucun bail, aucun lien : le choix de l'espace et les deux espaces restaient vides.
- **Maintenant** (`apps/api/src/db/seed-records.ts`, lancé par `pnpm db:seed` après la première partie) :
  - **Propriétaire** : Mariam Zongo (gestionnaire de Faso Immobilier et bailleur particulier) : une fiche, un mandat, un bien et une unité chez Faso Immobilier et chez Sahel Habitat ; chez elle, sa fiche et son mandat self_managed, un bien et une unité disponibles.
  - **Locataire** : Moussa Nikiéma : chez Faso Immobilier, un bail de six mois, caution versée, loyers payés mois par mois (un reçu chacun), congé, fin du bail par la vraie tâche du jour, décompte proposé ; chez Sahel Habitat, un bail en cours depuis le premier du mois, caution et premier loyer payés.
  - **Relevé** : celui du mois dernier chez Faso Immobilier, émis, et son reversement au propriétaire.
  - **Comptes** : les quatre liens (propriétaire et locataire, dans les deux agences) par le vrai parcours : invitation, invitation réclamée, code validé ; la fiche du bailleur se lie d'elle-même (réponse 2).
- **Règles** : tout passe par l'API elle-même, démarrée dans le processus du seed (gardes, schémas, RLS par `withOrganization`, déclencheurs, audit) ; en mémoire seulement la tâche du jour des baux et le crochet de création d'un bailleur particulier (sa fiche, créée par les mêmes services dans `withOrganization`, journalisée), pour l'organisation de démonstration créée sans lui par la première partie. SMS en mémoire, lus par le seed. Identifiants fixes, et chaque étape regarde ce qui existe : relancé, le seed ne crée rien.
- **Test** : `seed-demo.int.test.ts` crée une base vide à lui (`ziga_seed_test`), la migre, applique le seed complet, puis vérifie que l'espace propriétaire montre les trois organisations (deux agences, sa propre organisation) et le relevé reversé, que l'espace locataire montre les deux baux (terminé avec son décompte proposé, en cours) et des reçus des deux agences, et que la relance ne crée aucune ligne (fiches, baux, encaissements, reçus, relevés, reversements, décomptes, liens).
- **Écart** : la base des tests de bout en bout garde la première partie seulement (`e2e-server.mjs` appelle `seedDemo`) : les tests Playwright créent leurs propres fiches, et le choix de l'espace des comptes de démonstration y reste vide comme ils l'attendent.

### Lot 10 ter : tests attendus et critères d'acceptation
Tests attendus :
- [x] Isolement (P liée dans A et dans B voit ses biens des deux ; un membre de A ne voit rien de B par l'API, par SQL avec `app_api`, ni par la synchronisation ; `portals` ne fait aucune requête sur deux organisations) : `portals-isolation.int.test.ts`, `portals-db.int.test.ts`, `portals-api.int.test.ts` (point a), test d'architecture.
- [x] Liaison : numéro différent refusé, code expiré refusé, lien non accepté sans effet, lien révoqué : données disparues aussitôt, cache compris : `person-links.int.test.ts`, `portals-api.int.test.ts` (point d).
- [x] Locataire passé de A à B : son espace montre les deux baux ; B ne voit pas le bail de A : `portals-api.int.test.ts`, `portals-tenant.int.test.ts`, `espace-locataire.spec.ts`.
- [x] Le propriétaire ne voit jamais le téléphone ni la pièce d'identité d'un locataire : `portals-api.int.test.ts` (point c), `portals-owner.int.test.ts`, `espace-proprietaire.spec.ts`.
- [x] `portals.owner_space` coupé : espace inaccessible, liens de relevé toujours valables : `portals-api.int.test.ts`.
- [x] Chaque lecture de `portals` écrit une ligne d'audit dans l'organisation lue (et chaque téléchargement, même deux fois en moins de 30 secondes) : `portals-api.int.test.ts`, `portals-owner.int.test.ts`.
- [x] Playwright sur les trois appareils : propriétaire avec des biens dans deux agences et en gestion directe (`espace-proprietaire.spec.ts`) ; locataire avec deux baux successifs dans deux agences (`espace-locataire.spec.ts`) ; côté organisation (`compte-lie.spec.ts`) et liaison par la personne (`liaison-personne.spec.ts`).

Critères d'acceptation :
- [x] Un propriétaire lié à deux agences et à sa propre organisation voit tous ses biens sur un même écran, avec le gestionnaire de chacun, en moins de 3 secondes en 3G (`espace-proprietaire.spec.ts`, profil « 3G » de Chrome : 1,19 à 1,24 seconde en local).
- [x] Un locataire retrouve le reçu d'un loyer payé à son ancienne agence depuis son téléphone (`espace-locataire.spec.ts`, téléphone 360 × 800 ; `portals-api.int.test.ts`).
- [x] Le test d'isolement du module `portals` passe et fait partie de la CI (`portals-isolation.int.test.ts`, dans `pnpm test`).
- [x] Journal des lots mis à jour.

### Correctif avant le lot 10 ter : page d'une sortie sur téléphone (22/11/2026)
- **Symptôme** : en CI, `sortie.spec.ts:197` (téléphone) restait cinq minutes sur « Ouvrir le décompte » : le clic tombait tantôt sur la section, tantôt sur la pastille de l'état des lieux au-dessus.
- **Mesure** : à 360 px, processeur ralenti ×4, ×6 puis ×12, juste après « terminer-edl », une fois arrivé sur la page de la sortie : aucun changement du DOM, et pendant 5 secondes, avant comme après le défilement, la position du bouton (`getBoundingClientRect`), `window.scrollY` et l'élément sous le centre du bouton (`elementFromPoint` : le bouton lui-même) ne bougent pas. En revanche `innerWidth` vaut 436 pour un `clientWidth` de 360 : la page déborde, et le navigateur mobile élargit la zone d'affichage. L'artefact de la CI n'a pas pu être téléchargé depuis la session (hôte des artefacts refusé par le proxy) ; l'échec a été reproduit en local en imposant la police DejaVu Sans, plus large que la police locale : même message, clic intercepté tour à tour par `sortie-decompte` et par la pastille de l'état des lieux, avec `innerWidth` à 459. Sur la page corrigée, avec la même police : aucun débordement (360 partout), défilement normal, clic réussi.
- **Cause** : la page d'une sortie **débordait** à 360 px de large (76 px avec la police locale, davantage avec celle de la CI) : la pastille « Signé des deux parties : l'état des lieux est figé. » ne revient pas à la ligne et sa largeur minimale élargissait toute la colonne de la grille. Sur une page débordante, la zone d'affichage du téléphone est élargie et le point de clic calculé par Playwright ne correspond plus à l'écran : le clic tombe à côté du bouton, sur un bloc différent à chaque nouvelle tentative de défilement. L'écran n'était pas vérifié sans débordement sur téléphone (`docs/UX.md` §8) : c'est l'écart qui l'a laissé passer.
- **Correction** : libellés courts des pastilles de l'état des lieux sur cette page (« Signé des deux parties », « Contesté ») ; sections de la grille autorisées à rétrécir (`min-w-0`) ; abonnements à l'unité et au locataire par identifiant, jamais renouvelés à chaque version du bail.
- **Tests** : `sortie.spec.ts` vérifie la page d'une sortie sans débordement sur téléphone (avant et après l'état des lieux, et vue par l'agent de terrain), et attend une page stable avant ses clics : après « terminer-edl », d'abord l'arrivée sur la page de la sortie, puis une seconde sans changement du DOM ni déplacement du bouton visé, du défilement ou de la largeur de la zone d'affichage (l'échec nomme ce qui change).
- **CI** : traces des tests Playwright en échec et `apps/web/test-results` publiés 7 jours (artefact `playwright-test-results`).


## Lot 11 — Import Excel — terminé

Prompt : `prompts/lot-11-import-excel.md`.

### Étape 0
- CI de `main` verte sur la fusion de la PR 66 (exécution 144, commit `56aa015`).
- Titre du lot 10 ter : « en cours » remplacé par « terminé » (tests et critères cochés, lot 11 lancé par le porteur le 22/11/2026).

### Bibliothèque Excel (validée par le porteur, 22/11/2026)
- **Lecture** : `read-excel-file` 9.3.20 (MIT, publiée le 19/11/2026). Dépendances : `fflate` 0.8.3 (MIT), `saxen` 11.2.0 (MIT), `worker-f` 0.1.25 (MIT), `unzipper-esm` 0.13.3 (MIT), qui tire `graceful-fs` 4.2.12 (BlueOak-1.0.0) et `node-int64` 0.4.0 (MIT).
- **Écriture du modèle** : `write-excel-file` 4.1.1 (MIT, 08/06/2026), dépendance `fflate` ; listes déroulantes par `@onparallel/write-excel-file-data-validation` **1.0.2, version exacte figée** (MIT, 09/10/2026, petit éditeur ; aucune dépendance, `write-excel-file` en dépendance paire).
- Le `.csv` n'est lu par aucune des deux : lecteur pur dans `packages/shared` (séparateur `;` ou `,`, guillemets, BOM, UTF-8 ou Windows-1252).
- Écartées : ExcelJS 4.4.0 (dernière version stable du 19/10/2023, dépendances anciennes), SheetJS (version npm 0.18.5 du 24/03/2022 avec failles connues ; listes déroulantes réservées à l'offre payante).
- **Essai jetable dans LibreOffice, avant l'installation** : modèle de trois onglets écrit avec deux listes déroulantes vers un onglet « Listes » caché (attribut `state="hidden"` posé par le crochet `xl/workbook.xml` de `write-excel-file`) ; LibreOffice l'ouvre, reconnaît les deux listes (`cell-content-is-in-list`) et garde l'onglet caché, y compris après un aller-retour `.ods` puis `.xlsx` ; le fichier enregistré par LibreOffice se relit. Une cellule formule est lue par sa **valeur en cache** (vide sans valeur), jamais la formule ; un texte qui commence par `=` reste un texte ; une date mise en forme est lue comme date, un numéro de série non mis en forme comme nombre.
- **Constat pour l'étape 3** : `read-excel-file` décompresse en mémoire tous les fichiers `.xml` de l'archive, sans limite de taille. La taille **réelle** décompressée sera mesurée avant elle avec `node:zlib` (`maxOutputLength`), sans dépendance de plus.

### Réponses du porteur au plan (22/11/2026)
Plan validé, avec ces ajouts :
1. **Fichier hostile** : lecture dans la tâche de fond seulement, jamais dans la requête HTTP ; limites de taille décompressée, de nombre d'onglets, de lignes et de cellules, de durée d'analyse ; valeurs seulement, jamais les formules ; test : une archive qui se décompresse démesurément est refusée proprement.
2. **Rapport téléchargeable** : les cellules qui commencent par `=`, `+`, `-` ou `@` sont neutralisées (injection de formules à la réouverture dans Excel), avec un test.
3. **Lignes en erreur** : une ligne en erreur est écartée, et ce qui en dépend l'est aussi, en cascade ; la prévisualisation le dit (« Ligne 14 de Baux écartée : l'unité B-01-A2 est en erreur »). La transaction par onglet ne sert qu'aux erreurs imprévues, à l'exécution.
4. **Fichier libre sur une seule feuille** : validé, dans une étape à part (4b), après le parcours avec le modèle.

Points du plan validés : regroupement en un seul mandat des biens d'un même propriétaire aux mêmes conditions ; état technique par défaut « prête » si un bail est importé, « à remettre en état » si l'unité est libre (motif « Import : état à vérifier ») ; quartiers jamais créés par l'import, une correction choisie une fois valant pour toutes les lignes de même orthographe ; signal « Une autre fiche porte ce numéro » et écran « Contrats à déposer » ; import en ligne seulement, expliqué à l'écran.

### Réponses du porteur aux questions (22/11/2026)
1. **Date de bascule** : une seule par import, choisie par l'organisation à l'envoi, le 1er du mois en cours par défaut, jamais dans le futur. Les échéances sont générées à partir d'elle ; le bail garde sa vraie date de début.
2. **Solde d'ouverture** : exigible dès la date de bascule, compté dans les impayés ; relances selon les réglages habituels de l'organisation ; avant l'exécution, l'écran prévient « N baux ont un solde antérieur, ils apparaîtront dans les impayés ». Solde négatif (avance du locataire) : ligne refusée, « Saisissez 0 et notez l'avance sur la fiche du locataire ». Arriéré encaissé plus tard : au relevé du propriétaire avec la commission habituelle, comme tout loyer encaissé.
3. **Bail ancien** : un bail à durée déterminée échu sans congé est importé à durée indéterminée, sa date de fin d'origine gardée pour information. Le loyer importé est le loyer actuel, sans historique des révisions.
4. **Avance** : sans objet pour un bail commencé avant la bascule ; une colonne remplie est ignorée avec un avertissement.
5. **Baux terminés** : ignorés, avec une ligne au rapport. Un bail signé pas encore commencé est importé comme réservé.
6. **Caution ancienne** : option b, décision **D33** (`docs/DECISIONS.md`) : un mouvement « versement » sans encaissement, accepté par la base seulement pour une ligne d'import, daté du versement réel (à défaut, du début du bail), sans reçu, journalisé. Montant reçu inférieur au convenu : les deux sont importés, la différence apparaît comme complément à recevoir. Le seuil de deux mois se calcule sur le loyer actuel. Phrase de la règle 14 de `CLAUDE.md` proposée au porteur, non appliquée avant sa validation.
7. **Annulation sous 24 heures** : accord. Un bail né de l'import et sans encaissement peut être annulé (« import annulé »), ses échéances abandonnées ; fiches archivées, mandats révoqués avec un motif ; caution annulée par la contre-écriture `received_cancelled`.
8. **Même numéro, noms différents** : importé avec un avertissement (colocataires, membres d'une même famille). Même numéro et même nom : doublon, la fiche existante est proposée.

### Découpage
- Étape 1 : fonctions pures et définition du modèle (`packages/shared`), registre fictif dans les fixtures.
- Étape 2 : migration 0025 (`import_jobs`, identifiant de l'import sur les lignes créées, échéance « Solde antérieur », versement d'import D33, annulation d'un bail importé), tests d'accès croisé.
- Étape 3 : API et tâches de fond (lecture sous limites, analyse, prévisualisation, exécution, rapport, annulation, quotas).
- Étape 4a : écrans du parcours avec le modèle, « Contrats à déposer », signal de fiche en double, Playwright.
- Étape 4b : fichier libre sur une seule feuille.
- Étape 5 : critères, journal, `.env.example`. Le critère « registre réel d'une agence pilote » sera marqué « à faire avec la première agence pilote ».

### Étape 1 : fonctions pures, modèle, registre fictif
- **Tests écrits d'abord, rouges** (bbe5153), puis le code.
- **`packages/shared`** (fonctions pures, sans bibliothèque Excel) :
  - `import-values.ts` : montants (« 75.000 », « 75 000 F », « 75000 FCFA », « 75,000 », « 75 000,00 » → 75000 ; décimale non nulle, négatif ou autre devise refusés), téléphones en E.164 (espaces, tirets, points, « +226 », « 00226 », « 226 », « (+226) », « Tél : », cellule nombre ; deux numéros dans une cellule refusés avec « mettez le second dans Téléphone 2 »), dates (jj/mm/aaaa et ses variantes, aaaa-mm-jj, numéro de série Excel en nombre ou en texte, cellule date ; jamais mm/jj, année sur deux chiffres refusée), entiers, pourcentages en points de base (cellule « pourcentage » d'Excel comprise), oui ou non, listes (sans accents ni casse, avec les variantes courantes).
  - `import-csv.ts` : encodage (UTF-8 avec ou sans BOM, UTF-16 avec BOM, sinon Windows-1252), séparateur de la ligne d'en-tête hors guillemets, guillemets doublés, retours à la ligne dans une cellule, numéros de ligne exacts.
  - `import-template.ts` : les onglets du modèle (sept pour une agence, six pour un bailleur particulier : ni Propriétaires, ni mandat, ni bailleur désigné, ni détenteur de caution), leurs colonnes, listes déroulantes, exemples et aide de la notice ; le mandat dans l'onglet Biens ; aucune colonne d'occupation (règle 13). Reconnaissance d'un classeur : onglets par leur nom, colonnes par leurs en-têtes dans n'importe quel ordre (sans accents, casse, « * » ni unité entre parenthèses, avec les en-têtes courants des registres) ; colonne inconnue ignorée et nommée, colonne obligatoire absente nommée.
  - `import-rows.ts` : lecture champ par champ ; chaque message dit la ligne, la colonne et quoi corriger (« Ligne 14 de Locataires, colonne Téléphone : 8 chiffres attendus, par exemple 70 12 34 56. »).
  - `import-plan.ts` : le plan d'import, recalculé à l'exécution : lignes en erreur écartées et ce qui en dépend en cascade (« Ligne 2 de Baux écartée : l'unité B-01-A est en erreur (Unités, ligne 2). ») ; mandats regroupés par propriétaire et conditions ; bail exigeant un mandat de gestion locative en vigueur ; un seul bail en vigueur et un seul bail à venir par unité ; échéances à partir de la bascule (date anniversaire comprise) ; bail échu passé à durée indéterminée avec sa date de fin d'origine ; bail terminé ignoré ; bail futur réservé ; avance ignorée avant la bascule ; paramètres légaux par défaut (absents du plan) ; cautions (D33 : détenteur, reçu complet par défaut, date du versement, seuil de deux mois sur le loyer actuel, garantie des factures hors seuil) ; soldes d'ouverture (négatif refusé avec le message du porteur, nul ignoré, refusé sur un bail qui commence après la bascule) ; doublons et rapprochements (réponse 8) ; quartiers rapprochés du référentiel avec suggestions, jamais créés, une correction valant pour toutes les lignes de même orthographe ; état technique par défaut.
  - `import-report.ts` : lignes du rapport, cellules neutralisées (« = », « + », « - », « @ », tabulation, retour chariot) y compris les valeurs venues du fichier (ajout 2).
  - `same-phone.ts` : autres fiches actives au même numéro (signal « Une autre fiche porte ce numéro », dette du lot 10 ter ; écran à l'étape 4a).
- **Registre fictif** (`apps/api/test/fixtures/imports/`) : `registre-fictif.ts` (données déterministes : trois propriétaires, une personne, une société, un groupe d'indivisaires ; six biens, 53 unités, 50 baux), écrit par `apps/api/scripts/generate-import-fixtures.mjs` en `registre-fictif.xlsx` et `registre-fictif-locataires.csv` (Windows-1252, point-virgule). Désordres : téléphones de six écritures, montants de cinq, dates de quatre (dont numéro de série et cellule date), quartiers mal orthographiés (« Tampoui », « Dasasgho », « Pisy », « kalgonde », « Ouaga2000 ») et commune abrégée (« Ouaga »), une même personne écrite deux fois, une famille au même numéro, une unité sans type, un locataire sans nom, un bail sans date d'entrée, un solde négatif, un bail terminé, un bail futur, un bail échu, une caution de trois mois, une caution versée en partie, colonnes dans un autre ordre que le modèle et une colonne « Observations » hors modèle. Ouvert par LibreOffice. `registre-fictif.test.ts` (tests unitaires de l'API, `test/fixtures/**/*.test.ts` ajouté à `vitest.config.ts`) vérifie que les fichiers versionnés correspondent aux données et que le plan donne exactement les quatre erreurs, les lignes écartées, les fiches, mandats, baux, cautions et soldes attendus.
- **Bibliothèques** installées dans `apps/api`, versions exactes : `read-excel-file` 9.3.20, `write-excel-file` 4.1.1, `@onparallel/write-excel-file-data-validation` 1.0.2.
- **Choix de l'étape, à valider par le porteur** :
  - Montant reçu d'une caution laissé vide : versée en entier (dit dans la notice). Date du versement vide : date d'entrée du bail, ou aujourd'hui pour un bail réservé qui commence plus tard.
  - Date de sortie future sur un bail importé : importé en vigueur, avec l'avertissement « enregistrez le congé après l'import » (le congé et son préavis restent du parcours du lot 10 bis).
  - Préavis du locataire (ou du bailleur) indiqué en une seule colonne : la même durée en durée déterminée et indéterminée.
  - Bailleur particulier : une pénalité de retard est au bénéfice de l'organisation (lui-même).
- **Question ouverte pour le porteur** : bascule choisie en milieu de mois (le 15, par exemple) dans une organisation qui facture le premier mois en entier (`calendar_full_first`) : la première échéance couvre le mois entier, alors que le solde d'ouverture couvre déjà la première quinzaine. Proposition : ne proposer à l'envoi que le 1er d'un mois pour ce mode de facturation.

### Réponses du porteur après l'étape 1 (23/11/2026)
1. **Règle 14** : phrase validée telle quelle, ajoutée à `CLAUDE.md` dans la PR de l'étape 2 ; D33 dans `docs/DECISIONS.md`.
2. **« Montant reçu » vide** : jamais compris comme versé en entier (une case vide veut souvent dire « inconnu »). La prévisualisation liste ces lignes et propose un seul choix pour toutes : « versée en entier » ou « à compléter ». Sans ce choix, l'exécution est refusée. « À compléter » : compte de caution au montant convenu, sans versement, complément attendu affiché.
3. **Date de sortie future** : d'accord (importé en vigueur, avertissement pour enregistrer le congé).
4. **Une seule colonne de préavis** : d'accord ; vide, les valeurs légales selon le type de bail ; remplie avec un préavis plus court que la loi, un avertissement dans la prévisualisation.
5. **Pénalité d'un bailleur particulier versée au bailleur** : d'accord.
6. **Bascule avec `calendar_full_first`** : seul le 1er du mois est proposé, expliqué à l'écran et dans la notice du modèle, avec un test.

### Étape 2 : migration 0025, corrections de l'étape 1
- **Tests écrits d'abord, rouges** (2a16235), puis le code.
- **Migration 0025** (`0025_import_excel.sql`) :
  - `import_jobs` : RLS, née « envoyée » par la direction ou la gestion, passages d'état (envoyée, en analyse, analysée ou analyse échouée, en exécution, terminée ou échouée, annulée), fichier d'origine conservé 90 jours (date d'effacement posée par la base), date de bascule jamais dans le futur et au 1er d'un mois en `calendar_full_first`, figée à l'exécution ; fichier, auteur et organisation figés ; correspondance, choix et prévisualisation figés dès l'exécution, rapport figé à la fin ; effacement du fichier : la prévisualisation part avec lui ; jamais supprimée, jamais publiée ni lisible par `app_sync`.
  - **Identifiant de l'import sur chaque ligne créée** (prompt §4) : `import_job_id` avec clé composite sur `owners`, `mandates`, `mandate_versions`, `mandate_scopes`, `properties`, `units`, `tenants`, `leases`, `lease_versions`, `rent_dues`, `deposit_accounts`, `deposit_movements`, et sur `audit_log` (sans clé étrangère). La base le recopie du contexte de la transaction (`app.import_job_id`, que l'exécution posera à l'étape 3), jamais depuis la valeur envoyée, seulement pour un import en cours d'exécution de la même organisation (ou annulé dans la transaction même), et ne le change plus. Les écritures resteront celles des services : c'est ce qui concilie la transaction par onglet, les services et l'audit (point 9 du plan).
  - **D33** : `deposit_movements_received_needs_payment` accepte un versement sans encaissement seulement pour un compte de caution créé par l'import en cours, comme premier et seul versement ; aucun reçu ; hors import, inchangé. Contre-écriture `received_cancelled` sans encaissement : seulement à l'annulation de cet import (contrainte et `deposit_movements_rules`).
  - **Échéance « Solde antérieur »** : `rent_dues.kind` (`rent` par défaut, `opening_balance`) ; seulement pour un bail de l'import en cours, une par bail (index unique), du début du bail à la veille de la bascule, exigible à la bascule, sans charges ni avance ; la nature d'une échéance ne change pas.
  - **Date de fin d'origine** (`leases.original_ends_on`, réponse 3) : seulement à l'import, figée.
  - **Annulation** : un bail importé en vigueur passe « annulé » seulement dans la transaction qui annule son import, sans encaissement sur lui (`leases_rules` complétée) ; l'annulation de l'import exige la direction ou la gestion, les 24 heures et aucun encaissement sur un bail de l'import.
  - Journal : origine `import`.
- **Schéma Drizzle** : `db/schema/imports.ts` (réservé au module `imports`, hors de l'index) ; colonnes `importJobId`, `kind` et `originalEndsOn`. Test d'architecture : seul le module `imports` lit `import_jobs`, et il n'importe le schéma d'aucun autre module (il passera par leurs services).
- **Corrections de l'étape 1** (`packages/shared`) : `PlannedDeposit.receivedAmount` vide reste inconnu, `outstanding` (complément attendu) ; `ImportPlan.pending.depositsWithoutReceived` et `blockers` (`DEPOSIT_RECEIVED_UNKNOWN`, `SWITCH_DATE_FUTURE`, `SWITCH_DATE_FIRST_OF_MONTH`), choix `depositReceived` ; préavis plus court que la loi signalé (selon le type du bail, après le passage d'un bail échu à durée indéterminée) ; `defaultSwitchOn` et `switchDateIssue` ; notice des baux complétée. Le test du registre fictif attend le choix pour ses 38 cautions sans montant reçu.
- **Tests** : `imports-db.int.test.ts` (23 tests : accès croisé, règles d'`import_jobs`, marquage des lignes, D33, solde d'ouverture, date de fin d'origine, annulation), `migration-0025.int.test.ts` (sur une base du lot 10 ter remplie : données intactes, versement sans encaissement toujours refusé hors import, import enregistré, migrations rejouées, `import_jobs` jamais publiée), `import-plan.test.ts`, `import-template.test.ts`, `registre-fictif.test.ts`, `architecture.test.ts`.
- **Pour l'étape 3** : la génération et la régularisation des échéances (`rent-dues.ts`, sortie du lot 10 bis) devront ignorer l'échéance « Solde antérieur », qui ne fait pas partie de l'échéancier du bail ; à tester avec l'exécution.
- **Pour l'étape 4a** : `rent_dues.kind` et `leases.original_ends_on` à synchroniser vers l'appareil (« Solde antérieur » sur la fiche du bail, date de fin d'origine pour information), selon `docs/SYNC.md`.

### Étape 3 : API et tâches de fond
- **Feu vert du porteur (23/11/2026)** : les étapes s'enchaînent sans attendre, dès qu'une PR est fusionnée et la CI de main verte ; arrêt seulement pour une question de règle métier ou un problème bloquant.
- **Tests écrits d'abord, rouges** (3970a12), puis le code.
- **Module `imports`** (`apps/api/src/modules/imports/`), routes sous `/imports`, permission `import.run` (direction et gestion), fonctionnalité `imports.excel`, `@Creation()` sur l'envoi et l'exécution :
  - `GET /imports/template` (modèle du type d'organisation, quartiers du référentiel dans les listes), `GET /imports`, `GET /imports/:id` ;
  - `POST /imports` : l'import naît « envoyé », avec une URL signée pour envoyer le fichier directement au stockage (la requête ne lit jamais le fichier) ; date de bascule refusée dans le futur, et en milieu de mois en `calendar_full_first` ;
  - `POST /imports/:id/analyze` (202) : lecture et analyse en tâche de fond ; nouvelle analyse avec les choix de la prévisualisation (quartiers, rapprochements, choix unique des cautions sans montant reçu) ;
  - `POST /imports/:id/execute` (202) : refusée tant que la prévisualisation a un blocage (`IMPORT_BLOCKED`, avec le message de chaque blocage) ; quota d'unités vérifié avant toute exécution (`QUOTA_EXCEEDED` : « Cet import ajoute 52 unités ; votre formule en permet 10 (0 déjà utilisée)… »), puis de nouveau juste avant l'onglet Unités ;
  - `GET /imports/:id/report` (URL signée de 5 minutes, journalisée) ; `POST /imports/:id/cancel` (202) : dans les 24 heures, sans encaissement sur un bail de l'import.
- **Lecture d'un fichier hostile** (`spreadsheet-reader.ts`, `spreadsheet-worker.ts`) : dans la tâche de fond seulement, dans un fil à part (`worker_threads`, mémoire limitée, arrêté au bout de la durée permise). Avant read-excel-file, chaque fichier XML de l'archive est décompressé sous un budget (`maxOutputLength` de node:zlib) : la taille réelle compte, jamais celle que l'archive annonce. Limites réglables (`IMPORT_*`, `.env.example`) : 50 Mo décompressés, 12 onglets, 5 000 lignes par onglet, 250 000 cellules, 30 secondes ; fichier de 5 Mo au plus. Valeurs seulement : une formule rend sa valeur en cache, jamais son texte. Le fil part du fichier TypeScript depuis les sources (types retirés par Node) et du JavaScript depuis le build (vérifié).
- **Exécution** (`import-executor.ts`, `jobs/imports.processor.ts`, file `imports`) : une transaction par onglet, dans l'ordre des dépendances, chacune dans le contexte d'import (`app.import_job_id`) : la base marque chaque ligne créée et son journal (origine `import`, la personne qui a lancé l'import en acteur). Les écritures passent par les services publics : `OwnersService` (fiches, mandats regroupés, portées), `PropertiesService` (biens et unités, activés s'ils sont situés, état technique), `LeasesService` (locataires, baux validés, comptes de caution, nouvelles méthodes `importDepositReceipt` (D33), `importOpeningBalance`, `cancelImportedLease`, `tenantsForImport`). Le compte rendu d'un onglet est validé dans sa transaction : rejouée par BullMQ, la tâche saute les onglets validés (aucun doublon). Un refus imprévu d'un service ou de la base annule tout l'onglet et ses dépendants ne s'exécutent pas ; une panne remonte et la tâche est rejouée ; après la dernière tentative, l'import passe « échoué ».
- **Rapport** : classeur écrit par la plateforme, cellules neutralisées (`importReportRows`), jamais de formule.
- **Annulation** : une transaction qui passe l'import « annulé » puis annule ses baux (échéances abandonnées, versements repris contre-passés), archive ses unités, biens, locataires et propriétaires, révoque ses mandats ; les fiches existantes rattachées ne sont pas touchées ; rien n'est supprimé.
- **Fichier d'origine conservé 90 jours** : tâche du jour (00:40 UTC) ; migration 0026 (`expired_import_files`, `SECURITY DEFINER`, identifiants seulement, comme `due_lease_organizations`) ; le fichier est effacé du stockage, la ligne de l'import reste, sans sa prévisualisation ; l'exécution n'est plus possible.
- **Échéancier** : le changement de loyer (`changeRent`, `rentChangeBlocker`) et la sortie (`exitDuesPlan`) ignorent l'échéance « Solde antérieur » (point noté à l'étape 2) ; elle reste due et s'impute la première (premier reçu du test : le solde d'ouverture payé).
- **`packages/shared`** : `imports.ts` (schémas des routes et vues), permission `import.run`, `RentDueView.kind` ; plan : bien activé seulement s'il est situé (sinon brouillon, avec un avertissement), unité activée avec son bien, bail réservé refusé sur une unité qui ne peut pas être active ; `detectSheetFromHeaders` (onglet d'un CSV) ; `importCancellable`.
- **Tests** : `spreadsheet-reader.test.ts` (10 : registre et CSV lus, formules, bombe de 64 Mo refusée en moins de 10 secondes même quand l'archive ment sur sa taille, fichier trop gros, illisible, trop d'onglets, de lignes, de cellules, analyse trop longue), `workbooks.test.ts` (4 : modèle, listes cachées et déroulantes, bailleur particulier, rapport neutralisé), `imports.int.test.ts` (21 : modèle, permissions et interrupteur, bascule future ; registre fictif de bout en bout jusqu'au premier reçu le jour même ; journal ; unités occupées et libres « à remettre en état », alerte « contrat non signé », échéances à partir de la bascule ; rapport ; annulation refusée après un encaissement ; accès croisé ; quota ; rejeu après une coupure ; échec imprévu d'un onglet ; bombe envoyée par l'API ; 1 000 lignes : 12 secondes en local, envoi et analyse compris ; annulation complète ; rapport neutralisé de bout en bout ; échéancier ; fichier effacé à 90 jours), `import-plan.test.ts`, `import-template.test.ts`.
- **Écart relevé et corrigé pendant l'étape** : sur le contrôleur, `@RequiresFeature` placé sous `@OrganizationScoped` vérifiait la fonctionnalité avant que l'organisation ne soit connue (les décorateurs s'appliquent de bas en haut) ; ordre inversé, test de l'interrupteur coupé au vert.
- **Pour l'étape 4a** : écrans du parcours (envoi avec la date de bascule, prévisualisation et ses choix, exécution, rapport, annulation), « Contrats à déposer », signal de fiche en double ; `rent_dues.kind` et `leases.original_ends_on` synchronisés vers l'appareil.
- **Corrections de tests après le commit rouge** (aucune attente affaiblie) : les lectures SQL de `imports.int.test.ts` filtrent l'organisation, car le rôle des migrations est superutilisateur en local et passe outre la RLS (l'isolement reste prouvé par l'API, 404 côté B, et par les tests SQL de l'étape 2 avec `app_api`) ; la réponse d'un encaissement est lue comme `{ payment, receipt }` ; `permissions.test.ts` attend `import.run` pour la gestion (matrice exacte par rôle).

### Étape 4a : écrans du parcours, « Contrats à déposer », fiche en double
- **Tests écrits d'abord, rouges** (f711881), puis le code.
- **Écrans** (`apps/web/src/routes/app/import/`), direction, gestion et bailleur (`import.run`), fonctionnalité `imports.excel` (`FeatureGate`, le serveur le vérifie de toute façon), entrée « Import Excel » dans la navigation :
  - `/app/import` : modèle à télécharger (onglets du type d'organisation) ; envoi avec la date de bascule (le 1er du mois en cours par défaut, jamais dans le futur ; en `calendar_full_first`, seulement le 1er d'un des douze derniers mois, et l'écran dit pourquoi) ; le fichier part directement au stockage par l'URL signée, puis l'analyse est demandée ; imports précédents. **En ligne seulement**, dit à l'écran ; hors connexion, l'envoi est désactivé.
  - `/app/import/[id]` : l'écran relit l'import tant que le serveur travaille. Prévisualisation par onglet (lignes, à créer, erreurs, écartées, avertissements ; tableau sur ordinateur, cartes ailleurs), lignes par onglet (erreurs, puis lignes écartées en cascade, puis avertissements, chacune avec son message « Ligne N de Onglet, colonne X : … »), « N baux ont un solde antérieur, ils apparaîtront dans les impayés », blocages. Choix : un seul pour toutes les cautions sans montant reçu (« versée en entier » ou « à compléter »), quartier pour chaque orthographe inconnue (suggestions d'abord, puis tout le référentiel, ou « sans quartier » : bien en brouillon), fiche existante ou nouvelle fiche ; « Appliquer mes choix et revérifier » relance l'analyse. « Lancer l'import » reste désactivé tant qu'un blocage ou un choix non appliqué reste. Après l'exécution : compte rendu par onglet, rapport téléchargé (URL signée), lien « Contrats à déposer », annulation avec motif pendant 24 heures (refusée avec le motif du serveur après un encaissement ; attente bornée à 2 minutes).
  - `/app/import/contrats` : baux créés par un import, en vigueur, en préavis ou réservés, sans contrat du bail signé ni scan signé (`contractsToDeposit`, lecture locale) ; un scan à la fois, par la route des documents (bail signé scanné, rattaché au bail), enregistré « signature manuscrite, scan déposé » par le serveur (D21).
- **Signal « Une autre fiche porte ce numéro »** (dette du lot 10 ter) : `SamePhoneNotice` sur la fiche d'un locataire et sur celle d'un propriétaire, lien vers chaque autre fiche active de l'organisation au même numéro (même nom : doublon probable ; nom différent : colocataire ou parent), lecture locale (`otherRecordsWithSamePhone`), aucune fusion.
- **Synchronisation** (`docs/SYNC.md`) : `rent_dues.kind`, `leases.original_ends_on` et `leases.import_job_id` dans les deux flux (gestion et agent de terrain) et dans le schéma local ; `import_jobs` jamais synchronisée (test). Fiche du bail : « Solde antérieur » dans l'échéancier, « Fin prévue à l'origine » d'un bail échu importé à durée indéterminée. `LeaseView` porte `originalEndsOn` et `importJobId`.
- **Reçu** : une imputation sur l'échéance « Solde antérieur » s'écrit « Solde antérieur (du … au …) », jamais « Loyer du … au … », sur le reçu émis (`receiptObject`, période `openingBalance`) comme sur le reçu provisoire de l'appareil. Les reçus déjà émis ne changent pas (instantané).
- **Décompte de sortie** : le « Solde antérieur » n'est plus proposé comme mois d'un accord d'imputation sur loyer (c'est un impayé ; le serveur refusait déjà un mois commencé).
- **Écart relevé et corrigé** : l'annulation du registre fictif échouait en tâche de fond. Un bien importé sans quartier reconnu reste en brouillon, et la contrainte `properties_located` du lot 07 exigeait un bien situé pour tout statut autre que brouillon, donc aussi pour l'archiver. **Migration 0027** : un bien situé est exigé pour un bien actif seulement ; activer un bien exige toujours sa commune et son quartier. Test d'intégration ajouté d'abord en rouge (annulation d'un import dont le bien est resté sans quartier).
- **Dépendance de test** : `read-excel-file` 9.3.20 (version exacte, la bibliothèque validée à l'étape 0) en dépendance de développement de `apps/web`, pour relire le modèle et le rapport téléchargés dans Playwright.
- **Tests** : `lib/imports/views.test.ts` (dates de bascule, fichier, état, lignes par onglet, contrats à déposer), `profiles.test.ts`, `leases/views.test.ts`, `payments/views.test.ts`, `receipts.test.ts`, `sync-streams.int.test.ts`, `imports.int.test.ts` ; `e2e/import.spec.ts` : registre fictif sur téléphone, tablette et ordinateur sans débordement (modèle, envoi, prévisualisation exacte, exécution refusée sans le choix des cautions, quartier corrigé, import, rapport, « Solde antérieur » sur le bail, **premier reçu le jour même**, annulation refusée après l'encaissement, scan déposé dans « Contrats à déposer », fiche au même numéro) ; annulation sans encaissement ; seulement le 1er du mois en `calendar_full_first` ; bailleur particulier (modèle sans Propriétaires) ; hors connexion.
- **Navigation** : « Import Excel » ajouté aux listes exactes des menus de `coque.spec.ts` et de `profiles.test.ts` (direction, gestion, bailleur ; ni lecture ni agent de terrain).
- **Séquence complète** : lint, typecheck, `pnpm test` (shared 708, web 153, API 118 unitaires et 710 d'intégration) et Playwright complet (167 tests) au vert.
- **Pour l'étape 4b** : fichier libre sur une seule feuille (correspondance des colonnes à la main : glisser sur ordinateur, liste sur téléphone), `mapping` de `POST /imports/:id/analyze`.

### Étape 4b : fichier libre sur une seule feuille
- **Tests écrits d'abord, rouges** (685754e), puis le code.
- **Principe** (plan validé : « Fichier libre sur une seule feuille ») : un registre tenu sur une seule feuille, une ligne par logement, le propriétaire et le bien répétés. La personne relie les colonnes de sa feuille à des champs de plusieurs onglets du modèle à la fois, et donne une **valeur commune** aux champs absents de son fichier ; l'analyse répartit la feuille dans les sept onglets du modèle, puis le plan d'import et l'exécution sont ceux du modèle, sans rien de plus.
- **`packages/shared/import-single-sheet.ts`** (fonctions pures) :
  - `singleSheetTargets` : les champs proposés ; les références entre onglets (propriétaire d'un bien, bien d'une unité, unité et locataire d'un bail, bail d'une caution ou d'un solde) ne sont jamais demandées, elles se déduisent des lignes. Bailleur particulier : ni propriétaire ni mandat.
  - Valeur commune permise pour les listes, oui ou non, pourcentages et nombres entiers, et pour le nom et le téléphone du propriétaire, le nom, la commune et le quartier du bien, les dates du mandat et la commission en montant ; jamais pour ce qui change à chaque ligne (libellé, locataire, téléphone, dates du bail, loyer, caution).
  - `suggestSingleSheetMapping` : correspondance proposée d'après les en-têtes (règles et en-têtes courants du modèle) ; une colonne qui pourrait servir deux champs différents (« Contact ») n'est pas proposée, la personne choisit ; le loyer et les charges valent pour l'unité et pour le bail.
  - `singleSheetMissing` : champs obligatoires des groupes utilisés (locataires et baux seulement si une colonne de locataire est reliée ; cautions et soldes s'ils ont leur colonne).
  - `singleSheetImport` : une fiche par propriétaire (même nom et même téléphone, à la casse et aux accents près), par bien (même propriétaire, même nom), par locataire ; une unité par bien et libellé ; un bail, une caution, un solde d'ouverture par ligne qui nomme un locataire. Les numéros de ligne restent ceux du fichier (une répétition laisse une ligne vide, ignorée). `relabel` récrit les messages du plan : « Ligne 7 de Feuil1, colonne Contact : … », « valeur commune « Début du mandat » », et « (ligne 7) » au lieu du nom d'un onglet que le fichier n'a pas.
  - `fileSheetPreview` : en-têtes, trois lignes d'exemple (textes courts), nombre de lignes, suggestion.
- **API** : `POST /imports/:id/analyze` accepte `mapping: { single: { sheet, columns, constants } }` (`singleSheetMappingSchema`, remplace le schéma par onglet de l'étape 3, sans usage). Prévisualisation : `fileSheets` quand aucun onglet du modèle n'est reconnu (ou la feuille déjà choisie) ; blocages `NOTHING_TO_IMPORT` et `MAPPING_INCOMPLETE` (champs nommés) ; la vue de l'import rend sa `mapping` ; le journal de l'analyse la garde.
- **Écran** (`ColumnMapping.svelte`, sur la page de l'import) : colonnes du fichier avec un exemple ; champs par onglet (obligatoires et courants d'emblée, les autres sous « Autres champs ») ; sur ordinateur, une colonne se **glisse** vers un champ, les colonnes restant visibles à côté des champs ; sur tous les appareils, chaque champ a sa **liste** des colonnes ; valeur commune par liste ou par champ de saisie ; champs encore manquants nommés ; « Appliquer la correspondance et revérifier ». Ensuite, la prévisualisation et les choix habituels.
- **Registre libre de test** (`apps/api/test/fixtures/imports/registre-libre.ts`, écrit en `registre-libre.xlsx` par `generate-import-fixtures.mjs`) : une feuille, huit logements, trois propriétaires dont un écrit de deux façons, un locataire dans deux logements, un logement libre, un téléphone faux.
- **Tests** : `import-single-sheet.test.ts` (8), `imports.int.test.ts` (3 : aucun onglet reconnu, correspondance incomplète, import du registre libre), `single-sheet.test.ts` (web, 3), `e2e/import.spec.ts` (téléphone par les listes, ordinateur en glissant, jusqu'à l'import terminé).
- **Écart corrigé pendant l'étape** : sur ordinateur, glisser une colonne vers un champ plus bas dans la page échouait (la page défilait pendant le glisser) ; les colonnes sont désormais dans un panneau fixe à côté des champs, meilleur aussi pour la personne.

### Lot 11 : tests attendus et critères d'acceptation
Tests attendus :
- [x] Fichier du modèle rempli : tout est importé, baux actifs, unités occupées, échéances générées, soldes d'ouverture corrects : `imports.int.test.ts` (« registre fictif » : exécution, unités occupées calculées et libres « à remettre en état », échéances à partir de la bascule, solde d'ouverture payé en premier), `import-plan.test.ts` (« registre complet du modèle »), `e2e/import.spec.ts` (trois appareils).
- [x] Fichier avec erreurs : prévisualisation exacte (`registre-fictif.test.ts` : exactement quatre erreurs et les lignes écartées en cascade ; `imports.int.test.ts` : erreurs avec la ligne et la colonne ; `e2e/import.spec.ts` : quatre lignes en erreur à l'écran) ; aucun import partiel dans un onglet en erreur (`imports.int.test.ts` : « échec imprévu d'un onglet : rien de lui (une transaction), ses dépendants non exécutés »).
- [x] Normalisation des montants, téléphones et dates (tableau de cas) : `import-values.test.ts` (montants, téléphones E.164, dates jj/mm/aaaa, aaaa-mm-jj et numéros de série Excel), `import-csv.test.ts`.
- [x] Doublons et rapprochements détectés : `import-plan.test.ts` (« doublons et rapprochements », « quartiers : référentiel du lot 07, suggestions ») ; même numéro et même nom proposé comme fiche existante, autre nom importé avec un avertissement ; signal « Une autre fiche porte ce numéro » (`same-phone.test.ts`, `e2e/import.spec.ts`) ; fichier libre : répétitions réunies (`import-single-sheet.test.ts`).
- [x] Quota dépassé : refus avant exécution : `imports.int.test.ts` (« quota d'unités dépassé : refus avant toute exécution, message clair »).
- [x] Annulation d'import dans les 24 heures ; refusée après un encaissement : `imports.int.test.ts` (annulation complète, rien de supprimé ; refus après un encaissement ; bien resté sans quartier), `imports-db.int.test.ts` (règles de la base), `e2e/import.spec.ts` (annulation sans encaissement ; refus à l'écran après le premier reçu).
- [x] Accès croisé : un import de A ne crée jamais rien dans B : `imports.int.test.ts` (« accès croisé »), `imports-db.int.test.ts` (import_jobs et identifiant de l'import, avec le rôle `app_api`).
- [x] Fichier de 1 000 lignes importé en moins de 60 secondes : `imports.int.test.ts` (« performance » : environ 12 secondes en local, envoi et analyse compris).

Critères d'acceptation :
- [ ] Le porteur importe le registre réel (anonymisé) d'une agence pilote et émet le premier reçu le jour même : **à faire avec la première agence pilote**. Ce qui est prêt pour cet essai : le parcours complet sur le registre fictif (cinquante baux et les désordres d'un vrai registre), jusqu'au premier reçu le jour même, est vérifié par `imports.int.test.ts` et, à l'écran, sur téléphone, tablette et ordinateur, par `e2e/import.spec.ts` ; un registre tenu sur une seule feuille s'importe aussi (étape 4b).
- [x] Chaque message d'erreur dit la ligne, la colonne et quoi corriger, en français simple : `import-rows.ts` (« Ligne 14 de Locataires, colonne Téléphone : 8 chiffres attendus, par exemple 70 12 34 56. »), `import-values.test.ts`, `import-plan.test.ts`, `e2e/import.spec.ts` (chaque ligne en erreur à l'écran suit « Ligne N de Onglet, colonne X : … ») ; fichier libre : la feuille et la colonne du fichier (`import-single-sheet.test.ts`).
- [x] Journal des lots mis à jour.

Définition de « terminé » (`CLAUDE.md` §7) :
- [x] `pnpm lint`, `pnpm typecheck` et `pnpm test` sans erreur ni test désactivé.
- [x] Tests d'accès croisé pour chaque nouvelle table (`import_jobs` : `imports-db.int.test.ts`, `imports.int.test.ts`).
- [x] Règles du §5 concernées couvertes : cloisonnement (1), montants entiers (2, normalisation), paiement jamais supprimé (3 : annulation par contre-écriture `received_cancelled`, rien de supprimé), journal (4 : origine `import`), occupation calculée (13), caution (14 et D33 : versement d'import sans encaissement, accepté par la base seulement pour l'import en cours), aucune information d'une organisation à une autre (15).
- [x] Migrations 0025 à 0027 appliquées sur une base vide (base de test recréée à chaque exécution) et sur une base du lot 10 ter remplie (`migration-0025.int.test.ts`, qui applique toutes les migrations suivantes).
- [x] Écrans vérifiés par Playwright sur téléphone, tablette et ordinateur, sans débordement sur téléphone (`e2e/import.spec.ts` ; fichier libre sur téléphone et ordinateur, la tablette ayant la même forme que le téléphone pour la correspondance).
- [x] Aucune fonctionnalité hors périmètre (import depuis d'autres logiciels, historique des paiements, photos : non faits).
- `.env.example` : à jour depuis l'étape 3 (`IMPORT_MAX_UNCOMPRESSED_BYTES`, `IMPORT_MAX_SHEETS`, `IMPORT_MAX_ROWS`, `IMPORT_MAX_CELLS`, `IMPORT_ANALYSIS_TIMEOUT_MS`), vérifié : chaque variable lue par `apps/api/src/config/env.ts` y figure.

Questions ouvertes et dette :
- **Valeurs communes du fichier libre** (étape 4b) : la liste des champs qui acceptent une valeur commune est un choix technique proposé au porteur (PR de l'étape 4b), modifiable en un seul endroit (`import-single-sheet.ts`).
- **Durée de la tâche Playwright en CI** : 7 à 9 minutes de tests pour une limite de 20 minutes ; une installation lente du runner a déjà fait dépasser la limite une fois (PR de l'étape 4a, relancée). À surveiller ; relever la limite si cela se reproduit.
- Le titre du lot reste « en cours » jusqu'au lancement du lot suivant par le porteur, comme aux lots précédents ; le critère du registre réel reste à cocher avec la première agence pilote.

### Réponses du porteur aux questions ouvertes du lot 11 (23/11/2026)
1. **Valeurs communes du registre sur une seule feuille** : la liste de l'étape 4b est validée, avec une exclusion. Le solde d'ouverture, le montant reçu de la caution et l'avance ne prennent **jamais** de valeur commune, même s'ils sont des nombres : un même arriéré, une même caution reçue ou une même avance sur toutes les lignes serait une erreur silencieuse. Fait dans `import-single-sheet.ts` (`NEVER_CONSTANT`) : ces champs n'offrent pas de valeur commune à l'écran, et une valeur commune envoyée quand même à l'API pour eux (ou pour tout champ qui n'en accepte pas) est ignorée, à l'import comme dans le calcul des champs manquants. Test écrit d'abord en rouge (`import-single-sheet.test.ts`).
2. **Limite de temps de la CI** : job Playwright porté de 20 à 30 minutes (`.github/workflows/ci.yml`).
- Le lot 12 sera fait dans une nouvelle session.

## Lot 12 — Vitrine publique, annonces et prospects — terminé

Prompt : `prompts/lot-12-vitrine-annonces.md`.

### Étape 0
- CI de `main` verte sur la fusion de la PR 73 (exécution 159, commit `c72cf2e`).
- Titre du lot 11 : « en cours » remplacé par « terminé » (lot 12 lancé par le porteur le 23/11/2026) ; le critère du registre réel reste à cocher avec la première agence pilote.
- Décision **D34** ajoutée à `docs/DECISIONS.md` (vente : exception à la règle 7, réservée aux agences vérifiées) ; phrase de la règle 7 de `CLAUDE.md` proposée au porteur, non appliquée avant sa validation.
- Exception à `docs/UX.md` §3 écrite dans `docs/UX.md` : la vitrine sans JavaScript est un seul arbre mis en page par CSS.
- Question ajoutée aux questions ouvertes de `docs/DECISIONS.md` : durée de conservation des coordonnées des prospects (juriste, lot 13).

### Constats avant le plan
- **Vente** : les mandats du lot 06 la couvrent déjà. Type `sale` avec `can_publish`, portée « bien entier » (`mandate_scopes.unit_id` vide) ; le bien porte `operation` (`rent`, `sale`, `both`) et ses documents fonciers déclarés. Aucun type de mandat ajouté.
- Permissions `listing.publish` (direction, gestion) et `lead.manage` (direction, gestion, agent de terrain), et les quatre clés d'interrupteurs du lot, existent depuis les lots 03 et 04.

### Plan validé et réponses du porteur (23/11/2026)
Règles métier :
1. **Vente** :
   - seules les **agences vérifiées** publient une vente, avec un mandat `sale` en vigueur, `can_publish`, sur une portée « bien entier ». Un bailleur particulier ou une agence non vérifiée ne publie que des locations ; motif dans la liste de ce qui manque : « La vente est réservée aux agences vérifiées » ;
   - un bien dont des unités sont louées peut être mis en vente, affiché « Vente occupée », sans aucun détail sur les baux ni les locataires ;
   - exception à la règle 7 (unité disponible) : décision D34.
2. **Suspension** : une annonce suspendue (« Loué », « Indisponible ») est retirée automatiquement au bout de 30 jours. Si l'unité redevient disponible, la republication se fait à la main. Seul le retour de l'interrupteur `listings.publication` rétablit automatiquement les annonces.
3. **`pending_review`** : les quelques secondes de préparation des photos et de l'image Open Graph, après la demande de publication.
4. **Bailleur particulier** : « Proposé directement par le propriétaire », sans nom ni page agence. Son numéro n'est affiché (Appeler, WhatsApp) **qu'avec son accord** : case à cocher à sa première publication, « Mon numéro sera visible sur l'annonce », journalisée et modifiable. Sans accord, formulaire de contact seul.
5. **Prospects** : l'agent de terrain ne voit que les prospects qui lui sont affectés ; le profil lecture n'en voit aucun. Aucune durée d'effacement pour l'instant (question pour le juriste au lot 13).
6. **Emplacement exact** : le point, oui ; le repère (« derrière la pharmacie ») jamais.
7. **Prix et conditions** : prix prérempli avec le loyer de l'unité, modifiable, avertissement si les deux diffèrent. Les charges, la caution et l'avance sont **toujours** affichées sur une annonce de location, avec le total à réunir pour entrer dans le logement.

Choix techniques :
8. **Profil « 3G »** : celui de Lighthouse mobile (aller-retour 150 ms, 1,6 Mbit/s en réception, 750 kbit/s en envoi, processeur ralenti 4 fois). Le profil « Fast 3G » de DevTools (aller-retour 562,5 ms, 1,44 Mbit/s) n'est pas retenu : sur une connexion neuve, résolution du nom, connexion TCP et poignée de main TLS coûtent déjà environ trois allers-retours, soit 1,7 seconde avant le premier octet du HTML ; 2,5 secondes seraient inatteignables pour tout site HTTPS, quel que soit le poids de la page.
9. **Organisation** : `public_slug` et `public_presentation`, modifiables par le directeur. Les mots réservés des routes (`app`, `espace`, `admin`, `annonce`…) sont refusés ; un changement d'adresse redirige l'ancienne en 301.
10. **`showcase_listings`** (projection publique) lisible par tous. Un test compare la liste de ses colonnes à une liste autorisée écrite dans le test : toute nouvelle colonne doit y être ajoutée exprès.
11. **Vitrine sans JavaScript** : un seul arbre mis en page par CSS ; exception à `docs/UX.md` §3, écrite dans ce document et limitée à la vitrine.
12. **`lighthouse` 13.6.0** (Apache-2.0) en dépendance de développement, dans un job CI séparé.
13. **Publication en ligne seulement**, comme les contrats.
14. **Police à empattement** : Source Serif 4 (OFL-1.1), une graisse, caractères latins, woff2 versionné avec sa licence.
15. **Tuiles de la carte** : tuiles pré-rendues sur notre stockage en production (principe validé).
- Carte de saisie du point GPS (dette du lot 07) : hors périmètre.

Ajouts du porteur :
- **Annonce suspendue ou retirée (410)** : la page dit « Ce logement n'est plus disponible » (ou « Loué »), avec un lien vers les autres annonces de l'organisation et vers la recherche. Un lien partagé sur WhatsApp ne finit jamais sur une page vide.
- **Formulaire de contact** : sous le bouton, « Vos coordonnées seront transmises à <organisation> pour répondre à votre demande. »
- **Bouton WhatsApp** : ne crée aucun prospect au simple clic ; un échange WhatsApp devient un prospect seulement s'il est noté à la main.

### Règle 7 de `CLAUDE.md` (validée par le porteur, 23/11/2026)
- Phrase ajoutée à la fin de la règle 7, avec deux corrections du porteur : le libellé est « Vente occupée » (et non « Vendu occupé », qu'un visiteur lirait comme un bien déjà vendu), remplacé partout (`CLAUDE.md`, D34, journal, puis `fr.ts`) ; les autres conditions (au moins 3 photos, `listings.publication` active) restent exigées pour une vente.

### Étape 1 : règles pures (`packages/shared/src/listings.ts`)
- Règle 7 de `CLAUDE.md` complétée (commit à part, phrase validée par le porteur) ; libellé « Vente occupée ».
- **Publication** : `publicationBlockers` donne ce qui manque, dans un ordre stable : interrupteur, vente réservée aux agences vérifiées, mandat (location : gestion locative, mise en location ou bailleur, avec `can_publish` ; vente : mandat `sale` sur le bien entier), bien actif, à vendre et localisé, unité active, libre (ou en préavis) et prête, 3 photos, prix. Les trois contrôles de l'unité sont comparés à `isAvailable` sur les 48 combinaisons. `publicationWarnings` : prix différent du loyer (jamais bloquant).
- **Disponibilité affichée** : « Libre le » lendemain de la fin du bail d'une unité en préavis ; « Vente occupée » dès qu'une unité du bien a un bail.
- **Statut** : `internal` → `pending_review` → `published` ; `suspended` puis `archived` ; une annonce retirée ne revient jamais (une nouvelle publication crée une nouvelle annonce). Quatrième dimension de l'unité (`unitListingStatus`).
- **Synchronisation automatique** (`reconcileListing`) : suspension avec une cause (« Loué » l'emporte sur « Indisponible », puis mandat, vérification, photos) ; retrait au bout de 30 jours ; jamais de remise en ligne. L'interrupteur ne change pas l'état : `showcaseVisible` masque.
- **Emplacement publié** : point du bien seulement en précision « exacte », sinon centre du quartier ou de la commune ; jamais le repère.
- **Adresses** : référence `ZG-XXXXXX` (alphabet de Crockford, sans I, L, O, U), `/annonce/<titre>-<référence>` retrouvée par la référence ; adresse publique de l'organisation avec ses mots réservés ; lien WhatsApp pré-rempli.
- **Recherche** : paramètres en français, tolérants (une valeur invalide est ignorée), forme canonique, curseur base64url vérifié, clé de cache versionnée. En-têtes de cache et pages à purger.
- **Prospects** : statuts (on avance, on rouvre un prospect clos, jamais de retour à « nouveau »), formulaire de contact (champ piège, 3 secondes au moins, jeton de 6 heures au plus), doublon sur 24 heures, prospect noté à la main (WhatsApp ou appel seulement).
- Tests : 70 dans `listings.test.ts`, écrits d'abord en rouge. `pnpm lint` et `pnpm typecheck` verts ; `pnpm test` vert sauf les 17 tests qui exigent Gotenberg et SeaweedFS, absents de cette session (sans Docker) et lancés par la CI.

### Réponse du porteur après l'étape 1 (23/11/2026)
- **Total à réunir pour entrer** (Q16) : avec une avance, caution + avance × (loyer + charges) ; sans avance, caution + un mois (loyer + charges), libellé « dont le premier mois » (le premier loyer tombe quelques jours après l'entrée). Mention sous le total : « Hors premier mois incomplet éventuel et hors frais d'agence ». Aucun champ pour les frais d'entrée ; question ajoutée pour le juriste au lot 13 (`docs/DECISIONS.md`) et à la liste d'après le lot 14 (`docs/LOTS.md`).
- **Conséquence** : caution et avance (0 accepté) sont exigées pour publier une location, puisqu'elles sont toujours affichées (`MOVE_IN_TERMS_MISSING`). Effacées plus tard sur l'unité, elles ne suspendent pas l'annonce : la vitrine affiche « À demander » sans total.
- « Libre le » au lendemain de la fin du bail, et annonce suspendue à la sortie puis republiée à la main une fois l'unité prête : confirmés.
- `moveInTotal` (`listings.ts`), tests écrits d'abord en rouge : avec avance, sans avance, sans charges, format FCFA du total.

### Étape 2 : migration 0028, synchronisation en lecture, tests SQL
- Commencée par le total à réunir (Q16, commits à part, tests d'abord en rouge).
- **Migration `0028_listings`** :
  - `organizations` : `public_slug` (format, mots réservés, même liste que `RESERVED_PUBLIC_SLUGS`, unique), `public_presentation`, `public_phone_visible` (accord du bailleur, faux par défaut) ; `organization_public_slugs` garde toutes les adresses portées (redirection 301, jamais reprise par une autre organisation), écrite par la base seule, agences seulement ;
  - `listings` : cible (unité pour une location, bien entier pour une vente), référence `ZG-XXXXXX` unique, prix entier, précision de l'emplacement ; machine d'états tenue par la base (mêmes passages que `LISTING_TRANSITIONS`), dates d'état posées par elle, 3 photos prêtes pour demander la publication, prix exigé hors état interne ; une seule annonce non retirée par unité et par bien à vendre ; retirée, elle ne change plus ; jamais supprimée ;
  - `listing_photos` : photos prêtes de la cible (l'unité ou les parties communes pour une location ; le bien et ses unités pour une vente), 15 au plus, seul l'ordre change ;
  - `leads` : né « nouveau », statuts de `LEAD_TRANSITIONS`, formulaire sans auteur et sur une annonce, noté à la main par un membre qui suit les prospects, affecté à un membre actif (direction, gestion ou agent de terrain), annonce, source et auteur figés, jamais supprimé ;
  - `showcase_listings` : projection publique, seules les colonnes publiques ; écrite dans le contexte de l'organisation, lisible par tous quand elle est visible (`public_read`), aucun accès du back-office, jamais synchronisée ;
  - `showcase_organizations()` et `showcase_organization_by_slug()` (`SECURITY DEFINER`) : nom, adresse, présentation, badge et logo d'une agence ; jamais le nom ni la page d'un bailleur, son numéro seulement avec son accord ; adresse ancienne ou actuelle ; `listing_organizations()` pour la tâche de nuit (identifiants seulement).
- **Synchronisation** (`docs/SYNC.md`) : `listings` et `listing_photos` (direction, gestion, lecture ; agent de terrain : ses unités) ; `leads` dans deux streams, `organization_leads` (direction, gestion) et `assigned_leads` (agent de terrain, recherche indexée par la personne) ; jamais le profil lecture ; colonnes publiques de l'organisation. Schéma local identique à celui que déduit PowerSync.
- **Tests** : `listings-db.int.test.ts` (23 tests : listes fermées comparées à `packages/shared`, accès croisé A/B en lecture, modification et référence sur les quatre tables, règles de chaque table, colonnes de la projection comparées à une liste autorisée, adresse publique et ce que la vitrine voit d'une organisation), `migration-0028.int.test.ts` (base du lot 11 remplie), `sync.int.test.ts` et `sync-streams.int.test.ts` (prospects jamais au profil lecture ni hors de leurs deux streams, projection jamais synchronisée).
- Le flux PowerSync contre le vrai service (`e2e/sync.spec.ts` : A ne reçoit ni annonce ni prospect de B, le profil lecture aucun prospect) vient à l'étape 3, quand l'API crée annonces et prospects.

### Étape 3a : annonces côté organisation, l'annonce suit l'unité
- **Routes** (`/listings`, direction et gestion, `listings.publication` sur la création, la modification et la publication ; le retrait reste possible l'interrupteur coupé) : liste, fiche, ce qui manque (`/check`), création à l'état interne, modification (titre, description, prix, précision, photos et ordre), demande de publication (409 `PUBLICATION_BLOCKED` avec la liste de ce qui manque), retrait définitif. Image Open Graph publique sous `/media/og/<clé>.jpg`.
- **Préparation** (worker) : conditions revérifiées ; image Open Graph JPEG 1200 × 630 tirée de la variante de 1600 px de la première photo (150 Ko au plus, sans métadonnées), puis mise en ligne ; sinon retour à l'état interne, avec ce qui manque au journal.
- **L'annonce suit l'unité** (migration `0029`, file durable, décision du porteur ci-dessous) : des déclencheurs sur les baux, unités, biens, photos, mandats, portées et organisations écrivent une ligne dans `listing_changes` (organisation, unité ou bien concerné, motif) **dans la même transaction**, seulement si l'organisation a une annonce vivante, quel que soit le chemin de l'écriture (route, appareil, import, tâches de nuit, back-office). Le worker vide la file au démarrage, toutes les 5 secondes, et aussitôt réveillé par `pg_notify('listings_changed')` (réveil seulement) ; il réconcilie chaque organisation dans son propre contexte (suspension avec sa cause, ligne publique retirée, pages purgées) et marque les lignes traitées dans la même transaction (`skip locked` entre workers, jamais supprimées). Un changement d'interrupteur arrive par Redis (`ziga:features:changed`) : passe sur toutes les organisations qui ont une annonce. Passe périodique (10 minutes) et passe de nuit (00:30 UTC) : retrait au bout de 30 jours, préparation relancée si elle a été perdue, filet de sécurité.
- **Projection publique** écrite par le moteur (`listings-engine.ts`) : seules les colonnes publiques ; masquée (sans changer l'état de l'annonce) quand l'interrupteur est coupé ou l'organisation suspendue ; vente : pièces additionnées, « Vente occupée », documents déclarés ; location : conditions d'entrée, « Libre le ».
- **Purge du CDN** : interface `CdnPurger`, implémentations `console` et `memory` (`CDN_PURGER`) ; tâche de purge retentée (8 essais) ; version de la vitrine dans Redis (`ziga:showcase:version`) pour le cache des résultats (étape 3b).
- **Organisation** : `GET` et `PUT /organization/public-page` (directeur, agences seulement), `PUT /organization/public-phone` (accord du bailleur, journalisé, modifiable ; aussi donné à la publication).
- **Modules** : lectures par transaction ajoutées aux services publics (`PropertiesService.listingTargets` et `readyPhotos`, `OwnersService.publishingScopes`, `OrganizationsService.listingProfile`, sorties en préavis inscrites par le module leases dans `UnitOccupancy`) ; tables du module réservées (ESLint et test d'architecture).
- **Tests** (`listings.int.test.ts`, 15 tests, API et worker dans le même processus, purge `memory`) : publication refusée pour chaque condition, avec son motif (mandat, photos, prix, unité à remettre en état, occupée, caution ; vente : agence non vérifiée, bailleur, bien non à vendre ; interrupteur) ; mise en ligne, image Open Graph, ligne publique, purge, journal ; unité en préavis publiable avec sa date ; « à remettre en état », bail signé, mandat révoqué : suspendue, retirée de la vitrine, cache purgé ; retrait au bout de 30 jours ; retrait à la main ; interrupteur coupé pour A seulement, puis rouvert ; accès croisé et rôles ; page publique et accord du bailleur.
- **Écart à signaler** : les déclencheurs de la migration `0029` sont posés sur les tables d'autres modules (validé par le porteur, ci-dessous).

### Réponses du porteur avant la PR de l'étape 3a (28/11/2026)
- **Décision : file durable des changements, à la place d'un simple `pg_notify`.** Une notification est perdue si le worker est arrêté au moment de la validation : un logement loué resterait sur la vitrine jusqu'à la passe de nuit, ce qui casse la promesse « disponibilité toujours exacte ». Les déclencheurs écrivent dans `listing_changes`, table du module `listings` (RLS, clés composites, jamais synchronisée, écrite par la base seule, marquée par le worker, jamais supprimée), dans la même transaction que le changement ; `pg_notify` ne sert que de réveil immédiat ; la tâche de nuit reste le filet de sécurité.
- **Décision : déclencheurs posés sur les tables d'autres modules, acceptés** : ils n'écrivent que dans `listing_changes` et ne lisent que `listings` ; ce n'est pas un accès du code d'un module aux tables d'un autre (CLAUDE.md §4).
- La migration `0029`, pas encore fusionnée, est réécrite (aucune base partagée ne l'a appliquée).
- Tests écrits d'abord en rouge : un bail signé pendant que le worker est arrêté laisse une ligne en attente et l'annonce en ligne ; au redémarrage, l'annonce est suspendue (« Loué »), sa ligne publique retirée, la page purgée, la ligne marquée (`listings.int.test.ts`) ; file écrite seulement pour une organisation qui a une annonce vivante, accès croisé, ni écriture ni suppression à la main, jamais synchronisée (`listings-db.int.test.ts`).
- **Caution et avance obligatoires pour publier une location : validé**, 0 accepté pour les deux ; affichage « Aucune caution » et « Pas d'avance » (vitrine, étape 4a). Tests : publication avec caution et avance à 0 (`listings.int.test.ts`), total à réunir sans caution ni avance (`listings.test.ts`).
- **Branche de sauvegarde** autorisée pour tout le lot : `claude/lot12-sauvegarde` (jamais de PR depuis elle).

### Écart hors périmètre : défaut du lot 10 bis révélé par la date (28/11/2026)
- **Constat** : la tâche du jour ne pouvait pas terminer un bail qui sort le 1er du mois quand l'échéance tombe le 5. La dernière période se raccourcit au jour de sortie (D32), mais sa date d'échéance restait le 5, après la nouvelle fin de période : la contrainte `rent_dues_period` le refuse, et la règle `rent_dues_rules` (migration 0019) interdisait de toucher la date. La tâche échouait pour cette organisation. Révélé par la suite de tests à l'approche du 01/12/2026 (jeu de test « Agence A sortie API ») : trois tests des baux et des encaissements tombaient, la CI de main aurait échoué aussi.
- **Correctif minimal** : `exitDueAdjustments` (`packages/shared`) reprend la date d'échéance de l'échéancier recalculé (`generateRentSchedule` la garde déjà dans la période) ; la tâche du jour l'écrit ; la migration `0030_exit_due_date` accepte seulement une date ramenée à la nouvelle fin de période, jamais plus tard ni ailleurs. Aucune autre règle ne change.
- Tests écrits d'abord en rouge : `tenant-exit.test.ts` (sortie le 1er du mois), `exit-db.int.test.ts` (date ramenée au jour de sortie acceptée ; avant ou après, refusée).

### Étape 3b : vitrine publique (API), formulaire de contact, prospects
- **Routes publiques** (`/public/showcase`, sans compte, lues par le serveur web) : état de la vitrine (`listings.public_showcase`), communes et quartiers, recherche (filtres de `parseShowcaseQuery`, curseur, 20 par page), annonce par son adresse, page d'agence par son adresse (ancienne comprise), plan du site. Vitrine fermée : 503 `SHOWCASE_CLOSED`.
- **Lecture** : seulement la projection publique et les fonctions `showcase_organizations`, `showcase_organization_by_slug` et `showcase_gone` (migration `0031` : pour une annonce déjà publiée qui ne l'est plus, l'organisation, l'opération et « Loué » ou non). Annonce suspendue ou retirée : 410 `LISTING_GONE` avec l'organisation et sa page ; jamais publiée : 404. Location : conditions d'entrée et total à réunir (`moveInTotal`). Bailleur : ni nom ni page, son numéro avec son accord.
- **Cache Redis** : résultats 60 s, annonce et page d'agence 5 minutes, clés versionnées (`ziga:showcase:version`, changée à chaque modification de la projection, à chaque changement signalé par la base et à chaque changement d'interrupteur) ; le jeton du formulaire est ajouté après le cache.
- **Limites de débit** (Redis) : recherche 60 par minute et par adresse IP ; formulaire 5 par 10 minutes et par adresse IP, 3 par jour et par numéro (`SHOWCASE_SEARCH_PER_MINUTE`, `SHOWCASE_CONTACT_PER_IP`, `SHOWCASE_CONTACT_PER_PHONE`). Le serveur web transmet l'adresse du visiteur (`x-ziga-client-ip`) avec sa clé (`SHOWCASE_INTERNAL_KEY`, obligatoire en production) ; sans elle, seule l'adresse de la connexion compte.
- **Formulaire de contact** : jeton signé (`SHOWCASE_FORM_SECRET`, obligatoire en production) lié à la référence, sans cookie (la page reste cachable) ; champ piège et envoi trop rapide : même réponse (202), rien de créé ; jeton expiré ou forgé : 400 `CONTACT_FORM_EXPIRED` ; `leads.contact_form` coupée : pas de formulaire, 403. Le prospect est écrit chez l'organisation de l'annonce (règle 15) ; même numéro sur la même annonce en moins de 24 heures : le message s'ajoute. Le journal ne garde ni le numéro ni le message.
- **Prospects de l'organisation** (`/leads`, `lead.manage`, `leads.contact_form` sur chaque route) : liste, fiche, prospect noté à la main (WhatsApp ou appel), statut, affectation (direction et gestion), notes. L'agent de terrain ne voit et ne suit que les siens. Envoi depuis l'appareil (`PUT`, `PATCH`) par le même service, colonnes limitées.
- **Tests** : `showcase.int.test.ts` (14 tests : recherche et filtres, curseur, limite de débit ; annonce publique sans aucune donnée privée ; 410 et 404 ; bailleur ; vitrine fermée ; page d'agence ; formulaire : prospect chez B jamais vu par A, doublon, champ piège, envoi trop rapide, jeton forgé, limites par adresse IP et par numéro, interrupteur ; prospects : agent de terrain, profil lecture, statuts, envoi depuis l'appareil ; interrupteur de publication) ; `e2e/sync.spec.ts` (flux PowerSync : A ne reçoit ni annonce ni prospect de B, le profil lecture aucun prospect, l'agent de terrain les siens seulement, la vitrine jamais).
- **Limites de débit coupées pour les tests de bout en bout seulement** (demande du porteur) : `SHOWCASE_RATE_LIMITS=off`, que l'API refuse au démarrage avec `NODE_ENV=production`, comme le seed (`env.test.ts`).
- Écart : le garde `@RequiresFeature` posé sur une classe passe avant le contexte d'organisation (il résout alors sans organisation) ; il est posé route par route, comme dans les autres modules.

### Étape 4a : vitrine (pages publiques)
- **Pages** (rendues par le serveur, **sans aucun JavaScript**, `csr = false` dans la mise en page de la vitrine, pages d'erreur comprises) :
  - accueil ;
  - Louer et Acheter (filtres dans un seul formulaire `GET`, repliés derrière « Filtres » sur téléphone et tablette par une case à cocher et `peer-checked`, en colonne sur ordinateur ; exception de `docs/UX.md` §3) ;
  - annonce : galerie en carrousel sur téléphone, mosaïque sur tablette et ordinateur ; prix ; caractéristiques ; conditions d'entrée et total à réunir ; carte du quartier ; carte de contact ;
  - page d'agence ; 410 avec liens vers l'agence et la recherche ; 404 ; maintenance 503 ; plan du site ; `robots.txt`.
- **Contact** :
  - WhatsApp pré-rempli avec la référence ; Appeler ; boutons fixés en bas sur téléphone, carte collante sur tablette et ordinateur ;
  - formulaire avec champ piège et jeton, et la phrase « Vos coordonnées seront transmises à … » ;
  - un clic WhatsApp ne crée aucun prospect.
- **Carte du quartier** : une mosaïque fixe de 3 × 3 tuiles, sans bibliothèque. Elle est dans un `<details>` ; les tuiles ne se chargent qu'à l'ouverture. Elle montre un cercle sur le quartier, ou le point exact si l'organisation l'a choisi, jamais le repère. Mention « © les contributeurs d'OpenStreetMap » et lien vers la carte complète. Adresse des tuiles : `PUBLIC_MAP_TILES_URL`.
- **Aperçu WhatsApp** : `og:image` en adresse absolue, JPEG 1200 × 630 de 150 Ko au plus ; prix et quartier dans le titre et la description.
- **Cache** : en-têtes de `SHOWCASE_CACHE_CONTROL` posés par les pages et par `hooks.server.ts` pour 410, 404, 503 (avec `Retry-After`) et 502.
- **Police des titres** : Source Serif 4 (OFL), un seul poids, latin, 21,5 Ko, dans le dépôt avec sa licence.
- **Mesures** :
  - **JavaScript** : aucun sur les pages de la vitrine (0 Ko, budget 100 Ko).
  - **Affichage principal** : environ 1,7 s sur une annonce. Profil de Lighthouse mobile (réponse Q8, pas « Fast 3G »), processeur ralenti 4 fois. Mesuré deux fois : Playwright avec les réglages du protocole de Chrome, et Lighthouse.
  - **Scores Lighthouse mobile** : 100 en performance, accessibilité, bonnes pratiques et référencement.
- **Tests** :
  - `e2e/vitrine.spec.ts` (13 tests, vraie API et vrai worker) :
    - téléphone, tablette, ordinateur : aucun JavaScript, filtres, contact, carte au clic, barre de contact au bas de l'écran, pas de débordement horizontal ;
    - prospect chez l'agence en moins de 10 secondes ; champ piège sans prospect ;
    - caution et avance à 0 (« Aucune caution », « Pas d'avance », « dont le premier mois ») ;
    - aucune donnée privée dans le HTML (propriétaire, nom interne du bien, repère, notes, point GPS, identifiants internes) ;
    - Open Graph ; page d'agence ; performance ; 410.
  - `e2e/vitrine-maintenance.spec.ts` : vitrine fermée → 503, puis retour. Ce test coupe la vitrine pour tout le monde : il tourne dans le projet Playwright `maintenance`, après tous les autres.
  - `e2e/lighthouse.spec.ts` : seuils performance ≥ 90, accessibilité ≥ 95, bonnes pratiques ≥ 90, affichage principal < 2,5 s. Job CI séparé « Lighthouse mobile (vitrine) », `lighthouse` 13.6.0 en dépendance de développement (réponse Q12).
  - `src/lib/showcase/view.test.ts` (10 tests).
- **Défauts trouvés et corrigés par ces tests** :
  - adresse du formulaire des filtres non résolue ;
  - barre de contact décalée de 16 px au-dessus du bas de l'écran ;
  - JavaScript chargé sur les pages d'erreur ;
  - contraste du bouton WhatsApp trop faible (#1f8f4e, 4,1:1 ; maintenant #1a7a42, 5,4:1, y compris dans l'application) ;
  - lien d'accueil sans nom accessible sur téléphone.
- **Écarts** :
  - Le vert WhatsApp de la maquette (`maquette/`, #1f8f4e) est plus clair que celui de l'application ; la maquette n'est pas modifiée.
  - Les pages de reçu du lot 09 (`/r/…`, `/recu/…`) demandent maintenant explicitement le JavaScript, puisque la vitrine n'en a plus par défaut.
  - Les appels `error(status, { message, … })` de la vitrine passent à la forme non dépréciée de SvelteKit 3.

### Étape 4b : écrans de l'application
- **Annonces** (`/app/annonces`) :
  - Liste, lue sur l'appareil : état et cause (« Suspendue : Logement loué », « Retirée après 30 jours de suspension »), prix, nombre de prospects. Cartes sur téléphone et tablette, tableau sur ordinateur.
  - Fiche : aperçu tel que le verra le visiteur, conditions d'entrée et total à réunir, prospects de l'annonce.
  - Actions en ligne seulement (Q13) :
    - ce qui manque pour publier, demandé au serveur (`GET /listings/:id/check`), avec un lien vers la fiche du bien quand c'est là que ça se règle ;
    - publier ; republier une annonce suspendue (Q2, à la main) ;
    - modifier ;
    - retirer, avec une confirmation dans la page.
- **Publier** :
  - Le bouton est sur chaque unité libre ou en préavis de la fiche du bien ; si l'unité a déjà une annonce vivante, il devient « Voir l'annonce ».
  - Formulaire (`/app/annonces/nouvelle`) : titre proposé (type, chambres, quartier), loyer prérempli avec un avertissement s'il diffère (Q7), emplacement affiché (quartier ou point exact, jamais le repère, Q6), photos choisies dans l'ordre (la première sert d'aperçu WhatsApp).
  - Bailleur : case « Mon numéro sera visible sur l'annonce » (Q4).
  - « Enregistrer et publier » enregistre l'annonce sans la publier, puis demande la publication ; si quelque chose manque, la fiche le liste.
- **Quatrième dimension du statut de l'unité** (D14) : calculée à partir de son annonce (« Non publiée », « En préparation », « En ligne », « Suspendue », « Retirée ») ; elle était fixée à « Non publiée » depuis le lot 07.
- **Prospects** (`/app/prospects`) :
  - Liste et fiche, lues sur l'appareil ; la direction et la gestion voient tout, l'agent de terrain les siens, le profil lecture rien (Q5, entrée absente du menu).
  - Suivi écrit sur l'appareil et envoyé par la synchronisation : statut (passages permis), agent affecté (direction et gestion), notes.
  - « Noter un prospect » : échange WhatsApp ou appel, hors connexion compris.
  - Appeler, et WhatsApp sans message prérempli.
- **Notification** : chaque nouveau prospect reçu par la synchronisation pendant que l'application est ouverte s'annonce (Échap pour fermer). Tant qu'il en reste en « Nouveau », un lien « N nouveaux prospects » s'affiche.
- **Paramètres de l'organisation** (en ligne, directeur) : adresse et présentation de la page d'agence (Q9) ; pour un bailleur, son accord pour afficher son numéro (Q4).
- **Navigation** :
  - « Annonces » : direction, gestion, profil lecture (en lecture seule) et bailleur.
  - « Prospects » : direction, gestion, agent de terrain et bailleur.
- **Tests** :
  - `e2e/annonces.spec.ts`, vraie API, vrai worker et PowerSync :
    - sur téléphone, tablette et ordinateur : ce qui manque (3 photos au moins), choix des photos, avertissement de prix, mise en ligne, dimension « En ligne » ;
    - un prospect envoyé depuis la vitrine s'affiche dans l'application **en moins de 10 secondes, avec la notification** ; suivi reçu par l'API ;
    - prospect noté à la main, profil lecture, page publique ;
    - aucun débordement horizontal sur téléphone.
  - `lib/listings/views.test.ts` (9 tests) ; `profiles.test.ts` ; `coque.spec.ts` (menus).
- **Écarts** :
  - Les limites de débit de la vitrine sont coupées pour l'API des tests de bout en bout (`SHOWCASE_RATE_LIMITS=off`, refusé en production) : tous les tests viennent de la même adresse et réutilisent des numéros. Elles restent couvertes par `showcase.int.test.ts`.
- **Mise en vente** : étape 4c, à la demande du porteur.

### Réponses du porteur après l'étape 4b (28/11/2026)
- Mise en vente dans ce lot, en étape 4c, dans sa propre PR.
- Limites de débit coupées pour les tests de bout en bout : jamais en production. L'API refuse de démarrer avec `SHOWCASE_RATE_LIMITS=off` et `NODE_ENV=production`, comme le seed (fait dans la PR de l'étape 3b, avec un test).
- Chaque PR ouverte est surveillée ; sa fusion relance l'étape suivante.

### Étape 4c : mise en vente depuis l'application (D34)
- **Fiche du bien** : une section « Mise en vente » apparaît pour un bien proposé à la vente (`sale` ou `both`) et pour la direction ou la gestion.
  - Le bouton **« Mettre en vente »** n'apparaît que si rien ne manque : agence vérifiée, mandat `sale` en vigueur qui autorise la publication (`can_publish`, autorisations effectives à la date du jour), sur le bien entier, fiche active, interrupteur `listings.publication` ouvert.
  - Sinon, la section liste ce qui manque. Le calcul se fait sur l'appareil par `publicationBlockers` de `packages/shared`, la règle du serveur : mêmes codes, mêmes motifs. Le serveur revérifie tout à la publication.
  - Si le bien a déjà une vente vivante : « Voir l'annonce de vente ».
- **Formulaire** (`/app/annonces/vente`, en ligne seulement) :
  - titre proposé (type du bien et quartier), prix de vente, emplacement affiché, photos du bien et de ses unités ;
  - **documents déclarés par le vendeur**, repris de la fiche du bien et affichés comme tels (jamais comme vérifiés) ;
  - **« Vente occupée »** si une unité du bien a un bail, sans aucun détail sur les baux ni les locataires.
  - Enregistrer, puis publier ; la fiche de l'annonce donne ce qui manque, comme pour une location.
- **Fiche de l'annonce de vente** : prix sans « / mois », « Vente occupée », documents déclarés.
- **Vitrine** : une rubrique vide et sans filtre (« Acheter » sans aucune vente, « Louer » sans aucun logement) affiche un message propre (« Aucun bien à vendre pour l'instant. ») avec un lien vers l'autre rubrique, jamais une page sans issue.
- **Tests** :
  - `lib/listings/views.test.ts` (mise en vente) : chaque condition manquante avec son code, mandat expiré, sans publication, sur une seule unité ; « Vente occupée » ; vente vivante du bien.
  - `e2e/vente.spec.ts`, en série :
    - « Acheter » vide sur téléphone et ordinateur, sans JavaScript ;
    - agence non vérifiée sans mandat de vente : pas de bouton, les deux motifs ;
    - sur téléphone, tablette et ordinateur : mise en vente d'un bien dont une unité est louée, publication, vitrine avec « Vente occupée » et les documents déclarés, sans le nom ni le numéro du locataire, sans le propriétaire, sans le loyer ; aucun débordement sur téléphone.

### Lot 12 : tests attendus et critères d'acceptation
Tests attendus :
- [x] Publication refusée pour chaque condition manquante, avec le bon motif : `listings.test.ts` (chaque cause, ordre stable, accord avec `isAvailable`), `listings.int.test.ts` (409 `PUBLICATION_BLOCKED` et la liste), `e2e/annonces.spec.ts` (« Il faut 3 photos au moins. » à l'écran).
- [x] Unité qui cesse d'être disponible (bail signé, « à remettre en état », « en travaux ») : annonce retirée de la vitrine et cache purgé (faux client de purge) ; unité en préavis publiable avec sa date. Couvert par `listings.int.test.ts`, qui contient aussi le bail signé pendant l'arrêt du worker, et par `e2e/vitrine.spec.ts` (« en travaux » → 410).
- [x] Interrupteur `listings.publication` coupé pour une agence : ses annonces disparaissent, celles des autres restent ; rouvert, elles réapparaissent : `listings.int.test.ts`.
- [x] Aucune donnée privée dans le HTML d'une page publique (nom du propriétaire, documents, adresse exacte) : `e2e/vitrine.spec.ts` (propriétaire et son numéro, nom interne du bien, repère, notes, point GPS, identifiants internes), `showcase.int.test.ts` (réponse de l'API), `listings-db.int.test.ts` (liste autorisée des colonnes de la projection).
- [x] Accès croisé : une organisation ne voit pas les prospects d'une autre : `listings-db.int.test.ts`, `showcase.int.test.ts`, `e2e/sync.spec.ts`.
- [x] Performance : JavaScript de la page d'annonce < 100 Ko compressés (0 Ko : aucun script) ; Lighthouse mobile ≥ 90 en performance (100 mesuré) : `e2e/vitrine.spec.ts`, `e2e/lighthouse.spec.ts` (job CI séparé).
- [x] Formulaire de contact : limitation de débit et champ piège : `showcase.int.test.ts` (adresse IP, numéro, champ piège, envoi trop rapide, jeton forgé), `e2e/vitrine.spec.ts` (champ piège à l'écran).
- [x] Aperçu Open Graph présent et correct : `e2e/vitrine.spec.ts` (JPEG en adresse absolue, 1200 × 630, 150 Ko au plus, prix et quartier), `listings.int.test.ts` (image préparée par le worker).

Critères d'acceptation :
- [x] Une page d'annonce s'affiche en moins de 2,5 secondes en 3G simulée : environ 1,7 seconde avec le profil de Lighthouse mobile (réponse Q8), mesurée par `e2e/vitrine.spec.ts` (Playwright et le protocole de Chrome) et par `e2e/lighthouse.spec.ts`. Mesure faite sur serveur, à confirmer sur un vrai téléphone à Ouagadougou au lot 13.
- [x] Le lien d'une annonce partagé sur WhatsApp affiche une photo, le prix et le quartier : balises Open Graph vérifiées par `e2e/vitrine.spec.ts`. L'aperçu réel dans WhatsApp reste à voir une fois la vitrine en ligne sur un domaine public (lot 13).
- [x] Un prospect qui écrit depuis la vitrine apparaît dans l'application de l'agence en moins de 10 secondes : `e2e/annonces.spec.ts`, sur téléphone, tablette et ordinateur, avec la notification.
- [x] Journal des lots mis à jour.

Définition de « terminé » (`CLAUDE.md` §7) :
- [x] `pnpm lint` et `pnpm typecheck` sans erreur. `pnpm test` : vérifié par la CI à chaque PR ; en local, sans Docker, seuls les tests qui exigent Gotenberg et SeaweedFS ne tournent pas.
- [x] Tests d'accès croisé pour chaque nouvelle table (`listings`, `listing_photos`, `leads`, `showcase_listings`, `listing_changes`) : `listings-db.int.test.ts`.
- [x] Règles du §5 concernées couvertes : cloisonnement (1), montants entiers (2), journal (4), enregistrer n'est jamais publier (7, D34 : vente par une agence vérifiée sous mandat de vente, « Vente occupée » sans détail, `e2e/vente.spec.ts`), un seul bail actif et unité louée non publiée (8), occupation calculée (13), aucune information d'une organisation à une autre (15, D31).
- [x] Migrations 0028 à 0031 appliquées sur une base vide (base de test recréée à chaque exécution) et sur une base du lot 11 remplie (`migration-0028.int.test.ts`, qui applique toutes les migrations suivantes).
- [x] Écrans vérifiés par Playwright sur téléphone, tablette et ordinateur, sans débordement sur téléphone : `e2e/vitrine.spec.ts`, `e2e/annonces.spec.ts`, `e2e/vente.spec.ts`.
- [x] Aucune fonctionnalité hors périmètre : publication par les particuliers hors bailleurs, mise en avant payante, publication Facebook, demandes de recherche et alertes (lot 12 bis), favoris et visites 360° ne sont pas faits.
- `.env.example` à jour :
  - API : `CDN_PURGER`, `SHOWCASE_FORM_SECRET`, `SHOWCASE_INTERNAL_KEY`, `SHOWCASE_SEARCH_PER_MINUTE`, `SHOWCASE_CONTACT_PER_IP`, `SHOWCASE_CONTACT_PER_PHONE`, `SHOWCASE_RATE_LIMITS` (`off` refusé en production) ;
  - web : `PUBLIC_MAP_TILES_URL`, et `SHOWCASE_INTERNAL_KEY`, partagée par le même fichier `.env`.

Questions ouvertes :
- **Juriste** (lot 13) : durée de conservation des coordonnées des prospects ; frais d'agence à l'entrée.

### Notes pour le lot 13
- **Tuiles** : rendu des tuiles de Ouagadougou et Saaba (zooms 13 à 17, environ 15 000 tuiles, environ 300 Mo) à partir de l'extrait OSM (ODbL), hors du dépôt, puis dépôt sur notre stockage derrière Cloudflare. **Jamais** par téléchargement en masse depuis `tile.openstreetmap.org`, que sa politique d'usage interdit. Mention « © les contributeurs d'OpenStreetMap » conservée.
- **Purge du CDN** : implémentation Cloudflare de `CdnPurger` (lot 12 : `console` et `memory`) ; refuser `memory` en production.
- **Juriste** : durée de conservation des coordonnées des prospects ; frais d'agence à la charge du locataire à l'entrée.

### Découpage
- Étape 1 : règles pures (`packages/shared/src/listings.ts`) : conditions de publication et ce qui manque, machine d'états de l'annonce, quatrième dimension de l'unité, référence et adresse, message WhatsApp, textes Open Graph, filtres de recherche, prospects (schémas, statuts, champ piège).
- Étape 2 : migration 0028 (`listings`, `listing_photos`, `leads`, `showcase_listings`, colonnes publiques de l'organisation), streams, schéma local, tests SQL d'accès croisé et des colonnes de la projection.
- Étape 3 : API (publication, crochets de disponibilité, tâche de nuit, purge, image Open Graph, cache Redis, routes publiques et limites de débit, prospects et synchronisation).
- Étape 4a : vitrine (accueil, résultats, annonce, agence, 410, maintenance, plan du site), Playwright sur trois appareils, données privées, Open Graph, poids, 3G, Lighthouse.
- Étape 4b : écrans de l'application (Publier, aperçu, annonces, prospects, notification), Playwright.
- Étape 5 : critères, journal, `.env.example`.

## Lot 12 bis — Demandes de recherche et alertes — terminé

Prompt : `prompts/lot-12bis-demandes-alertes.md`.

### Étape 0
- CI de `main` verte sur la fusion de la PR 82 (exécution 177, commit `7a6c0a9`).
- Titre du lot 12 : « en cours » remplacé par « terminé » (lot 12 bis lancé par le porteur le 29/11/2026). Deux critères restent à confirmer en conditions réelles au lot 13 : affichage d'une annonce sur un vrai téléphone, aperçu réel dans WhatsApp sur un domaine public.
- `docs/LOTS.md` : ajout au lot 13 de la limitation de l'inscription et du mot de passe oublié contre la fraude aux SMS (réponse 1).
- Prompt du lot corrigé : le rôle de lecture est `viewer` (« lecture seule ») ; aucun rôle « comptabilité » n'existe ni n'est créé (réponse 7).
- `docs/DECISIONS.md` : la question ouverte des demandes (D31) couvre aussi la politique de confidentialité provisoire.

### Plan validé et réponses du porteur (29/11/2026)
Points techniques validés :
- **`web-push` 3.6.7** (MPL-2.0, utilisée sans modification, publiée le 16/01/2024) et **`@types/web-push` 3.6.4** (MIT) en développement. La 4.0.0 (06/11/2026, sans types publiés) est écartée pour l'instant ; passage à 4.x plus tard.
- **Protection des tables de plateforme sans `organization_id`** :
  - RLS activée et forcée, portée `app.platform_scope` fixée par le seul service des demandes, jamais dans un contexte d'organisation ;
  - aucun droit pour `app_sync` ni pour `app_admin` ; le back-office passe par des fonctions dédiées, avec motif journalisé ;
  - un test « canari » appelle toutes les routes GET d'une organisation et n'y trouve aucune demande.
- **File durable `search_alert_events`** : écrite par la base dans la transaction de la vitrine, vidée par le worker.
- **Calendrier BullMQ** du plan ; envoi « au plus une fois », sous verrou, statut relu juste avant l'envoi.

Réponses aux questions :
1. **Plafond global de codes** : seulement les codes `search_request`, 200 par heure par défaut, réglable dans le back-office, avec une alerte dans les journaux quand il est atteint. L'inscription et le mot de passe oublié restent hors de ce lot (ajouté au lot 13 dans `docs/LOTS.md`).
2. **Numéros** : seuls les **mobiles du Burkina** (+226, séries 0, 5, 6 et 7) laissent une demande et reçoivent un code ou une alerte ; les fixes (série 2) sont refusés. Le préfixe 03 est un mobile (ARCEP, juillet 2022).
3. **Types** : types de **bien** pour un achat, types d'**unité** pour une location.
4. **Lien d'arrêt** :
   - le lien « Stop » ouvre une page avec un seul bouton « Arrêter mes messages », qui marche sans JavaScript ;
   - l'arrêt se fait seulement à l'envoi du formulaire, jamais à l'ouverture du lien (test : ouvrir le lien n'arrête rien, ce qui protège des aperçus de liens des messageries et des antivirus) ;
   - le critère « un clic arrête tout » se lit : **un seul bouton, sans connexion ni code**. Sur la page personnelle, « Je ne suis plus intéressé » reste un seul bouton.
5. **Jeton révoqué** (après « Retrouver mes demandes ») : il ne montre plus rien, mais permet encore d'arrêter.
6. **Trois demandes par numéro** : les demandes actives et en pause comptent, les demandes arrêtées non.
7. **`client_searches`** :
   - lecture seule pour `viewer` ;
   - une recherche d'achat se compare aux biens de l'organisation sous mandat de vente en vigueur, publiés ou non, occupés compris (rien n'est public ici) ;
   - « Prévenir par WhatsApp » n'apparaît que si « Le client accepte d'être recontacté » est cochée.
8. **Politique de confidentialité** : page `/confidentialite` provisoire, marquée « Version provisoire », qui couvre aussi le formulaire de contact du lot 12. Elle s'en tient aux faits : ce qui est collecté et pourquoi, qui le voit (une agence seulement après « Ça m'intéresse »), combien de temps c'est gardé, comment arrêter, comment nous écrire. Relue par le porteur, puis par le juriste au lot 13 ; ajoutée aux textes à relire.
9. **Déclencheurs** : seules la publication et la remise en ligne à la main déclenchent un rapprochement, pas le retour de l'interrupteur `listings.publication`. Les autres déclencheurs restent ceux du plan : baisse de prix, retrait de la vitrine.

Premières remarques sur les textes (version finale relue après l'étape 1) :
- **Code** : « Votre code Ziga : 123456. Il confirme votre demande de recherche. Valable 10 minutes. Ne le communiquez à personne, Ziga ne vous le demandera jamais. » (« à » est dans l'alphabet GSM 7 bits).
- **Lien renvoyé par l'assistance** : sans « arreter » non accentué, par exemple « Ziga : voici votre lien pour suivre vos demandes de logement : https://ziga.com/d/… » ; la page propose déjà l'arrêt.
- **Consentement** : ajouter la durée de conservation (« Mon numéro est effacé 30 jours après l'arrêt de mes demandes »), alignée sur le réglage.
- **Alertes et reconfirmation** : « Stop » et les tournures proposées conviennent.

**Coût des SMS** : hypothèse de travail acceptée, à confirmer au lot 13 avec un vrai prix de fournisseur.
- Prix : 25 FCFA par SMS.
- Écart à signaler : le porteur a repris « environ 40 000 FCFA, 70 000 au pire » ; le plan présentait un scénario bas d'environ 28 000 FCFA (300 demandes) et un scénario haut d'environ 153 000 FCFA (1 000 demandes). Le chiffrage final est fait à l'étape 5.

Questions du plan restées sans réponse (proposition par défaut, posée de nouveau au porteur à la fin de l'étape 1) :
- **Budget** comparé au prix affiché (loyer seul), les charges restant visibles sur l'annonce.
- **Achat** : chambres comptées comme le total du bien (somme des unités, comme sur la vitrine) ; ni meublé ni date d'entrée.
- **Reconfirmation** hors du plafond mensuel de 8 messages, mais soumise au message unique du jour et aux heures de silence.
- **Rattachement au compte** automatique dès qu'un compte a le même numéro vérifié, journalisé.

### Étape 1 : règles pures et textes (en relecture chez le porteur)
- **`packages/shared/src/search-match.ts`** :
  - schéma `searchCriteria` : lieux (1 à 10, sans doublon ; une commune vaut tous ses quartiers), types d'unité pour une location et de bien pour un achat (réponse 3), chambres minimum, budget entier, meublé ; un achat n'a ni meublé ni date d'entrée ;
  - réglages par défaut `SEARCH_ALERT_DEFAULTS` et leur schéma (plafond global de 200 codes `search_request` par heure, réponse 1) ;
  - `matchListing` : correspondance exacte, ou similaire avec un seul critère assoupli (quartier, budget, chambres) ; phrase affichée (« 10 000 FCFA au-dessus de votre budget », « À Tampouy, dans la même commune », « 1 chambre au lieu de 2 ») ;
  - calendrier, à l'heure de Ouagadougou (UTC) : heures de silence, un message par jour au plus (sinon le lendemain à 7 h), plafond mensuel (reprise le 1er du mois à 7 h), reconfirmation à 90 jours puis pause 7 jours après, conservation (24 heures, 6 mois, 30 jours).
- **`packages/shared/src/search-messages.ts`** :
  - alphabet GSM 7 bits de base, translittération (« ê », « ç », « ’ », guillemets, espaces fines) ;
  - textes SMS (codes, alertes, reconfirmation, lien renvoyé), avec un résumé qui se raccourcit pour tenir en 160 caractères ;
  - liens courts `/d/<jeton>` (jeton de 16 caractères) ;
  - notification du navigateur ;
  - version du consentement (`SEARCH_CONSENT_VERSION`).
- **`packages/shared/src/phone.ts`** : `bfMobileSchema` et `isBfMobile` ; seuls les mobiles +226 des séries 0, 5, 6 et 7 sont acceptés (réponse 2).
- **Vitrine** : page `/confidentialite` provisoire (sans JavaScript, mise en cache, lien dans le pied de page) ; texte du consentement dans `fr.ts`.
- **Tests (écrits d'abord en rouge)** :
  - `search-match.test.ts` : table de 25 cas, tolérances réglables, achat (D34), calendrier ;
  - `search-messages.test.ts` : chaque texte en GSM 7 bits et en 160 caractères au plus, pires noms de quartier compris ;
  - `phone.test.ts` (mobiles) ;
  - `privacy.test.ts` (web) : consentement et politique alignés sur les durées des réglages.
- **Interrupteurs** `listings.search_alerts` et `leads.client_searches` : déplacés à l'étape 2, avec leur migration, parce que la base et les tests comptent les fonctionnalités du catalogue.

### Relecture des textes par le porteur (29/11/2026)
- **Validés tels quels** :
  - les SMS de code, d'alerte, d'achat, de reconfirmation et de lien renvoyé ;
  - la notification du navigateur ;
  - le consentement, en version 1.
- **Retouches** :
  - plusieurs lieux : « Ouaga 2000 et autres » au lieu de « Ouaga 2000 +1 », qui pouvait se lire comme un indicatif ou « une chambre de plus ». Le contrôle des 160 caractères et le raccourcissement prévu sont gardés : avec « et autres », un résumé complet peut dépasser, et les chambres tombent alors ;
  - consentement : « quand un logement ou un bien correspond à ma recherche », pour couvrir l'achat.
- **Adresse de contact** de `/confidentialite` : confidentialite@ziga.com. Créer la boîte et désigner qui la lit est ajouté au lot 13 dans `docs/LOTS.md`.
- **Les quatre choix par défaut sont validés** :
  - le budget se compare au loyer affiché, seul ;
  - pour un achat, les chambres se comptent sur le bien entier ;
  - la reconfirmation est hors du plafond mensuel de 8, mais reste à un message par jour au plus et hors des heures de silence ;
  - une demande est rattachée automatiquement au compte qui a le même numéro vérifié.
- **Coût des SMS** : l'estimation repart de zéro. À l'étape 5, deux scénarios détaillés (codes, alertes, reconfirmations, liens renvoyés), à 25 FCFA par SMS, prix à confirmer au lot 13 :
  - pilote : 300 demandes confirmées dans le mois ;
  - après le lancement : 1 000 demandes confirmées dans le mois ;
  - pour chacun, le cas moyen et le cas plafond (8 alertes par demande).
- **CI** : #84 a été fusionnée avant la fin de ses vérifications. Le correctif des délais des tests de propriété (`ea3b805`) en fait partie ; la CI de `main` est contrôlée après la fusion.

### Étape 2 : migration 0032, protection des tables de plateforme, `client_searches`
- **Tables de plateforme** (sans `organization_id`) : `search_requests`, `search_request_tokens` (jeton haché, 32 octets), `search_alert_matches` (unique par demande, annonce et tour ; tour 1 seulement après une baisse de prix), `search_alert_messages`, `search_push_subscriptions`, `search_alert_events` (file durable).
- **Réglages** : `search_alert_settings`, une seule ligne, valeurs par défaut de `SEARCH_ALERT_DEFAULTS` ; lisibles par l'API, modifiables par le back-office seul.
- **Protection** (`enable_platform_rls`) :
  - RLS activée et **forcée** ;
  - `app_api` seulement dans la portée `app.platform_scope = 'search'` **et** hors de tout contexte d'organisation (`app.organization_id` vide) : même la portée fixée, une transaction d'organisation ne voit rien ;
  - le propriétaire du schéma garde l'accès, pour les fonctions `SECURITY DEFINER` ;
  - `app_admin` n'a aucun droit et passe par quatre fonctions dédiées : recherche par numéro, arrêt, renvoi du lien, chiffres agrégés sans donnée personnelle ;
  - `app_sync` n'a aucun droit, rien n'est publié vers PowerSync.
- **Droits réduits** :
  - une demande ne se supprime qu'en attente de confirmation ;
  - messages en ajout seul, seuls `status`, `sent_at` et `error` se notent ;
  - jetons : seule la révocation se note ; abonnements : seule l'expiration ;
  - la file n'est écrite que par la base ; l'API marque seulement `processed_at`.
- **Règles en base** :
  - mobiles +226 des séries 0, 5, 6 et 7 ;
  - transitions de statut ;
  - trois demandes actives ou en pause par numéro, d'après le réglage ;
  - une demande anonymisée n'a plus ni nom, ni numéro, ni compte, et ne change plus.
- **Déclencheurs** sur `showcase_listings` : une ligne visible insérée (publication, ou remise en ligne à la main), une baisse de prix d'une ligne visible, une ligne retirée. Le retour de l'interrupteur (ligne masquée, puis visible de nouveau) ne déclenche rien (réponse 9). Un `pg_notify` sert de réveil.
- **Autres changements** :
  - `leads.source` accepte `search_alert` : le prospect naît sans membre auteur et vise une annonce ;
  - `otp_codes` accepte les motifs `search_request` (lié à sa demande) et `find_requests` ;
  - interrupteurs `listings.search_alerts` et `leads.client_searches` ouverts au lancement, hors formules, au catalogue et en base.
- **`client_searches`** :
  - RLS par organisation ; clés composites vers le prospect, l'agent affecté et l'auteur ;
  - statuts `active`, `found`, `abandoned` ; organisation et auteur figés ; jamais supprimée ;
  - publiée vers PowerSync : direction, gestion et lecture voient toutes les recherches, l'agent de terrain celles qui lui sont affectées.
- **Frontière de code** :
  - le schéma `db/schema/search-requests.ts` est réservé à `modules/listings/search-requests/` (ESLint et `architecture.test.ts`) ;
  - `client_searches` est réservée au module `listings`.
- **Tests (écrits d'abord en rouge)** :
  - `search-requests-db.int.test.ts` (17 tests), `client-searches-db.int.test.ts` (accès croisé A/B : lire, modifier, créer, référencer un prospect ou un agent) et `migration-0032.int.test.ts` (base du lot 12 remplie, file vide après migration, baisse de prix ensuite) ;
  - `sync.int.test.ts` : `client_searches` publiée ; les sept tables de demande et de réglages illisibles par `app_sync` ;
  - catalogue à 19 clés (`features.test.ts`, `features.int.test.ts`).
- **Écart** : le parcours PowerSync de bout en bout de `client_searches` (A ne reçoit rien de B) entre à l'étape 3c, avec les routes qui créent ces recherches.

### Étape 3a : API des demandes de la vitrine
- **Sous-domaine `modules/listings/search-requests/`** :
  - le service ouvre ses transactions par `scope()` : portée `app.platform_scope = 'search'`, organisation et personne vides ;
  - routes publiques `/public/search-requests` (adresse IP du visiteur transmise par le serveur web avec sa clé, comme la vitrine) ;
  - route `/me/search-requests` pour un compte.
- **Création** :
  - conditions : vitrine ouverte et `listings.search_alerts` ouvert ;
  - mobile +226 ; consentement exigé ;
  - champ piège et délai minimal (jeton signé du contexte `search-request`, sans cookie) : un robot reçoit la même réponse qu'une personne, rien n'est créé ni envoyé ;
  - limite par adresse IP ;
  - code SMS par le module `identity` ; si le code ne part pas, la demande en attente est effacée.
- **Codes (module `identity`)**, `sendSearchCode` et `consumeSearchCode` :
  - mobiles du Burkina seulement ;
  - mêmes limites que les autres codes, par adresse IP et par numéro ;
  - plafond global de codes `search_request` par heure, réglable (200 par défaut). Une fois atteint : refus 503 `SEARCH_CODES_SATURATED` et alerte `error` dans les journaux (`event: search_codes_ceiling`) ;
  - un code par demande (`search_request_id`).
- **Confirmation** :
  - jeton du lien personnel (16 caractères), stocké haché (SHA-256) ;
  - annonces déjà en ligne qui correspondent, affichées avec l'état `shown`, jamais envoyées ;
  - rattachement automatique au compte du même numéro vérifié ;
  - trois demandes actives ou en pause par numéro, refusées par la base (`SEARCH_REQUEST_LIMIT`).
- **Lien personnel** :
  - lire ne change rien ;
  - modifier vaut confirmation ;
  - pause, relance (aussi le « Oui » de la reconfirmation), « Je ne suis plus intéressé », « Arrêter tous mes messages » ;
  - un lien révoqué ne montre plus rien mais arrête encore (réponse 5) ;
  - l'arrêt marche toujours, même interrupteur coupé (règle 10).
- **« Ça m'intéresse »** :
  - prospect `search_alert` dans la transaction de la seule organisation de l'annonce, avec le nom, le numéro et un résumé de la recherche (`searchSummaryText`) ;
  - une seule fois par demande et par annonce ;
  - formulaire de contact fermé pour cette organisation : pas de prospect ; la réponse donne le numéro public de l'annonce et le lien WhatsApp ;
  - vaut confirmation.
- **« Pas pour moi »** : l'annonce sort des messages, rien n'est transmis.
- **« Retrouver mes demandes »** :
  - même réponse que le numéro ait des demandes ou non ;
  - un code seulement s'il en a ;
  - après le code : un nouveau lien par demande, les anciens révoqués.
- **Vitrine** : quatre lectures de la projection publique seule (candidates, cartes, noms des lieux, cible de « Ça m'intéresse »), jamais une annonce masquée.
- **Tests (écrits d'abord en rouge)** : `search-requests.int.test.ts` (14 tests). Ils couvrent :
  - mobile, consentement, champ piège, envoi trop rapide, jeton forgé ;
  - un seul SMS, le code ;
  - jeton haché ; annonces affichées sans SMS ;
  - limite de trois demandes ; plafond global et alerte dans les journaux ;
  - lien personnel ; « Arrêter tous mes messages » ; « Retrouver mes demandes » et lien révoqué ;
  - prospect chez la seule organisation de l'annonce, une seule fois ; « Pas pour moi » ; formulaire de contact fermé ;
  - interrupteur coupé ; compte rattaché ;
  - **canari** : chaque route GET (plus de 40), appelée par la direction de chacune des deux organisations dont les annonces correspondent à une demande témoin, ne renvoie jamais son nom ni son numéro (texte brut : JSON, CSV, fichiers).
- **Autres changements** :
  - `auth.int.test.ts` : les routes publiques du lot sont ajoutées aux exceptions ;
  - `db-errors.ts` : les refus de la base sont traduits en messages français.

### Étape 3b : worker des alertes
- **Dépendances** : `web-push` 3.6.7 (MPL-2.0) et `@types/web-push` 3.6.4 (développement), versions exactes, validées au plan.
- **Adaptateur** `PUSH_SENDER` (module `notifications`) :
  - `webpush` (clés VAPID de la plateforme, durée de vie de 24 heures) ;
  - `console` en développement ; `memory` pour les tests ;
  - abonnement oublié par le service du navigateur (404 ou 410) : marqué expiré, plus jamais utilisé.
- **Configuration** : `WEB_PUSH_DRIVER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` ; `webpush` et les trois clés obligatoires en production ; `.env.example` à jour.
- **Routes** (lien personnel) :
  - `GET /public/search-requests/push-key` ;
  - `POST` et `DELETE /public/search-requests/t/:token/push` ;
  - le désabonnement marche comme l'arrêt (lien révoqué, interrupteur coupé).
- **Moteur** (`SearchAlertsEngine`, horloge passée en paramètre) :
  - **file durable** : lignes prises sous verrou (`skip locked`), marquées traitées, jamais supprimées ; préfiltre SQL (opération, commune, budget avec tolérance), puis `matchListing` ;
  - une annonce qui n'est plus visible n'est jamais rapprochée ; interrupteur `listings.search_alerts` coupé : file vidée sans rapprochement, pas de rattrapage ;
  - **un seul signalement par demande et par annonce**, un second après une baisse sous le prix signalé ; « Pas pour moi » n'est jamais relancé ; une annonce retirée avant l'envoi passe `withdrawn`, et repart si elle revient en ligne (elle n'a jamais été signalée) ;
  - **envoi au plus une fois, en deux temps** : (1) sous le verrou de la demande, calendrier (`dispatchSlot`), message `sending` avec une clé par demande et par jour, rapprochements marqués ; (2) nouveau verrou, statut relu juste avant l'envoi. Arrêtée ou en pause : rien ne part, les rapprochements reviennent en attente. Un arrêt demandé pendant l'envoi attend sa fin ;
  - exactes d'abord ; une annonce masquée depuis attend sans partir ;
  - **canal** : notification du navigateur si un abonnement est valide (coût 0), sinon SMS (coût estimé du réglage) ; notification impossible : SMS de secours, enregistré à part ;
  - **reconfirmation** : SMS seul, hors plafond mensuel, au plus un message par jour (alertes comprises), hors heures de silence ; pause 7 jours après sans réponse ;
  - **conservation** : demande jamais confirmée effacée après 24 heures ; en pause depuis 6 mois ou arrêtée depuis 30 jours, nom, numéro, compte, jetons et abonnements effacés ; critères, rapprochements et messages gardés, anonymes.
- **Lien de chaque message** : le serveur ne garde que l'empreinte des jetons, il ne peut donc pas remettre un lien déjà envoyé. Chaque message porte un nouveau jeton ; les liens déjà reçus restent valables jusqu'à « Retrouver mes demandes », qui les révoque tous (comme les QR codes des reçus, lot 09). Choix technique, pas une règle métier.
- **Worker** (`SearchAlertsWorkerModule`, file BullMQ `search-alerts`) :
  - `match-listing` : au démarrage, toutes les 30 secondes, et réveillé par `pg_notify('search_alerts_changed')` ;
  - `dispatch` : toutes les 5 minutes, et aussitôt après un nouveau rapprochement ;
  - `reconfirm` : toutes les heures ; `retention` : chaque nuit (1 h 45).
- **Tests (écrits d'abord en rouge)** : `search-alerts.int.test.ts` (16 tests, horloge simulée), qui couvrent :
  - seules les demandes actives qui correspondent ; similaire (budget) ; rejeu de la file sans doublon ; annonce masquée ;
  - retrait avant l'envoi ; baisse de prix (une seule fois de plus, jamais après « Pas pour moi ») ; interrupteur coupé sans rattrapage ;
  - premier message tout de suite, avec un lien qui marche ; les suivants le lendemain, regroupés ; heures de silence ; plafond mensuel ; exactes d'abord ; message de similaires seules ;
  - arrêt et pause entre les deux temps de l'envoi : rien ne part ;
  - notification à la place du SMS, puis SMS de secours sur un abonnement expiré ;
  - reconfirmation (échéance, silence, plafond, une par jour, pause, reprise après « Oui ») ; échéance repoussée par une confirmation ;
  - conservation ; abonnement par le lien personnel ;
  - **vrai worker** : une annonce publiée qui correspond part en quelques secondes (critère « moins de 5 minutes »).
- **Régression locale** : `auth`, `search-requests`, `search-requests-db`, `showcase`, `listings`, `jobs`, `sync` (111 tests), tests unitaires de `shared` et de l'API, `lint` et `typecheck` passent. `contracts`, `contracts-render` et `storage-s3` demandent Gotenberg et SeaweedFS, absents de ce conteneur : vérifiés par la CI.

### Étape 3c : recherches des clients (API, appareil) et back-office
- **Permissions** (`packages/shared/permissions.ts`) :
  - `client_search.read` : direction, gestion, agent de terrain, profil lecture ;
  - `client_search.manage` : direction, gestion, agent de terrain (le profil lecture lit seulement, réponse du porteur) ;
  - back-office : `search_alerts.settings` (administrateur général seul, comme le dit le prompt) et `search_alerts.support` (administrateur général et assistance).
- **Recherches des clients** (`ClientSearchesService`, routes `/client-searches`, interrupteur `leads.client_searches` sur chaque route) :
  - noter, lire, modifier ; aucune route ne supprime (trouvée ou abandonnée) ;
  - numéro en E.164 (schéma partagé `phoneSchema`, comme les prospects) ;
  - agent de terrain : la recherche qu'il note lui est affectée, il ne voit et ne modifie que les siennes, il n'affecte personne ;
  - mention « Le client accepte d'être recontacté » datée par l'appareil (hors connexion), refusée si elle est dans le futur (5 minutes de tolérance d'horloge) ;
  - prospect ou agent d'une autre organisation : refusé par les clés composites (404 `LEAD_NOT_FOUND` ou `MEMBER_NOT_FOUND`) ;
  - journal `client_search.create` et `client_search.update` : statut, agent, prospect, mention, critères ; jamais le nom ni le numéro (« coordonnées modifiées » seulement).
- **Depuis l'appareil** (`ClientSearchesSyncHandlers`) : PUT et PATCH avec la même permission, le même interrupteur, les mêmes schémas et le même service ; l'auteur et les dates sont ceux du serveur ; une recherche naît « en cours » ; jamais de DELETE.
- **Statuts** : `active`, `found`, `abandoned`, sans ordre imposé (on rouvre une recherche trouvée ou abandonnée). Choix par défaut, à confirmer si le porteur veut des passages contrôlés comme pour les prospects.
- **Back-office** (`/admin/search-alerts`, connexion `app_admin`, fonctions dédiées seulement) :
  - réglages lus par tout le back-office, modifiés par l'administrateur général, motif exigé, journal avec avant et après (clés changées) ;
  - chiffres du mois (`aaaa-mm`), sans aucune donnée personnelle ;
  - assistance : demandes d'un numéro, arrêt, renvoi du lien (les anciens liens révoqués, SMS envoyé après la validation) ; motif exigé et journalisé, numéro masqué dans le journal (« +2267…33 »).
- **Migration 0033** : `admin_search_alert_settings()` et `admin_update_search_alert_settings()`, `SECURITY DEFINER`, exécution réservée à `app_admin`. Le droit direct d'`app_admin` sur les réglages, validé à l'étape 2, reste ; les fonctions évitent que le module admin nomme une table des demandes (test d'architecture).
- **Écart** : le SMS d'un lien renvoyé par l'assistance n'est pas compté dans `search_alert_messages` (`app_admin` n'y a aucun droit). Il est journalisé ; son coût entre dans les scénarios de l'étape 5, pas encore dans le total du mois affiché par le back-office.
- **Tests (écrits d'abord en rouge)** :
  - `client-searches-api.int.test.ts` (8 tests) : création et lecture, E.164, journal sans nom ni numéro ; mention dans le futur, statut inconnu, pas de suppression ; agent de terrain ; profil lecture ; accès croisé A/B ; interrupteur ; appareil (création affectée à l'agent, rejeu, modification, colonnes protégées, DELETE refusé, profil lecture et autre organisation refusés, interrupteur) ;
  - `admin-search-alerts.int.test.ts` (5 tests) : réglages, fonctions refusées à `app_api`, chiffres, assistance (recherche par numéro, arrêt, renvoi du lien) ;
  - `e2e/sync.spec.ts` : vrai PowerSync, A ne reçoit aucune recherche de B, l'agent de terrain les siennes seulement, le profil lecture toutes celles de A ; aucune table `search_*` ne descend jamais ;
  - matrice des permissions et schémas partagés.
- **Régression locale** : `features`, `super-admin`, `auth`, `sync`, `search-requests`, `search-alerts`, `client-searches-db`, `showcase`, `listings`, `audit`, `migration-0032` (190 tests), tests unitaires (850 dans `shared`, 122 dans l'API), `lint` et `typecheck` passent.

### Étape 4a : pages de la vitrine des demandes
- **Toutes rendues par le serveur, sans le JavaScript de l'application**, jamais mises en cache (`private, no-store`), avec l'adresse du visiteur transmise à l'API et sa clé interne, comme la vitrine du lot 12 :
  - `/demande` (location) et `/demande?type=acheter` : lieux (commune entière ou quartiers, 10 au plus), types d'unité ou de bien (réponse 3), chambres, budget, meublé et date d'entrée pour une location seulement, nom facultatif, mobile +226, consentement à cocher (texte validé, version 1), lien vers `/confidentialite`, champ piège et jeton du formulaire ;
  - `/demande/code/<id>` : code reçu par SMS (clavier numérique), nouveau code sur demande ;
  - `/d/<jeton>` : la page personnelle et le lien des SMS. Résumé, état, annonces signalées (cartes de la vitrine, « Plus disponible », « Proche de votre recherche » et son détail), « Ça m'intéresse » et « Pas pour moi », « Oui, je cherche toujours » quand la question est posée, pause, relance, « Je ne suis plus intéressé », « Arrêter tous mes messages ». Lien révoqué : il ne montre plus rien et propose l'arrêt ;
  - `/d/<jeton>/stop` : **un seul bouton**, « Arrêter mes messages », sans connexion ni code ; ouvrir le lien n'arrête rien (test Playwright) ;
  - `/d/<jeton>/oui` : un seul bouton, « Oui, je cherche toujours » ;
  - `/demande/retrouver` : numéro, code, un nouveau lien par demande, les anciens révoqués.
- **Entrée** : « Je cherche un logement » (ou « un bien à acheter ») sur l'accueil et les pages Louer et Acheter. Elle n'apparaît pas quand `listings.search_alerts` est coupé : la réponse publique `/places` dit si les demandes sont ouvertes (lu hors du cache).
- **Notifications du navigateur** : script statique sans bibliothèque (`/demande-notifications.js`, 2 Ko environ), chargé par la seule page personnelle, et seulement si une clé VAPID est configurée ; service worker à part (`/demande-sw.js`), limité aux pages `/d/`, sans cache, qui affiche l'alerte et ouvre la page personnelle au toucher. Sur iPhone hors de l'écran d'accueil, la page explique qu'il faut d'abord l'y ajouter ; sans notification, les alertes arrivent par SMS. Le serveur web transmet l'abonnement à l'API (`/d/<jeton>/notifications`).
- **JavaScript des pages de la demande** : aucun script de l'application (vérifié par Playwright sur les trois appareils), seulement le script des notifications : bien en dessous de 100 Ko (critère du lot).
- **Corrections trouvées par Playwright** :
  - un motif `[0-9]{6}` écrit tel quel dans un attribut Svelte devient `[0-9]6` (les accolades sont une expression) et bloquait l'envoi du code ;
  - la balise `referrer` à `no-referrer` faisait envoyer `Origin: null` aux formulaires, refusés par la protection de SvelteKit contre les envois d'un autre site ; elle est retirée (la politique par défaut du navigateur n'envoie que l'origine aux autres sites, jamais le chemin avec le jeton).
- **Textes** : tous dans `fr.searchRequest`, à relire par le porteur (liste dans la PR).
- **Tests (écrits d'abord en rouge)** :
  - `e2e/demande.spec.ts` (5 tests, vraie API, worker, faux SMS) : parcours sur téléphone en moins d'une minute, code compris ; annonce publiée, alerte reçue en quelques secondes (160 caractères au plus) ; « Ça m'intéresse » ; prospect `search_alert` visible par l'agence ; page Stop (ouvrir n'arrête rien, le bouton arrête) ; « Retrouver mes demandes » et ancien lien révoqué ; formulaire de location et d'achat, code et page personnelle sur les trois appareils, sans débordement ni JavaScript de l'application ;
  - `search-form.test.ts` : passage des champs du formulaire aux critères.
- **Régression locale** : `vitrine.spec.ts` et `vitrine-maintenance.spec.ts` (14 tests), `showcase.int.test.ts`, tests unitaires du web (184), `lint` et `typecheck` passent.
- **Écart** : « Mes demandes » dans « Mon compte » (l'espace personnel) n'est pas encore à l'écran ; la route de l'API existe depuis l'étape 3a. Il arrive à l'étape 4b avec les autres écrans connectés.

### Retouches de l'étape 4a (relecture du porteur, après la fusion de la PR 89)
- **Textes** :
  - le nombre de demandes par numéro et la durée de la recherche viennent des réglages du back-office (route publique `GET /public/search-requests/limits`), plus de « 3 » ni de « 90 » écrits en dur ;
  - « Ça m'intéresse », iPhone, anciens liens et demandes fermées : textes relus ;
  - `/confidentialite` : section « Vos droits » (voir, corriger, effacer, s'opposer, à confidentialite@ziga.com).
- **Jeton du lien personnel** :
  - en-tête `Referrer-Policy: strict-origin` sur toutes les pages `/d/...` et `/demande/...` : l'origine seulement dans l'en-tête Referer, même vers notre site ; l'en-tête `Origin` des formulaires reste ;
  - journaux de l'API : chemin réécrit en `/t/***`, paramètres d'un chemin qui portait un jeton non journalisés ; la clé interne du web (`x-ziga-internal-key`), écrite jusque-là dans les en-têtes journalisés, est masquée aussi ;
  - le web n'a pas de journal pino des requêtes : seules ses erreurs inattendues s'écrivent, sur une ligne JSON, le jeton masqué (`/d/***`).
- **Réponses du porteur** :
  - statuts d'une recherche client : passages libres entre « en cours », « trouvée » et « abandonnée », réouverture comprise, chaque changement journalisé (déjà le cas) ;
  - coût du SMS d'un lien renvoyé par l'assistance : hors du total du mois pour l'instant, inclus dans les scénarios de coût de l'étape 5.
- **`docs/LOTS.md`**, lot 13 : questions pour le juriste (responsable du traitement, autorité de protection des données, formalités).
- **Tests (écrits d'abord en rouge)** : `search-texts.test.ts` (textes tirés des réglages, textes relus, « Vos droits »), `hooks.server.test.ts` (en-tête, journal des erreurs sans jeton), `search-requests-privacy.int.test.ts` (limites tirées des réglages ; aucun jeton dans les journaux de l'API), `search-messages.test.ts` (masquage), `e2e/demande.spec.ts` (en-tête de la page personnelle).
### Tests lents en CI (après les PR 84, 89 et 90)
- **Cause commune** : des tests de propriété et de simulation qui durent 1 à 3 s en local dépassent le délai par défaut de 5 s quand la CI fait tourner 40 fichiers en parallèle.
- **Délais explicites** (`it(nom, { timeout: 60_000 }, fn)`, comme dans les PR 84 et 90), après mesure de chaque suite unitaire :
  - `packages/shared` : décomptes de caution aléatoires, détection d'erreurs injectées dans les imputations, références d'annonces tirées au hasard (en plus de l'échéancier, des imputations et des relevés, déjà faits) ;
  - `apps/web` : tirages des numéros de téléphone des tests de bout en bout (la construction de production avait déjà 240 s) ;
  - `apps/api` : fichiers hostiles de l'import Excel (archives démesurées, classeurs géants : plus de 3 s en CI).
- **Le délai par défaut ne change pas** : un test bloqué échoue toujours en 5 s.
- **Rapport des tests lents** (`scripts/vitest-slow-tests.mjs`) sur les trois suites unitaires : à la fin de chaque exécution, la liste des tests de plus d'une seconde, avec leur délai ; en CI, un avertissement annoté sur le fichier de chacun. Les tests d'intégration (délai de 20 s, base partagée) n'y sont pas : ils dépassent tous la seconde.

### Étape 4b : écrans « Recherches clients », back-office des demandes, « Mes demandes »
- **Rapprochement sur l'appareil** (règle partagée `matchClientSearch`, `packages/shared/search-match`) :
  - location : unités **disponibles** au sens de la règle 13 (fiche active, libre ou en préavis, prête), publiées ou non ; une unité en préavis est libre à la fin du préavis enregistré, comparée à la date d'entrée souhaitée ;
  - achat (réponse du porteur, option C) : biens sous mandat de vente en vigueur couvrant le bien entier, occupés compris ; prix de l'annonce de vente, même suspendue ou interne ; sans prix, le bien est montré « Prix à confirmer », après les biens au prix connu, si les autres critères correspondent ;
  - tolérances : celles des réglages par défaut (l'appareil ne reçoit pas les réglages du back-office) ;
  - jamais un logement d'une autre organisation : tout vient de la base locale de l'organisation active.
- **Écrans** (`/app/recherches-clients`, `/app/recherches-clients/<id>`) :
  - lus sur l'appareil, sans appel réseau, hors connexion compris ; cartes sur téléphone et tablette, tableau sur ordinateur ;
  - nombre de logements qui correspondent à chaque recherche ;
  - formulaire de la vitrine sans code SMS, plus le prospect lié, l'agent affecté (direction et gestion) et la mention « Le client accepte d'être recontacté », datée ;
  - fiche : statut libre (réouverture comprise), logements correspondants (« En ligne » ou non, « Proche de la recherche », « Prix à confirmer ») ;
  - « Prévenir par WhatsApp » : message pré-rempli (logement, prix s'il est connu, lien de l'annonce seulement si elle est en ligne), seulement si le client accepte d'être recontacté ; aucun envoi automatique ;
  - profil lecture : consultation seulement ; agent de terrain : ses recherches ;
  - fiche d'un bien : « N recherches de clients correspondent » sur chaque unité disponible concernée.
- **Navigation** : « Recherches clients » pour la direction, la gestion, le profil lecture, l'agent de terrain et le bailleur ; « Demandes de recherche » au back-office.
- **Back-office** (`/admin/demandes`) : chiffres du mois ; réglages (modifiables par l'administrateur général, motif exigé) ; assistance (numéro, motif, renvoi du lien, arrêt).
- **« Mon compte »** : « Mes demandes », en lecture (résumé, état, nombre d'annonces signalées), avec « Retrouver mes liens » et « Laisser une demande » ; les gestes passent par le lien reçu par SMS.
- **Notification dans l'application** (réponse du porteur : maintenant, même mécanisme que les prospects du lot 12, base locale surveillée, appareil ouvert, pas de centre de notifications) :
  - pastille « Recherches clients (N) » dans la coque : recherches en cours pour lesquelles un logement correspond ;
  - alerte quand une unité devient disponible et correspond à une recherche en cours, une seule fois par couple (recherche, unité) et par appareil (mémoire gardée dans le navigateur, par organisation) ; rien au premier passage sur l'appareil, rien pour une recherche qui vient d'être notée ; Échap la ferme.
- **Tolérances sur l'appareil** (décision du porteur) : les valeurs par défaut, 15 % et une chambre, fixées dans `packages/shared` (`CLIENT_SEARCH_TOLERANCES`) pour les recherches des clients ; l'écran des réglages du back-office précise « Ces réglages s'appliquent aux demandes de la vitrine. »
- **Textes validés**, avec les retouches du porteur : message WhatsApp de location (type, chambres, quartier, loyer, lien de l'annonce en ligne, nom de l'organisation) et d'achat (type, quartier, prix seulement s'il est connu, jamais « Prix à confirmer ») ; « Pas en ligne » devient « Non publiée ».
- **Tests (écrits d'abord en rouge)** :
  - `search-match.test.ts` : unités disponibles (règle 13), préavis et date d'entrée ; achat avec prix sous le budget, au-dessus, sans prix ; mandat de vente absent ; autres critères pour un bien sans prix ;
  - `client-searches.test.ts` (web) : lignes locales, offres, « Prévenir par WhatsApp » selon l'accord, compteur de l'unité ; messages WhatsApp (location, achat avec prix, achat sans prix, annonce non publiée) ; tolérances fixées ; alerte une seule fois par couple et par appareil ;
  - `e2e/recherches-clients.spec.ts` (5 tests, vraie API et PowerSync, chaque test autonome pour la CI qui les fait tourner en parallèle) : noter une recherche sur téléphone, logement rapproché, WhatsApp avec et sans accord, statut trouvée puis rouverte, compteur sur la fiche du bien, pastille, alerte quand une nouvelle unité correspond (une fois, pas après rechargement) ; mention des réglages au back-office ; profil lecture ; liste, back-office et « Mon compte » sur les trois appareils, sans débordement ;
  - `profiles.test.ts` et `e2e/coque.spec.ts` : nouvelles entrées de menu.
- **Régression locale** : `annonces`, `backoffice`, `coque`, `sync`, `properties` (Playwright), tests unitaires du web, `lint` et `typecheck` passent.

### Pastille « Recherches clients (N) » (réponse du porteur, après la fusion de la PR 93)
- N compte les **nouveautés non vues**, comme la pastille des prospects : les recherches en cours qui ont au moins un logement correspondant apparu depuis la dernière ouverture de la liste sur cet appareil.
- Ouvrir la liste remet N à zéro (les couples recherche-logement de ce moment sont gardés dans le navigateur, par organisation) ; le nombre total de logements correspondants reste affiché dans la liste et sur chaque fiche.
- Tests : `client-searches.test.ts` (jamais ouverte, ouverte, nouvelle correspondance, deux pour la même recherche, relecture) ; `e2e/recherches-clients.spec.ts` (nouvelle correspondance : pastille à 1 et alerte ; liste ouverte : 0 ; rechargement : toujours 0).

### Étape 5 : critères d'acceptation, coût des SMS
**Critères d'acceptation du prompt**
- [x] Un visiteur sans compte enregistre une demande en moins d'une minute sur téléphone, code SMS compris : `e2e/demande.spec.ts` mesure le parcours (formulaire, code, confirmation) sur téléphone et exige moins de 60 secondes.
- [x] Une annonce publiée qui correspond déclenche le message en moins de 5 minutes, hors heures de silence : le vrai worker (`search-alerts.int.test.ts`) et `e2e/demande.spec.ts` reçoivent l'alerte en quelques secondes après la publication (réveil par la base, puis envoi aussitôt) ; à défaut de réveil, le vidage toutes les 30 secondes et l'envoi toutes les 5 minutes tiennent la borne.
- [x] Un clic sur « Je ne suis plus intéressé » arrête tout envoi immédiatement, sans connexion ni code : page Stop à un seul bouton (ouvrir le lien n'arrête rien, l'envoi du formulaire arrête), statut relu sous verrou juste avant chaque envoi (`search-alerts.int.test.ts` : un message préparé ne part pas après l'arrêt) ; lien révoqué compris.
- [x] Aucune organisation ne peut obtenir la liste des demandes de la vitrine : RLS forcée et portée `search` hors de tout contexte d'organisation (`search-requests-db.int.test.ts`) ; test « canari » sur chaque route GET des organisations (`search-requests.int.test.ts`) ; aucun droit pour `app_sync` et aucune table `search_*` dans le flux PowerSync (`sync.int.test.ts`, `e2e/sync.spec.ts`) ; `app_admin` par des fonctions dédiées seulement.
- [x] JavaScript des pages de la demande < 100 Ko compressés : aucun script de l'application sur ces pages (Playwright, trois appareils) ; seule la page personnelle charge `demande-notifications.js` (1,1 Ko compressé), quand une clé VAPID est configurée ; service worker `demande-sw.js` : 0,5 Ko.
- [x] Journal des lots mis à jour, avec une estimation du coût des SMS pour un mois de pilote : ci-dessous.

**Coût des SMS** (hypothèse de travail : 25 FCFA par SMS, prix à confirmer au lot 13 ; codes, alertes, reconfirmations, codes de « Retrouver mes demandes » et liens renvoyés par l'assistance). Hypothèses par demande confirmée et par mois :

| Poste | Cas moyen | Cas plafond |
| --- | --- | --- |
| Codes de confirmation (nouveaux codes et demandes non confirmées compris) | 1,3 | 2 |
| Codes de « Retrouver mes demandes » | 5 % des demandes | 15 % |
| Alertes | 3 par mois, dont 80 % par SMS (20 % par notification du navigateur, gratuite) | 8 par mois (plafond), toutes par SMS |
| Reconfirmations (une tous les 90 jours) | 1/3 des demandes par mois, en régime établi (aucune le premier mois) | toutes les demandes le même mois |
| Liens renvoyés par l'assistance | 2 % des demandes | 10 % |

| Scénario | SMS par mois | Coût du mois |
| --- | --- | --- |
| Pilote, 300 demandes confirmées, cas moyen | 390 + 15 + 720 + 100 + 6 = 1 231 | 30 775 FCFA |
| Pilote, 300 demandes, cas plafond | 600 + 45 + 2 400 + 300 + 30 = 3 375 | 84 375 FCFA |
| Après le lancement, 1 000 demandes, cas moyen | 1 300 + 50 + 2 400 + 333 + 20 = 4 103 | 102 575 FCFA |
| Après le lancement, 1 000 demandes, cas plafond | 2 000 + 150 + 8 000 + 1 000 + 100 = 11 250 | 281 250 FCFA |

- Soit environ 103 FCFA par demande et par mois dans le cas moyen, 281 FCFA au plus.
- Les alertes pèsent de 58 % (cas moyen) à 71 % (plafond) du total : le plafond mensuel (8) et les notifications du navigateur sont les deux leviers.
- Le total du mois affiché par le back-office ne compte que les messages des demandes (alertes et reconfirmations) : les codes passent par le module identity, et les liens renvoyés par l'assistance sont journalisés à part (réponse du porteur). Ces deux postes s'ajoutent donc au chiffre du back-office.
- Le plafond global de 200 codes par heure (réponse 1) borne la fraude aux codes à 200 × 25 = 5 000 FCFA par heure au pire.

**Définition de « terminé » (CLAUDE.md §7)**
- [x] `pnpm lint`, `pnpm typecheck` et `pnpm test` passent sans test désactivé (CI de chaque PR et de main).
- [x] Tests listés dans le prompt, dont les tests d'accès croisé de chaque nouvelle table (`client_searches` : SQL, API, appareil, flux PowerSync ; tables de plateforme : RLS et canari).
- [x] Règles du §5 concernées couvertes : 1 (cloisonnement, tables de plateforme), 4 (journal d'audit : réglages, assistance, recherches des clients), 13 (disponibilité des unités dans le rapprochement), 15 (aucune demande transmise à une organisation hors « Ça m'intéresse »).
- [x] Migrations 0032 et 0033 sur une base vide et sur une base du lot 12 remplie (`migration-0032.int.test.ts`, CI).
- [x] Écrans vérifiés par Playwright sur téléphone, tablette et ordinateur, sans débordement horizontal (`demande.spec.ts`, `recherches-clients.spec.ts`).
- [x] Aucune fonctionnalité hors périmètre : les statistiques anonymes pour les agences, le prix de vente au mandat et l'API WhatsApp sont inscrits pour après le lot 14.

**Questions ouvertes reportées** : durées de conservation et identité du responsable du traitement (juriste, lot 13) ; prix réel du SMS et prestataire (lot 13) ; boîte confidentialite@ziga.com à créer (lot 13).

### Découpage
- Étape 0 : ouverture du lot (ce journal, `docs/LOTS.md`, prompt, question ouverte).
- Étape 1 : règles pures (`search-match.ts`, mobiles +226, textes GSM 7 bits, réglages par défaut, interrupteurs) et page `/confidentialite` provisoire ; arrêt pour la relecture des textes.
- Étape 2 : migrations, protection des tables de plateforme, `client_searches`, tests SQL et PowerSync.
- Étape 3a : API des demandes de la vitrine (codes, plafond global, prospect, compte).
- Étape 3b : worker (file, rapprochement, envoi, reconfirmation, effacement, `web-push`).
- Étape 3c : API de `client_searches`, synchronisation, API du back-office.
- Étape 4a : pages de la vitrine et notifications du navigateur.
- Étape 4b : « Recherches clients » et écrans du back-office.
- Étape 5 : critères, coût des SMS, journal, `.env.example`. Fait (toutes les étapes sont fusionnées, PR 84 à 93, plus cette PR).

---

## Hors lot — Simplicité et accessibilité des écrans — 28/12/2026

Demande du porteur : rendre la plateforme utilisable sans formation, y compris par une personne qui lit peu. Interface seulement : ni API, ni base, ni permission, ni règle métier modifiée ; aucune dépendance ajoutée.

### Fait
- **Composants communs** décrits dans `docs/UX.md` §5 : tuiles, choix en images, état vide, filtres repliés, contact, écoute, installation, message de réussite.
- **Locataire** : solde en grand (couleur, icône et mot), appel et WhatsApp, tuiles d'actions ; un problème se signale en touchant une image ; motifs de préavis tout faits.
- **Propriétaire** : patrimoine en trois chiffres illustrés, contact direct du gestionnaire.
- **Agence** : tableau de bord avec barre de progression et impayés en rouge ; bouton « Valider » sur une barre pleine au-dessus des onglets ; montant saisi relu avec ses séparateurs de milliers ; confirmation après l'encaissement ; écran « Plus » en tuiles par section ; filtres repliés sur téléphone.
- **Vitrine** : « Louer » et « Acheter » en grandes tuiles, accès à « Mon espace », chambres et surface en icônes, quartiers repliés par commune dans la demande de recherche.
- **Écoute** (« Écouter ») : voix française de l'appareil seulement, rien n'est envoyé.
- **PWA** : raccourcis d'installation ; les deux variantes de SQLite avec chiffrement, jamais chargées, ne sont plus mises en cache à l'installation (2,9 Mo compressés sur 6,8).
- **Accessibilité** : contenu à 16 px partout, galerie de photos défilable au clavier.

### Écarts et dette
- La voix dépend de l'appareil ; le navigateur des tests n'en a pas, elle y est simulée. À essayer sur de vrais téléphones d'entrée de gamme.
- Les écrans du back-office n'ont reçu que les composants communs.

### Questions ouvertes
- Mooré, dioula et fulfuldé : aucune voix de synthèse connue sur les téléphones courants (à revérifier). La voie proposée est l'enregistrement de phrases par des locuteurs, à décider par le porteur.
- Tester les écrans avec quelques locataires et agents qui lisent peu.
