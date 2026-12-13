# Contributing to Metronome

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

## Deploy the app

After checks pass on `main`, GitHub Actions deploys the tested `app-dist/` to the `react-metronome` Cloudflare Worker. Pull requests and npm releases do not run the deployment job. Rerun **Check** on `main` to retry a deployment.

The GitHub `production` environment is restricted to `main`. Set `CLOUDFLARE_ACCOUNT_ID` as an environment variable and `CLOUDFLARE_API_TOKEN` as an environment secret with Workers Scripts edit access for the target account. Custom domains stay configured in Cloudflare.

## Check your changes

Install Chromium once for the Web Audio tests.

```sh
bun x playwright install chromium
```

Build the package, check types and formatting, lint, find unused code, and run the tests.

```sh
bun run check
```

## WebMCP

Open the app in a browser with [WebMCP](https://developer.chrome.com/docs/ai/webmcp) enabled and connect a compatible agent to that tab. The app registers six tools locally.

- `get_metronome()` reads settings, preset names, playback position and elapsed seconds.
- `configure_metronome()` applies a partial exercise in one step. The tool schema lists the available rhythms, training modes, sounds and timer durations.
- `control_playback()` accepts `start`, `stop` or one `tap` per beat. Check playback status after starting. If the browser blocks audio, press Play in the app.
- `save_preset()`, `load_preset()` and `delete_preset()` take a preset name. Saving requires a new name. Presets stay in the current browser profile.

Set `timeSignature` to a string such as `"6/8"` or a complete loop such as `["4/4", "4/4", "3/4", "5/4"]`. In 6/8, set `beatUnit` to `"eighth"` for six pulses or `"dotted-quarter"` for two.

For two different bars of cut time, send `timeSignature: ["4/4", "4/4"]`, `beatUnit: "half"` and `pattern: [["accent", "silent"], ["regular", "accent"]]`. Changing the meter or pulse restores default accents unless you supply a pattern. Set `countInBars` for a lead-in and choose either `durationBars` or `minutes`. Clear the bar limit with `durationBars: null`. A finished bar exercise reports `completed`.

For five minutes of three against two at 96 BPM, call `configure_metronome()` with the following input, then start playback separately.

```json
{ "bpm": 96, "polyrhythm": "3:2", "minutes": 5, "sound": "wood" }
```

## Documentation

Write functions and hooks with parentheses (`start()`, `useMetronome()`) and React components with angle brackets (`<TempoControls>`).

## Releases

Both workspace packages share one version. The first npm release is `0.1.0`. Until 1.0, breaking changes bump the minor version and fixes bump the patch version.

[Release Please](https://github.com/googleapis/release-please) opens a version and changelog PR from Conventional Commits on `main`. Use `feat(app)` or `fix(app)` for app-only changes. The release policy excludes the `app` and legacy `demo` scopes before calculating the library version.

Merging the release PR creates a GitHub release. The workflow checks the tagged commit and packs the tested build. To enable automatic npm publication, configure a trusted publisher for both packages using `francoischalifour/metronome` and `release.yml` on npm, then set the GitHub Actions repository variable `NPM_PUBLISH` to `true`. Until then, the package is available as a workflow artifact.
