import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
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
  for (const options of [
    { bpm: NaN },
    { bpm: 0 },
    { beatsPerBar: 2.5 },
    { subdivision: 5 },
    { volume: 1.1 },
  ]) {
    expect(() => renderToString(<Server {...options} />)).toThrow(RangeError);
  }
});

let browser: Browser;
let bundle: string;
function buildBrowserScript(entry: string) {
  return execFileSync(
    'bun',
    [
      'build',
      fileURLToPath(new URL(entry, import.meta.url)),
      '--minify',
      '--define',
      'process.env.NODE_ENV="production"',
    ],
    { encoding: 'utf8' }
  );
}

beforeAll(async () => {
  bundle = buildBrowserScript('./browser.tsx');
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

test.each([
  { beatsPerBar: 5, subdivision: 3 },
  { beatsPerBar: 2, subdivision: 3 },
  { beatsPerBar: 3, subdivision: 2 },
])(
  'keeps a 120 BPM pulse with $beatsPerBar beats per bar and $subdivision clicks per beat',
  async ({ beatsPerBar, subdivision }) => {
    const page = await offlinePage(3);
    await page.evaluate(options => window.app.render(options), {
      bpm: 120,
      beatsPerBar,
      subdivision,
    });
    await page
      .locator(
        `output[data-division="${subdivision}"][data-beats="${beatsPerBar}"]`
      )
      .waitFor();
    await page.getByText('Start').click();
    const clicks = await page.evaluate(async clicksPerBeat => {
      const { offline } = window;
      const samples = (await offline.startRendering()).getChannelData(0);
      const framesPerClick = 24000 / clicksPerBeat;
      return Array.from({ length: 6 * clicksPerBeat }, (_, i) => {
        const frame = i * framesPerClick;
        const sound = samples.slice(frame, frame + framesPerClick);
        return {
          peak: Math.max(...sound),
          firstZero: sound.findIndex((v, i) => i > 0 && v <= 0),
          start: sound.findIndex(n => n > 0.01),
          end: sound.findLastIndex(n => n > 0.01),
        };
      });
    }, subdivision);
    const clicksPerBar = beatsPerBar * subdivision;
    expect(clicks.map(c => c.start)).toEqual(Array(6 * subdivision).fill(1));
    clicks.forEach(({ peak, end, firstZero }, i) => {
      expect(firstZero).toBe(
        Math.ceil(48000 / (2 * (i % clicksPerBar === 0 ? 880 : 440)))
      );
      expect(peak).toBeCloseTo(i % subdivision === 0 ? 0.95 : 0.465, 1);
      expect(end).toBeLessThan(1440);
    });
    await page.close();
  }
);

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
  expect(await page.locator('output').textContent()).toBe('0.0');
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
  expect(await page.evaluate(() => window.app.events)).toEqual([
    'stopped',
    'starting',
    'stopped',
    'starting',
    '1.1',
    '1.2',
  ]);
  await page.close();
});

test('keeps fractional tempo within a millisecond over two minutes', async () => {
  const page = await offlinePage(120);
  await page.evaluate(() =>
    window.app.render({ bpm: 137.5, beatsPerBar: 7, subdivision: 4 })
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
  await page.waitForFunction(() => window.app.events.includes('2.2'));
  expect(await page.evaluate(() => window.app.events.slice(0, 4))).toEqual([
    'stopped',
    'starting',
    '1.1',
    '2.2',
  ]);
  await page.evaluate(() =>
    window.app.render({ bpm: 120, beatsPerBar: 1, subdivision: 1 })
  );
  await page.waitForFunction(() => window.app.events.at(-1) === '1.1');
  await page.close();
});

test('keeps the fractional beat when changing tempo during playback', async () => {
  const page = await offlinePage(1);
  await page.evaluate(() => window.app.render({ bpm: 120, subdivision: 1 }));
  await page.waitForFunction(
    () => document.querySelector('output')?.dataset.division === '1'
  );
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
      samples.findIndex((v, i) => i > 1440 && Math.abs(v) > 0.01) / 48000;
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
        beatsPerBar: 1,
        subdivision: 4,
        accent: false,
        volume: 0.5,
      })
    );
    await page.getByText('400').waitFor();
    await page.getByText('Start').click();
    const result = await page.evaluate(async () => {
      const audio = await window.offline.startRendering();
      const samples = audio.getChannelData(0);
      const period = (audio.sampleRate * 60) / 400 / 4;
      return Array.from({ length: 80 }, (_, i) => {
        const sound = samples.slice(
          Math.round(i * period),
          Math.round((i + 1) * period)
        );
        return {
          peak: Math.max(...sound),
          zero: sound.findIndex((v, i) => i > 0 && v <= 0),
          last: sound.findLastIndex(v => Math.abs(v) > 0.001),
        };
      });
    });
    result.forEach(({ peak, zero, last }, i) => {
      expect(peak).toBeCloseTo(i % 4 === 0 ? 0.465 : 0.232, 1);
      expect(Math.abs(zero - rate / 880)).toBeLessThan(2);
      expect(last).toBeLessThan(0.03 * rate);
    });
    await page.close();
  }
);

test('volume zero silences all pulses without stopping the clock', async () => {
  const page = await offlinePage(4);
  await page.evaluate(() =>
    window.app.render({ bpm: 20, beatsPerBar: 16, volume: 0 })
  );
  await page.getByText('20', { exact: true }).waitFor();
  await page.getByText('Start').click();
  await page.getByText('Stop').waitFor();
  expect(
    await page.evaluate(async () => {
      const samples = (await window.offline.startRendering()).getChannelData(0);
      return samples.every(s => s === 0);
    })
  ).toBe(true);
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
  await page.waitForFunction(
    () => document.querySelector('output')?.dataset.division === '1'
  );
  await page.getByText('Start').click();
  await page.getByText('Stop').waitFor();
  await page.evaluate(async () => {
    const paused = window.offline.suspend(0.75);
    void window.offline.startRendering();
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

async function openApp(page: Page) {
  await page.setContent(
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>'
  );
  await page.addStyleTag({
    path: fileURLToPath(new URL('../demo/style.css', import.meta.url)),
  });
  await page.addScriptTag({
    content: buildBrowserScript('../demo/main.tsx'),
    type: 'module',
  });
  await page.getByRole('button', { name: 'Play' }).waitFor();
}

test('app shortcuts respect focus, native controls and the shortcut preference', async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(1500);
  await openApp(page);
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('ArrowDown');
  expect(await tempo.inputValue()).toBe('129');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Stop' }).waitFor();
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement === document.body);
  expect(await page.getByRole('button', { name: 'Stop' }).isVisible()).toBe(
    true
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Play' }).waitFor();

  const meter = page.getByRole('combobox', { name: 'Beats per bar' });
  await meter.press('5');
  expect(await meter.inputValue()).toBe('5');
  await meter.press('ArrowDown');
  await page.keyboard.press('Escape');
  expect(await tempo.inputValue()).toBe('129');
  const volume = page.getByRole('slider', { name: 'Volume' });
  await volume.press('ArrowDown');
  expect(await volume.inputValue()).toBe('69');
  expect(await tempo.inputValue()).toBe('129');
  await page.getByRole('switch').press('Space');
  expect(await page.getByRole('switch').isChecked()).toBe(false);

  await page.keyboard.press('t');
  await page.getByRole('status').filter({ hasText: 'Tap again' }).waitFor();
  await tempo.press('End');
  const increase = page.getByRole('button', { name: 'Increase tempo' });
  await increase.press('Enter');
  expect(await increase.evaluate(node => node === document.activeElement)).toBe(
    true
  );
  expect(await tempo.inputValue()).toBe('300');
  const help = page.getByRole('button', { name: 'Keyboard shortcuts' });
  await help.press('Enter');
  await page.getByRole('checkbox').press('Space');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  expect(await help.evaluate(node => node === document.activeElement)).toBe(
    true
  );
  await page.keyboard.press('ArrowDown');
  expect(await tempo.inputValue()).toBe('300');
  await page.close();
});

test('tap tempo follows the press, independent of how long each tap lasts', async () => {
  const page = await browser.newPage();
  await page.clock.install();
  await openApp(page);
  await page.clock.pauseAt(new Date(Date.now() + 3000));
  const bpm = page.getByRole('slider', { name: /Tempo/ });
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Tap tempo' }).hover();
  await page.mouse.down();
  await page.clock.runFor(50);
  await page.mouse.up();
  await page.clock.runFor(450);
  await page.mouse.down();
  await page.clock.runFor(150);
  await page.mouse.up();
  expect(await bpm.inputValue()).toBe('120');
  await page.clock.runFor(350);
  await page.keyboard.press('t');
  expect(await bpm.inputValue()).toBe('120');
  await page.clock.runFor(3000);
  await page.keyboard.press('t');
  await page.clock.runFor(2010);
  await page.keyboard.press('t');
  expect(await bpm.inputValue()).toBe('30');
  await page.close();
});

test('tempo buttons step by ten with Shift or Command and stop at the limits', async () => {
  const page = await browser.newPage();
  await openApp(page);
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  const plus = page.getByRole('button', { name: 'Increase tempo' });
  const minus = page.getByRole('button', { name: 'Decrease tempo' });
  await plus.click();
  await plus.click({ modifiers: ['Shift'] });
  expect(await tempo.inputValue()).toBe('131');
  await minus.click({ modifiers: ['Meta'] });
  expect(await tempo.inputValue()).toBe('121');
  await tempo.press('Home');
  await plus.click();
  await minus.click({ modifiers: ['Shift'] });
  expect(await tempo.inputValue()).toBe('30');
  await tempo.press('End');
  await minus.click();
  await plus.click({ modifiers: ['Meta'] });
  expect(await tempo.inputValue()).toBe('300');
  await page.close();
});

test('turning the rim and dragging the readout adjust tempo without jumping', async () => {
  const page = await browser.newPage();
  await openApp(page);
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  const box = await tempo.boundingBox();
  if (!box) throw new Error('Missing tempo dial');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const radius = box.width * 0.32;
  await page.mouse.click(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 10);
  await page.mouse.up();
  expect(await tempo.inputValue()).toBe('130');

  // Turn clockwise across the angle discontinuity at nine o'clock.
  await page.mouse.move(x - radius, y + radius);
  await page.mouse.down();
  await page.mouse.move(x - radius, y - radius, { steps: 8 });
  await page.mouse.up();
  expect(await tempo.inputValue()).toBe('220');
  await page.keyboard.press('ArrowDown');
  expect(await tempo.inputValue()).toBe('219');
  await page.close();
});

test('the instrument fills the phone above the shortcuts and GitHub footer', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
  });
  await openApp(page);
  const footer = page.getByRole('contentinfo');
  const frame = await page.getByRole('main').boundingBox();
  const bar = await footer.boundingBox();
  expect(frame).toMatchObject({ x: 0, y: 0, width: 393, height: bar?.y });
  expect(await footer.evaluate(el => el.getBoundingClientRect().bottom)).toBe(
    852
  );
  expect(await footer.getByRole('link', { name: 'GitHub' }).isVisible()).toBe(
    true
  );
  await footer.getByRole('button', { name: 'Keyboard shortcuts' }).tap();
  await page.getByRole('dialog').waitFor();
  await page.close();
});

test('touch playback and settings survive rotation on a small phone', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });
  await openApp(page);
  const subdivision = page.getByRole('combobox', { name: 'Clicks per beat' });
  expect(
    await subdivision.evaluate(el => getComputedStyle(el).appearance)
  ).not.toBe('base-select');
  await subdivision.selectOption('4');
  await page.getByRole('button', { name: 'Play' }).tap();
  const stop = page.getByRole('button', { name: 'Stop' });
  await stop.waitFor();
  await page.setViewportSize({ width: 568, height: 320 });
  expect(await subdivision.inputValue()).toBe('4');
  expect(
    await stop.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return (
        rect.bottom <= innerHeight &&
        rect.right <= innerWidth &&
        rect.height >= 44
      );
    })
  ).toBe(true);
  await stop.tap();
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await page.close();
});

test('the production app is installable and plays offline', async () => {
  execFileSync('bun', ['run', 'build:app'], { stdio: 'pipe' });
  const types = new Map([
    ['html', 'text/html'],
    ['webmanifest', 'application/manifest+json'],
    ['css', 'text/css'],
    ['js', 'text/javascript'],
    ['png', 'image/png'],
    ['svg', 'image/svg+xml'],
  ]);
  const server = createServer(async ({ url }, response) => {
    const path = url === '/' ? '/index.html' : url;
    if (!path || !/^\/(?:icons\/)?[\w-]+\.\w+$/.test(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const file = await readFile('app-dist' + path);
      const extension = path.slice(path.lastIndexOf('.') + 1);
      response.setHeader(
        'content-type',
        types.get(extension) ?? 'application/octet-stream'
      );
      response.end(file);
    } catch {
      response.writeHead(404).end();
    }
  });
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing port');
    const client = await page.context().newCDPSession(page);
    await client.send('Page.enable');
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const { installabilityErrors } = await client.send(
      'Page.getInstallabilityErrors'
    );
    expect(installabilityErrors).toEqual([]);
    await page.context().setOffline(true);
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await page.getByRole('button', { name: 'Play' }).tap();
    await page.getByText('Beat 2 / 4', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Stop' }).tap();
  } finally {
    await page.close();
    server.close();
  }
});
