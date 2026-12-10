import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';

// The package, @salientform/elegant-passwords: src/lib's index and its zxcvbn entry, built to ESM with type
// declarations. Its dependencies (zod, yaml, zxcvbn) stay imports, installed beside it. The app keeps importing
// src/lib directly; this build is only for the package.
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  entry: { index: at('../../src/lib/index.ts'), zxcvbn: at('../../src/lib/zxcvbnEntry.ts') },
  // PACKAGE_OUT_DIR lets the package test build somewhere else, never over packages/core/dist.
  outDir: process.env.PACKAGE_OUT_DIR ?? at('./dist'),
  tsconfig: at('../../tsconfig.json'),
  format: 'esm',
  // The core uses no browser or Node global (src/boundaries.test.ts), so the package runs in both.
  platform: 'neutral',
  target: 'es2023',
  fixedExtension: true,
  clean: true,
  dts: true,
  deps: { neverBundle: ['zod', 'yaml', 'zxcvbn'] },
});
