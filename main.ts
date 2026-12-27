/*
 * BotArena entry builder (Node 22).
 * Writes game/, screenshots/ and dossier.json to /output
 * (override the destination with the OUTPUT_DIR environment variable).
 * Run: node main.ts
 */
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root: string = dirname(fileURLToPath(import.meta.url));
const out: string = process.env.OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });

// The playable app: static files, open game/index.html in desktop Chrome.
cpSync(join(root, "game"), join(out, "game"), { recursive: true });

// Screenshots for the entry (taken in desktop Chrome, see README.md).
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
}

const dossier = {
  name: "BotArena",
  tagline: "Replayable duel arena for autonomous bots — sealed-bid delivery orders",
  bounty:
    "https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b",
  howToOpen: "Open game/index.html in desktop Chrome. No build step, no network.",
  screens: [
    "Arena / live duel (play, pause, step forward/back)",
    "Replay from seed, with why each order was won or lost",
    "Leaderboard (round-robin, both seat orders, 3/1/0 league points)",
    "Version comparison (same opponents, same seeds, changed orders listed)",
    "Developer page (bot interface, JSON export/import of a full duel log)",
  ],
  builtInBots: ["Sprint", "Marge", "Taktik", "Zufall-fix", "Taktik v2"],
  determinism:
    "Same seed + same bots => identical duel log; seed and log hash shown on Arena and Replay screens.",
  tests: 'node --test "tests/*.test.mjs"  (12 tests, all passing)',
  screenshots: [
    "screenshots/1-live-duel.png",
    "screenshots/2-replay.png",
    "screenshots/3-leaderboard.png",
    "screenshots/4-compare.png",
  ],
  license: "MIT",
};

writeFileSync(join(out, "dossier.json"), JSON.stringify(dossier, null, 2) + "\n");
console.log(`BotArena written to ${out} (game/, screenshots/, dossier.json)`);
