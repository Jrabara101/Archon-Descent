// Cross-platform syntax check for engine modules (src/game/*.js).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gameDir = path.join(root, 'src', 'game');
const files = fs.readdirSync(gameDir)
    .filter(name => name.endsWith('.js'))
    .sort()
    .map(name => path.join(gameDir, name));

for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Syntax OK (${files.length} engine modules checked).`);
