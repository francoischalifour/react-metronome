# Changelog

## 0.1.0 (2026-12-13)


### ⚠ BREAKING CHANGES

* Rename tempo to bpm and replace beatsPerMeasure and accent with beats. Pass a count for a downbeat accent or an array of accent, regular and silent beats.
* Replace the default component with the named useMetronome hook from @francoischalifour/react-metronome.

### Features

* build a metronome app on the useMetronome hook ([#2](https://github.com/francoischalifour/react-metronome/issues/2)) ([61df524](https://github.com/francoischalifour/react-metronome/commit/61df524bd4757dc5c768b7a52ae2e944049bfc9c))
* schedule swing, cross-rhythms and alternating bars in Web Audio ([931f5b9](https://github.com/francoischalifour/react-metronome/commit/931f5b9ffb6d45c7bb84f2b886f6ae63ca953ac3))
* support beat patterns, gap training and tempo steps ([5ea9a60](https://github.com/francoischalifour/react-metronome/commit/5ea9a60c88780338714cbbdbe789b7decdd35b29))


### Bug Fixes

* **audio:** wait for the output clock before publishing beat one ([a5850a7](https://github.com/francoischalifour/react-metronome/commit/a5850a73f5aaa8424fa464e5984231f54d5fb3b0))
* reset playback when React hides the metronome ([2cbfee4](https://github.com/francoischalifour/react-metronome/commit/2cbfee4c4e9dc82878a9456244cce4f7cb874bc7))


### Performance Improvements

* reuse metronome clicks across tempo and rhythm edits ([43dc13b](https://github.com/francoischalifour/react-metronome/commit/43dc13b665fa5713c02dc1178b64f650e3d2494b))
