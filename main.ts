// RINGWARDEN hand-in program (Node 22, standard library only, erasable TypeScript run directly
// by node — no build step, no dependencies).
//
// It packages this repository's playable entry for the make.fun scorer:
//   1. picks the output directory: $MAKEFUN_OUTPUT_DIR, or /output inside the grader,
//   2. creates it when missing (the directory itself is never removed or renamed),
//   3. copies this repo's game/ and screenshots/ trees into it, overwriting in place,
//   4. asks the vendored library for the dossier bytes and writes dossier.json,
//   5. exits 1 with a readable refusal report when the library refuses the entry.
//
// Run it:
//   node serve.ts                              # play locally at http://localhost:8080
//   MAKEFUN_OUTPUT_DIR=out node main.ts        # hand in, outside the grader container

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory is created when absent; it is only ever written into.
mkdirSync(out, { recursive: true });

// The entry proper: the game and its screenshots, copied whole.
cpSync(join(repo, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(repo, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The caps the scorer's gate.json names; they only shape/refuse, never rewrite.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // One refusal stops the dossier build; print it with its path and reason.
  const where = err.limit ? ` (cap: ${err.limit})` : '';
  console.error(`main.ts: refused to write dossier.json${where}: ${err.message}`);
  process.exit(1);
}

console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
