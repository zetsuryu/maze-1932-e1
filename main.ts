// Lanternwick Hollow — make.fun hand-in program (Node 22, stdlib only).
//
// The game itself is plain static files under game/ (index.html plus ES
// modules, no library, no network request): a moonlit hedge maze where
// you hunt brass keys, fill in a fog-of-war map as you explore, and
// race a timed, step-counted run to the glowing EXIT gate.
//
// This program copies game/ and screenshots/ from beside this file to
// /output (MAKEFUN_OUTPUT_DIR stands in outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts,
// exactly as the kit requires. It is deterministic: two runs over the
// same repository write byte-identical output.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the
// rest refuse an entry the scorer would refuse (screenshot count/size,
// game file count/size, path length).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("Lanternwick Hollow handed in: game/, screenshots/, dossier.json -> " + out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error("dossier refused: " + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
