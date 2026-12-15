import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';

let browser: Browser;
let url: string;
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  execFileSync(
    'bun',
    [fileURLToPath(new URL('../demo/build.ts', import.meta.url))],
    { stdio: 'pipe' }
  );
  const types = new Map([
    ['html', 'text/html'],
    ['webmanifest', 'application/manifest+json'],
    ['css', 'text/css'],
    ['js', 'text/javascript'],
    ['png', 'image/png'],
    ['svg', 'image/svg+xml'],
  ]);
  server = createServer(async ({ url }, response) => {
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
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing port');
  url = `http://127.0.0.1:${address.port}/`;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function openApp(page: Page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Play' }).waitFor();
}

test('app shortcuts respect focus, native controls and the shortcut preference', async () => {
  const page = await browser.newPage();
  await openApp(page);
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  await page.keyboard.press('+');
  expect(await tempo.inputValue()).toBe('121');
  await page.keyboard.press('-');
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
  expect(await page.getByRole('button', { name: 'Stop' }).isVisible()).toBe(
    true
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Play' }).waitFor();

  const meter = page.getByRole('combobox', { name: 'Time signature' });
  await meter.press('5');
  expect(await meter.inputValue()).toBe('5/4');
  await meter.press('ArrowDown');
  await page.keyboard.press('Escape');
  expect(await tempo.inputValue()).toBe('129');
  const volume = page.getByRole('slider', { name: 'Volume' });
  await volume.press('ArrowDown');
  expect(await volume.inputValue()).toBe('69');
  expect(await tempo.inputValue()).toBe('129');
  const pad = page.getByRole('button', { name: 'Beat 1, accent' });
  await pad.focus();
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  const stop = page.getByRole('button', { name: 'Stop' });
  await stop.waitFor();
  expect(await pad.isVisible()).toBe(true);
  await volume.press('Space');
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await meter.press('Space');
  await stop.waitFor();
  await page.getByRole('button', { name: 'Tap tempo' }).press('Space');
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await pad.press('Enter');
  expect(
    await page.getByRole('button', { name: 'Beat 1, silent' }).isVisible()
  ).toBe(true);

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
  await page.reload();
  await help.click();
  expect(await page.getByRole('checkbox').isChecked()).toBe(false);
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

test('the phone gives Play the full row and hides desktop links', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
  });
  await openApp(page);
  expect(await page.getByRole('main').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 393,
    height: 852,
  });
  expect(await page.getByRole('contentinfo').isVisible()).toBe(false);
  const play = page.getByRole('button', { name: 'Play' });
  const rect = (await play.boundingBox())!;
  expect(rect.width).toBeGreaterThan(340);
  expect(rect.height).toBeGreaterThanOrEqual(72);
  await play.tap({ position: { x: 12, y: rect.height - 12 } });
  const stop = page.getByRole('button', { name: 'Stop' });
  await stop.waitFor();
  await expect.poll(() => stop.boundingBox()).toEqual(rect);
  await stop.tap();
  await page.keyboard.press('?');
  await page
    .getByRole('dialog', { name: 'Shortcuts' })
    .waitFor({ timeout: 1500 });
  await page.close();
});

test('holding a tempo key repeats until touch release or cancellation', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
  });
  await page.clock.install();
  await openApp(page);
  await page.clock.pauseAt(new Date(Date.now() + 3000));
  const touch = await page.context().newCDPSession(page);
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  const plus = page.getByRole('button', { name: 'Increase tempo' });
  await plus.tap();
  expect(await tempo.inputValue()).toBe('121');
  for (const [name, type] of [
    ['Increase tempo', 'touchEnd'],
    ['Decrease tempo', 'touchCancel'],
  ] as const) {
    const button = page.getByRole('button', { name });
    const rect = (await button.boundingBox())!;
    const before = Number(await tempo.inputValue());
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      ],
    });
    await page.clock.runFor(800);
    const held = Number(await tempo.inputValue());
    expect(
      (held - before) * (name === 'Increase tempo' ? 1 : -1)
    ).toBeGreaterThan(2);
    await touch.send('Input.dispatchTouchEvent', { type, touchPoints: [] });
    await page.clock.runFor(600);
    expect(Number(await tempo.inputValue())).toBe(held);
  }
  await page.close();
});

test('touch playback and settings survive rotation on a small phone', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });
  await openApp(page);
  const subdivision = page.getByRole('combobox', { name: 'Subdivision' });
  const beats = page.getByRole('combobox', { name: 'Time signature' });
  await beats.selectOption('2/4');
  await subdivision.selectOption('3');
  await page.getByRole('button', { name: 'Play' }).tap();
  const stop = page.getByRole('button', { name: 'Stop' });
  await stop.waitFor();
  await page.setViewportSize({ width: 568, height: 320 });
  expect(await beats.inputValue()).toBe('2/4');
  expect(await subdivision.inputValue()).toBe('3');
  await page.getByText('Beat 2 / 2', { exact: true }).waitFor();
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
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  try {
    const client = await page.context().newCDPSession(page);
    await client.send('Page.enable');
    await openApp(page);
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
  }
});
test('practice combines silent bars with a tempo ladder and resets on stop', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });
  await openApp(page);
  const practice = page.getByRole('button', { name: /Practice/ });
  const dialog = page.getByRole('dialog', { name: 'Practice' });
  const done = dialog.getByRole('button', { name: 'Done' });
  const play = page.getByRole('button', { name: 'Play' });
  const stop = page.getByRole('button', { name: 'Stop' });
  await practice.tap();
  expect(await dialog.boundingBox()).toEqual({
    x: 0,
    y: 0,
    ...page.viewportSize(),
  });
  await dialog.getByRole('tab', { name: 'Accents' }).tap();
  await dialog.getByRole('button', { name: /Pattern/ }).tap();
  await dialog.getByRole('button', { name: '6/8 · in two' }).tap();
  await page.setViewportSize({ width: 568, height: 320 });
  expect(await dialog.boundingBox()).toEqual({
    x: 0,
    y: 0,
    ...page.viewportSize(),
  });
  await dialog.getByRole('tab', { name: 'Drills' }).tap();
  await dialog.getByRole('group', { name: 'Modes' }).getByText('Gaps').tap();
  await dialog.getByRole('combobox', { name: 'Play bars' }).selectOption('1');
  await done.tap();
  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page.getByRole('combobox', { name: 'Subdivision' }).inputValue()
  ).toBe('3');
  let flashes = 0;
  await page.exposeFunction('recordFlash', () => flashes++);
  await page.getByRole('region', { name: 'Tempo' }).evaluate(el => {
    el.addEventListener('animationstart', () =>
      Reflect.get(window, 'recordFlash')()
    );
  });
  await play.tap();
  await page.getByText('Silent bar', { exact: true }).waitFor();
  expect(flashes).toBe(1);
  await page.getByText('Beat 1 / 2', { exact: true }).waitFor();
  await expect.poll(() => flashes).toBe(2);
  await stop.tap();
  await practice.tap();
  await dialog.getByRole('group', { name: 'Modes' }).getByText('Tempo').tap();
  await dialog
    .getByRole('combobox', { name: 'Every (bars)' })
    .selectOption('1');
  await done.tap();
  await play.tap();
  const tempo = page.getByRole('slider', { name: /Tempo/ });
  await expect.poll(() => tempo.inputValue(), { timeout: 2500 }).toBe('125');
  await stop.tap();
  expect(await tempo.inputValue()).toBe('120');
  await page.close();
}, 10000);

test('touch playback requests media audio on devices with an audio session', async () => {
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  // Chromium lacks the system audio session exposed by mobile Safari.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'audioSession', {
      value: { type: 'auto' },
    });
  });
  await openApp(page);
  await page.getByRole('button', { name: 'Play' }).tap();
  await page.getByText('Beat 2 / 4', { exact: true }).waitFor();
  expect(
    await page.evaluate(() => Reflect.get(navigator, 'audioSession').type)
  ).toBe('playback');
  await page.close();
});

test('choose a pattern with the keyboard and dismiss the picker without leaving practice', async () => {
  const page = await browser.newPage();
  await openApp(page);
  await page.getByRole('button', { name: /Practice/ }).press('Enter');
  await page.getByRole('tab', { name: 'Accents' }).press('Enter');
  const trigger = page.getByRole('button', { name: /Pattern/ });
  await trigger.press('Enter');
  await page
    .getByRole('button', { name: 'Straight four', exact: true })
    .and(page.locator(':focus'))
    .waitFor();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await trigger.and(page.locator(':focus')).waitFor();
  expect(await trigger.textContent()).toBe('Jazz · 2 and 4');
  // An edited pattern is custom until it matches a built-in one again.
  const pad = page
    .getByRole('dialog')
    .getByRole('button', { name: /^Beat 1,/ });
  await pad.click();
  expect(await trigger.textContent()).toBe('Custom');
  await pad.click();
  await pad.click();
  expect(await trigger.textContent()).toBe('Jazz · 2 and 4');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page
    .getByRole('button', { name: 'Straight four', exact: true })
    .waitFor();
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Straight four', exact: true })
    .waitFor({ state: 'hidden' });
  expect(await page.getByRole('dialog', { name: 'Practice' }).isVisible()).toBe(
    true
  );
  await page.close();
});

test('restores legacy counts and alternating exercises without changing the pulse', async () => {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const settings = {
      bpm: 110,
      beats: ['accent', 'regular', 'regular', 'regular', 'regular', 'regular'],
      subdivision: 1,
      volume: 70,
      sound: 'sine',
      minutes: 0,
    };
    localStorage.setItem(
      'metronome:v1',
      JSON.stringify({
        settings,
        presets: [
          {
            name: 'Old shuffle',
            settings: {
              ...settings,
              beats: ['accent', 'regular'],
              crossBeats: 3,
              subdivision: 'shuffle',
            },
          },
          {
            name: 'Odd bars',
            settings: { ...settings, alternateBeats: [4, 3, 5] },
          },
        ],
      })
    );
  });
  await openApp(page);
  expect(
    await page.getByRole('combobox', { name: 'Time signature' }).inputValue()
  ).toBe('6/4');
  await page.getByRole('button', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByRole('button', { name: /^Old shuffle/ }).click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  expect(
    await page.getByRole('combobox', { name: 'Polyrhythm' }).inputValue()
  ).toBe('3:2');
  expect(await page.getByRole('combobox', { name: 'Feel' }).inputValue()).toBe(
    'shuffle'
  );
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByRole('button', { name: /^Odd bars/ }).click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  expect(
    await page.getByRole('textbox', { name: 'Time signatures' }).inputValue()
  ).toBe('6/4 4/4 3/4 5/4');
  await page.close();
});

test('counts 6/8 in two or six and displays the current pulse', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
  });
  await openApp(page);
  await page
    .getByRole('combobox', { name: 'Time signature' })
    .selectOption('6/8');
  expect(await page.getByText('2 beats').isVisible()).toBe(true);
  expect(
    await page.getByText('dotted quarter', { exact: true }).first().isVisible()
  ).toBe(true);
  await page.getByRole('button', { name: /Practice/ }).tap();
  await page.getByRole('tab', { name: 'Rhythm' }).tap();
  await page
    .getByRole('combobox', { name: 'Beat unit' })
    .selectOption('eighth');
  await page.getByRole('button', { name: 'Done' }).tap();
  expect(await page.getByText('6 beats').isVisible()).toBe(true);
  expect(
    await page
      .getByRole('slider', { name: /Tempo/ })
      .getAttribute('aria-valuetext')
  ).toContain('eighth');
  await page.close();
});

test('recalls a saved exercise independently from the last used settings', async () => {
  const page = await browser.newPage();
  await openApp(page);
  const practice = page.getByRole('button', { name: /Practice/ });
  function menu(name: string) {
    return page.getByRole('combobox', { name });
  }
  await practice.click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  const light = page.getByRole('switch', { name: 'Downbeat light' });
  expect(await light.isChecked()).toBe(true);
  await light.uncheck();
  await menu('Polyrhythm').selectOption('4:3');
  await menu('Sound').selectOption('bell');
  await menu('Feel').selectOption('shuffle');
  await page.getByRole('tab', { name: 'Drills' }).click();
  await page.getByRole('group', { name: 'Modes' }).getByText('Random').click();
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByLabel('Preset name').fill('Warmup');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  const sequence = page.getByRole('textbox', { name: 'Time signatures' });
  await sequence.fill('4/4 4/4 0/4 5/4');
  const apply = page.getByRole('button', { name: 'Apply' });
  expect(await apply.isDisabled()).toBe(true);
  await sequence.fill('4/4 4/4 3/4 5/4');
  await apply.click();
  await menu('Feel').selectOption('swing');
  await page
    .getByRole('slider', { name: 'Swing percentage' })
    .press('ArrowRight');
  await menu('Sound').selectOption('wood');
  await page.reload();
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await practice.click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  expect(await light.isChecked()).toBe(false);
  expect(await menu('Sound').inputValue()).toBe('wood');
  expect(await sequence.inputValue()).toBe('4/4 4/4 3/4 5/4');
  expect(
    await page.getByRole('slider', { name: 'Swing percentage' }).inputValue()
  ).toBe('61');
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByRole('button', { name: /^Warmup/ }).click();
  await page.getByRole('tab', { name: 'Rhythm' }).click();
  expect(await menu('Sound').inputValue()).toBe('bell');
  expect(await menu('Polyrhythm').inputValue()).toBe('4:3');
  expect(await menu('Feel').inputValue()).toBe('shuffle');
  await page.getByRole('tab', { name: 'Drills' }).click();
  expect(await page.getByRole('checkbox', { name: 'Random' }).isChecked()).toBe(
    true
  );
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByRole('button', { name: 'Remove Warmup' }).click();
  expect(await page.getByRole('button', { name: /^Warmup/ }).count()).toBe(0);
  await page.close();
});
test('a timed practice stops at one minute and can be restarted', async () => {
  const page = await browser.newPage();
  await page.clock.install();
  await openApp(page);
  await page.getByRole('button', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Session' }).click();
  await page
    .getByRole('combobox', { name: 'Practice timer' })
    .selectOption('1');
  await page.getByRole('button', { name: 'Done' }).click();
  const play = page.getByRole('button', { name: 'Play' });
  await play.click();
  await page.getByRole('button', { name: 'Stop' }).waitFor();
  await page.getByText('Beat 1 / 4').waitFor();
  await page.getByText('01:00').waitFor();
  await page.clock.fastForward(61000);
  await play.waitFor();
  expect(await page.getByRole('timer').textContent()).toContain('Done');
  await page.getByRole('button', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Session' }).click();
  await page.getByRole('combobox', { name: 'Count-in' }).selectOption('1');
  await page.getByRole('button', { name: 'Done' }).click();
  await play.click();
  await page.getByText('Count in · 1').waitFor({ timeout: 1500 });
  expect(
    await page.getByRole('timer', { name: 'Remaining time' }).textContent()
  ).toBe('01:00');
  await page.close();
});

test('keyboard navigation moves across practice panels without changing tempo', async () => {
  const page = await browser.newPage();
  await openApp(page);
  await page.getByRole('button', { name: /Practice/ }).press('Enter');
  await page.getByRole('tab', { name: 'Accents' }).press('ArrowRight');
  await page.getByRole('tabpanel', { name: 'Rhythm' }).waitFor();
  await page.keyboard.press('End');
  await page.getByRole('tabpanel', { name: 'Session' }).waitFor();
  await page.keyboard.press('Space');
  const name = page.getByLabel('Preset name');
  await name.pressSequentially('Slow blues');
  expect(await name.inputValue()).toBe('Slow blues');
  await page.getByRole('tab', { name: 'Session' }).press('ArrowRight');
  await page.getByRole('tabpanel', { name: 'Drills' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Stop' }).waitFor();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Play' }).waitFor();
  expect(await page.getByRole('slider', { name: /Tempo/ }).inputValue()).toBe(
    '120'
  );
  await page.close();
});

test('WebMCP and the instrument share one exercise and transport', async () => {
  const agent = await chromium.launch({
    args: ['--enable-blink-features=WebMCP,WebMCPTesting'],
  });
  try {
    const page = await agent.newPage();
    await openApp(page);
    function run(name: string, input: Record<string, unknown> = {}) {
      return page.evaluate(
        async ({ name, input }) => {
          type Tool = { name: string; inputSchema: unknown };
          const { modelContext } = document as Document & {
            modelContext: {
              getTools(): Promise<Tool[]>;
              executeTool(tool: Tool, input: string | object): Promise<string>;
            };
          };
          const tool = (await modelContext.getTools()).find(
            t => t.name === name
          );
          if (!tool) throw new Error('Missing tool ' + name);
          const args =
            typeof tool.inputSchema === 'string'
              ? JSON.stringify(input)
              : input;
          return JSON.parse(await modelContext.executeTool(tool, args));
        },
        { name, input }
      );
    }

    const tempo = page.getByRole('slider', { name: /Tempo/ });
    await run('configure_metronome', {
      bpm: 96,
      downbeatLight: false,
      pattern: ['regular', 'accent'],
      polyrhythm: '3:2',
      minutes: 5,
      sound: 'wood',
    });
    expect(await tempo.inputValue()).toBe('96');
    await run('save_preset', { name: 'Three over two' });
    await page.getByRole('button', { name: 'Increase tempo' }).click();
    await expect(
      run('configure_metronome', {
        bpm: 180,
        polyrhythm: '3:2',
        timeSignature: '4/4',
      })
    ).rejects.toThrow();
    expect((await run('get_metronome')).settings).toMatchObject({
      bpm: 97,
      pattern: [['regular', 'accent']],
      polyrhythm: '3:2',
    });
    const exercise = {
      timeSignature: ['4/4', '4/4', '3/4', '5/4'],
      subdivision: 4,
      swing: 0.6,
      practice: {
        playBars: 4,
        silentBars: 2,
        everyBars: 6,
        stepBpm: 5,
        targetBpm: 140,
        omitProbability: 0.1,
      },
    };
    await run('configure_metronome', {
      timeSignature: '6/8',
      beatUnit: 'eighth',
    });
    expect((await run('get_metronome')).settings.pattern[0]).toHaveLength(6);
    const pair = {
      timeSignature: ['4/4', '4/4'],
      beatUnit: 'half',
      pattern: [
        ['silent', 'regular'],
        ['accent', 'silent'],
      ],
      countInBars: 1,
      durationBars: 4,
    };
    await run('configure_metronome', pair);
    await run('configure_metronome', { bpm: 110 });
    expect((await run('get_metronome')).settings).toMatchObject({
      ...pair,
      bpm: 110,
      minutes: 0,
    });
    await expect(
      run('configure_metronome', { pattern: [['accent']] })
    ).rejects.toThrow();
    expect((await run('get_metronome')).settings).toMatchObject(pair);
    await run('configure_metronome', {
      ...exercise,
      countInBars: 0,
      durationBars: null,
    });
    await expect(
      run('configure_metronome', {
        practice: { playBars: 4, silentBars: 2, stepBpm: 5 },
      })
    ).rejects.toThrow();
    for (const practice of [
      {},
      { volume: 1 },
      { omitProbability: 0.07 },
      { omitProbability: 1 },
      { playBars: 5, silentBars: 1 },
      { everyBars: 4, stepBpm: 5, targetBpm: 301 },
      { everyBars: 4, stepBpm: 5, targetBpm: 120.5 },
    ]) {
      await expect(run('configure_metronome', { practice })).rejects.toThrow();
    }
    expect((await run('get_metronome')).settings).toMatchObject(exercise);
    await run('configure_metronome', { practice: { omitProbability: 0.15 } });
    expect((await run('get_metronome')).settings.practice).toEqual({
      omitProbability: 0.15,
    });
    await run('configure_metronome', {
      practice: null,
      timeSignature: ['3/4'],
    });
    expect((await run('get_metronome')).settings.practice).toBeUndefined();
    expect(
      await page.getByRole('button', { name: /Practice/ }).textContent()
    ).toBe('1 bar');
    await run('load_preset', { name: 'Three over two' });
    expect(await tempo.inputValue()).toBe('96');
    await run('control_playback', { action: 'start' });
    await page
      .getByText('Beat 2 / 2', { exact: true })
      .waitFor({ timeout: 4000 });
    expect(
      (await run('control_playback', { action: 'start' })).playback.status
    ).toBe('playing');
    await run('control_playback', { action: 'stop' });
    await run('delete_preset', { name: 'Three over two' });
    expect(await run('get_metronome')).toMatchObject({
      presets: [],
      downbeatLight: false,
      playback: { status: 'stopped' },
    });
  } finally {
    await agent.close();
  }
}, 15000);

test('edits the second of two identical bars and completes the saved exercise after a count-in', async () => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  await openApp(page);
  const practice = page.getByRole('button', { name: /Practice/ });
  function menu(name: string) {
    return page.getByRole('combobox', { name, exact: true });
  }
  await practice.tap();
  await page.getByRole('tab', { name: 'Rhythm' }).tap();
  await page.getByRole('textbox', { name: 'Time signatures' }).fill('4/4 4/4');
  await page.getByRole('button', { name: 'Apply' }).tap();
  await menu('Beat unit').selectOption('half');
  await page.getByRole('tab', { name: 'Accents' }).tap();
  await menu('Edit bar').selectOption('1');
  function first(beat: string) {
    return page
      .getByRole('dialog')
      .getByRole('button', { name: 'Beat 1, ' + beat });
  }
  await first('accent').tap();
  await page.getByRole('tab', { name: 'Session' }).tap();
  await menu('Count-in').selectOption('1');
  await menu('Practice timer').selectOption('bars-2');
  await page.reload();
  await practice.tap();
  await page.getByRole('tab', { name: 'Accents' }).tap();
  expect(await first('accent').isVisible()).toBe(true);
  await menu('Edit bar').selectOption('1');
  expect(await first('silent').isVisible()).toBe(true);
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.getByRole('button', { name: 'Play' }).tap();
  await page.getByText('Count in · 1').waitFor({ timeout: 1500 });
  await page.getByText('completed', { exact: true }).waitFor({ timeout: 4500 });
  expect(await page.getByRole('button', { name: 'Play' }).isVisible()).toBe(
    true
  );
  await page.close();
}, 10000);

test('leaving an idle tab preserves exercises saved in another tab', async () => {
  const context = await browser.newContext();
  try {
    const idle = await context.newPage();
    const editor = await context.newPage();
    await idle.clock.install();
    await openApp(idle);
    await openApp(editor);
    await idle.clock.runFor(250);
    async function openSession(page: Page) {
      await page.getByRole('button', { name: /Practice/ }).click();
      await page.getByRole('tab', { name: 'Session' }).click();
    }
    await openSession(editor);
    await editor.getByLabel('Preset name').fill('Evening practice');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await editor.clock.runFor(250);
    await editor.reload();
    await openSession(editor);
    const saved = editor.getByRole('button', { name: /^Evening practice/ });
    expect(await saved.isVisible()).toBe(true);
    await idle.goto('about:blank');
    await openApp(idle);
    await openSession(idle);
    expect(
      await idle.getByRole('button', { name: /^Evening practice/ }).isVisible()
    ).toBe(true);
  } finally {
    await context.close();
  }
});

test('Play becomes Stop immediately while audio is blocked, without inventing a beat', async () => {
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      override resume() {
        return new Promise<void>(() => {});
      }
    };
  });
  await openApp(page);
  const play = page.getByRole('button', { name: 'Play' });
  await play.tap();
  const stop = page.getByRole('button', { name: 'Stop' });
  expect(await stop.isVisible()).toBe(true);
  expect(await page.getByText('Starting', { exact: true }).isVisible()).toBe(
    false
  );
  await page.getByText('Starting', { exact: true }).waitFor({ timeout: 2000 });
  expect(await page.getByText('4 beats').isVisible()).toBe(true);
  await stop.tap();
  expect(await play.isVisible()).toBe(true);
  await page.close();
});
