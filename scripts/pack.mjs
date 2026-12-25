// Packages the extension: dist/ for the Chrome Web Store, docs/clicglove.zip for the website.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const { version } = JSON.parse(readFileSync(`${root}extension/manifest.json`));
const file = `${root}dist/clicglove-${version}.zip`;
const copy = mkdtempSync(join(tmpdir(), 'clicglove-pack-'));
cpSync(`${root}extension`, copy, { recursive: true });
// Same order and same dates every time: the package only changes when the extension does.
const files = readdirSync(copy, { recursive: true }).filter((name) => !name.endsWith('.DS_Store') && statSync(join(copy, name)).isFile()).sort();
for (const name of files) utimesSync(join(copy, name), new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'));
mkdirSync(`${root}dist`, { recursive: true });
rmSync(file, { force: true });
execFileSync('zip', ['-X', '-q', file, ...files], { cwd: copy, env: { ...process.env, TZ: 'UTC' } });
rmSync(copy, { recursive: true });
copyFileSync(file, `${root}docs/clicglove.zip`);
console.log(file);
