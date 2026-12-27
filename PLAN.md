# Plan : navigation, Node.js 26, esbuild et accès à MongoDB

> Statut : **phases 1 à 5 codées et testées le 2026-12-27**. Il reste la mise en production (phase 6).
> Ce plan reprend pour le calendrier les phases 0a et 0b de `PLAN-DOCUMENTS-LIVRES.md` (dépôt `decouverto-website`), déjà codées là-bas. Les fichiers `scripts/build.mjs`, `libs/db.js` et `app.js` de ce dépôt servent de modèles.

## 1. Objectifs

1. **Navigation** : faire pointer « Documents » vers la nouvelle page `https://decouverto.fr/documents/` et retirer le lien « Bénévoles ».
2. **Node.js** : passer à Node 26 LTS (**v26.15.1**).
3. **Front-end** : remplacer Gulp 3 et browserify par esbuild et Lightning CSS.
4. **MongoDB** : passer de Mongoose 5.6 à Mongoose 9, et remplacer `connect-mongodb-session` par `connect-mongo`.
5. **Docker** : créer un environnement de développement, comme sur le site principal, qui utilise la base MongoDB de `decouverto-website`.

Les données, les URL et les fonctions du site ne changent pas.

## 2. Navigation

### 2.1 Lien « Documents »

| Page | Aujourd'hui | À faire |
|---|---|---|
| [views/index.ejs](views/index.ejs) | `//documents.decouverto.fr/` | `https://decouverto.fr/documents/` |
| [views/event.ejs](views/event.ejs) | ni « Chansons » ni « Documents » | ajouter les deux liens, via le menu commun (§2.3) |
| [views/includes/footer.ejs](views/includes/footer.ejs) | pas de lien | ajouter « Documents » dans « Liens utiles », comme sur le site principal (optionnel) |

La nouvelle page est en ligne, et l'ancienne adresse y redirige déjà.

### 2.2 Lien « Bénévoles »

Le lien à retirer est `https://benevoles.decouverto.fr/`. **Au 2026-12-27, il est introuvable dans ce dépôt**, historique compris, ainsi que sur la page d'accueil en ligne du calendrier. Il se trouvait dans le pied de page et l'accueil de `decouverto-website`, d'où il a été retiré le 2026-12-26 (commit `7437d9d`).

- Ne pas le réintroduire en recopiant un ancien menu ou pied de page du site principal.
- Contrôle final : `git grep -i -E "b(é|e)n(é|e)voles?"` ne doit trouver que ce plan.
- S'il est encore visible quelque part, noter l'adresse de la page (§8).

### 2.3 Un seul menu pour les deux pages

Le menu est écrit deux fois, et les deux versions ont divergé : le menu mobile ajouté en mars 2026 (commit `1f26a96`) n'existe que sur l'accueil. Ce commit a aussi retiré les styles de l'ancien menu (`ul.nav`), que la page d'un événement utilise encore : il s'y affiche sans mise en forme.

- Créer `views/includes/nav.ejs` avec le menu de `index.ejs`, et l'inclure dans `index.ejs` et `event.ejs`.
- « Calendrier » pointe vers `/` au lieu de `#`, pour fonctionner aussi depuis la page d'un événement.
- Déplacer le code du menu mobile de [public/javascripts/index/index.js](public/javascripts/index/index.js) vers `public/javascripts/shared/nav.js`, chargé avec `require` par les bundles `index` et `event`.

## 3. Node.js 26 LTS (v26.15.1)

- Ajouter `.nvmrc` (`26.15.1`) et `"engines": { "node": ">=26" }` dans [package.json](package.json).
- Retirer le script `preinstall` (`npm-force-resolutions`) et le bloc `resolutions` : ils ne servent qu'à faire tourner Gulp 3 sur un Node récent.
- Régénérer `package-lock.json` avec le npm de Node 26.
- Retirer les dépendances qu'aucun fichier n'utilise : `moment`, `semver`, `utils-indexof`.
- **Serveur** : Node v26.15.1 est installé avec nvm. [decouverto-calendar.service](decouverto-calendar.service) l'appelle par son chemin complet (`/home/cjung/.nvm/versions/node/v26.15.1/bin/node`), comme le site principal. Le `/usr/bin/node` de la machine n'est donc pas à modifier.
- **Changement de version** : le numéro est écrit dans ce chemin. Avant de supprimer v26.15.1 avec nvm, modifier les fichiers `.service` des deux sites.
- **Dossier de déploiement** : `/repos/decouverto-calendar`. L'ancien dossier `/www-calendar` n'existe plus. Caddy sert directement les styles et les scripts depuis `/repos/decouverto-calendar/public` : le Caddyfile du dépôt `decouverto-website` a été corrigé le 2026-12-27 (commit `c4841ee`).
- **Installer ce service en même temps que le nouveau code** : l'ancien code (Mongoose 5.6, ancien gestionnaire de sessions) n'a pas été testé sous Node 26.

### 3.1 Docker pour le développement

Créer un `Dockerfile` et un `docker-compose-dev.yml` sur le modèle de `decouverto-website`. **Aucun service `mongo` n'est déclaré ici** : le calendrier rejoint le réseau Docker du site principal et utilise son conteneur `mongo`. Les deux sites partagent ainsi les mêmes comptes, comme en production. La production reste sous systemd.

```dockerfile
FROM node:26
WORKDIR /usr/src/app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 8001
```

```yaml
services:
  calendar:
    build: .
    tty: true
    command: sh -c "tail -f /dev/null"
    ports:
      - 8001:8001
      - 3002:3002
      - 3003:3003
    volumes:
      - .:/usr/src/app
      # Garde les modules Linux du conteneur au lieu de ceux de l'hôte
      - /usr/src/app/node_modules
    networks:
      - website

networks:
  website:
    name: decouverto-website_default
    external: true
```

Utilisation, avec les deux dépôts côte à côte :

```sh
docker compose -f ../decouverto-website/docker-compose-dev.yml up -d mongo
docker compose -f docker-compose-dev.yml up -d --build
docker compose -f docker-compose-dev.yml exec calendar npm run code
```

- **Premier démarrage sous Windows** : Docker Desktop demande dans une fenêtre s'il peut partager le dossier du dépôt. Tant qu'on n'a pas répondu « Yes », `up` semble bloqué, sans message. S'il reste bloqué après la réponse, redémarrer Docker Desktop (`docker desktop restart`) : les conteneurs du site principal repartent seuls, avec leurs bases.
- **Ordre de démarrage** : le `mongo` du site principal d'abord. Sinon, le réseau n'existe pas et Compose refuse de démarrer.
- **Nom du réseau** : il vient du dossier `decouverto-website`. Si le dossier porte un autre nom, l'adapter (`docker network ls`).
- **Adresse de MongoDB** : `mongo` dans Docker, `localhost` sinon. Reprendre `libs/is-docker.js` du site principal dans `lib/is-docker.js`. Hors Docker, le calendrier atteint la même base par le port 27017, que le site principal publie déjà.
- **Ports de browser-sync** : 3002 et 3003, car le site principal occupe 3000 et 3001.
- **Fichiers modifiés sous Windows** : le conteneur ne reçoit pas toujours l'événement. Utiliser `usePolling` dans `scripts/build.mjs`, comme sur le site principal, et `--legacy-watch` pour nodemon.
- **`.dockerignore`** : `node_modules`, `.git`, `tmp`, `mongo_backups`, les images des événements et `email-password.json`. Ce dernier contient un mot de passe : le conteneur le lit par le montage du dossier, jamais depuis l'image.
- **Données partagées** : le `mongo` du site principal n'a pas de volume nommé. Un `docker compose down` lancé dans `decouverto-website` fait donc perdre les bases des deux sites au démarrage suivant. Utiliser `stop`, ou restaurer les dumps.
- **Après un changement de dépendances** : relancer `up -d --build -V`, pour renouveler aussi le volume `node_modules`.

### 3.2 Données de test

Deux dumps de production (serveur MongoDB 4.4.4) sont dans `tmp/`, ignorés par git. Ils servent au débogage et à la recette.

| Fichier | Base | Contenu |
|---|---|---|
| `tmp/decouverto-calendar.gz` | `decouverto-calendar` | 72 événements, 190 inscriptions (92 adresses) |
| `tmp/decouverto-mongo.gz` | `decouverto` | 3 comptes administrateurs |

**À savoir sur la base du calendrier**
- Elle date du 2026-12-27. À cette date, l'accueil affiche 20 événements à venir, comme le site en ligne ; le dernier est du 2028-11-05.
- La page d'un événement passé redirige vers l'accueil : tester avec un événement à venir.
- Point de comparaison : « Le hiboux Grand Duc avec Loïc Messe » (2027-01-09) doit afficher 8 participants, soit 6 inscrits et 2 participants initiaux.
- Aucun événement n'est complet : pour tester ce cas, baisser la limite de places d'un événement dans l'admin.
- Les liens entre événements et inscriptions sont cohérents : aucun orphelin.
- Il n'y a pas de collection `sessions` : `connect-mongo` doit la créer, avec son index d'expiration, à la première visite d'une page qui utilise les sessions (`/admin`, `/email`).
- Les images ne sont pas dans le dump : copier `public/images/` depuis le serveur, ou accepter des images manquantes.

**Restauration**, uniquement dans le `mongo` de développement partagé (§3.1). `--drop` remplace les collections du dump, donc aussi les comptes du site principal en développement :

```sh
docker compose -f ../decouverto-website/docker-compose-dev.yml cp tmp/decouverto-mongo.gz mongo:/tmp/decouverto-mongo.gz
docker compose -f ../decouverto-website/docker-compose-dev.yml cp tmp/decouverto-calendar.gz mongo:/tmp/decouverto-calendar.gz
docker compose -f ../decouverto-website/docker-compose-dev.yml cp scripts/dev-data.js mongo:/tmp/dev-data.js
docker compose -f ../decouverto-website/docker-compose-dev.yml exec mongo mongorestore --gzip --archive=/tmp/decouverto-mongo.gz --drop
docker compose -f ../decouverto-website/docker-compose-dev.yml exec mongo mongorestore --gzip --archive=/tmp/decouverto-calendar.gz --drop
docker compose -f ../decouverto-website/docker-compose-dev.yml exec mongo mongo decouverto-calendar /tmp/dev-data.js
```

La dernière commande lance [scripts/dev-data.js](scripts/dev-data.js), qui remplace les noms et adresses des inscrits, pour qu'aucun e-mail ne parte vers une vraie personne. À lancer après **chaque** restauration.
- Une même personne garde la même adresse pour toutes ses inscriptions.
- Le relancer ne change rien.
- Il refuse de tourner hors d'un conteneur Docker, donc sur le serveur de production.

## 4. Build : esbuild et Lightning CSS

Adapter `scripts/build.mjs` du site principal, et supprimer `gulpfile.js`.

| Cible | Source | Sortie (inchangée) |
|---|---|---|
| `index`, `event`, `admin` | `public/javascripts/<nom>/index.js` | `public/javascripts/<nom>/build.js` |
| `css` | `index-styles.css`, `admin-styles.css` | `public/stylesheets/*.min.css` |

- **À ne pas reprendre** : pdf.js, les modules ES et les mentions légales. Le proxy de browser-sync vise le port **8001**, et browser-sync écoute sur 3002 et 3003 (§3.1).
- **Réglages** : format `iife`, cible `es2017`, `define` pour `global` et `process.env.NODE_ENV`, et `"browserslist": ["last 2 versions", "not dead"]`.
- **Scripts npm** : `build` devient `node scripts/build.mjs`, et `serve` ajoute `--watch`. `code`, `code-client` et `code-front` appellent `npm run serve` au lieu de `gulp serve`.
- **Dépendances ajoutées** : `esbuild` 0.28.2 (version exacte), `lightningcss`, `browserslist`. `browser-sync` passe en 3.x et `nodemon` en 3.x.
- **Dépendances retirées** : `gulp`, `gulp-*`, `gulplog`, `browserify`, `through`, `vinyl-*`, `rimraf`.
- **Git** : `public/javascripts/event/build.js` est versionné, contrairement aux deux autres. Le retirer (`git rm --cached`) et l'ignorer.

Vérifié le 2026-12-27 avec Node 26.15.1, sous Windows et dans Docker : les fichiers compilés sont les mêmes, et ils ont été testés dans Edge, TinyMCE compris.

## 5. Accès à MongoDB

### 5.1 Choix

| Avant | Après |
|---|---|
| `mongoose` 5.6.0 | `mongoose` 9.x (9.13.6 au 2026-12-27) |
| `connect-mongodb-session` 1.4 (pilote `mongodb` 2.2) | `connect-mongo` 6.x |
| — | `mongodb` `~7.9`, ajouté explicitement |

- **On garde Mongoose**, alors que le site principal utilise le pilote seul : ici, les schémas et `populate` servent dans presque toutes les routes.
- **`mongodb` doit suivre la version demandée par Mongoose** (`~7.9`). `connect-mongo` accepte toute version à partir de la 5 : sans cette ligne, npm pourrait installer la 8.0 à côté de la 7.9. Contrôle : `npm ls mongodb` n'affiche qu'une version.
- **Version du serveur** : MongoDB **4.4.4** en production. Le pilote 7.9 exige la 4.4 ou plus (constante `MIN_SUPPORTED_SERVER_VERSION` du paquet) : elle convient, et on ne la change pas. Une version plus récente du pilote peut abandonner la 4.4 : vérifier cette constante avant toute mise à jour majeure de Mongoose.

### 5.2 Deux bases, une seule connexion

| Base | Collections | Accès du calendrier |
|---|---|---|
| `decouverto-calendar` | `events`, `emails`, `sessions` | lecture et écriture |
| `decouverto` | `users` (comptes gérés par le site principal) | **lecture seule** |

[lib/connections.js](lib/connections.js) ouvre la connexion et expose `Events`, `Emails`, `connect()` et `findUserByEmail(email)` :

- L'hôte est `mongo` dans Docker et `localhost` sinon (§3.1).
- `findUserByEmail` lit `users` par le même client (`getClient().db('decouverto')`). Il ne crée ni collection ni index : si `users` existait déjà, vide, le site principal ne créerait pas son index unique.
- La recherche ignore la casse, avec la même collation que `libs/db.js` du site principal (`{ locale: 'en', strength: 2 }`). Un compte se connecte ainsi de la même façon sur les deux sites.
- [bin/decouverto-calendar](bin/decouverto-calendar) attend `connect()` avant d'écouter, et s'arrête avec un message clair en cas d'échec (systemd le relance).
- L'option `useNewUrlParser` disparaît : le pilote 7 ne la connaît plus.

**Sessions** : `connect-mongo` reçoit le client de cette connexion (`clientPromise`), avec `collectionName: 'sessions'` et `stringify: false`, comme sur le site principal. Au pire, les administrateurs devront se reconnecter.

### 5.3 Des callbacks vers `async` / `await`

Mongoose n'accepte plus de callbacks depuis la version 7. Toutes les requêtes de [routes/index.js](routes/index.js), [routes/api.js](routes/api.js), [routes/email.js](routes/email.js) et [app.js](app.js) sont donc à réécrire.

**Piège principal** : Express 4 n'attrape pas les erreurs d'une route `async`, et Node arrête alors le processus. Créer `lib/async-route.js`, qui transmet l'erreur à `next`, et l'utiliser pour chaque route `async`. Créer aussi `lib/find-by-id.js`, qui répond 404 pour un identifiant inconnu ou invalide.

Points à traiter pendant la réécriture :

| Endroit | Problème | Correction |
|---|---|---|
| `POST /api/emails` | charge les inscrits sans leur `_id`, puis ajoute un inscrit et enregistre l'événement | charger aussi `_id`, et tester l'inscription, le doublon et la limite. Enregistrer l'inscription **avant** l'événement : sinon, une inscription refusée par la validation laisse son identifiant dans l'événement |
| `DELETE /api/events/:id` | supprime les inscriptions une par une avec `async-each` | un seul `deleteMany` sur les `_id` de l'événement ; retirer `async-each` |
| `/ics-file/:id`, `/api/events/:id`, `/email/…` | événement ou inscription introuvable non géré. Dans l'ancien code, une simple visite de `/ics-file/<identifiant inconnu>` **arrête le serveur** | réponse 404, ou message d'erreur pour la désinscription |
| `GET /email/:email` | `next` est utilisé sans être déclaré ; plante si l'événement a été supprimé | erreurs transmises par `async-route.js` ; ignorer ces inscriptions |
| `getDay` dans `routes/email.js` | affiche `010` pour octobre | tester `getMonth() + 1 < 10` |

Les e-mails d'inscription et de désinscription partent toujours **après** la réponse. Un échec d'envoi est écrit dans les journaux et ne doit pas arrêter le serveur.

### 5.4 Critères d'acceptation

1. Avec les dumps restaurés (§3.2), les 72 événements et les 190 inscriptions s'affichent comme avant, sans migration.
2. Avec une base vide, le site démarre et affiche « Aucun événements disponible ».
3. Les comptes du site principal se connectent avec leur mot de passe actuel, et `users` n'est jamais modifiée.
4. La session d'un administrateur survit à un redémarrage du calendrier.

## 6. Étapes

### Phase 1 : lien « Documents »
- [x] Remplacer l'adresse (§2.1). Elle se trouve maintenant dans le menu commun de la phase 3.
- [x] Vérifier l'absence de « Bénévoles » (§2.2).

### Phase 2 : Node 26, Docker et build
- [x] Restaurer les deux dumps de `tmp/` et lancer `scripts/dev-data.js` (§3.2), **avant** toute réécriture, pour disposer d'un point de comparaison.
- [x] `.nvmrc`, `engines`, retrait de `preinstall` et `resolutions` (§3).
- [x] `Dockerfile`, `docker-compose-dev.yml`, `.dockerignore` et `lib/is-docker.js` ; utiliser l'hôte `mongo` dans Docker dès cette phase, dans `app.js` et `lib/connections.js` (§3.1).
- [x] `scripts/build.mjs`, scripts npm, dépendances, retrait de Gulp (§4).
- [x] Retirer `event/build.js` de git.
- **Fin** : `npm ci` et `npm run build` passent sous Node 26 depuis un clone neuf, et `npm run serve` recharge la page. Dans Docker, le conteneur démarre et atteint le `mongo` du site principal ; les deux sites tournent en même temps. Vérifié le 2026-12-27 dans le vrai dossier, avec les deux sites lancés en même temps.

### Phase 3 : menu commun
- [x] `views/includes/nav.ejs` et `shared/nav.js` (§2.3).
- [x] Lien « Documents » dans le pied de page (optionnel).
- **Fin** : menu identique sur l'accueil et sur la page d'un événement, sur ordinateur et sur mobile.

### Phase 4 : MongoDB
- [x] Dépendances, `lib/connections.js`, démarrage, sessions et connexion des comptes (§5.1, §5.2).
- [x] `lib/async-route.js` et réécriture des routes (§5.3).
- **Fin** : critères du §5.4 respectés, et `npm ls mongodb` n'affiche qu'une version.

### Phase 5 : recette
Utiliser un faux serveur SMTP : `lib/emails.js` écrit aux vrais inscrits d'une base copiée.

Faite le 2026-12-27 avec les dumps du §3.2 et un faux serveur SMTP. L'ancienne et la nouvelle version ont été comparées sur 486 réponses : seules diffèrent les corrections voulues (menu, pied de page, dates d'octobre).
- [x] Public : accueil, page d'un événement, fichier `.ics`, ancien lien `/#/<id>`.
- [x] Inscription : réussie, en double (refusée), événement complet (refusée). Désinscription par la page `/email/<adresse>`.
- [x] Admin : connexion et déconnexion, mauvais mot de passe, création et modification d'un événement (TinyMCE), ajout et retrait d'une image, partage (texte et bannière), liste des inscrits, e-mail groupé, suppression d'un événement.
- [x] Identifiant inconnu ou invalide sur chaque route : le serveur répond et reste en marche.
- [x] Aucune nouvelle erreur dans la console du navigateur. Trois messages sans effet existaient déjà dans l'admin.

### Phase 6 : mise en production
- [ ] Vérifier la version de Node : `/home/cjung/.nvm/versions/node/v26.15.1/bin/node -v`.
- [ ] Sauvegarder les deux bases avec `mongodump`, ainsi que `public/images/`.
- [ ] Arrêter le calendrier, et garder une copie du fichier `.service` installé.
- [ ] `nvm use 26.15.1`, pour que `npm` utilise la même version que le service.
- [ ] `git status` : le dossier doit être propre, sinon `git pull` peut refuser de continuer.
- [ ] `git pull`, `npm ci` (sans `--omit=dev`, le build a besoin de ces paquets), `npm run build`. `git pull` supprime `event/build.js` : sans le build, l'inscription ne marche plus sur la page d'un événement.
- [ ] Installer le nouveau fichier `.service`, puis `systemctl daemon-reload`.
- [ ] Vérifier que le Caddyfile du serveur est identique à celui de `decouverto-website` (§3).
- [ ] Redémarrer le calendrier et Caddy, puis refaire les tests publics et une connexion à l'admin.
- **Retour arrière** : revenir au commit précédent et à l'ancien fichier `.service`, donc à l'ancien Node, puis réinstaller et reconstruire. Conserver l'ancien `node_modules` et les fichiers compilés jusqu'à la fin des tests. Les bases ne changent pas de structure.

## 7. Hors périmètre

- Mises à jour majeures d'`express`, `ejs`, `multer`, `helmet`, `passport`, `nodemailer` et AngularJS.
- Version du serveur MongoDB.
- `express-beautify` : sous Node 26, son ancien `clean-css` échoue sans bruit. Le CSS écrit dans les pages n'est donc plus réduit : elles sont un peu plus lourdes, avec le même affichage.
- Limite de places : l'accueil compte les participants initiaux (`initial_number_participants`), mais ni la page d'un événement ni l'API ne le font. Un événement « complet » accepte donc encore des inscriptions. À corriger séparément.

## 8. Question ouverte

1. **« Bénévoles »** : où le lien est-il encore visible ? S'il s'agissait du site principal, c'est déjà fait.

## 9. Fichiers concernés

| Fichier | Action |
|---|---|
| `views/includes/nav.ejs`, `public/javascripts/shared/nav.js` | nouveaux : menu commun |
| [views/index.ejs](views/index.ejs), [views/event.ejs](views/event.ejs) | menu commun, nouveau lien « Documents » |
| [views/includes/footer.ejs](views/includes/footer.ejs) | lien « Documents » (optionnel) |
| `public/javascripts/{index,event}/index.js` | chargent `shared/nav.js` |
| `scripts/build.mjs` | nouveau |
| `gulpfile.js`, `public/javascripts/event/build.js` | retirés de git |
| `Caddyfile` (dépôt `decouverto-website`) | `root` du calendrier : `/repos/decouverto-calendar/public` : déjà modifié |
| `.nvmrc` | nouveau (`26.15.1`) |
| [decouverto-calendar.service](decouverto-calendar.service) | Node v26.15.1 (nvm) et dossier `/repos/decouverto-calendar` : déjà modifié |
| `Dockerfile`, `docker-compose-dev.yml`, `.dockerignore` | nouveaux : environnement de développement (§3.1) |
| `lib/is-docker.js` | nouveau, repris du site principal |
| `scripts/dev-data.js` | nouveau : rend anonymes les données de test (§3.2) |
| [package.json](package.json), `package-lock.json` | `engines`, `browserslist`, scripts, dépendances |
| [.gitignore](.gitignore) | `event/build.js` (les dumps de `tmp/` sont déjà ignorés) |
| [lib/connections.js](lib/connections.js) | connexion unique, lecture des comptes |
| `lib/async-route.js` | nouveau : erreurs des routes `async` |
| `lib/find-by-id.js` | nouveau : 404 pour un identifiant inconnu ou invalide |
| [lib/emails.js](lib/emails.js) | échecs d'envoi écrits dans les journaux |
| [app.js](app.js), [bin/decouverto-calendar](bin/decouverto-calendar) | sessions, connexion des comptes, démarrage |
| [routes/index.js](routes/index.js), [routes/api.js](routes/api.js), [routes/email.js](routes/email.js) | `async` / `await` et corrections du §5.3 |
| [README.md](README.md) | version de Node, commandes `build` et `serve`, démarrage avec Docker |
