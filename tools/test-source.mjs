// Execute project TypeScript with no Metro, app initialization or mirrored algorithms.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export const source = createRequire(import.meta.url);
source.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  mod._compile(outputText, file);
};
