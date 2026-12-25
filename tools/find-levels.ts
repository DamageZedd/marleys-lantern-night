// Finds a fair town for every listed level and writes src/game/variants.ts.
// Run after any change to the villages, the rules or the levels: node tools/find-levels.ts
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VARIANTS } from '../src/game/variants.ts';
import { findVariant, isFit } from '../src/game/levels.ts';

const COUNT = 600;
const WORKERS = 8;
const [, file, part] = process.argv;
if (part !== undefined) {
  for (let n = Number(part) + 1; n <= COUNT; n += WORKERS) {
    // Levels that already fit are kept.
    const pick = isFit(n) ? VARIANTS[n - 1] : findVariant(n, 14, 260);
    console.log(`${n} ${pick.join(' ')}`);
  };
} else {
  const found: [number, number][] = [];
  await Promise.all(
    Array.from({ length: WORKERS }, (_, i) =>
      new Promise<void>((done, fail) => {
        const child = spawn(process.execPath, [file, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] });
        let text = '';
        child.stdout.on('data', (d) => (text += d));
        child.on('close', (code) => {
          for (const line of text.trim().split('\n')) {
            const [n, variant, order] = line.split(' ').map(Number);
            found[n - 1] = [variant, order];
          }
          if (code === 0) done();
          else fail(new Error(`Worker ${i} stopped with code ${code}`));
        });
      }),
    ),
  );
  if (found.length !== COUNT || Array.from(found).some((v) => !v || v.some((x) => !Number.isInteger(x) || x < 0))) throw new Error('Some levels are missing');
  const rows = Array.from({ length: COUNT / 20 }, (_, i) => `  ${found.slice(i * 20, i * 20 + 20).map((v) => `[${v.join(', ')}]`).join(', ')},`).join('\n');
  writeFileSync(fileURLToPath(new URL('../src/game/variants.ts', import.meta.url)), `// Made by tools/find-levels.ts. The town and the jar order to use for each level, starting with level 1.\nexport const VARIANTS: [number, number][] = [\n${rows}\n];\n`);
  console.log(`Found ${COUNT} levels`);
}
