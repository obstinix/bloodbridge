import { expect, test, type Page } from '@playwright/test';
import { check } from './helpers';

const landing = (page: Page) => page.locator('[data-scene]');
const watch = (page: Page) => { const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); return errors; };

/** Everything the landing page says, whether or not anything moves behind it. */
async function complete(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every Second Counts.');
  await expect(page.getByText('This is a demonstration, not a blood bank.')).toBeInViewport();
  await expect(page.getByRole('group', { name: 'Blood stock' }).getByRole('listitem')).toHaveCount(8);
  await expect(page.locator('[data-step]')).toContainText('suitable');
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
  await expect(page.getByText('Example card')).toBeAttached();
  await expect(page.getByRole('contentinfo')).toBeAttached();
}

test('the landing page is whole without WebGL', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'no-preference' })).newPage();
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as typeof get; });
  const errors = watch(page), files: string[] = [];
  page.on('request', (r) => files.push(r.url()));
  await page.goto('./');
  await complete(page);
  await page.mouse.move(400, 400); // moving is what asks for the scene
  await page.waitForTimeout(1500);
  await expect(landing(page)).toHaveAttribute('data-scene', 'still');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(files.filter((f) => f.endsWith('.glb'))).toEqual([]);
  expect(await page.locator('picture img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300);
  // The streams are still there, drawn with lines
  await expect(page.locator('#stock svg path')).not.toHaveCount(0);
  await check(page);
  expect(errors).toEqual([]);
});

test('with reduced motion nothing is drawn, held still or hidden', async ({ page }) => {
  const errors = watch(page);
  await page.goto('./?scene=live');
  await complete(page);
  await page.mouse.move(400, 400);
  await page.waitForTimeout(1200);
  await expect(landing(page)).toHaveAttribute('data-scene', 'still');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => getComputedStyle(e).position === 'sticky').length)).toBe(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('main :is(h1, h2, h3, p, li, article)')].filter((e) => { for (let n: Element | null = e; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.3) return !e.closest('[data-donor-card]'); return false; }).map((e) => e.textContent))).toEqual([]);
  expect(errors).toEqual([]);
});

test('the scene follows the story, rests at the end, and gives way to its picture when it breaks', async ({ browser }) => {
  test.setTimeout(180_000);
  // Drawn without a graphics chip here, so this checks that it works, not how fast it is
  const page = await (await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 700, height: 760 } })).newPage();
  const errors = watch(page), hosts = new Set<string>();
  page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
  await page.goto('./?scene=live');
  await expect(landing(page)).toHaveAttribute('data-scene', 'live', { timeout: 100_000 });
  await complete(page);
  for (const part of ['#stock', '[data-act=bridge]', '#requests']) {
    await page.locator(part).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY + 40, behavior: 'instant' }));
    await expect(page.locator(part).getByRole('heading', { level: 2 })).toBeInViewport();
    await page.waitForTimeout(400);
  }
  expect([...hosts].sort()).toEqual(['localhost:4180', 'localhost:5055']);
  await page.locator('canvas').evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  await expect(landing(page)).toHaveAttribute('data-scene', 'still');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('a visitor can hold an example card, and it names nobody', async ({ page }) => {
  await page.goto('./');
  const card = page.locator('[data-donor-card]');
  await card.scrollIntoViewIfNeeded();
  await expect(card).toContainText('Your name');
  await expect(card).toContainText('Example card');
  await page.getByRole('group', { name: 'Blood group on the card' }).getByRole('button', { name: 'AB negative' }).click();
  await expect(card).toContainText('Blood group AB negative');
  await card.getByRole('button').press('Enter');
  await expect(card).toHaveAttribute('data-side', 'back');
  await expect(card).toContainText('Your code goes here');
});

test('no page asks any other site for anything', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
  for (const path of ['./', 'login/', 'inventory/', 'map/?city=Pune', 'compatibility/', 'emergency/', 'chatbot/', 'widget/']) { await page.goto(path); await page.waitForLoadState('networkidle'); }
  expect([...hosts].sort()).toEqual(['localhost:4180', 'localhost:5055']);
});
