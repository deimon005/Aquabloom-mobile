// Reproduce the controlled checks without accounts, native app resets or secrets.
import { execFileSync, spawn } from 'node:child_process';
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const reportRoot = resolve(root, 'test-results', 'jose-delivery');
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const output = resolve(reportRoot, runId);
const pnpm = process.env.npm_execpath;
if (!pnpm)
  throw new Error('Ejecuta este procedimiento con pnpm run verify:jose.');
mkdirSync(output, { recursive: true });
console.log(`Reportes: ${output}`);
const env = {
  ...process.env,
  CI: '1',
  EXPO_NO_DOTENV: '1',
  EXPO_NO_TELEMETRY: '1',
  JOSE_TEST_OUTPUT: output,
};
let sourceCommit = null;
try {
  sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
} catch {
  /* A downloaded source archive can run without Git metadata. */
}
const stages = [
  ['format', ['run', 'format:check']],
  ['lint', ['run', 'lint']],
  ['types', ['run', 'typecheck']],
  [
    'unit',
    [
      'exec',
      'jest',
      '--runInBand',
      '--testTimeout=15000',
      '--json',
      '--outputFile',
      resolve(output, 'unit.json'),
    ],
  ],
  [
    'sqlite',
    [
      'exec',
      'node',
      '--test',
      '--test-reporter=tap',
      'scripts/offline.test.mjs',
      'scripts/observation-store.test.mjs',
    ],
  ],
  [
    'permissions',
    [
      'exec',
      'node',
      '--test',
      '--test-reporter=tap',
      'scripts/capture-config.test.mjs',
    ],
  ],
  [
    'architecture',
    [
      'exec',
      'node',
      '--test',
      '--test-reporter=tap',
      'scripts/architecture.test.mjs',
    ],
  ],
  ['e2e', ['exec', 'playwright', 'test']],
];
const results = [];
for (const [name, args] of stages) {
  console.log(`Comprobando ${name}…`);
  const log = openSync(resolve(output, `${name}.log`), 'w');
  const started = Date.now();
  try {
    const exitCode = await new Promise((complete, reject) => {
      const child = spawn(process.execPath, [pnpm, ...args], {
        cwd: root,
        env,
        stdio: ['ignore', log, log],
      });
      child.once('error', reject);
      child.once('exit', (code) => complete(code ?? 1));
    });
    results.push({
      name,
      exitCode,
      durationMs: Date.now() - started,
      command: ['pnpm', ...args].join(' '),
      log: `${name}.log`,
    });
    if (exitCode !== 0) {
      console.error(
        `Falló ${name}. Consulta test-results/jose-delivery/${name}.log.`,
      );
      process.exitCode = 1;
      break;
    }
  } finally {
    closeSync(log);
  }
}
const readReport = (name) => {
  try {
    return JSON.parse(readFileSync(resolve(output, name), 'utf8'));
  } catch {
    return null;
  }
};
const unit = readReport('unit.json');
const e2e = readReport('e2e.json');
const summary = {
  completedAtUtc: new Date().toISOString(),
  sourceCommit,
  node: process.version,
  packageManager: process.env.npm_config_user_agent,
  allPassed:
    results.length === stages.length &&
    results.every((item) => item.exitCode === 0),
  stages: results,
  unit: unit
    ? {
        suites: unit.numTotalTestSuites,
        passed: unit.numPassedTests,
        failed: unit.numFailedTests,
      }
    : null,
  e2e: e2e?.stats ?? null,
  scope:
    'Controlled unit/component/integration and browser E2E checks. Native Android and live API evidence are separate.',
};
writeFileSync(
  resolve(output, 'summary.json'),
  JSON.stringify(summary, null, 2) + '\n',
);
writeFileSync(
  resolve(reportRoot, 'latest.json'),
  JSON.stringify({ directory: runId, allPassed: summary.allPassed }, null, 2) +
    '\n',
);
console.log(
  JSON.stringify({
    allPassed: summary.allPassed,
    unit: summary.unit,
    e2e: summary.e2e,
  }),
);
