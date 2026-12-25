# Clicglove

[English](README.md)

Une extension Chrome qui filme un onglet et en fait une démo : elle zoome sur tes clics, remplace le curseur par un curseur cartoon et montre ta caméra dans une bulle. Rien ne quitte ton ordinateur.

![L'éditeur de Clicglove](store/fr/1-editor.png)

## Essayer

1. Télécharge ce dépôt, ouvre `chrome://extensions` et active le mode développeur.
2. Clique sur « Charger l'extension non empaquetée », puis choisis le dossier `extension/`.
3. Sur un site, clique sur l'icône, choisis caméra et micro, puis « Filmer cet onglet ». Reclique sur l'icône pour mettre en pause, reprendre ou arrêter.

Raccourcis pendant l'enregistrement : `Alt+Maj+P` met en pause et reprend, `Alt+Maj+S` arrête (`⌥⇧P` et `⌥⇧S` sur Mac). Ils se changent dans `chrome://extensions/shortcuts`. Rien n'est filmé en pause, et l'éditeur commence un nouveau plan à chaque reprise.

## Montage

L'éditeur s'ouvre à la fin de l'enregistrement et retient ton travail.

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
- `npm run pack` crée dans `dist/` le paquet pour le Chrome Web Store.
- `npm run icons` et `npm run images` redessinent les icônes et les images de la fiche.
- `npm run site` recrée le site dans `docs/`, dans les deux langues. Son style et son script se modifient directement là.

## Contribuer

Idées, bugs et pull requests sont les bienvenus : voir [CONTRIBUTING.md](CONTRIBUTING.md) (en anglais). Les changements sont dans le [changelog](CHANGELOG.md).

## Licence

[MIT](LICENSE). `extension/vendor/` contient [Mediabunny](https://mediabunny.dev) 1.66.8, non modifié, sous [MPL-2.0](extension/vendor/mediabunny.LICENSE).

[Confidentialité](PRIVACY.md#français)
