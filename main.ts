// MINUTE HAND entry point for the make.fun grader.
// Stages the playable room and its four screenshots into the output
// directory, asks the vendored helper to assemble the judges' dossier,
// and prints a short receipt. Runs once, no prompts, no server.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const folders = ['game', 'screenshots'];

mkdirSync(outDir, { recursive: true });
for (const folder of folders) {
  const from = join(here, folder);
  if (!existsSync(from)) {
    throw new Error(`MINUTE HAND is missing its ${folder}/ folder`);
  }
  cpSync(from, join(outDir, folder), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('MINUTE HAND staged: game + screenshots + dossier.json');
