// IRONBLOOM — make.fun entry builder.
// Copies game/ and screenshots/ into the output directory and writes a
// deterministic dossier.json describing them (see vendor/makefun-game.ts).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyEntryTree(name: string): void {
  const target = join(outputDir, name);
  rmSync(target, { recursive: true, force: true });
  cpSync(join(repoDir, name), target, { recursive: true });
}

if (outputDir === repoDir) {
  throw new Error('ironbloom: refusing to write the entry over the repository itself');
}
mkdirSync(outputDir, { recursive: true });
copyEntryTree('game');
copyEntryTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(
  `ironbloom: copied game/ + screenshots/ to ${outputDir}, ` +
  `dossier.json is ${dossier.length} bytes (${(dossier.length / 1048576).toFixed(2)} MiB)`,
);
