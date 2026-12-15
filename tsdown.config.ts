import { defineConfig, type UserConfig } from 'tsdown';

const shared = {
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  deps: { neverBundle: ['react', '@francoischalifour/metronome'] },
  outputOptions: { exports: 'named' },
} satisfies UserConfig;

export default defineConfig([
  {
    ...shared,
    name: 'engine',
    entry: ['./packages/metronome/src/index.ts'],
    outDir: './packages/metronome/dist',
  },
  {
    ...shared,
    name: 'react',
    entry: ['./packages/react-metronome/src/index.ts'],
    outDir: './packages/react-metronome/dist',
    banner: { js: "'use client';" },
  },
]);
