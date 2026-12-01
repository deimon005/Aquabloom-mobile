import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { format } from 'prettier';
import openapiTS, {
  astToString,
} from '../tools/openapi/node_modules/openapi-typescript/dist/index.mjs';

const args = process.argv.slice(2).filter((argument) => argument !== '--');
const check = args.includes('--check');
const [source, output = 'src/types/api.generated.ts'] = args.filter(
  (argument) => argument !== '--check',
);
if (!source) {
  console.error('Uso: pnpm run api:generate -- ./contracts/openapi.json');
  process.exit(1);
}
const sourcePath = resolve(source);
const relativeSource = relative(process.cwd(), sourcePath).replaceAll(
  '\\',
  '/',
);
if (relativeSource.startsWith('../') || relativeSource === '..') {
  throw new Error('El contrato OpenAPI debe estar dentro del repositorio.');
}
const outputPath = resolve(output);
const relativeOutput = relative(process.cwd(), outputPath).replaceAll(
  '\\',
  '/',
);
if (relativeOutput.startsWith('../') || relativeOutput === '..') {
  throw new Error('La salida generada debe estar dentro del repositorio.');
}
const displayedSource = `./${relativeSource}`;
const schema = JSON.parse(await readFile(sourcePath, 'utf8'));
if (typeof schema.openapi !== 'string' || !schema.paths) {
  throw new Error('El archivo no contiene un contrato OpenAPI válido.');
}
const types = await openapiTS(schema, { alphabetize: true });
const generated = [
  '// Este archivo es generado. No editar manualmente.',
  `// Fuente: ${displayedSource}`,
  '',
  astToString(types),
].join('\n');

if (check) {
  const current = await readFile(outputPath, 'utf8');
  const options = { parser: 'typescript' };
  if ((await format(current, options)) !== (await format(generated, options))) {
    throw new Error(
      `Los tipos de ${output} difieren del contrato ${source}. Ejecuta pnpm run api:generate -- ${source} ${output}.`,
    );
  }
  console.log(`Contrato y tipos en sync: ${source} → ${output}.`);
} else {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generated);
  console.log(`Tipos generados desde ${source} en ${output}.`);
}
