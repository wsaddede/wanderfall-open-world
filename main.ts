// Wanderfall hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere)
// and writes dossier.json with the kit's buildDossier. Written to be
// safe in a hostile sandbox: it never deletes the output directory
// itself, only its own three products; it skips dotfiles, writes file
// bytes itself instead of inheriting read-only modes, and treats
// chmod as best-effort.

import {
  existsSync, mkdirSync, readdirSync, readFileSync, rmSync,
  statSync, writeFileSync, chmodSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : "/output";

function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  try { chmodSync(dir, 0o755); } catch { /* best effort */ }
}

function removeOwnProduct(name: string): void {
  const target = join(outputDir, name);
  if (!existsSync(target)) return;
  try { chmodSync(target, 0o755); } catch { /* best effort */ }
  rmSync(target, { recursive: true, force: true });
}

function copyTree(fromDir: string, toDir: string): number {
  ensureDir(toDir);
  let copied = 0;
  const entries = readdirSync(fromDir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(fromDir, entry.name);
    const to = join(toDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyTree(from, to);
    } else if (entry.isFile()) {
      // writeFileSync with an explicit mode: never inherit a
      // read-only permission from a checked-out source file.
      writeFileSync(to, readFileSync(from), { mode: 0o644 });
      try { chmodSync(to, 0o644); } catch { /* best effort */ }
      copied += 1;
    }
    // symlinks and special files are skipped, never followed
  }
  return copied;
}

function main(): void {
  ensureDir(outputDir);
  // Clear only what this program owns. Anything else already in the
  // output directory belongs to someone else and stays untouched.
  removeOwnProduct("game");
  removeOwnProduct("screenshots");
  removeOwnProduct("dossier.json");

  const gameFiles = copyTree(join(repoRoot, "game"), join(outputDir, "game"));
  // screenshots/ must exist even if the source tree somehow lacks it
  ensureDir(join(outputDir, "screenshots"));
  let shotFiles = 0;
  const shotsFrom = join(repoRoot, "screenshots");
  if (existsSync(shotsFrom) && statSync(shotsFrom).isDirectory()) {
    shotFiles = copyTree(shotsFrom, join(outputDir, "screenshots"));
  }

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, "dossier.json"), dossier, { mode: 0o644 });
  try { chmodSync(join(outputDir, "dossier.json"), 0o644); } catch { /* best effort */ }

  console.log(
    "wanderfall: copied " + gameFiles + " game files, " + shotFiles +
    " screenshots; dossier.json " + dossier.length + " bytes -> " + outputDir,
  );
}

main();
