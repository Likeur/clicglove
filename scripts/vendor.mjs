// Le Chrome Web Store interdit le code distant : la bibliothèque est copiée dans l'extension.
import { copyFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
copyFileSync(new URL('node_modules/mediabunny/dist/bundles/mediabunny.min.mjs', root), new URL('extension/vendor/mediabunny.min.mjs', root));
copyFileSync(new URL('node_modules/mediabunny/LICENSE', root), new URL('extension/vendor/mediabunny.LICENSE', root));
