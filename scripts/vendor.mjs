// The Chrome Web Store forbids remote code: the library is copied into the extension.
import { copyFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
copyFileSync(new URL('node_modules/mediabunny/dist/bundles/mediabunny.min.mjs', root), new URL('extension/vendor/mediabunny.min.mjs', root));
copyFileSync(new URL('node_modules/mediabunny/LICENSE', root), new URL('extension/vendor/mediabunny.LICENSE', root));
