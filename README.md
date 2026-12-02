# Jackpot Stellaire

Tournez les rouleaux, déclenchez les bonus et gravissez les niveaux d'une machine à sous 3D française. Sans argent réel, sans compte.

Jeu HTML5 autonome, jouable dans le navigateur, sans compte et sans serveur de jeu.

## Commandes

Cliquez sur TOURNER ou tirez le levier ; réglez la mise avec les boutons prévus. La mise est indépendante du niveau : le niveau débloque les atouts, la mise se choisit librement dans la limite de la cagnotte. La progression, les quêtes et la mise sont sauvegardées dans le navigateur.

## Technique

React 19, TypeScript, Vite et Tailwind CSS 4. Le build est mono-fichier grâce à `vite-plugin-singlefile` pour le code, avec des médias locaux dans `public/`. Les symboles sont des WebP générés sur le GPU de la machine. La musique et dix effets sonores sont des MP3 locaux ; si un fichier manque ou ne se décode pas, le moteur retombe sur la synthèse Web Audio. Aucune ressource externe n'est chargée au runtime. La roue bonus se déclenche uniquement avec deux symboles Bonus ou plus, jamais par un bouton gratuit.

## Build

```bash
npm ci
npm run build
```

Le build est produit dans `dist/` et se publie sur https://games.hylst.fr/jackpot-stellaire/.

## Assets

- `public/symbols/` : onze symboles WebP 256 x 256 générés localement avec Z-Image Turbo (GPU local), manifeste et provenance dans `public/symbols/manifest.json`.
- `public/audio/` : musique de boucle de 30 s et dix effets MP3 générés localement par IA avec Stable Audio 3, manifeste dans `public/audio/manifest.json`.
- `design/` : sources brutes et fichiers de provenance, non publiés dans le build.

Licences : Stability AI Community License pour les audio (usage commercial autorisé sous 1 M$ de revenu annuel), voir `design/audio-src/*.provenance.json`. Les visuels sont des sorties générées localement ; voir la fiche du modèle Z-Image Turbo.

## Licence

AGPL-3.0-or-later. Voir `LICENSE`.

## Crédits

Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA.
