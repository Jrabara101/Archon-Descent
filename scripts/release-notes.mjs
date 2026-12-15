// Prints the CHANGELOG.md section for one version, for use as a GitHub Release body.
// Usage: node scripts/release-notes.mjs --version v2.5.0 [--file CHANGELOG.md]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function extractChangelogSection(changelog, version) {
    const want = String(version).replace(/^v/, '').trim();
    const lines = String(changelog).replace(/\r\n?/g, '\n').split('\n');
    const isVersionHeading = l => /^## \[/.test(l);
    const start = lines.findIndex(l => isVersionHeading(l) && l.startsWith(`## [${want}]`));
    if (start === -1) throw new Error(`CHANGELOG has no "## [${want}]" section`);
    let end = lines.findIndex((l, i) => i > start && isVersionHeading(l));
    if (end === -1) end = lines.length;
    return lines.slice(start + 1, end).join('\n').trim();
}

export function parseNotesArgs(argv = []) {
    const out = { version: null, file: 'CHANGELOG.md' };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--version') out.version = argv[++i];
        else if (argv[i] === '--file') out.file = argv[++i];
    }
    if (!out.version) throw new Error('Usage: release-notes.mjs --version <vX.Y.Z> [--file CHANGELOG.md]');
    return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    try {
        const { version, file } = parseNotesArgs(process.argv.slice(2));
        process.stdout.write(extractChangelogSection(readFileSync(file, 'utf8'), version) + '\n');
    } catch (err) {
        console.error(err.message);
        process.exit(1);
    }
}
