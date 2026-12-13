import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const outdir = join(import.meta.dir, '../app-dist');
const app = await Bun.build({
  entrypoints: [join(import.meta.dir, 'index.html')],
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});

const files = new Map<string, Blob>();
for (const output of app.outputs) {
  files.set(output.path.replace(/^\.\//, ''), output);
}
for (const size of [192, 512]) {
  const icon = `icons/${size}.png`;
  files.set(icon, Bun.file(join(import.meta.dir, icon)));
}

const hash = new Bun.CryptoHasher('sha256');
for (const [path, file] of files) {
  hash.update(path).update(await file.arrayBuffer());
}
const worker = await Bun.build({
  entrypoints: [join(import.meta.dir, 'sw.js')],
  minify: true,
  define: {
    ASSETS: JSON.stringify(
      [...files.keys()].map(path => (path === 'index.html' ? '/' : '/' + path))
    ),
    VERSION: JSON.stringify(hash.digest('hex')),
  },
});

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir);
files.set('sw.js', worker.outputs[0]!);
for (const [path, file] of files) {
  await Bun.write(join(outdir, path), file);
}
// Link previews fetch the image directly, so the offline cache skips it.
await Bun.write(
  join(outdir, 'og.png'),
  Bun.file(join(import.meta.dir, 'og.png'))
);
