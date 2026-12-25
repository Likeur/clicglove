// Presentation website, served from docs/: node scripts/site.mjs
// Writes the page in both languages and copies what it takes from the extension.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

/** Address of the Chrome Web Store listing; empty until the extension is there. */
const STORE = '';
const REPO = 'https://github.com/Likeur/clicglove';
const HOME = 'https://likeur.github.io/clicglove/';

const root = new URL('../', import.meta.url).pathname;
const docs = `${root}docs/`;
// The ZIP is made by scripts/pack.mjs, which `npm run site` runs first.
const VERSION = JSON.parse(readFileSync(`${root}extension/manifest.json`)).version;
const ZIP_SIZE = Math.round(statSync(`${docs}clicglove.zip`).size / 1000);
const FACE = `<svg viewBox="310 60 660 660" preserveAspectRatio="xMidYMax" aria-hidden="true"><rect width="1280" height="720" fill="#bfe3d2"/>
<path d="M380 720q20-190 260-190t260 190z" fill="#e34536"/><rect x="585" y="440" width="110" height="130" rx="50" fill="#a9683f"/><ellipse cx="640" cy="320" rx="150" ry="178" fill="#bd7a4c"/>
<path d="M480 330q-30-220 160-220t160 220q-30-120-90-140-120 40-200 10-20 40-30 130z" fill="#241a17"/><g class="eyes"><circle cx="585" cy="325" r="15" fill="#241a17"/><circle cx="695" cy="325" r="15" fill="#241a17"/></g>
<path d="M560 285q25-18 48-4M672 281q25-14 48 4" stroke="#241a17" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M580 395q60 62 120 0z" fill="#fff" stroke="#241a17" stroke-width="7" stroke-linejoin="round"/></svg>`;

const SHAPES = [
  ['arrow', 'Arrow', 'Flèche'], ['link', 'Link', 'Lien'], ['openHand', 'Grab', 'Attraper'], ['closedHand', 'Hold', 'Tenir'], ['text', 'Text', 'Texte'],
  ['textVertical', 'Vertical text', 'Texte vertical'], ['move', 'Move', 'Déplacer'], ['resizeHorizontal', 'Width', 'Largeur'], ['resizeVertical', 'Height', 'Hauteur'], ['resizeFalling', 'Corner', 'Coin'],
  ['resizeRising', 'Other corner', 'Autre coin'], ['zoomIn', 'Zoom in', 'Agrandir'], ['zoomOut', 'Zoom out', 'Réduire'], ['crosshair', 'Aim', 'Viser'], ['copy', 'Copy', 'Copier'],
  ['alias', 'Shortcut', 'Raccourci'], ['forbidden', 'Not allowed', 'Interdit'], ['help', 'Help', 'Aide'], ['menu', 'Menu', 'Menu'], ['busy', 'Busy', 'Patienter']
];

function page(language) {
  const t = (en, fr) => (language === 'fr' ? fr : en);
  const base = t('', '../');
  // The fingerprint changes with the file: a browser never mixes a new page with old styles.
  const questions = [
    [t('Is it really free?', 'C’est vraiment gratuit ?'), t('Yes. There is no paid version, account, watermark or time limit, and the code is open under the MIT license.', 'Oui. Il n’y a ni version payante, ni compte, ni filigrane, ni limite de durée, et le code est ouvert, sous licence MIT.')],
    [t('Which browsers does it work in?', 'Ça marche dans quels navigateurs ?'), t('Chrome 116 or later, on a computer. Other browsers built on Chromium, such as Edge or Brave, may work, but we haven’t tested them. Firefox and Safari don’t.', 'Dans Chrome 116 ou plus récent, sur ordinateur. D’autres navigateurs basés sur Chromium, comme Edge ou Brave, peuvent marcher, mais nous ne les avons pas testés. Firefox et Safari, non.')],
    [t('Can I record my whole screen?', 'Je peux filmer tout mon écran ?'), t('No, Clicglove records one Chrome tab. That is how it knows where you click and which cursor to draw.', 'Non, Clicglove filme un onglet de Chrome. C’est ce qui lui permet de savoir où tu cliques et quel curseur dessiner.')],
    [t('Can I pause while recording?', 'Je peux faire une pause en filmant ?'), t('Yes. Click the icon, then Pause, and Resume when you are ready. Nothing is recorded in between, not even your voice. The Alt+Shift+P shortcut does the same.', 'Oui. Clique sur l’icône, puis sur « Mettre en pause », et sur « Reprendre » quand tu es prêt. Rien n’est enregistré entre les deux, pas même ta voix. Le raccourci Alt+Maj+P fait la même chose.')],
    [t('Does it record sound?', 'Est-ce que le son est enregistré ?'), t('Your microphone, if you turn it on. The sound of the tab is not recorded.', 'Ton micro, si tu l’actives. Le son de l’onglet n’est pas enregistré.')],
    [t('Where do my videos go?', 'Où vont mes vidéos ?'), t('They stay on your computer. Clicglove keeps only the latest recording, so save your video as an MP4 before starting another.', 'Elles restent sur ton ordinateur. Clicglove ne garde que le dernier enregistrement : sauvegarde ta vidéo en MP4 avant d’en commencer une autre.')],
    [t('How big are the files?', 'Quelle taille font les fichiers ?'), t('About 115 MB for three minutes in Smooth, at 60 frames per second. Light runs at 30 and takes about half the space.', 'Environ 115 Mo pour trois minutes en Fluide, à 60 images par seconde. Légère passe à 30 et prend environ deux fois moins de place.')],
    [t('Why does it ask for access to all sites?', 'Pourquoi demander l’accès à tous les sites ?'), t('To keep following your mouse when you move to another site, or over an embedded video. It is optional: you can say no, or remove it later in Chrome’s settings.', 'Pour continuer à suivre ta souris quand tu changes de site, ou au-dessus d’une vidéo intégrée. C’est facultatif : tu peux refuser, ou le retirer plus tard dans les réglages de Chrome.')],
    [t('Can I change the zooms afterwards?', 'Je peux changer les zooms après coup ?'), t('Yes. In the editor you can move, resize, add or remove them. The cursor is the one thing you can’t change after recording.', 'Oui. Dans l’éditeur, tu peux les déplacer, les allonger, en ajouter ou en supprimer. Seul le curseur ne se change plus après l’enregistrement.')],
  ];
  const asset = (path) => `${base}${path}?v=${createHash('sha256').update(readFileSync(docs + path)).digest('hex').slice(0, 8)}`;
  const url = HOME + t('', 'fr/');
  const title = t('Clicglove: tab recordings that zoom themselves', 'Clicglove : des démos qui zooment toutes seules');
  const description = t(
    'A free Chrome extension that records a tab, zooms in on your clicks and swaps the cursor for a cartoon glove. Everything stays on your computer.',
    "Une extension Chrome gratuite qui filme un onglet, zoome sur tes clics et remplace le curseur par un gant cartoon. Tout reste sur ton ordinateur.");
  const choice = (name, value, label, checked) => `<label><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span>${label}</span></label>`;
  const steps = STORE
    ? [[t('Add the extension', "Ajoute l'extension"), t(`Open <a href="${STORE}">its Chrome Web Store page</a> and click “Add to Chrome”.`, `Ouvre <a href="${STORE}">sa page du Chrome Web Store</a> et clique sur « Ajouter à Chrome ».`)]]
    : [
      [t('Download', 'Télécharge'), t(`Get <a href="${asset('clicglove.zip')}" download="clicglove.zip">the Clicglove ZIP</a> (version ${VERSION}, ${ZIP_SIZE} KB) and unzip it.`, `Récupère <a href="${asset('clicglove.zip')}" download="clicglove.zip">le ZIP de Clicglove</a> (version ${VERSION}, ${ZIP_SIZE} Ko), puis décompresse-le.`)],
      [t('Load it in Chrome', 'Charge-la dans Chrome'), t('Go to <code>chrome://extensions</code>, turn on developer mode, click “Load unpacked” and pick the unzipped <code>clicglove</code> folder.', "Va sur <code>chrome://extensions</code>, active le mode développeur, clique sur « Charger l'extension non empaquetée » et choisis le dossier décompressé <code>clicglove</code>.")]
    ];
  steps.push([t('Record', 'Filme'), t('On any website, click the Clicglove icon, then “Record this tab”. Click the icon again to pause or stop. When you stop, the editor opens.', "Sur un site, clique sur l'icône Clicglove, puis sur « Filmer cet onglet ». Reclique sur l'icône pour mettre en pause ou arrêter. À l'arrêt, l'éditeur s'ouvre.")]);

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${HOME}">
<link rel="alternate" hreflang="fr" href="${HOME}fr/">
<link rel="alternate" hreflang="x-default" href="${HOME}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${HOME}images/zoom-${language}.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6b45f">
<link rel="icon" href="${asset('images/icon.png')}">
<link rel="preload" href="${base}fonts/bagel-fat-one.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${asset('style.css')}">
</head>
<body>
<header class="band top">
  <a class="brand" href="#top"><img src="${asset('images/icon.png')}" alt="" width="40" height="40">Clicglove</a>
  <nav aria-label="${t('Main', 'Principale')}">
    <a class="wide" href="#editor">${t('Editor', 'Montage')}</a>
    <a class="wide" href="#privacy">${t('Privacy', 'Confidentialité')}</a>
    <a class="wide" href="#faq">FAQ</a>
    <a href="${REPO}">GitHub</a>
    <span class="tongue" role="group" aria-label="${t('Language', 'Langue')}"><a href="${t('./', '../')}" lang="en" hreflang="en" aria-label="English"${t(' aria-current="page"', '')}>EN</a><a href="${t('fr/', './')}" lang="fr" hreflang="fr" aria-label="Français"${t('', ' aria-current="page"')}>FR</a></span>
  </nav>
</header>
<main id="top">
<section class="band hero">
  <div class="say">
    <h1>${t('Screen demos that zoom themselves', 'Des démos qui zooment toutes seules')}</h1>
    <p>${t('Clicglove records a Chrome tab. It moves in when you click, puts a cartoon glove on your cursor and shows your face in a bubble.', "Clicglove filme un onglet de Chrome. Il se rapproche quand tu cliques, met un gant cartoon à ton curseur et montre ton visage dans une bulle.")}</p>
    <p class="actions"><a class="button" href="${STORE || '#install'}">${STORE ? t('Add to Chrome', 'Ajouter à Chrome') : t('Install for free', 'Installer gratuitement')}</a><a class="plain" href="${REPO}">${t('Read the code', 'Voir le code')}</a></p>
  </div>
  <div>
    <video id="film" src="${asset('video/demo.mp4')}" poster="${asset('video/demo.jpg')}" width="1440" height="904" autoplay muted loop playsinline preload="auto" aria-label="${t('A real demo made with Clicglove: the camera moves from side by side to a bubble, a column, then full screen', "Une vraie démo faite avec Clicglove : la caméra passe du côte à côte à une bulle, une colonne, puis en plein écran")}"></video>
    <p class="under"><button type="button" id="roll" data-play="${t('Play', 'Lire')}" data-pause="${t('Pause', 'Pause')}">${t('Play', 'Lire')}</button><button type="button" id="sound" data-on="${t('Turn sound on (French)', 'Activer le son')}" data-off="${t('Turn sound off', 'Couper le son')}">${t('Turn sound on (French)', 'Activer le son')}</button></p>
  </div>
</section>

<section class="band try">
  <div class="say">
    <h2>${t('Click, and it zooms', 'Tu cliques, ça zoome')}</h2>
    <p>${t('This little website is a demo. Click anywhere in it: the frame moves in, then follows your mouse, just like in your videos.', "Ce petit site est une démo. Clique n'importe où dedans : le cadre se rapproche, puis suit ta souris, comme dans tes vidéos.")}</p>
  </div>
  <div class="demo">
    <div class="stage" id="stage" role="group" aria-label="${t('Demo on a made-up website', 'Démo sur un site inventé')}">
      <div class="screen" id="screen"><div class="fit"><div class="lens" id="lens">
        <div class="side"><b>Verdura</b><span class="on">${t('Overview', 'Accueil')}</span><span>${t('Plants', 'Plantes')}</span><span>${t('Orders', 'Commandes')}</span></div>
        <div class="app">
          <div class="line"><strong>${t('Good morning', 'Bonjour')}</strong><button type="button" id="add">${t('Add a plant', 'Ajouter une plante')}</button></div>
          <div class="cards"><div>${t('Orders', 'Commandes')}<b>128</b></div><div>${t('In stock', 'En stock')}<b id="stock">342</b></div><div>${t('To water', 'À arroser')}<b>17</b></div></div>
          <div class="sales">${t('Sales by day', 'Ventes par jour')}<div>${[45, 60, 52, 78, 70, 100, 64].map((h) => `<i style="height:${h}%"></i>`).join('')}</div></div>
        </div>
        <div class="veil" id="dialog"><div><strong>${t('New plant', 'Nouvelle plante')}</strong><input id="name" autocomplete="off" aria-label="${t('Plant name', 'Nom de la plante')}" placeholder="${t('Name', 'Nom')}"><button type="button" id="save">${t('Save', 'Enregistrer')}</button></div></div>
        <div class="hand" id="hand" aria-hidden="true"></div>
      </div></div></div>
      <div class="bubble">${FACE}</div>
    </div>
    <p class="under"><button type="button" id="play" data-play="${t('Play the demo', 'Lancer la démo')}" data-pause="${t('Pause the demo', 'Mettre en pause')}">${t('Play the demo', 'Lancer la démo')}</button><span>${t('Or click inside it yourself.', 'Ou clique dedans toi-même.')}</span></p>
  </div>
</section>

<section class="band cursors">
  <div class="say">
    <h2>${t('Nobody loses your cursor again', 'On ne perd plus ton curseur de vue')}</h2>
    <p>${t('The small system arrow vanishes in a video. Clicglove hides it and draws one of 20 shapes instead, picked to match what the page asks for.', 'La petite flèche du système disparaît dans une vidéo. Clicglove la masque et dessine à la place une de ses 20 formes, choisie selon ce que la page demande.')} <span class="mouse">${t('Move over them to try them on.', 'Passe la souris dessus pour les essayer.')}</span></p>
  </div>
  <ul id="shapes">${SHAPES.map(([kind, en, fr]) => `<li data-kind="${kind}"><span>${t(en, fr)}</span></li>`).join('')}</ul>
</section>

<section class="band editor" id="editor">
  <div class="say">
    <h2>${t('Stop recording, start trimming', "Tu arrêtes, l'éditeur s'ouvre")}</h2>
    <p>${t('Your zooms are already on the timeline. Move them, change their strength, or remove the ones you don’t want.', 'Tes zooms sont déjà sur la ligne de temps. Déplace-les, règle leur force ou supprime ceux dont tu ne veux pas.')}</p>
  </div>
  <img src="${asset('images/editor.webp')}" width="2000" height="1252" loading="lazy" alt="${t('The Clicglove editor: a preview with the camera bubble, the layouts and backgrounds, and a timeline with clips and seven scenes', "L'éditeur de Clicglove : un aperçu avec la bulle caméra, les dispositions et les fonds, et une ligne de temps avec les plans et sept scènes")}">
  <ul class="three">
    <li><h3>${t('Cut without fear', 'Coupe sans risque')}</h3><p>${t('Trim the ends, split a clip, delete a part. Everything can be undone, and a deleted part can be restored.', 'Rogne les bords, coupe un plan, supprime un passage. Tout peut être annulé, et un passage supprimé peut être rétabli.')}</p></li>
    <li><h3>${t('Four keys to know', 'Quatre touches à connaître')}</h3><p>${t('<kbd>Space</kbd> plays, <kbd>C</kbd> cuts, <kbd>S</kbd> starts a scene, <kbd>Z</kbd> adds a zoom.', '<kbd>Espace</kbd> lit, <kbd>C</kbd> coupe, <kbd>S</kbd> ouvre une scène, <kbd>Z</kbd> ajoute un zoom.')}</p></li>
    <li><h3>${t('A clean MP4', 'Un MP4 propre')}</h3><p>${t('No watermark, account or time limit. The file is made on your computer.', "Pas de filigrane, de compte ni de limite de durée. Le fichier est créé sur ton ordinateur.")}</p></li>
  </ul>
</section>

<section class="band camera">
  <div class="say">
    <h2>${t('Your face, where you want it', 'Ton visage, là où tu veux')}</h2>
    <p>${t('Turn on your camera and microphone before recording. Put it in a bubble, beside the page or full screen, and change it from scene to scene in the editor.', "Active ta caméra et ton micro avant de filmer. Mets-la en bulle, à côté de la page ou en plein écran, et change d'une scène à l'autre dans l'éditeur.")}</p>
    <fieldset><legend>${t('Layout', 'Disposition')}</legend>${choice('layout', 'bubble', t('Bubble', 'Bulle'), true)}${choice('layout', 'side', t('Side by side', 'Côte à côte'))}${choice('layout', 'column', t('Column', 'Colonne'))}${choice('layout', 'camera', t('Camera only', 'Caméra seule'))}</fieldset>
    <fieldset class="only"><legend>${t('Shape', 'Forme')}</legend>${choice('shape', 'circle', t('Round', 'Ronde'), true)}${choice('shape', 'square', t('Square', 'Carrée'))}${choice('shape', 'rectangle', 'Rectangle')}</fieldset>
    <fieldset class="only"><legend>${t('Position', 'Position')}</legend>${choice('corner', 'top left', t('Top left', 'En haut à gauche'))}${choice('corner', 'top right', t('Top right', 'En haut à droite'))}${choice('corner', 'bottom left', t('Bottom left', 'En bas à gauche'))}${choice('corner', 'bottom right', t('Bottom right', 'En bas à droite'), true)}</fieldset>
  </div>
  <div class="stage" id="frame"><div class="screen page"><i></i><i></i><i></i><i></i></div><div class="bubble">${FACE}</div></div>
</section>

<section class="band privacy" id="privacy">
  <h2>${t('Nothing leaves your computer', 'Rien ne quitte ton ordinateur').split(' ').map((word, index) => `<span style="--i:${index}">${word}</span>`).join(' ')}</h2>
  <div>
    <p>${t('Clicglove has no server, so there is nowhere for your videos to go. Recording, editing and export all happen in Chrome.', "Clicglove n'a pas de serveur : tes vidéos n'ont nulle part où aller. L'enregistrement, le montage et l'export se font dans Chrome.")}</p>
    <p>${t('While you record, it notes where the mouse is and when you press a key, to hold the zoom. It never reads which key.', "Pendant que tu filmes, il note où est la souris et quand tu appuies sur une touche, pour maintenir le zoom. Il ne lit jamais laquelle.")}</p>
    <p>${t(`The code is open under the MIT license, so you can check. <a href="${REPO}/blob/main/PRIVACY.md">Privacy policy</a>`, `Le code est ouvert, sous licence MIT : tu peux vérifier. <a href="${REPO}/blob/main/PRIVACY.md#français">Politique de confidentialité</a>`)}</p>
  </div>
</section>

<section class="band install" id="install">
  <div class="glove" data-art="link" aria-hidden="true"></div>
  <div>
    <h2>${t('Put the glove on', 'Enfile le gant')}</h2>
    <ol>${steps.map(([name, text]) => `<li><h3>${name}</h3><p>${text}</p></li>`).join('')}</ol>
  </div>
</section>

<section class="band faq" id="faq">
  <h2>${t('Questions, answered', 'Tes questions, nos réponses')}</h2>
  <div>${questions.map(([question, answer], index) => `<details name="faq"${index ? '' : ' open'}><summary>${question.replace(' ?', '&nbsp;?')}</summary><p>${answer.replace(' :', '&nbsp;:')}</p></details>`).join('')}</div>
</section>
</main>
<footer class="band">
  <span>${t('Clicglove, free and open source', 'Clicglove, gratuit et open source')}</span>
  <span class="love">Created with <span role="img" aria-label="love">❤️</span> by <a href="https://likeur.xyz">Likeur</a></span>
  <nav aria-label="${t('Footer', 'Pied de page')}"><a href="${REPO}">GitHub</a><a href="${REPO}/issues">${t('Report a problem', 'Signaler un problème')}</a><a href="${REPO}/blob/main/LICENSE">${t('MIT license', 'Licence MIT')}</a></nav>
</footer>
<script src="${asset('cursor.js')}"></script>
<script src="${asset('site.js')}"></script>
</body>
</html>
`;
}

for (const folder of ['', 'fr', 'fonts', 'images']) mkdirSync(docs + folder, { recursive: true });
const copy = (from, to) => copyFileSync(root + from, docs + to);
copy('extension/cursor.js', 'cursor.js');
copy('extension/icons/128.png', 'images/icon.png');
for (const language of ['en', 'fr']) {
  copy(`store/${language}/2-zoom.png`, `images/zoom-${language}.png`);
}
copy('node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2', 'fonts/bagel-fat-one.woff2');
copy('node_modules/@fontsource/bagel-fat-one/LICENSE', 'fonts/bagel-fat-one.LICENSE');
copy('node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', 'fonts/figtree.woff2');
copy('node_modules/@fontsource-variable/figtree/LICENSE', 'fonts/figtree.LICENSE');

writeFileSync(`${docs}index.html`, page('en'));
// Non-breaking spaces around quotation marks and before colons.
writeFileSync(`${docs}fr/index.html`, page('fr').replace(/« | (?=[»:])/g, (s) => s.replace(' ', '\u00a0')));
writeFileSync(`${docs}.nojekyll`, '');
