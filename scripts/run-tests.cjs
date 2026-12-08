'use strict';
// Minimal TypeScript test runner: transpiles .ts on the fly (no extra dependencies besides `typescript`)
// and runs every tests/*.test.ts with the built-in node:test runner.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith('@/')) request = path.join(root, request.slice(2));
  return origResolve.call(this, request, ...rest);
};

Module._extensions['.ts'] = function (module, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  module._compile(out.outputText, filename);
};

const dir = path.join(root, 'tests');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.ts')).sort();
if (files.length === 0) {
  console.error('No tests found in tests/*.test.ts');
  process.exit(1);
}
for (const f of files) require(path.join(dir, f));
