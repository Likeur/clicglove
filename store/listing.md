# Chrome Web Store / fiche

Images: `store/en/` and `store/fr/`. Package: `npm run pack`.

## English

**Name:** Clicglove

**Summary:** taken from the package.

**Description:**

Make a clear product demo without a video editor. Clicglove records a tab, then zooms in on your clicks for you.

• Automatic zooms: the frame moves in when you click and follows the mouse.
• Cartoon cursor: a big gloved hand that points, grabs and resizes, so people see what you do.
• Your camera: in a bubble, side by side with the page, or full screen. Change it from scene to scene, with smooth transitions.
• 18 backgrounds and four margin sizes.
• Your voice, recorded in sync.
• Pause and resume whenever you need: nothing is recorded in between.
• Simple editor: trim, cut, add or adjust zooms, with a live preview.
• MP4 export, with no watermark, account or time limit.

Everything happens on your computer. There is no server, and your videos are never uploaded.

How it works: open a website, click the icon, then “Record this tab”. Click the icon again to pause, resume or stop. When you stop, the editor opens.

Good to know: tab audio isn't recorded, only your microphone. Clicglove is free and open source (MIT).

## Français

**Nom :** Clicglove

**Résumé :** repris du paquet.

**Description :**

Fais une démo claire sans logiciel de montage. Clicglove filme un onglet, puis zoome tout seul sur tes clics.

• Zooms automatiques : le cadre se rapproche quand tu cliques et suit la souris.
• Curseur cartoon : une grande main gantée qui pointe, attrape et redimensionne, pour qu'on voie bien ce que tu fais.
• Ta caméra : en bulle, à côté de la page ou en plein écran. Change d'une scène à l'autre, avec une transition douce.
• 18 fonds et quatre tailles de marge.
• Ta voix, enregistrée en même temps.
• Pause et reprise quand tu veux : rien n'est filmé entre les deux.
• Montage simple : rogner, couper, ajouter ou régler les zooms, avec aperçu en direct.
• Export en MP4, sans filigrane, sans compte et sans limite de durée.

Tout se passe sur ton ordinateur. Il n'y a pas de serveur, et tes vidéos ne sont jamais envoyées.

Comment faire : ouvre un site, clique sur l'icône, puis sur « Filmer cet onglet ». Reclique sur l'icône pour mettre en pause, reprendre ou arrêter. À l'arrêt, l'éditeur s'ouvre.

Bon à savoir : le son de l'onglet n'est pas enregistré, seulement ton micro. Clicglove est gratuit et open source (MIT).

## Privacy tab (to fill in in English)

**Single purpose:** Record a browser tab and turn it into a demo video with automatic zooms, a visible cursor and an optional camera bubble.

**activeTab:** Used when the user clicks the icon, to record that tab and follow the mouse in it.

**tabCapture:** Captures the image of the tab the user chose to record.

**offscreen:** Runs the recording. A service worker can't access media streams.

**scripting:** While recording, adds the script that notes mouse position, clicks and the time of key presses, hides the real cursor and draws the cartoon one. It is removed when recording stops.

**Host permission (optional, `<all_urls>`):** Requested only from a button. It keeps the zooms and cursor working when the user moves to another website, or uses embedded content, during a recording.

**Remote code:** No. All code is in the package.

**Data usage:** Nothing is sent off the device. Read the definitions in the form again when filling it in: they may change.

**Privacy policy URL:** https://github.com/Likeur/clicglove/blob/main/PRIVACY.md
