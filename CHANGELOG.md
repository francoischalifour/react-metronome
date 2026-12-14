# Changelog

## 0.1.0 (2026-12-13)


### ⚠ BREAKING CHANGES

* **api:** Remove beats, alternateBeats and named subdivisions. Rename crossBeats to polyrhythm and snapshot.beats to snapshot.pattern.
* Rename tempo to bpm and replace beatsPerMeasure and accent with beats. Pass a count for a downbeat accent or an array of accent, regular and silent beats.
* Replace the default component with the named useMetronome hook from @francoischalifour/react-metronome.

### Features

* **api:** separate pulse and bar patterns and support finite sessions ([25aad46](https://github.com/francoischalifour/metronome/commit/25aad46b6afcf7200d4c53e1e702565d390c0add))
* **api:** unify rhythm patterns and support sampled syncopation ([d9aebb1](https://github.com/francoischalifour/metronome/commit/d9aebb140214bfd9d1c290f569e6f05e8d7e99e8))
* build a metronome app on the useMetronome hook ([#2](https://github.com/francoischalifour/metronome/issues/2)) ([61df524](https://github.com/francoischalifour/metronome/commit/61df524bd4757dc5c768b7a52ae2e944049bfc9c))
* **core:** expose the Web Audio player without requiring React ([fb46848](https://github.com/francoischalifour/metronome/commit/fb46848c9f69f8d2fb82ebc6dde0e4eaaa52e1c5))
* **meter:** accept written signatures and complete repeating sequences ([4f3eae0](https://github.com/francoischalifour/metronome/commit/4f3eae0611c17c417ef62c4cfdb6255ed0409c36))
* **packages:** separate the Web Audio engine from the React hook ([3943697](https://github.com/francoischalifour/metronome/commit/3943697ee7424144beeaf2509b0b9fbdbc16e01e))
* **rhythm:** combine tempo steps, gaps and repeating meters ([10301f1](https://github.com/francoischalifour/metronome/commit/10301f12cee77c3dc6b067cfd69538fd4f1eaa6b))
* schedule swing, cross-rhythms and alternating bars in Web Audio ([931f5b9](https://github.com/francoischalifour/metronome/commit/931f5b9ffb6d45c7bb84f2b886f6ae63ca953ac3))
* support beat patterns, gap training and tempo steps ([5ea9a60](https://github.com/francoischalifour/metronome/commit/5ea9a60c88780338714cbbdbe789b7decdd35b29))
* **types:** share playback and exercise contracts across both packages ([7027057](https://github.com/francoischalifour/metronome/commit/7027057d76fcab36aa012e5645f54586bfdcc88b))
* **webmcp:** configure combined practice exercises atomically ([dac56cf](https://github.com/francoischalifour/metronome/commit/dac56cf7bdb6559bfc073d152a72530b3d446bc0))


### Bug Fixes

* **audio:** preserve sampled click tails across live tempo edits ([4fd0bcd](https://github.com/francoischalifour/metronome/commit/4fd0bcdf0385a199c00828a753ca4fdf296f8833))
* **audio:** wait for the output clock before publishing beat one ([a5850a7](https://github.com/francoischalifour/metronome/commit/a5850a73f5aaa8424fa464e5984231f54d5fb3b0))
* reset playback when React hides the metronome ([2cbfee4](https://github.com/francoischalifour/metronome/commit/2cbfee4c4e9dc82878a9456244cce4f7cb874bc7))


### Performance Improvements

* **audio:** keep the output clock ready between quick restarts ([4fd0b8d](https://github.com/francoischalifour/metronome/commit/4fd0b8ddb5a15ea5fe0976e16c6a065f9684c150))
* **audio:** reuse rendered patterns across repeating meters ([b7f8fb5](https://github.com/francoischalifour/metronome/commit/b7f8fb5107d3c88cdd283cbfec49858589c8d5de))
* reuse metronome clicks across tempo and rhythm edits ([43dc13b](https://github.com/francoischalifour/metronome/commit/43dc13b665fa5713c02dc1178b64f650e3d2494b))
