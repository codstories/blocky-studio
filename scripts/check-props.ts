import { shotsFile } from "../src/schema/shots";
import { castFile } from "../src/schema/cast";
import { readFileSync } from "node:fs";
for (const p of process.argv.slice(2)) {
  const raw = JSON.parse(readFileSync(p, "utf8"));
  try {
    const f = shotsFile.parse(Array.isArray(raw.shots) ? raw : raw.shots);
    castFile.parse(f.cast);
    const total = f.shots.reduce((a, s) => a + s.frames, 0);
    console.log(`${p}: OK, ${f.shots.length} shots, ${total} frames, ${(total / f.fps).toFixed(1)} s`);
  } catch (e: any) {
    console.log(`${p}: FAIL`);
    console.log(JSON.stringify(e.issues ?? e.message, null, 1).slice(0, 1500));
  }
}
