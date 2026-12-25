// Finds a fair town for every listed level and writes src/game/variants.ts.
// Run after any change to the villages, the rules or the levels: node tools/find-levels.ts
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { search } from '../src/game/levels.ts';

const COUNT = 600;
const WORKERS = 12;
const [, file, part] = process.argv;
if (part !== undefined) {
  for (let n = Number(part) + 1; n <= COUNT; n += WORKERS) console.log(JSON.stringify([n, ...search(n)]));
} else {
  const found: [number, string][] = [];
  await Promise.all(
    Array.from({ length: WORKERS }, (_, i) =>
      new Promise<void>((done, fail) => {
        const child = spawn(process.execPath, [file, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] });
        let text = '';
        child.stdout.on('data', (d) => (text += d));
        child.on('close', (code) => {
          for (const line of text.trim().split('\n')) {
            const [n, variant, order] = JSON.parse(line) as [number, number, string];
            found[n - 1] = [variant, order];
          }
          if (code === 0) done();
          else fail(new Error(`Worker ${i} stopped with code ${code}`));
        });
      }),
    ),
  );
  if (found.length !== COUNT || Array.from(found).some((v) => !v)) throw new Error('Some levels are missing');
  const rows = found.map((v) => `  ${JSON.stringify(v)},`).join('\n');
  writeFileSync(fileURLToPath(new URL('../src/game/variants.ts', import.meta.url)), `// Made by tools/find-levels.ts. The town and the jar order to use for each level, starting with level 1.\nexport const VARIANTS: [number, string][] = [\n${rows}\n];\n`);
  console.log(`Found ${COUNT} levels`);
}
