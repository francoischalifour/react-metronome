# Contributing to React Metronome

## Run the app locally

Install Bun and Node.js 24 or later. From the repository root, install the dependencies.

```sh
bun install --frozen-lockfile
```

Start the development server and open the URL Bun prints.

```sh
bun run dev
```

## Build the installable app

```sh
bun run build:app
```

Serve `app-dist/` at the root of an HTTPS origin or on localhost. The production build caches the app after the first online visit. Close all open windows of the app to activate a downloaded update. The development server skips offline caching.

## Check your changes

Install Chromium once for the Web Audio tests.

```sh
bun x playwright install chromium
```

Build the package, check types and formatting, lint, find unused code, and run the tests.

```sh
bun run check
```

## Documentation

Write functions and hooks with parentheses (`start()`, `useMetronome()`) and React components with angle brackets (`<TempoControls>`).

## Releases

The first npm release is `0.1.0`. Until 1.0, breaking changes bump the minor version and fixes bump the patch version.

[Release Please](https://github.com/googleapis/release-please) opens a version and changelog PR from Conventional Commits on `main`. Use `feat(app)` or `fix(app)` for app-only changes. The release policy excludes the `app` and legacy `demo` scopes before calculating the library version.

Merging the release PR creates a GitHub release. The workflow checks the tagged commit and packs the tested build. To enable automatic npm publication, configure a trusted publisher for `francoischalifour/react-metronome` and `release.yml` on npm, then set the GitHub Actions repository variable `NPM_PUBLISH` to `true`. Until then, the package is available as a workflow artifact.
