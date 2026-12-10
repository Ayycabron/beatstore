# Beatstore : vitrine de prods

Un site simple : on **écoute** les prods (pas de téléchargement), on laisse son **e-mail** pour recevoir une prod, tu reçois la demande, le client reçoit un **lien WeTransfer**, puis tu lui envoies **les licences** en un clic.

## Le circuit

1. Le visiteur écoute le catalogue (lecteur sans bouton de téléchargement, fichier servi en streaming).
2. Il clique « Recevoir la prod », laisse son e-mail (+ nom d'artiste et projet, facultatif).
3. **Toi** : tu reçois un e-mail avec sa demande. **Lui** : il reçoit un accusé de réception.
4. Sur `/admin`, tu colles le lien WeTransfer → il part au client.
   Option « réutiliser 3/7 jours » : les demandes suivantes pour la même prod reçoivent ce lien **automatiquement** tant qu'il est valide.
5. Bouton « Envoyer les licences » → le client reçoit la grille des prix (prix de l'exclu réglable par prod).
6. Il choisit → « Générer le contrat » pré-rempli → Imprimer / PDF → signature → paiement → tu envoies le WAV.

## Les licences

Tout est en WAV, aucun MP3 vendu. Prix et plafonds dans `config/licenses.json` (le site, les e-mails et les contrats suivent automatiquement).

| Licence | Prix | Streams | Clips | Ventes physiques | Radio | Stems |
|---|---|---|---|---|---|---|
| WAV | 50 € | 100 000 | 1 | non | non | non |
| Premium | 80 € | 500 000 | 2 | non | oui | non |
| Illimitée (recommandée) | 180 € | illimités | illimités | oui | oui | oui |
| Exclusivité | sur offre, dès 280 € | tout illimité + synchro + Content ID, prod retirée | | | | |
| Synchro & contenus | dès 120 € (devis) | pub, film, YouTube, podcast, jeu (sans voix) | | | | |

**Offres d'exclu** : le rappeur clique « Acheter » → Exclusivité → propose son prix (minimum : `price` de la licence exclusive, ou `exclusivePrice` de la prod dans `config/beats.json` si plus haut). Tu reçois un e-mail ; dans l'admin, onglet **Offres**, tu acceptes, contre-proposes un autre prix ou refuses. S'il est accepté, il reçoit un lien de paiement valable 7 jours ; au paiement la prod sort du catalogue et les autres offres sur la prod sont closes.

Contrats vierges : `contrats/*.md` et `contrats/pdf/*.pdf` (régénérer avec `npm run contrats` après une modif des licences). Le texte complet est aussi visible publiquement sur `/licences`.

> ⚠️ Ces contrats sont une base solide (CPI L.131-3, SACEM, droit moral, rétractation), mais ce ne sont pas des documents rédigés par un avocat. Fais-les relire une fois si tu commences à vendre des exclus.

## Ajouter une prod

Nommage : `TITRE_140bpm_Am_TRAP.mp3` (+ `TITRE_140bpm_Am_TRAP.jpg` pour la cover).

**Collab** : mets le nom du collaborateur n'importe où dans le nom du fichier, par exemple `TITRE x KANDY_140bpm_Am_TRAP.mp3`, `TITRE (feat Freaky Joe)_92bpm.mp3` ou `TITRE_140bpm_Am_TRAP_achille.mp3`. La collab est détectée toute seule : « Prod. Théo Hamel x Staruski » sur la page de la prod et dans le contrat, mention dans l'e-mail de vente, badge dans l'admin (onglet Prods). Kandy = Staruski. Liste des collaborateurs et de leurs alias : `config/collabs.json` (ajoute une ligne par nouveau nom). Pour corriger une prod à la main : `"collabs": ["Achille"]` (ou `[]`) dans `config/beats.json`.
Dépose un **MP3 d'écoute avec ton tag vocal** : c'est ce qui protège vraiment, car tout son lu dans un navigateur peut être enregistré.

- **Avec Dropbox** (recommandé en ligne) : dans le dossier `DROPBOX_BEATS_DIR` (par défaut `/beatstore/prods`). Apparaît sur le site en 1 minute.
- **Sans Dropbox** (local) : dans le dossier `beats/`.

**Depuis BeatPilot** (recommandé) : menu ⋯ d'une prod → « 🌐 Publier sur le site ». BeatPilot envoie une version d'écoute MP3 128 kbps (ffmpeg si installé), déjà nommée selon la convention ci-dessus, directement dans le stockage **Vercel Blob** du site. À régler une fois dans Réglages → Site vitrine : adresse du site + mot de passe admin. « Retirer du site » supprime la copie en ligne, jamais l'original.

**Ton nom** : `to.hml`, `@to.hml`, `theoo.hml`, `theo hamel`… = toi. BeatPilot l'écrit partout « Théo Hamel » (titres, YouTube, e-mails) et ne le compte jamais comme collab ni comme tag. Sur le site, ta signature est retirée du titre (tu es déjà crédité « Prod. Théo Hamel »). Règle : `shared/me.js` (site) et `src/shared/me.ts` (BeatPilot).

**Corriger une prod (admin → Prods → Modifier)** : titre affiché, collabs, styles, ambiances. Ta correction passe avant le nom du fichier et BeatPilot ; « Rétablir l'automatique » l'efface. Sans correction, le titre est nettoyé tout seul : `@pseudo`, « (prod. X) », « prod by X », « (1) » sont retirés (titre et adresse `/prod/…`).

**Mots-clés (style, ambiance, instruments)** : les tags de la prod dans BeatPilot partent avec elle. Genres → filtre « Style » du catalogue, moods (dark, chill, sad…) → filtre « Ambiance » (affichés en français), instruments et tags libres → recherche. Tags manuels toujours envoyés, tags auto seulement s'ils sont sûrs (≥ 50 %). Modifier les tags d'une prod déjà en ligne met le site à jour tout seul ; « 🏷 Envoyer les mots-clés » (Réglages → Site vitrine) renvoie ceux de toutes les prods sans renvoyer l'audio. API : `PUT /api/admin/beats/meta` `{fileName, genres, moods, instruments, keywords}` ou `{items:[…]}`. Sans BeatPilot, une ambiance peut aussi aller dans le nom du fichier : `TITRE_140bpm_Am_TRAP_DARK.mp3`.

**Stockage Vercel Blob** : Vercel → projet → Storage → Create → Blob (accès **Private**) → connecter au projet, puis redéployer. Le site l'utilise alors automatiquement pour les prods (`prods/`) et les demandes (`data/db.json`), à la place de Dropbox et du dossier `demo/`. Le plan gratuit a un quota (environ 1 Go) : les MP3 128 kbps (~3 Mo) en laissent passer plusieurs centaines.

Réglages par prod dans `config/beats.json` : prix de l'exclu, `sold: true` pour la retirer après une exclu, `featured: true` pour la mettre en avant.

## Lancer en local

```bash
cp .env.example .env      # puis remplis au moins ADMIN_PASSWORD
npm install
npm run build             # compile le site
npm start                 # http://localhost:3000  (admin : /admin)
```

Sans SMTP, les e-mails s'affichent dans le terminal au lieu de partir.

## Mettre en ligne (gratuit, ~15 min)

1. **E-mails** (Gmail) : active la validation en 2 étapes, puis crée un mot de passe d'application (Compte Google → Sécurité → Mots de passe des applications). Ça donne `SMTP_USER` / `SMTP_PASS`.
2. **Dropbox** : crée une app sur dropbox.com/developers/apps (Scoped access ; permissions `files.metadata.read`, `files.content.read`, `files.content.write`). Mets la clé et le secret dans `.env`, lance `npm run dropbox-token`, récupère `DROPBOX_REFRESH_TOKEN`.
   Dropbox sert aussi à **stocker les demandes** (`/beatstore/data/db.json`), sinon elles sont perdues à chaque redéploiement sur un hébergeur gratuit.
3. **Render** : render.com → New → Blueprint → choisis ce repo (le fichier `render.yaml` est prêt). Remplis les variables, dont `SITE_URL` (l'adresse du site) et `ADMIN_PASSWORD`.
4. Domaine perso : Render → Settings → Custom Domain.

**Ou Vercel** (déjà configuré : `vercel.json` + `api/index.js`) : importe le repo sur vercel.com, puis mets les mêmes variables dans Settings → Environment Variables. Sans Dropbox, le site affiche les prods de démo du dossier `demo/` (variable `LOCAL_BEATS_DIR=demo`) et les demandes ne sont gardées que temporairement : configure Dropbox avant d'ouvrir au public.

Le plan gratuit de Render met le site en veille après 15 min sans visite (premier chargement ~30 s). Pour l'éviter : plan Starter (~7 $/mois).

## À personnaliser

- `config/site.json` : nom, accroche, crédit (« Prod. Théo Hamel »), Instagram, adresse et SIRET pour les contrats, mention TVA (laisse « TVA non applicable, art. 293 B du CGI » seulement si tu es en micro-entreprise en franchise de TVA).
- `PAYMENT_INFO` dans `.env` : comment on te paie (affiché dans l'e-mail des licences).

### Mix & mastering (page `/mix-mastering` + section sur l'accueil)

Dans `config/site.json` → `studio` : prix (`services` : Mix 70 €, Mastering 50 € ; `packPrice` : les deux 100 €), remise si le son est fait sur une de tes prods (`prodDiscount`, en %), et **ton matériel** pour montrer la qualité du studio :

```json
"photo": "/studio.jpg",
"gear": [
  { "category": "Écoute", "items": [{ "name": "Enceintes …", "desc": "Petite description" }, "Casque …"] },
  { "category": "Enregistrement", "items": ["Micro …", "Carte son …"] },
  { "category": "Logiciels & plugins", "items": ["…"] }
]
```

La photo va dans `frontend/public/`. Liste vide = bloc « Le studio » masqué. Les demandes arrivent par e-mail et dans l'admin, onglet Mix (rien n'est payé en ligne : tu cales le paiement en répondant).

### Sons sortis sur Spotify (page d'accueil)

Dans `config/site.json`, colle les liens « Partager → Copier le lien » de Spotify :

```json
"spotify": { "title": "Sortis sur Spotify", "tracks": ["https://open.spotify.com/track/…", "https://open.spotify.com/playlist/…"] }
```

Titres, albums, playlists et pages artiste acceptés (lecteur officiel Spotify, sans clé API). Liste vide = section masquée.

## Structure

```
server/            API Express
  index.js         routes (prods, streaming, waveforms, demandes, admin)
  beats.js         lecture du catalogue (Dropbox ou dossier local)
  peaks.js         waveforms réelles (décodage MP3 en WASM, mis en cache)
  emails.js        modèles d'e-mails · mailer.js envoi SMTP · store.js stockage JSON
shared/contract.js générateur de contrats (site + npm run contrats)
frontend/src/
  player/          store du lecteur (un seul <audio>, file d'attente, raccourcis, Media Session)
  components/      Header, Tracklist, Waveform, PlayerDock, RequestSheet, LicenseCards…
  pages/           Home, Licences, Mentions, admin/ (Admin, RequestCard, ContractGen)
  styles/global.css  tokens de design et utilitaires (le reste en CSS Modules)
config/            site.json, licenses.json, beats.json
contrats/          contrats vierges en Markdown et PDF
```

Raccourcis du lecteur : `Espace` lecture/pause, `←` `→` ±5 s, `Maj` + `←` `→` prod précédente/suivante.

## Paiement en ligne (Stripe) et comptes

- **Acheter** : sur chaque prod, le client choisit sa licence, met son nom (il figure sur le contrat), accepte le contrat et paie sur la page Stripe. La commande arrive dans l'admin, onglet **Ventes** : colle le lien WeTransfer, le client le reçoit par e-mail. Une exclu sort du catalogue dès le paiement (et y revient si tu la marques remboursée).
- **Variables Vercel** : `STRIPE_SECRET_KEY` (commence par `sk_test_` pour tester), `STRIPE_WEBHOOK_SECRET`. Webhook Stripe : `https://TON-SITE/api/stripe/webhook`, événements `checkout.session.completed` et `checkout.session.async_payment_succeeded`.
- **Panier + offre** : `config/site.json` → `"offer": { "buy": 2, "free": 1 }` = sur 3 prods au panier, la moins chère est offerte (hors exclu). Supprime la ligne pour arrêter l'offre. Un contrat par prod ; un seul lien WeTransfer pour toute la commande depuis l'admin.
- **Page par prod** : `/prod/nom-de-la-prod`, avec aperçu (titre, cover) quand on partage le lien.
- **Mes prods** : cœur sur chaque prod, liste à réécouter dans « Mes prods ». Connexion par lien e-mail (SMTP requis) pour garder ses favoris sur tous ses appareils et retrouver ses contrats. Toujours aucun téléchargement.
- **À remplir** dans `config/site.json` → `legal` : `mediator` (affiché dans les CGV). Adresse, ville de signature et SIRET : variables `LEGAL_ADDRESS`, `LEGAL_CITY`, `LEGAL_SIRET` (Vercel ou `.env`), imprimées seulement dans les contrats de licence, jamais sur le site ni dans ce dépôt public.
