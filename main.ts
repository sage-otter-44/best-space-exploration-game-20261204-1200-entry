// STARFALL CARTOGRAPHER — make.fun entry program (Node 22, standard library only).
//
// The game is plain static files under game/ (index.html + ES modules, no library,
// no network request) and 3-4 screenshots under screenshots/. This program hands the
// entry in: it copies both folders beside this file into /output (or the directory
// named by MAKEFUN_OUTPUT_DIR when run outside the grader) and writes
// /output/dossier.json, the summary the judge reads, using the vendored make.fun
// library. It is deterministic: two runs over the same repository write the same
// bytes, which the grader checks.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's reference/gate.json): only text_max_bytes
// shapes the dossier bytes; the rest refuse an entry the scorer would refuse —
// more than 4 screenshots or one over 256 KiB, more than 993 files in game/ or
// 48 MiB of game files in all, or a path under game/ over 1000 bytes.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countEntries(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += 1;
    if (entry.isDirectory()) total += countEntries(join(dir, entry.name));
  }
  return total;
}

function treeBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) total += treeBytes(path);
    else total += statSync(path).size;
  }
  return total;
}

function handIn(): void {
  validateRepo();
  mkdirSync(outputDir, { recursive: true });
  const gameOut = join(outputDir, 'game');
  const shotsOut = join(outputDir, 'screenshots');
  cpSync(join(repoRoot, 'game'), gameOut, { recursive: true });
  mkdirSync(shotsOut, { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), shotsOut, { recursive: true });
  }
  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const shotNames = readdirSync(shotsOut).filter((name) => !name.startsWith('.')).sort();
  console.log(
    `handed in: ${countEntries(gameOut)} game entries (${treeBytes(gameOut)} bytes), ` +
    `${shotNames.length} screenshots (${shotNames.join(', ')}), ` +
    `dossier.json ${dossier.length} bytes`,
  );
}

// Fail fast, before copying anything, when the repository is not in a submittable
// shape: the game entry point must exist and screenshots/ must hold 3 or 4 images,
// each within the gate's 256 KiB cap. The dossier step below re-checks the same
// caps on the handed-in copy, so this is an early, readable error, not a second gate.
function validateRepo(): void {
  const problems: string[] = [];
  const indexPath = join(repoRoot, 'game', 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} images, need 3 or 4`);
    }
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes, over 262144`);
      if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
    }
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`repo check: ${problem}`);
    process.exit(1);
  }
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; print every refusal, each path with
    // the cap it is over, and exit 1. The grader keeps a run's output from you, so
    // a local run is where you read this before you submit.
    for (const refusal of listRefusals(outputDir, dossierCaps)) console.error(refusal);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Every refusal buildDossier would make of the handed-in directory under the caps,
// one line each, where buildDossier itself stops at the first: a cap with the path
// over it and what was measured, or another rule a file breaks. It reads only
// directory listings and each screenshot's first 8 bytes.
function listRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    found.push('dossier: game/index.html is missing');
  } else if (statSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${fmt(statSync(indexPath).size)} bytes, over ${fmt(INDEX_HTML_MAX_BYTES)}`);
  }
  const gameFiles = existsSync(gameDir) ? countEntries(gameDir) : 0;
  if (gameFiles > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game/ holds ${fmt(gameFiles)} entries, over ${fmt(caps.game_max_files ?? 993)}`);
  }
  const gameBytes = existsSync(gameDir) ? treeBytes(gameDir) : 0;
  if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game/ is ${fmt(gameBytes)} bytes, over ${fmt(caps.game_max_bytes ?? 50331648)}`);
  }
  const shotMax = caps.screenshots?.max ?? DOSSIER_MAX_IMAGES;
  const shotMaxBytes = caps.screenshots?.max_bytes ?? 262144;
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length > shotMax) {
      found.push(`dossier cap: screenshots/ holds ${shots.length} images, over ${shotMax}`);
    }
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > shotMaxBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes, over ${fmt(shotMaxBytes)}`);
      }
    }
  }
  if (found.length === 0) found.push(`dossier: buildDossier refused the entry (caps: text ${fmt(caps.text_max_bytes ?? 0)}, dossier max ${fmt(DOSSIER_MAX_BYTES)}, path max ${fmt(GAME_PATH_MAX_BYTES)})`);
  return found;
}
