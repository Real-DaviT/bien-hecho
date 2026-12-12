// Ejecuta todas las pruebas automáticas: node tests/run-all.mjs   (o: npm test)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
let failed = 0;
for (const [file, env] of [['engine.test.mjs', {}], ['online.test.mjs', {}], ['online.test.mjs', { STORE: 'rtdb' }], ['streaks.test.mjs', {}]]) {
  console.log(`\n=== ${file} ${env.STORE ? '(' + env.STORE + ')' : ''} ===`);
  const r = spawnSync(process.execPath, [join(dir, file)], { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} archivo(s) de pruebas FALLARON` : '\nTodas las pruebas pasaron ✔');
process.exit(failed ? 1 : 0);
