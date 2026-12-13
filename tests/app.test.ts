import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';

let browser: Browser;
let url: string;
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  execFileSync('bun', ['run', 'build:app'], { stdio: 'pipe' });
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
  await page.getByRole('button', { name: 'Beat 1, accent' }).press('Space');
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
  const beats = page.getByRole('combobox', { name: 'Beats per bar' });
  await beats.selectOption('2');
  await subdivision.selectOption('3');
  await page.getByRole('button', { name: 'Play' }).tap();
  const stop = page.getByRole('button', { name: 'Stop' });
  await stop.waitFor();
  await page.setViewportSize({ width: 568, height: 320 });
  expect(await beats.inputValue()).toBe('2');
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
test('practice switches from silent bars to a tempo ladder and resets on stop', async () => {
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
  await dialog.getByRole('button', { name: /Pattern/ }).tap();
  await dialog.getByRole('button', { name: '6/8 · in two' }).tap();
  await dialog.getByText('Gaps', { exact: true }).tap();
  await dialog.getByRole('combobox', { name: 'Play bars' }).selectOption('1');
  await done.tap();
  expect(
    await page.getByRole('combobox', { name: 'Clicks per beat' }).inputValue()
  ).toBe('3');
  await play.tap();
  await page.getByText('Silent bar', { exact: true }).waitFor();
  await page.getByText('Beat 1 / 2', { exact: true }).waitFor();
  await stop.tap();
  await practice.tap();
  await dialog.getByText('Tempo', { exact: true }).tap();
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
