# Clicglove

[English](README.md) · [Site](https://likeur.github.io/clicglove/fr/) · [Changelog](CHANGELOG.md)

Une extension Chrome qui filme un onglet et en fait une démo : elle zoome sur tes clics, remplace le curseur par un curseur cartoon et montre ta caméra dans une bulle. Rien ne quitte ton ordinateur.

[![Une vraie démo faite avec Clicglove : la caméra passe du côte à côte à une bulle, une colonne, puis en plein écran](docs/video/demo.webp)](https://likeur.github.io/clicglove/fr/)

## Points forts

- **Zooms automatiques** : le cadre se rapproche quand tu cliques et suit la souris.
- **Curseur cartoon** : 20 formes, choisies selon la page.
- **Ta caméra et ta voix** : en bulle, à côté de la page ou en plein écran.
- **Pause et reprise** pendant l'enregistrement.
- **Un éditeur** : coupes, zooms, scènes, six dispositions et 18 fonds.
- **Export en MP4**, sans filigrane, sans compte et sans limite de durée.

## Installer

Il faut Chrome 116 ou plus récent, sur ordinateur.

1. Télécharge [clicglove.zip](https://likeur.github.io/clicglove/clicglove.zip) et décompresse-le.
2. Ouvre `chrome://extensions` et active le mode développeur.
3. Clique sur « Charger l'extension non empaquetée », puis choisis le dossier décompressé `clicglove`.

Pour mettre à jour, remplace le contenu de ce dossier par la nouvelle version, puis clique sur la flèche de rechargement de Clicglove.

## Enregistrer

Sur un site, clique sur l'icône, choisis caméra et micro, puis « Filmer cet onglet ». Reclique sur l'icône pour ouvrir un petit menu, qui n'apparaît jamais dans la vidéo :

| Action | Raccourci | Sur Mac |
|---|---|---|
| Mettre en pause ou reprendre | `Alt+Maj+P` | `⌥⇧P` |
| Arrêter et ouvrir l'éditeur | `Alt+Maj+S` | `⌥⇧S` |

Rien n'est enregistré en pause : ni l'image, ni ta voix, ni tes clics. L'éditeur commence un nouveau plan à chaque reprise, pour couper facilement autour d'une pause. Les raccourcis se changent dans `chrome://extensions/shortcuts`.

## Montage

L'éditeur s'ouvre à la fin de l'enregistrement et retient ton travail.

![L'éditeur de Clicglove : aperçu, dispositions, fonds et ligne de temps](docs/images/editor.webp)

- `Espace` lit, `C` coupe, `S` ouvre une scène, `Z` ajoute un zoom, `Suppr` supprime ou rétablit la sélection.
- `←` `→` avancent d'une image, ou d'une seconde avec `Maj`. `⌘Z` / `Ctrl+Z` annule, et rétablit avec `Maj`.
- `1` à `6` changent la disposition de la scène sous la tête de lecture. La bulle se glisse aussi d'un coin à l'autre dans l'aperçu.
- À côté de « Créer la vidéo », choisis Fluide (60 images par seconde) ou Légère (30, deux fois moins lourde).
- Glisse les bords clairs pour rogner, un bloc violet pour déplacer un zoom, ses bords pour changer sa durée.

## Limites connues

- Le son de l'onglet n'est pas enregistré, seulement le micro.
- Le style du curseur est fixé à l'enregistrement : Chrome filme toujours le vrai curseur, donc Clicglove le masque dans la page et dessine le sien.
- Le démarrage prend quelques secondes, le temps que la caméra et les encodeurs soient prêts.
- Seul le dernier enregistrement est gardé.
- Sans l'accès à tous les sites, proposé à l'installation, le suivi de la souris s'arrête quand tu changes de site et ne marche pas dans un contenu intégré venu d'ailleurs, comme une vidéo YouTube.
- Un curseur dessiné par le site est remplacé par la forme de secours qu'il déclare.
- Redimensionner la fenêtre pendant l'enregistrement déforme le cadrage.
- L'aperçu peut marquer un court arrêt en sautant une coupe ; la vidéo créée, non.

## Développement

Il n'y a rien à compiler : `extension/` est l'extension. Les commentaires du code sont en anglais.

- `npm install`, puis `npm test`. Les tests pilotent un vrai Chromium ; `CHROME=/chemin/vers/chrome` en choisit un autre.
- `npm run pack` crée le paquet pour le Chrome Web Store dans `dist/` et le ZIP proposé sur le site.
- `npm run icons` et `npm run images` redessinent les icônes et les images de la fiche.
- `npm run site` recrée le site dans `docs/`, dans les deux langues. Son style et son script se modifient directement là.

## Contribuer

Idées, bugs et pull requests sont les bienvenus. Ces pages sont en anglais.

- [Guide de contribution](CONTRIBUTING.md) : installer le projet, s'y retrouver dans le code, proposer un changement.
- [Signaler un bug ou proposer une idée](https://github.com/Likeur/clicglove/issues/new/choose).
- [Signaler une faille de sécurité](SECURITY.md) en privé.
- [Code de conduite](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE). `extension/vendor/` contient [Mediabunny](https://mediabunny.dev) 1.66.8, non modifié, sous [MPL-2.0](extension/vendor/mediabunny.LICENSE).

[Confidentialité](PRIVACY.md#français)
