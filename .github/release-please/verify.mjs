import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { loadManifest } from './manifest.mjs';

const root = new URL('../../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const commit = (message, file = 'demo/main.tsx') => ({
  sha: 'a'.repeat(40),
  message,
  files: [file],
});
const appChanges = [
  commit('feat(app): add a tempo dial'),
  commit('fix(demo): adjust spacing'),
  commit('feat(app)!: change controls\n\nBREAKING CHANGE: remove buttons'),
];

// Exercise real manifest parsing, versioning and changelog generation offline.
async function proposals(
  commits,
  { firstRelease = false, baseline = '0.1.0' } = {}
) {
  const config = JSON.parse(await read('.github/release-please-config.json'));
  const sha = firstRelease ? config['bootstrap-sha'] : 'b'.repeat(40);
  const github = {
    repository: {
      owner: 'francoischalifour',
      repo: 'metronome',
      defaultBranch: 'main',
    },
    getFileJson: async path =>
      path.endsWith('manifest.json')
        ? { '.': firstRelease ? '0.0.0' : baseline }
        : JSON.parse(await read(path)),
    getFileContentsOnBranch: async path => ({
      parsedContent: await read(path),
    }),
    async *tagIterator() {},
    async *releaseIterator() {
      if (!firstRelease) yield { tagName: baseline, sha, notes: '' };
    },
    async *mergeCommitIterator() {
      yield* commits;
      yield {
        sha,
        message: `chore(release): ${baseline}`,
        files: [],
      };
    },
  };
  return (await loadManifest(github)).buildPullRequests();
}

test('app changes alone never release the library', async () => {
  assert.deepEqual(await proposals(appChanges), []);
});

test('a library fix bumps the patch version and omits app changes', async () => {
  const [pr] = await proposals([
    ...appChanges,
    commit('fix: preserve timing', 'packages/metronome/src/audio.ts'),
  ]);
  const version = '0.1.1';
  assert.equal(pr.version.toString(), version);
  for (const path of [
    'package.json',
    'packages/metronome/package.json',
    'packages/react-metronome/package.json',
  ]) {
    const update = pr.updates.find(update => update.path === path);
    assert.equal(
      JSON.parse(update.updater.updateContent(await read(path))).version,
      version
    );
  }
  assert.match(pr.body.toString(), /preserve timing/);
  assert.doesNotMatch(pr.body.toString(), /tempo dial|spacing|remove buttons/);
});

test('the first release starts at 0.1.0 and breaking changes bump the minor before 1.0', async () => {
  const changes = [
    commit(
      'feat!: replace the component with a hook',
      'packages/react-metronome/src/index.ts'
    ),
  ];
  for (const [options, expected] of [
    [{ firstRelease: true }, '0.1.0'],
    [{ baseline: '0.1.0' }, '0.2.0'],
    [{ baseline: '1.0.0' }, '2.0.0'],
  ]) {
    const [pr] = await proposals(changes, options);
    assert.equal(pr.version.toString(), expected);
  }
});
