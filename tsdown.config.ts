import { defineConfig, type UserConfig } from 'tsdown';

export default defineConfig(
  ['metronome', 'react-metronome'].map((name): UserConfig => ({
    name: name === 'metronome' ? 'engine' : 'react',
    entry: [`./packages/${name}/src/index.ts`],
    outDir: `./packages/${name}/dist`,
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    banner: name === 'react-metronome' ? { js: "'use client';" } : undefined,
    deps: { neverBundle: ['react', '@francoischalifour/metronome'] },
    outputOptions: { exports: 'named' },
  }))
);
