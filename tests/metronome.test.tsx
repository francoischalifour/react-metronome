import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  useMetronome,
  type MetronomeOptions,
} from '@francoischalifour/react-metronome';
import { chromium, type Browser, type Page } from 'playwright';
import { renderToString } from 'react-dom/server';
import { beforeAll, afterAll, expect, test } from 'vitest';

function Server(options: MetronomeOptions) {
  const { status } = useMetronome(options);
  return <b>{status}</b>;
}

test('renders on the server without audio and validates settings', () => {
  expect(renderToString(<Server />)).toBe('<b>stopped</b>');
  const invalidOptions: Record<string, unknown>[] = [
    { bpm: NaN },
    { timeSignature: '1/4', subdivision: 2, pattern: [{ clicks: ['accent'] }] },
    { sound: { sampleRate: 48000, regular: new Float32Array() } },
    { sound: { sampleRate: 48000, regular: new Float32Array([NaN]) } },
    { sound: { sampleRate: 0, regular: new Float32Array([0]) } },
    { countInBars: -1 },
    { durationBars: 0 },
    { timeSignature: ['4/4', '3/4'], pattern: [['accent']] },
    { timeSignature: ['1/4', '3/4'], pattern: [['accent'], ['regular']] },
    { timeSignature: '3/4', beatUnit: 'half' },
    { bpm: 0 },
    { timeSignature: '2.5/4' },
    { timeSignature: '3/5' },
    { timeSignature: [] },
    { timeSignature: ['4/4', '2+0/8'] },
    { timeSignature: '6/8', pattern: ['accent'] },
    { timeSignature: '7/8', beatUnit: 'dotted-quarter' },
    { pattern: [] },
    { practice: { playBars: 1, silentBars: 0 } },
    { practice: { everyBars: 2, stepBpm: 0, targetBpm: 120 } },
    { subdivision: 5 },
    { subdivision: 3, swing: 0.6 },
    { swing: 0.76 },
    { timeSignature: ['4/4', '0/4', '3/4'] },
    {
      practice: {
        playBars: 4,
        silentBars: 2,
        stepBpm: 5,
        everyBars: 0,
        targetBpm: 140,
      },
    },
    { volume: 1.1 },
  ];
  for (const options of invalidOptions) {
    expect(() => renderToString(<Server {...options} />)).toThrow(RangeError);
  }
});

test('the core patches options atomically without opening audio', async () => {
  const { createMetronome } = await import('@francoischalifour/metronome');
  const beats: ('accent' | 'silent')[] = ['accent', 'silent', 'silent'];
  const player = createMetronome({
    bpm: 90,
    timeSignature: '3/4',
    pattern: beats,
  });
  beats[0] = 'silent';
  expect(player.getSnapshot().pattern).toEqual(['accent', 'silent', 'silent']);
  player.configure({ bpm: 100 });
  expect(player.getSnapshot().pattern).toEqual(['accent', 'silent', 'silent']);
  player.configure({ timeSignature: undefined, pattern: undefined });
  expect(player.getSnapshot().pattern).toHaveLength(4);
  expect(() => player.configure({ bpm: 500 })).toThrow(RangeError);
  expect(player.getSnapshot()).toMatchObject({ status: 'stopped', bpm: 100 });
});

test('rejects a null sound like an unknown one', async () => {
  const { createMetronome } = await import('@francoischalifour/metronome');
  const unknown = new TypeError('Unknown click sound');
  for (const sound of [null, 'piano'] as never[]) {
    expect(() => createMetronome({ sound })).toThrow(unknown);
    expect(() => createMetronome().configure({ sound })).toThrow(unknown);
  }
});

let browser: Browser;
let bundle: string;
beforeAll(async () => {
  bundle = execFileSync(
    'bun',
    [
      'build',
      fileURLToPath(new URL('./browser.tsx', import.meta.url)),
      '--minify',
      '--define',
      'process.env.NODE_ENV="production"',
    ],
    { encoding: 'utf8' }
  );

  browser = await chromium.launch();
});
afterAll(async () => browser?.close());

async function mount(page: Page) {
  await page.addScriptTag({ content: bundle, type: 'module' });
  await page.getByText('Start').click();
}

async function offlinePage(seconds: number, rate = 48000) {
  const page = await browser.newPage();
  await page.evaluate(
    ({ duration, rate }) => {
      const offline = new OfflineAudioContext(1, duration * rate, rate);
      Object.assign(offline, { resume: async () => {}, close: async () => {} });
      Object.assign(window, {
        AudioContext: function () {
          return offline;
        },
        offline,
      });
    },
    { duration: seconds, rate }
  );
  await page.addScriptTag({ content: bundle, type: 'module' });
  return page;
}

// Listen to the rendered output. A quiet gap separates clicks, independent
// of their envelope, sample rate or the number of sources that played them.
async function listen(page: Page) {
  if (await page.getByText('Start').isVisible())
    await page.getByText('Start').click();
  return page.evaluate(async () => {
    const audio = await (window.rendered ?? window.offline.startRendering());
    const samples = audio.getChannelData(0);
    const rate = audio.sampleRate;
    const clicks: { time: number; end: number; peak: number; hz: number }[] =
      [];
    let last = -Infinity;
    let onset = 0;
    let peak = 0;
    let firstCrossing = 0;
    let lastCrossing = 0;
    let crossings = 0;
    function record() {
      if (!peak) return;
      const frames = lastCrossing - firstCrossing;
      clicks.push({
        time: onset / rate,
        end: last / rate,
        peak,
        hz: crossings > 1 ? ((crossings - 1) * rate) / frames : 0,
      });
    }
    for (let i = 1; i < samples.length; i++) {
      const amplitude = Math.abs(samples[i]!);
      if (amplitude > 0.01) {
        if (i - last > rate * 0.004) {
          record();
          onset = i;
          peak = 0;
          crossings = 0;
        }
        peak = Math.max(peak, amplitude);
        last = i;
      }
      if (i - last < rate * 0.001 && samples[i - 1]! <= 0 && samples[i]! > 0) {
        if (!crossings) firstCrossing = i;
        lastCrossing = i;
        crossings++;
      }
    }
    record();
    return clicks;
  });
}

test.each([
  { beats: 5, subdivision: 3 },
  { beats: 2, subdivision: 3 },
  { beats: 3, subdivision: 2 },
] as const)(
  'keeps a 120 BPM pulse with $beats beats per bar and $subdivision clicks per beat',
  async ({ beats, subdivision }) => {
    const page = await offlinePage(3);
    await page.evaluate(options => window.app.render(options), {
      bpm: 120,
      timeSignature: beats + '/4',
      subdivision,
    });
    const clicks = await listen(page);
    const clicksPerBar = beats * subdivision;
    expect(clicks).toHaveLength(6 * subdivision);
    clicks.forEach(({ time, peak, hz }, i) => {
      expect(Math.abs(time - i / (2 * subdivision))).toBeLessThan(0.001);
      expect(Math.abs(hz - (i % clicksPerBar === 0 ? 880 : 440))).toBeLessThan(
        2
      );
      expect(peak / clicks[0]!.peak).toBeCloseTo(
        i % subdivision === 0 ? 1 : 0.5,
        1
      );
    });
    await page.close();
  }
);

test('the standalone core reports playback and releases it on stop', async () => {
  const page = await browser.newPage();
  await page.route('https://player.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<button>Play</button>',
      });
    return route.fulfill({
      path: 'packages/metronome/dist' + path,
      contentType: 'text/javascript',
    });
  });
  await page.goto('https://player.test/');
  await page.addScriptTag({
    type: 'module',
    content: `
    import {createMetronome} from '/index.mjs';
    const button = document.querySelector('button');
    const player = createMetronome({bpm: 120}, state => {
      button.textContent = state.status === 'playing' ? 'Stop' : state.status;
    });
    button.onclick = () => player.getSnapshot().status === 'playing' ? player.stop() : player.start();
  `,
  });
  await page.getByText('Play').click();
  await page.getByText('Stop').click({ timeout: 3000 });
  expect(await page.getByRole('button').textContent()).toBe('stopped');
  await page.close();
});

test('plays, changes tempo live, stops and restarts on beat one', async () => {
  const page = await browser.newPage();
  await mount(page);
  await page.waitForFunction(() => window.app.events.includes('2.1'));
  expect(await page.evaluate(() => window.app.events.slice(0, 6))).toEqual([
    'stopped',
    'starting',
    '1.1',
    '1.2',
    '1.3',
    '2.1',
  ]);
  await page.getByText('120').click();
  await page.getByText('200').waitFor();
  await page.getByText('Stop').click();
  await page.getByText('Start').click();
  await page.waitForFunction(
    () => window.app.events.filter(e => e === '1.1').length === 2
  );
  expect(await page.evaluate(() => window.app.events.slice(-3))).toEqual([
    'stopped',
    'starting',
    '1.1',
  ]);
  await page.evaluate(() => window.app.unmount());
  await page.close();
});

test('quick restarts reuse the audio device and an idle player releases it', async () => {
  const page = await browser.newPage();
  await page.clock.install();
  const devices = await page.evaluateHandle(() => {
    const devices: AudioContext[] = [];
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        devices.push(this);
      }
    };
    return devices;
  });
  function states() {
    return devices.evaluate(list => list.map(device => device.state));
  }
  await mount(page);
  await page.getByText('Stop').click();
  await page.getByText('Start').click();
  await page.getByText('Stop').waitFor();
  expect(await states()).toEqual(['running']);
  await page.clock.fastForward(5100);
  expect(await states()).toEqual(['running']);
  await page.evaluate(() => window.app.unmount());
  await page.clock.fastForward(5100);
  await expect.poll(states).toEqual(['closed']);
  await page.close();
});

test('resumes audio the system suspends and reports an output it cannot recover', async () => {
  const page = await browser.newPage();
  const devices = await page.evaluateHandle(() => {
    const devices: AudioContext[] = [];
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        devices.push(this);
      }
    };
    return devices;
  });
  await mount(page);
  await page.getByText('Stop').waitFor();
  await devices.evaluate(([device]) => device!.suspend());
  await expect
    .poll(() => devices.evaluate(([device]) => device!.state))
    .toBe('running');
  expect(await page.getByText('Stop').isVisible()).toBe(true);

  await devices.evaluate(([device]) => {
    device!.resume = () => Promise.reject(new Error('Interrupted'));
    return device!.suspend();
  });
  await page
    .getByText('Audio output stopped. Press play to restart.')
    .waitFor();
  expect(await page.evaluate(() => window.app.events.at(-1))).toBe('error');
  await page.getByText('Start', { exact: true }).click();
  await page.getByText('Stop').waitFor();

  await devices.evaluate(devices => devices.at(-1)!.close());
  await page
    .getByText('Audio output stopped. Press play to restart.')
    .waitFor();
  await page.close();
});

test('restores a stopped metronome after React hides playback', async () => {
  const page = await browser.newPage();
  await mount(page);
  const control = page.getByRole('button').first();
  await page.getByText('Stop').waitFor();
  await page.evaluate(() => window.app.render(undefined, 'hidden'));
  await control.waitFor({ state: 'hidden' });
  await page.evaluate(() => window.app.render());
  await control.waitFor();
  expect(await control.textContent()).toBe('Start');
  expect(await page.getByRole('status').textContent()).toBe('0.0');
  await control.click();
  await page.getByText('Stop').waitFor();
  await page.close();
});

test('ignores a stale resume rejection after cancellation', async () => {
  const page = await browser.newPage();
  await page.evaluate(() => {
    let first = true;
    window.AudioContext = class extends AudioContext {
      override resume() {
        if (!first) return super.resume();
        first = false;
        return new Promise<void>((_, reject) =>
          window.addEventListener('late', () => reject(new Error('late')))
        );
      }
    };
  });
  await mount(page);
  await page.getByText('Cancel').click();
  await page.getByText('Start').click();
  await page.getByText('Stop').waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('late')));
  await page.waitForFunction(() => window.app.events.includes('1.2'));
  const events = await page.evaluate(() => window.app.events);
  expect(events.slice(0, events.indexOf('1.2') + 1)).toEqual([
    'stopped',
    'starting',
    'stopped',
    'starting',
    '1.1',
    '1.2',
  ]);
  expect(await page.getByText('Stop').isVisible()).toBe(true);
  await page.close();
});

test('keeps fractional tempo within a millisecond over two minutes', async () => {
  const page = await offlinePage(120);
  await page.evaluate(() =>
    window.app.render({ bpm: 137.5, timeSignature: '7/4', subdivision: 4 })
  );
  const clicks = await listen(page);
  expect(clicks).toHaveLength(1100);
  const step = 60 / 137.5 / 4;
  const errors = clicks.map(({ time }, i) => Math.abs(time - i * step));
  expect(Math.max(...errors)).toBeLessThan(0.001);
  await page.close();
});

test('recovers the current position after a stall without replaying missed pulses', async () => {
  const page = await offlinePage(2);
  await page.getByText('Start').click();
  await page.waitForFunction(() => window.app.events.includes('1.1'));
  // Advance the actual audio renderer by several pulses between UI observations.
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.75);
    void window.offline.startRendering();
    await paused;
  });
  await page.waitForFunction(() => window.app.events.includes('2.2'));
  expect(await page.evaluate(() => window.app.events.slice(0, 4))).toEqual([
    'stopped',
    'starting',
    '1.1',
    '2.2',
  ]);
  await page.evaluate(() =>
    window.app.render({ bpm: 120, timeSignature: '1/4', subdivision: 1 })
  );
  await page.evaluate(async () => {
    const paused = window.offline.suspend(1.5);
    await OfflineAudioContext.prototype.resume.call(window.offline);
    await paused;
  });
  await page.getByText('4.1', { exact: true }).waitFor();
  await page.close();
});

test('keeps the fractional beat when changing tempo during playback', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => window.app.render({ bpm: 120, subdivision: 1 }));
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.25);
    window.rendered = window.offline.startRendering();
    await paused;
  });
  await page.getByText('120').click();
  await page.getByText('200').waitFor();
  const error = await page.evaluate(async () => {
    const now = window.offline.currentTime;
    const expected = now + (1 - now * 2) * 0.3;
    await OfflineAudioContext.prototype.resume.call(window.offline);
    const samples = (await window.rendered).getChannelData(0);
    const next = samples.findIndex(
      (value, i) => i >= now * 48000 && value > 0.01
    );
    return Math.abs(next / 48000 - expected);
  });
  expect(error).toBeLessThan(0.001);
  await page.close();
});

test('does not replay a click tail during a 20 to 400 BPM speedup', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => window.app.render({ bpm: 20 }));
  await page.getByText('20', { exact: true }).waitFor();
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.1);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({ bpm: 400 });
  });
  await page.getByText('400').waitFor();
  const next = await page.evaluate(async () => {
    const now = window.offline.currentTime;
    await OfflineAudioContext.prototype.resume.call(window.offline);
    const samples = (await window.rendered).getChannelData(0);
    const actual =
      samples.findIndex((v, i) => i >= now * 48000 && Math.abs(v) > 0.01) /
      48000;
    return { actual, expected: now + (1 - now / 3) * 0.15 };
  });
  expect(Math.abs(next.actual - next.expected)).toBeLessThan(2 / 48000);
  await page.close();
});

test.each([44100, 48000, 96000])(
  'renders the fastest pattern at %i Hz without clipping or overlapping pulses',
  async rate => {
    const page = await offlinePage(3, rate);
    await page.evaluate(() =>
      window.app.render({
        bpm: 400,
        timeSignature: '1/4',
        pattern: ['regular'],
        subdivision: 4,
        volume: 0.5,
      })
    );
    const clicks = await listen(page);
    expect(clicks).toHaveLength(80);
    clicks.forEach(({ peak, hz, end }, i) => {
      expect(peak).toBeLessThanOrEqual(0.5);
      expect(peak).toBeGreaterThan(0);
      expect(Math.abs(hz - 440)).toBeLessThan(2);
      expect(end).toBeLessThan(((i + 1) * 60) / 400 / 4);
    });
    await page.close();
  }
);

test('volume zero silences all pulses without stopping the clock', async () => {
  const page = await offlinePage(4);
  await page.evaluate(() =>
    window.app.render({ bpm: 20, timeSignature: '16/4', volume: 0 })
  );
  expect(await listen(page)).toHaveLength(0);
  await page.getByText('2.1', { exact: true }).waitFor();
  await page.close();
});

test('waits for queued audio before applying a faster visual tempo', async () => {
  const page = await offlinePage(2);
  await page.evaluate(() => {
    window.app.render({ bpm: 120, subdivision: 1 });
    Object.assign(window.offline, {
      getOutputTimestamp: () => ({
        contextTime: Math.max(0, window.offline.currentTime - 0.2),
      }),
    });
  });
  await page.getByText('Start').click();
  // The first click is queued, but no samples have reached the output yet.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await page.getByRole('status').textContent()).toBe('0.0');
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.25);
    void window.offline.startRendering();
    await paused;
  });
  await page.getByText('1.1', { exact: true }).waitFor();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.75);
    await OfflineAudioContext.prototype.resume.call(window.offline);
    await paused;
  });
  await page.waitForFunction(() => window.app.events.includes('2.1'));
  await page.getByText('120').click();
  await page.getByText('200').waitFor();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(1.15);
    await OfflineAudioContext.prototype.resume.call(window.offline);
    await paused;
  });
  await page.waitForFunction(() => window.app.events.includes('3.1'));
  expect(await page.evaluate(() => window.app.events.slice(-3))).toEqual([
    '1.1',
    '2.1',
    '3.1',
  ]);
  await page.close();
});
test.each([
  {
    name: 'backbeats with quiet downbeats and their subdivisions',
    options: {
      pattern: ['silent', 'regular', 'silent', 'regular'],
      subdivision: 2,
    },
    seconds: 2,
    times: [0.5, 0.75, 1.5, 1.75],
  },
  {
    name: 'two bars in, one bar out',
    options: { timeSignature: '1/4', practice: { playBars: 2, silentBars: 1 } },
    seconds: 3,
    times: [0, 0.5, 1.5, 2],
  },
  {
    name: 'tempo increases capped at the target',
    options: {
      timeSignature: '1/4',
      practice: { everyBars: 2, stepBpm: 60, targetBpm: 200 },
    },
    seconds: 2.5,
    times: [0, 0.5, 1, 4 / 3, 5 / 3, 5 / 3 + 0.3, 5 / 3 + 0.6],
  },
  {
    name: 'a descending tempo exercise',
    options: {
      timeSignature: '1/4',
      practice: { everyBars: 1, stepBpm: 30, targetBpm: 60 },
    },
    seconds: 3,
    times: [0, 0.5, 0.5 + 2 / 3, 1.5 + 2 / 3],
  },
] satisfies {
  name: string;
  options: MetronomeOptions;
  seconds: number;
  times: number[];
}[])('plays $name', async ({ options, seconds, times }) => {
  const page = await offlinePage(seconds);
  await page.evaluate(options => window.app.render(options), options);
  const clicks = await listen(page);
  expect(clicks).toHaveLength(times.length);
  clicks.forEach(({ time }, i) => expect(time).toBeCloseTo(times[i]!, 3));
  await page.close();
});

test('accents 7/8 in groups of two, two and three', async () => {
  const page = await offlinePage(4);
  await page.evaluate(() =>
    window.app.render({
      timeSignature: '7/8',
      pattern: [
        'accent',
        'regular',
        'accent',
        'regular',
        'accent',
        'regular',
        'regular',
      ],
    })
  );
  const clicks = await listen(page);
  expect(clicks.map(click => Math.round(click.hz / 440))).toEqual([
    2, 1, 2, 1, 2, 1, 1, 2,
  ]);
  await page.close();
});

test('finishes the second bar of four before switching to three', async () => {
  const page = await offlinePage(6);
  await page.evaluate(() => window.app.render({ timeSignature: '4/4' }));
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(2.1);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({ timeSignature: '3/4' });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks).toHaveLength(12);
  expect(
    clicks
      .filter(click => click.hz > 660)
      .map(click => Math.round(click.time * 2))
  ).toEqual([0, 4, 8, 11]);
  await page.close();
});

test('keeps the gap on schedule when the next bar gets shorter', async () => {
  const page = await offlinePage(3);
  await page.evaluate(() =>
    window.app.render({
      timeSignature: '2/4',
      practice: { playBars: 1, silentBars: 1 },
    })
  );
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.75);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({
      timeSignature: '1/4',
      practice: { playBars: 1, silentBars: 1 },
    });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks.map(click => Math.round(click.time * 2))).toEqual([0, 1, 3, 5]);
  await page.close();
});

test.each([
  {
    name: 'the fastest swung sixteenths at a bar boundary',
    options: { bpm: 400, timeSignature: '1/4', subdivision: 4, swing: 0.75 },
    seconds: 0.18,
    times: [0, 0.05625, 0.075, 0.13125, 0.15],
  },
  {
    name: 'swing sixteenths',
    options: { subdivision: 4, swing: 0.62 },
    seconds: 1,
    times: [0, 0.155, 0.25, 0.405, 0.5, 0.655, 0.75, 0.905],
  },
  {
    name: 'exact shuffle pairs',
    options: { subdivision: 4, swing: 2 / 3 },
    seconds: 0.5,
    times: [0, 1 / 6, 1 / 4, 5 / 12],
  },
  {
    name: 'a tempo step as the click returns after two silent bars',
    options: {
      timeSignature: '1/4',
      practice: {
        playBars: 4,
        silentBars: 2,
        everyBars: 6,
        stepBpm: 5,
        targetBpm: 140,
      },
    },
    seconds: 3.9,
    times: [0, 0.5, 1, 1.5, 3, 3.48],
  },
  {
    name: 'a tempo step inside a gap',
    options: {
      timeSignature: '1/4',
      practice: {
        playBars: 1,
        silentBars: 2,
        everyBars: 2,
        stepBpm: 30,
        targetBpm: 150,
      },
    },
    seconds: 3,
    times: [0, 1.4, 2.6],
  },
  {
    name: '6/8 in two with the eighth notes audible',
    options: { timeSignature: '6/8', subdivision: 3 },
    seconds: 1.05,
    times: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1],
  },
  {
    name: 'swing eighths',
    options: { subdivision: 2, swing: 0.6 },
    seconds: 1,
    times: [0, 0.3, 0.5, 0.8],
  },
  {
    name: 'triplet shuffle',
    options: { subdivision: 2, swing: 2 / 3 },
    seconds: 1,
    times: [0, 1 / 3, 0.5, 5 / 6],
  },
  {
    name: 'three over two',
    options: { timeSignature: '2/4', polyrhythm: 3 },
    seconds: 1.1,
    times: [0, 1 / 3, 0.5, 2 / 3, 1],
  },
  {
    name: 'four over three',
    options: { timeSignature: '3/4', polyrhythm: 4 },
    seconds: 1.6,
    times: [0, 0.375, 0.5, 0.75, 1, 1.125, 1.5],
  },
  {
    name: 'total omission',
    options: { practice: { omitProbability: 1 } },
    seconds: 2,
    times: [],
  },
] satisfies {
  name: string;
  options: MetronomeOptions;
  seconds: number;
  times: number[];
}[])('renders $name on the beat grid', async ({ options, seconds, times }) => {
  const page = await offlinePage(seconds);
  await page.evaluate(options => window.app.render(options), options);
  const clicks = await listen(page);
  expect(clicks).toHaveLength(times.length);
  clicks.forEach(({ time, peak }, i) => {
    expect(time).toBeCloseTo(times[i]!, 3);
    expect(peak).toBeLessThanOrEqual(1);
  });
  await page.close();
});

test.each([
  { timeSignature: '6/8', beatUnit: 'dotted-quarter', accents: [0, 2, 4, 6] },
  { timeSignature: '6/8', beatUnit: 'eighth', accents: [0, 6] },
  { timeSignature: '2+2+3/8', beatUnit: 'eighth', accents: [0, 2, 4, 7] },
  { timeSignature: '3+2+2/8', beatUnit: 'eighth', accents: [0, 3, 5, 7] },
] as const)(
  'accents $timeSignature with a $beatUnit pulse',
  async ({ timeSignature, beatUnit, accents }) => {
    const page = await offlinePage(3.6);
    await page.evaluate(options => window.app.render(options), {
      timeSignature,
      beatUnit,
    });
    const clicks = await listen(page);
    expect(clicks).toHaveLength(8);
    expect(
      clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 2))
    ).toEqual(accents);
    await page.close();
  }
);

test('repeats 4, 4, 3, 5 without changing the pulse', async () => {
  const page = await offlinePage(3.35);
  await page.evaluate(() =>
    window.app.render({ bpm: 300, timeSignature: ['4/4', '4/4', '3/4', '5/4'] })
  );
  const clicks = await listen(page);
  expect(clicks).toHaveLength(17);
  clicks.forEach(({ time }, i) => expect(time).toBeCloseTo(i / 5, 3));
  expect(
    clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 5))
  ).toEqual([0, 4, 8, 11, 16]);
  await page.close();
});

test('alternates three and four beats while keeping a steady quarter note', async () => {
  const page = await offlinePage(5.25);
  await page.evaluate(() =>
    window.app.render({ timeSignature: ['3/4', '4/4'] })
  );
  const clicks = await listen(page);
  expect(clicks).toHaveLength(11);
  expect(
    clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 2))
  ).toEqual([0, 3, 7, 10]);
  await page.close();
});

test('wood decays faster than the classic click and bell rings longer', async () => {
  const lengths = [];
  for (const sound of ['wood', 'sine', 'bell'] as const) {
    const page = await offlinePage(0.5);
    await page.evaluate(sound => window.app.render({ sound }), sound);
    const clicks = await listen(page);
    expect(clicks).toHaveLength(1);
    lengths.push(clicks[0]!.end);
    await page.close();
  }
  expect(lengths[0]).toBeLessThan(lengths[1]!);
  expect(lengths[1]).toBeLessThan(lengths[2]!);
});

test('changing the target while accelerating keeps the tempo already reached', async () => {
  const page = await offlinePage(1.3);
  await page.evaluate(() =>
    window.app.render({
      timeSignature: '1/4',
      practice: { stepBpm: 60, everyBars: 1, targetBpm: 240 },
    })
  );
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.61);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({
      timeSignature: '1/4',
      practice: { stepBpm: 60, everyBars: 1, targetBpm: 200 },
    });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks).toHaveLength(4);
  expect(clicks[2]!.time).toBeCloseTo(0.5 + 1 / 3, 3);
  expect(clicks[3]!.time).toBeCloseTo(0.5 + 1 / 3 + 0.3, 3);
  await page.close();
});

test('a live timbre change preserves the next cross-rhythm attack', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() =>
    window.app.render({ timeSignature: '2/4', polyrhythm: 3 })
  );
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.2);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({ timeSignature: '2/4', polyrhythm: 3, sound: 'wood' });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks).toHaveLength(4);
  expect(clicks[1]!.time).toBeCloseTo(1 / 3, 3);
  await page.close();
});

test('tempo patches retain the pulse and pattern until explicitly cleared', async () => {
  const { createMetronome } = await import('@francoischalifour/metronome');
  const player = createMetronome({
    timeSignature: '4/4',
    beatUnit: 'half',
    pattern: ['silent', 'accent'],
    practice: { playBars: 1, silentBars: 1 },
  });
  player.configure({ bpm: 92 });
  expect(player.getSnapshot()).toMatchObject({
    bpm: 92,
    timeSignature: '4/4',
    beatUnit: 'half',
    pattern: ['silent', 'accent'],
  });
  expect(() => player.configure({ bpm: 80, timeSignature: '3/4' })).toThrow(
    RangeError
  );
  player.configure({ beatUnit: undefined, pattern: undefined });
  expect(player.getSnapshot()).toMatchObject({
    bpm: 92,
    beatUnit: 'quarter',
    pattern: ['accent', 'regular', 'regular', 'regular'],
  });
});

test('counts eighths across compound and simple bars', async () => {
  const page = await offlinePage(2.6);
  await page.evaluate(() =>
    window.app.render({
      bpm: 300,
      timeSignature: ['6/8', '3/4'],
      beatUnit: 'eighth',
    })
  );
  const clicks = await listen(page);
  expect(clicks.map(c => Math.round(c.time * 5))).toEqual(
    Array.from({ length: 13 }, (_, i) => i)
  );
  expect(
    clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 5))
  ).toEqual([0, 6, 12]);
  await page.close();
});

test('counts in before distinct half-note patterns and ends after the final silent bar', async () => {
  const page = await offlinePage(3);
  await page.evaluate(() =>
    window.app.render({
      bpm: 240,
      timeSignature: ['4/4', '4/4'],
      beatUnit: 'half',
      pattern: [
        ['silent', 'regular'],
        ['accent', 'silent'],
      ],
      countInBars: 1,
      durationBars: 3,
      practice: { playBars: 2, silentBars: 1 },
    })
  );
  const clicks = await listen(page);
  expect(clicks.map(c => Math.round(c.time * 4))).toEqual([0, 1, 3, 4]);
  expect(
    clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 4))
  ).toEqual([0, 4]);
  await page.close();
});

test('completes once, can restart and distinguishes cancellation from completion', async () => {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle, type: 'module' });
  await page.evaluate(() =>
    window.app.render({
      bpm: 300,
      timeSignature: '1/4',
      countInBars: 1,
      durationBars: 1,
    })
  );
  await page.getByText('Start').click();
  await page.waitForFunction(
    () => window.app.events.includes('completed'),
    undefined,
    { timeout: 3000 }
  );
  await page.getByText('Start').click();
  await page.getByText('Stop').click();
  expect(
    await page.evaluate(() =>
      window.app.events
        .filter(s => ['completed', 'stopped'].includes(s))
        .slice(-2)
    )
  ).toEqual(['completed', 'stopped']);
  await page.close();
});

test('stop() returns a completed or failed player to stopped', async () => {
  const completed = await offlinePage(1);
  const failed = await browser.newPage();
  await failed.evaluate(() => {
    window.AudioContext = class extends AudioContext {
      override resume() {
        return Promise.reject(new Error('Denied'));
      }
    };
  });
  await failed.addScriptTag({ content: bundle, type: 'module' });
  for (const [page, status] of [
    [completed, 'completed'],
    [failed, 'error'],
  ] as const) {
    await page.evaluate(() => {
      const statuses: string[] = [];
      const player = window.app.createMetronome(
        { bpm: 300, timeSignature: '1/4', durationBars: 1 },
        snapshot => statuses.push(snapshot.status)
      );
      Object.assign(window, { player, statuses });
      player.start();
      void window.offline?.startRendering();
    });
    await page.waitForFunction(
      status => (window as any).statuses.includes(status),
      status
    );
    const snapshot = await page.evaluate(() => {
      const { player, statuses } = window as any;
      player.stop();
      return { ...player.getSnapshot(), last: statuses.at(-1) };
    });
    expect(snapshot).toMatchObject({
      status: 'stopped',
      error: null,
      last: 'stopped',
    });
    await page.close();
  }
});

test('patching only tempo preserves gap training and the bar limit', async () => {
  const page = await offlinePage(2);
  await page.evaluate(() => {
    const player = window.app.createMetronome({
      timeSignature: '2/4',
      durationBars: 3,
      practice: { playBars: 1, silentBars: 1 },
    });
    player.configure({ bpm: 240 });
    player.start();
    window.app.unmount();
  });
  const clicks = await listen(page);
  expect(clicks.map(c => Math.round(c.time * 4))).toEqual([0, 1, 4, 5]);
  await page.close();
});

test('removing React options resets the pulse, pattern, count-in and training', async () => {
  const page = await offlinePage(1.35);
  await page.evaluate(() => {
    window.app.render({
      timeSignature: '2/4',
      beatUnit: 'half',
      pattern: ['silent'],
      countInBars: 1,
      durationBars: 1,
      practice: { omitProbability: 1 },
    });
    window.app.render({ bpm: 240 });
  });
  const clicks = await listen(page);
  expect(clicks.map(c => Math.round(c.time * 4))).toEqual([0, 1, 2, 3, 4, 5]);
  expect(
    clicks.filter(c => c.hz > 660).map(c => Math.round(c.time * 4))
  ).toEqual([0, 4]);
  await page.close();
});

test('renders a two-bar son clave with rests and accents inside the pulse', async () => {
  const page = await offlinePage(4);
  await page.evaluate(() =>
    window.app.render({
      timeSignature: ['4/4', '4/4'],
      subdivision: 2,
      pattern: [
        [
          { clicks: ['accent', 'silent'] },
          { clicks: ['silent', 'regular'] },
          'silent',
          { clicks: ['regular', 'silent'] },
        ],
        [
          'silent',
          { clicks: ['regular', 'silent'] },
          { clicks: ['accent', 'silent'] },
          'silent',
        ],
      ],
    })
  );
  const clicks = await listen(page);
  expect(clicks.map(click => Math.round(click.time * 4))).toEqual([
    0, 3, 6, 10, 12,
  ]);
  expect(clicks.map(click => Math.round(click.hz / 440))).toEqual([
    2, 1, 1, 1, 2,
  ]);
  await page.close();
});

test.each([44100, 48000])(
  'plays custom samples at their original pitch on a %i Hz device',
  async rate => {
    const page = await offlinePage(1, rate);
    await page.evaluate(() => {
      const sampleRate = 24000;
      function tone(hz: number) {
        return Float32Array.from(
          { length: 1200 },
          (_, i) => 0.8 * Math.sin((2 * Math.PI * hz * i) / sampleRate)
        );
      }
      const sound = { sampleRate, regular: tone(600), accent: tone(1200) };
      window.app.render({
        timeSignature: '2/4',
        subdivision: 2,
        swing: 0.6,
        sound,
        pattern: [{ clicks: ['silent', 'accent'] }, 'regular'],
      });
      sound.regular.fill(0);
    });
    const clicks = await listen(page);
    expect(clicks).toHaveLength(3);
    clicks.forEach(({ time, hz, peak }, i) => {
      expect(time).toBeCloseTo([0.3, 0.5, 0.8][i]!, 3);
      expect(hz).toBeCloseTo(i === 0 ? 1200 : 600, -1);
      expect(peak).toBeCloseTo(i === 2 ? 0.4 : 0.8, 1);
    });
    await page.close();
  }
);

test('a live tempo edit lets the current sample finish without replaying it', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => {
    window.app.render({
      sound: {
        sampleRate: 48000,
        regular: new Float32Array(9600).fill(0.5),
      },
    });
  });
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.1);
    window.rendered = window.offline.startRendering();
    await paused;
    window.app.render({ bpm: 60 });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks[0]!.end).toBeCloseTo(0.2, 3);
  expect(clicks[1]!.time).toBeCloseTo(0.9, 2);
  await page.close();
});

test('an inline sound object with the same samples keeps playing the original sound', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => {
    const regular = new Float32Array(2400).fill(0.5);
    window.app.render({ sound: { sampleRate: 48000, regular } });
    Object.assign(window, { regular });
  });
  await page.getByText('Start').click();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.25);
    window.rendered = window.offline.startRendering();
    await paused;
    const { regular } = window as unknown as { regular: Float32Array };
    // A fresh wrapper around the same array must not copy it again.
    regular.fill(0);
    window.app.render({ sound: { sampleRate: 48000, regular } });
    await OfflineAudioContext.prototype.resume.call(window.offline);
  });
  const clicks = await listen(page);
  expect(clicks.map(({ time }) => Math.round(time * 100) / 100)).toEqual([
    0, 0.5,
  ]);
  await page.close();
});

test('repeating bars keep their distinct accents and pitch across a tempo step', async () => {
  const page = await offlinePage(3.2);
  await page.evaluate(() =>
    window.app.render({
      bpm: 120,
      timeSignature: ['1/4', '1/4'],
      pattern: [['regular'], ['accent']],
      practice: { everyBars: 4, stepBpm: 120, targetBpm: 240 },
      durationBars: 8,
    })
  );
  const clicks = await listen(page);
  expect(clicks.map(click => Math.round(click.time * 4))).toEqual([
    0, 2, 4, 6, 8, 9, 10, 11,
  ]);
  clicks.forEach(({ hz }, i) => expect(hz).toBeCloseTo(i % 2 ? 880 : 440, -1));
  await page.close();
});
