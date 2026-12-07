// KICKOFF KINGS — main.ts
// The hand-in program (Node 22, standard library only). It copies this
// repository's game/ and screenshots/ to /output (or MAKEFUN_OUTPUT_DIR
// outside the grader) and writes /output/dossier.json with buildDossier
// from ./vendor/makefun-game.ts. The repository root is derived from this
// file's own URL, never from the working directory: the grader runs
// `node /bot/main.ts` from a different cwd, so process.cwd() would point
// at the wrong place. Both grader runs must write identical bytes.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files; a path under game/ over 1000 bytes).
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
  // buildDossier stops at its first refusal; print every one, each path
  // with the cap it is over, and exit 1. The grader keeps a run's output
  // from you, so a local run is where you read this before you submit.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: every refusal buildDossier would make, one line each ----

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const entriesOf = (path: string, label: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  // game/: walk the tree the way buildDossier does.
  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes = -1;
  const walk = (rel: string) => {
    for (const e of entriesOf(rel === '' ? gameDir : join(gameDir, rel), `game/${rel}`)) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      gameEntries++;
      const st = lstatSync(join(gameDir, path));
      if (st.isDirectory()) walk(path);
      else if (st.isFile()) {
        gameBytes += st.size;
        if (path === 'index.html') indexBytes = st.size;
      } else {
        found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  try {
    if (!lstatSync(gameDir).isDirectory()) throw new Error('not a directory');
    walk('');
  } catch {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  }
  if (gameEntries > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game/ has ${n(gameEntries)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
  }
  if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game/'s files come to ${n(gameBytes)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
  }
  if (indexBytes === -1) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(indexBytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);

  // screenshots/: plain files, in name order, as buildDossier reads them.
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const shots = entriesOf(shotsDir, 'screenshots/')
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(join(shotsDir, name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
