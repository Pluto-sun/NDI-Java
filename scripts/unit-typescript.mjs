// Node 20 has no built-in TypeScript support. Use the installed frontend compiler.
import { createRequire, register } from 'node:module';
import { readFile } from 'node:fs/promises';
import { isMainThread } from 'node:worker_threads';

if (isMainThread) register(import.meta.url);

export async function load(url, context, nextLoad) {
  if (!url.endsWith('.ts') && !url.endsWith('.mts')) return nextLoad(url, context);
  const ts = createRequire(new URL('../frontend/package.json', import.meta.url))('typescript');
  const source = await readFile(new URL(url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return { format: 'module', shortCircuit: true, source: outputText };
}
