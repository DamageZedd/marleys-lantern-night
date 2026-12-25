// Finds a fair town for every listed level and writes src/game/variants.ts.
// Run after any change to the villages, the rules or the levels: node tools/find-levels.ts
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findVariant } from '../src/game/levels.ts';

const COUNT = 600;
const WORKERS = 8;
const [, file, part] = process.argv;
if (part !== undefined) {
  for (let n = Number(part) + 1; n <= COUNT; n += WORKERS) console.log(`${n} ${findVariant(n)}`);
} else {
  const found: number[] = [];
  await Promise.all(
    Array.from({ length: WORKERS }, (_, i) =>
      new Promise<void>((done, fail) => {
        const child = spawn(process.execPath, [file, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] });
        let text = '';
        child.stdout.on('data', (d) => (text += d));
        child.on('close', (code) => {
          for (const line of text.trim().split('\n')) {
            const [n, variant] = line.split(' ').map(Number);
            found[n - 1] = variant;
          }
          if (code === 0) done();
          else fail(new Error(`Worker ${i} stopped with code ${code}`));
        });
      }),
    ),
  );
  if (found.length !== COUNT || found.some((v) => !Number.isInteger(v) || v < 0)) throw new Error('Some levels are missing');
  const rows = Array.from({ length: COUNT / 30 }, (_, i) => `  ${found.slice(i * 30, i * 30 + 30).join(', ')},`).join('\n');
  writeFileSync(fileURLToPath(new URL('../src/game/variants.ts', import.meta.url)), `// Made by tools/find-levels.ts. The town to use for each level, starting with level 1.\nexport const VARIANTS: number[] = [\n${rows}\n];\n`);
  console.log(`Found ${COUNT} levels`);
}
