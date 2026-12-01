# Jackpot Stellaire

Tournez les rouleaux, déclenchez les bonus et gravissez les niveaux d'une machine à sous 3D française. Sans argent réel, sans compte.

Jeu HTML5 autonome, jouable dans le navigateur, sans compte et sans serveur de jeu.

## Commandes

Cliquez sur TOURNER ou tirez le levier ; réglez la mise avec les boutons prévus. La mise est indépendante du niveau : le niveau débloque les atouts, la mise se choisit librement dans la limite de la cagnotte. La progression, les quêtes et la mise sont sauvegardées dans le navigateur.

## Technique

React 19, TypeScript, Vite et Tailwind CSS 4. Le build est mono-fichier grâce à `vite-plugin-singlefile`. Les sons sont synthétisés en Web Audio. Aucune ressource externe n'est chargée au runtime. La roue bonus se déclenche uniquement avec deux symboles Bonus ou plus, jamais par un bouton gratuit.

## Build

```bash
npm ci
npm run build
```

Le build est produit dans `dist/` et se publie sur https://games.hylst.fr/jackpot-stellaire/.

## Licence

AGPL-3.0-or-later. Voir `LICENSE`.

## Crédits

Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA.
