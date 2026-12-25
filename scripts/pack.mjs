// Package to upload to the Chrome Web Store.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const { version } = JSON.parse(readFileSync(`${root}extension/manifest.json`));
const file = `${root}dist/clicglove-${version}.zip`;
mkdirSync(`${root}dist`, { recursive: true });
rmSync(file, { force: true });
execFileSync('zip', ['-r', '-X', '-q', file, '.', '-x', '*.DS_Store'], { cwd: `${root}extension` });
console.log(file);
