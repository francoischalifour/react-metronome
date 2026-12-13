import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { loadManifest } from './manifest.mjs';

const root = new URL('../../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const baseline = JSON.parse(
  await read('.github/.release-please-manifest.json')
)['.'];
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
async function proposals(commits, { firstRelease = false } = {}) {
  const config = JSON.parse(await read('.github/release-please-config.json'));
  const sha = firstRelease ? config['bootstrap-sha'] : 'b'.repeat(40);
  const github = {
    repository: {
      owner: 'francoischalifour',
      repo: 'react-metronome',
      defaultBranch: 'main',
    },
    getFileJson: async path => JSON.parse(await read(path)),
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
    commit('fix: preserve timing', 'src/audio.ts'),
  ]);
  const [major, minor, patch] = baseline.split('.').map(Number);
  const version = `${major}.${minor}.${patch + 1}`;
  assert.equal(pr.version.toString(), version);
  const update = pr.updates.find(update => update.path === 'package.json');
  assert.equal(
    JSON.parse(update.updater.updateContent(await read('package.json')))
      .version,
    version
  );
  assert.match(pr.body.toString(), /preserve timing/);
  assert.doesNotMatch(pr.body.toString(), /tempo dial|spacing|remove buttons/);
});

test('the first breaking library change proposes a major release without an existing tag', async () => {
  const [pr] = await proposals(
    [commit('feat!: replace the component with a hook', 'src/index.ts')],
    { firstRelease: true }
  );
  const major = Number(baseline.split('.')[0]);
  assert.equal(pr.version.toString(), `${major + 1}.0.0`);
});
