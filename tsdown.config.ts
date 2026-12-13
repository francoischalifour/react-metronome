import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['./src/index.ts', './src/core.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  banner: { js: "'use client';" },
  outputOptions: { exports: 'named' },
});
