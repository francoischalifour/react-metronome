import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { chromium, type Browser, type Page } from 'playwright';
import { renderToString } from 'react-dom/server';
import Metronome from 'react-metronome';
import { beforeAll, afterAll, expect, test } from 'vitest';

test('renders on the server without audio and validates settings', () => {
  expect(
    renderToString(<Metronome autoplay render={m => <b>{m.tempo}</b>} />)
  ).toBe('<b>120</b>');
  expect(renderToString(<Metronome />)).toBe('');
  for (const options of [
    { tempo: NaN },
    { tempo: 0 },
    { beatsPerMeasure: 2.5 },
    { subdivision: 5 },
    { beatVolume: 1.1 },
  ]) {
    expect(() => renderToString(<Metronome {...options} />)).toThrow(
      RangeError
    );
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

async function offlinePage(seconds: number) {
  const page = await browser.newPage();
  await page.evaluate(duration => {
    const offline = new OfflineAudioContext(1, duration * 48000, 48000);
    Object.assign(offline, { resume: async () => {}, close: async () => {} });
    Object.assign(window, {
      AudioContext: function () {
        return offline;
      },
      offline,
    });
  }, seconds);
  await page.addScriptTag({ content: bundle, type: 'module' });
  return page;
}

test('renders five triplet beats per bar across the loop boundary', async () => {
  const page = await offlinePage(3);
  await page.getByText('Start').click();
  const clicks = await page.evaluate(async () => {
    const { offline } = window;
    const samples = (await offline.startRendering()).getChannelData(0);
    return Array.from({ length: 18 }, (_, i) => {
      const frame = i * 8000;
      const sound = samples.slice(frame, frame + 8000);
      return {
        peak: Math.max(...sound),
        start: sound.findIndex(n => n > 0.01),
        end: sound.findLastIndex(n => n > 0.01),
      };
    });
  });
  expect(clicks.map(c => c.start)).toEqual(Array(18).fill(1));
  clicks.forEach(({ peak, end }, i) => {
    expect(peak).toBeCloseTo(i % 3 === 0 ? 0.95 : 0.465, 1);
    expect(end).toBeLessThan(1440);
  });
  await page.close();
});

test('plays, changes tempo live, stops and restarts on beat one', async () => {
  const page = await browser.newPage();
  await mount(page);
  await page.waitForFunction(() => window.app.events.includes('beat 2'));
  expect(await page.evaluate(() => window.app.events.slice(0, 6))).toEqual([
    'start',
    'beat 1',
    '1.1',
    '1.2',
    '1.3',
    'beat 2',
  ]);
  await page.getByText('120').click();
  await page.getByText('200').waitFor();
  await page.getByText('Stop').click();
  await page.getByText('Start').click();
  await page.waitForFunction(
    () => window.app.events.filter(e => e === '1.1').length === 2
  );
  expect(await page.evaluate(() => window.app.events.slice(-4))).toEqual([
    'stop',
    'start',
    'beat 1',
    '1.1',
  ]);
  await page.evaluate(() => window.app.unmount());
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
  expect(await page.evaluate(() => window.app.events)).toEqual([
    'start',
    'beat 1',
    '1.1',
    '1.2',
  ]);
  await page.close();
});

test('keeps fractional tempo within a millisecond over two minutes', async () => {
  const page = await offlinePage(120);
  await page.evaluate(() =>
    window.app.render({ tempo: 137.5, beatsPerMeasure: 7, subdivision: 4 })
  );
  await page.getByText('137.5').waitFor();
  await page.getByText('Start').click();
  const result = await page.evaluate(async () => {
    const samples = (await window.offline.startRendering()).getChannelData(0);
    const step = (48000 * 60) / 137.5 / 4;
    let count = 0;
    let maxError = 0;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i]! < 0.01) continue;
      maxError = Math.max(maxError, Math.abs(i - count * step));
      count++;
      i += 1440;
    }
    return { count, maxError };
  });
  expect(result.count).toBe(1100);
  expect(result.maxError).toBeLessThan(48);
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
  await page.waitForFunction(() => window.app.controls.beat === 2);
  expect(await page.evaluate(() => window.app.events.slice(0, 4))).toEqual([
    'start',
    'beat 1',
    '1.1',
    '2.2',
  ]);
  await page.evaluate(() =>
    window.app.render({ tempo: 120, beatsPerMeasure: 1, subdivision: 1 })
  );
  await page.waitForFunction(
    () => window.app.controls.beat === 1 && window.app.controls.subBeat === 1
  );
  await page.close();
});

test('keeps the fractional beat when changing tempo during playback', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => window.app.render({ tempo: 120, subdivision: 1 }));
  await page.waitForFunction(() => window.app.controls.subdivision === 1);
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
    const next = samples.findIndex((value, i) => i > 2000 && value > 0.01);
    return Math.abs(next / 48000 - expected);
  });
  expect(error).toBeLessThan(0.001);
  await page.close();
});
