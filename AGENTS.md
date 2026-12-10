# Beatstore : vitrine de prods

Site d'écoute et de vente de licences : API Express (`server/`) et interface React + Vite (`frontend/`),
hébergé sur Vercel. Texte, commits et commentaires en français. Ce fichier est lu par Claude Code (via
`CLAUDE.md`) et par Codex : le garder sous 60 lignes. Le mode d'emploi complet est `README.md` (3 300 tokens) :
n'en lire que la section utile.

## Carte du dépôt
- `server/` : `index.js` (routes), `beats.js` (catalogue, Dropbox ou dossier local), `peaks.js` (waveforms),
  `emails.js` et `mailer.js` (e-mails), `store.js` (stockage JSON), `payments.js` (Stripe), `accounts.js`
  (comptes par lien e-mail), `dropbox.js`, `blob.js` (Vercel Blob), `config.js`.
- `shared/` (utilisé par le serveur et l'interface) : `contract.js` (générateur de contrats), `offer.js`
  (panier et offre), `collabs.js`, `keywords.js`, `me.js`, `studio.js`.
- `frontend/src/` : `player/` (un seul `<audio>`, file d'attente), `components/`, `pages/` (dont `admin/`),
  `styles/global.css` (tokens de design, le reste en CSS Modules).
- `config/` : `site.json` (nom, mentions, studio, offre), `licenses.json` (prix et plafonds), `beats.json`
  (réglages par prod), `collabs.json`.
- `contrats/` : contrats vierges en Markdown et PDF, générés. `api/index.js` : entrée Vercel.
- `usine/` : Usine vidéo, scripts Node qui rendent une vidéo verticale par prod (`render.mjs`, `clip.mjs`,
  `batch.mjs`, `batch-clips.mjs`, `analyze.mjs`, `footage.mjs`) à partir des fiches `usine/videos/*.json`,
  de `catalogue.tsv` et de `pools.json`. Les sorties (`usine/out/`, `usine/audio/`, plans `.mp4`) ne sont pas dans git.
- `demo/` : prods de démonstration servies quand aucun stockage n'est branché. `beats/` : dépôt local, ignoré par git.

## Chercher avant d'ouvrir
- Ne pas ouvrir `package-lock.json`, `frontend/package-lock.json`, les `.mp3`, `.jpg`, `.pdf` ni les polices.
- `usine/videos/` contient une fiche par prod : chercher la fiche par son nom, ne pas lister ni lire le dossier entier.

## Commandes
- `npm run dev` : serveur en local avec rechargement. `npm run dev:front` : interface seule (Vite).
- `npm run build` puis `npm start` : comme en ligne, http://localhost:3000 (admin : `/admin`).
- `npm run contrats` : régénère `contrats/` ; à lancer après toute modification de `config/licenses.json`.
- Usine vidéo : la commande de chaque script est en tête de son fichier.

## Règles
- Les prix et les plafonds des licences vivent dans `config/licenses.json` : le site, les e-mails et les
  contrats les lisent. Jamais de prix écrit en dur ailleurs.
- Aucun téléchargement des prods depuis le site : écoute en streaming seulement.
- Les secrets (`ADMIN_PASSWORD`, SMTP, Dropbox, Stripe) restent dans `.env` ou dans les variables de
  l'hébergeur, jamais dans un fichier du dépôt. Ce dépôt est public.
- Les contrats sont une base non relue par un avocat : ne pas en réécrire les clauses sans demande de Théo.
- `vercel.json` embarque `config/` et `demo/` dans la fonction (`includeFiles`) : un fichier lu par le serveur
  en ligne doit être dans l'un de ces deux dossiers.
- Lien avec BeatPilot : l'app de bureau publie les prods d'écoute et leurs mots-clés vers ce site ; le nom des
  fichiers suit la convention `TITRE_140bpm_Am_TRAP.mp3` décrite dans `README.md`, section « Ajouter une prod ».
