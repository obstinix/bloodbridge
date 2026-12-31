import { expect, test, type Page } from '@playwright/test';
import { AREAS, INSIDE, isPhone, outside, view, type Box } from '../src/film/shots';
import { check } from './helpers';

const LENGTHS = [1.3, 1.7, 1.8, 1.5, 1.6, 1.5, 1.5], TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
const SIZES = [[1920, 1080], [1440, 700], [1200, 800], [820, 1180], [390, 844]] as const;
const story = (screens: number) => { let i = 0, left = screens; while (i < 6 && left > LENGTHS[i]) left -= LENGTHS[i++]; return i + Math.min(1, left / LENGTHS[i]); };
const watch = (page: Page) => { const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); return errors; };
const scroll = (page: Page, screens: number) => page.evaluate(async (s) => { const track = document.querySelector('main > div')!, stage = track.firstElementChild as HTMLElement; scrollTo({ top: s * stage.offsetHeight, behavior: 'instant' }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); }, screens);
const toChapter = (page: Page, p: number) => { const i = Math.min(6, Math.floor(p)); return scroll(page, LENGTHS.slice(0, i).reduce((a, b) => a + b, 0) + (p - i) * LENGTHS[i]); };
const moving = async (browser: import('@playwright/test').Browser, size: { width: number; height: number }, scene = 'stage', more = {}) => { const page = await (await browser.newContext({ reducedMotion: 'no-preference', viewport: size, ...more })).newPage(); await page.goto(`./?scene=${scene}`); await expect(page.locator('[data-mode=film]')).toBeAttached(); await page.waitForLoadState('networkidle'); return page; };

test('the word area and the subject area of every chapter never meet', () => {
  for (const [i, a] of AREAS.entries()) for (const kind of ['wide', 'phone'] as const) {
    const [w, s] = [a.words[kind], a.subject[kind]], apart = w[2] <= s[0] || s[2] <= w[0] || w[3] <= s[1] || s[3] <= w[1];
    expect(apart, `chapter ${i + 1}, ${kind}: ${w} and ${s}`).toBe(true);
    expect(w[0]).toBeGreaterThanOrEqual(0.06); expect(w[2]).toBeLessThanOrEqual(0.94);
  }
});

test('the camera moves in every tenth of a screen, and never jumps or tips over', () => {
  const row = outside(-9, 1.5);
  for (const [w, h] of SIZES) {
    // How far a point in the middle of the picture and one beside it travel, in parts of the window
    const at = (p: number) => view(p < 2 ? INSIDE : row, p, w, h);
    let before = at(0);
    for (let s = 0.1; story(s) < 6.05; s += 0.1) {
      const p = story(s), now = at(p), joint = Math.floor(before === now ? p : story(s - 0.1)) < 2 && p >= 2;
      if (!joint) {
        const far = Math.hypot(...now.eye.map((x, i) => x - now.at[i])), wide = 2 * far * now.tan;
        const slide = Math.hypot(...now.at.map((x, i) => x - before.at[i])) / wide, zoom = Math.abs(Math.log((Math.hypot(...before.eye.map((x, i) => x - before.at[i])) * before.tan) / (far * now.tan)));
        const turn = Math.abs(Math.atan2(now.eye[0] - now.at[0], now.eye[2] - now.at[2]) - Math.atan2(before.eye[0] - before.at[0], before.eye[2] - before.at[2])), moved = slide + zoom + turn + Math.hypot(now.shift[0] - before.shift[0], now.shift[1] - before.shift[1]) / 2;
        expect(moved, `still at ${p.toFixed(2)}, ${w} wide`).toBeGreaterThan(0.0025);
        expect(moved, `a jump at ${p.toFixed(2)}, ${w} wide`).toBeLessThan(1.3);
      }
      expect(Math.abs(now.roll) * 57.3).toBeLessThanOrEqual(3);
      before = now;
    }
  }
});

for (const [w, h] of SIZES) test(`at 40 places nothing the film says overlaps, ${w} by ${h}`, async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await moving(browser, { width: w, height: h }), phone = isPhone(w, h), faults: string[] = [];
  for (let k = 0; k < 40; k++) {
    const s = (TOTAL * k) / 39, p = story(s); await scroll(page, s);
    const boxes = await page.evaluate(() => {
      const shown = (e: Element) => { for (let n: Element | null = e; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.05) return false; return true; }, box = (e: Element) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom] as [number, number, number, number]; };
      return { words: [...document.querySelectorAll('[data-words]')].filter(shown).map((e) => ({ n: Number((e as HTMLElement).dataset.words), parts: [...e.querySelectorAll('h1, h2, p, a, button, ul')].filter((x) => !x.closest('[data-donor-card]') && x.getBoundingClientRect().width > 0 && getComputedStyle(x).position !== 'absolute').map((x) => ({ what: `${x.tagName} ${x.textContent!.slice(0, 24)}`, at: box(x) })) })), others: [...document.querySelectorAll('nav[aria-label=Chapters], header [data-bend], button[data-in]')].filter(shown).map((e) => ({ what: e.textContent!.slice(0, 16), at: box(e) })), card: [...document.querySelectorAll('[data-donor-card]')].filter(shown).map(box) };
    });
    if (boxes.words.length > 1) faults.push(`${p.toFixed(2)}: two chapters speak at once`);
    const hits = (a: number[], b: number[]) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
    for (const c of boxes.words) {
      const area: Box = AREAS[c.n - 1].words[phone ? 'phone' : 'wide'], room = [area[0] * w - 2, area[1] * h - 2, area[2] * w + 2, area[3] * h + 2];
      for (const x of c.parts) {
        if (x.at[0] < room[0] || x.at[1] < room[1] || x.at[2] > room[2] || x.at[3] > room[3]) faults.push(`${p.toFixed(2)}: "${x.what}" leaves its area (${x.at.map(Math.round)} in ${room.map(Math.round)})`);
        for (const o of boxes.others) if (hits(x.at, o.at)) faults.push(`${p.toFixed(2)}: "${x.what}" under "${o.what}"`);
        for (const o of boxes.card) if (hits(x.at, o)) faults.push(`${p.toFixed(2)}: "${x.what}" under the card`);
      }
    }
  }
  expect([...new Set(faults)].slice(0, 12)).toEqual([]);
});

test('each chapter has few words, and they are gone before the next one speaks', async ({ browser }) => {
  const page = await moving(browser, { width: 1440, height: 900 });
  const counts = await page.locator('[data-words]').evaluateAll((all) => all.map((e) => [...e.querySelectorAll(':scope > h1, :scope > h2, :scope > p:not([class*=notice]), :scope > [class*=middle] > :is(h2, p), :scope > [aria-live]:not([data-figures]) > :is(h2, p)')].map((x) => (x as HTMLElement).innerText).join(' ').split(/\s+/).filter(Boolean).length));
  expect(counts).toHaveLength(7);
  for (const [i, n] of counts.entries()) expect(n, `chapter ${i + 1}`).toBeLessThanOrEqual(25);
});

test('the chosen group is kept, from the cell to the card and to the next visit', async ({ browser }) => {
  const page = await moving(browser, { width: 1440, height: 900 }), card = page.locator('[data-donor-card]');
  await toChapter(page, 1.5);
  await page.getByRole('group', { name: 'Your blood group' }).getByRole('button', { name: 'AB negative' }).click();
  await expect(page.getByRole('list', { name: 'Markers on AB negative cells' }).locator('[data-on]')).toHaveCount(2);
  await toChapter(page, 7);
  await expect(card).toContainText('Blood group AB negative');
  await expect(card).toContainText('Your name'); await expect(card).toContainText('Example card');
  await card.getByRole('button').press('Enter');
  await expect(card).toHaveAttribute('data-side', 'back');
  await expect(card).toContainText('Your code goes here');
  await page.reload();
  await expect(card).toContainText('Blood group AB negative');
});

test('the marker, the skip and the keyboard all move through the story', async ({ browser }) => {
  const page = await moving(browser, { width: 1440, height: 900 }), p = async () => Number(await page.locator('[data-p]').getAttribute('data-p')), now = page.locator('[data-chapter-now]');
  await page.getByRole('button', { name: 'Skip the story' }).click();
  await expect.poll(p, { timeout: 8000 }).toBeGreaterThan(6.9);
  await expect(now).toHaveAttribute('data-chapter-now', '7');
  await page.getByRole('navigation', { name: 'Chapters' }).getByRole('button', { name: 'The touch' }).click();
  await expect(now).toHaveAttribute('data-chapter-now', '4', { timeout: 8000 });
  // Words that are not in the picture come into it when the keyboard reaches them
  await toChapter(page, 0);
  await page.getByRole('group', { name: 'Your blood group' }).getByRole('button', { name: 'O negative' }).focus();
  await expect(now).toHaveAttribute('data-chapter-now', '2');
  await expect(page.locator('[data-words="2"]')).toHaveCSS('opacity', '1');
  await page.keyboard.press('Home');
  await expect.poll(p).toBeLessThan(0.1);
});

test('the blood is touched with a key, and starts again', async ({ browser }) => {
  const page = await moving(browser, { width: 1440, height: 900 }); await toChapter(page, 3.45);
  await expect(page.getByRole('heading', { name: 'Go on. Touch it.' })).toBeVisible();
  await page.getByRole('button', { name: 'Touch the blood' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'One touch is enough.' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).press('Space');
  await expect(page.getByRole('heading', { name: 'Go on. Touch it.' })).toBeVisible();
});

/** Everything the page says, whether or not anything moves behind it. */
async function whole(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every Second Counts.');
  await expect(page.getByText('This is a demonstration, not a blood bank.')).toBeInViewport();
  await expect(page.getByRole('link', { name: '112' }).first()).toBeInViewport();
  await expect(page.getByRole('group', { name: 'Blood stock' }).getByRole('listitem')).toHaveCount(8);
  await expect(page.getByRole('list', { name: /tested for/ }).getByRole('listitem')).toHaveText(['HIV', 'Hepatitis B', 'Hepatitis C', 'Syphilis', 'Malaria']);
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
  await expect(page.locator('main')).toContainText('a touch does not cause any of the five infections');
  await expect(page.getByRole('contentinfo')).toBeAttached();
}

test('without WebGL the seven pictures tell the whole story', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'no-preference' })).newPage();
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest); } as typeof get; });
  const errors = watch(page);
  await page.goto('./'); await whole(page);
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'still');
  await expect(page.locator('main canvas:visible')).toHaveCount(0);
  for (const picture of await page.locator('[data-still] img').all()) { await picture.scrollIntoViewIfNeeded(); await expect.poll(() => picture.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(600); }
  expect(await page.locator('[data-still] img').count()).toBe(7);
  await check(page);
  expect(errors).toEqual([]);
});

test('with less motion nothing is pinned, hidden or moved, and the touch still answers', async ({ page }) => {
  const errors = watch(page); await page.goto('./'); await whole(page);
  expect(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => getComputedStyle(e).position === 'sticky').length)).toBe(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('main :is(h1, h2, h3, p, li, article)')].filter((e) => { for (let n: Element | null = e; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.3) return !e.closest('[data-donor-card]'); return false; }).map((e) => e.textContent))).toEqual([]);
  await page.getByRole('button', { name: 'Touch the blood' }).click();
  await expect(page.getByRole('heading', { name: 'One touch is enough.' })).toBeVisible();
  await check(page); expect(errors).toEqual([]);
});

test('the film is drawn, moves with its words, answers to a touch, and gives way to its pictures when it breaks', async ({ browser }) => {
  test.setTimeout(240_000);
  // Drawn without a graphics chip here, so this checks that it works, not how fast it is
  const page = await moving(browser, { width: 640, height: 560 }, 'live'), errors = watch(page), hosts = new Set<string>(); page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'live', { timeout: 150_000 });
  // The words and the camera say the same number in the same frame
  const pairs = await page.evaluate(async () => { const c = document.querySelector('canvas')!, w = document.querySelector<HTMLElement>('[data-p]')!, out: [string?, string?][] = []; for (let i = 0; i < 6; i++) { scrollBy({ top: 90, behavior: 'instant' }); await new Promise((r) => { const seen = new MutationObserver(() => { seen.disconnect(); r(0); }); seen.observe(w, { attributeFilter: ['data-p'] }); }); out.push([c.dataset.p, w.dataset.p]); } return out; });
  for (const [camera, words] of pairs) expect(camera).toBe(words);
  await toChapter(page, 3.45);
  await expect(page.getByRole('heading', { name: 'Go on. Touch it.' })).toBeVisible();
  await page.waitForTimeout(1500);
  const blood = { x: 470, y: 260 }; await page.mouse.move(blood.x - 20, blood.y); await page.mouse.move(blood.x, blood.y, { steps: 3 }); await page.mouse.click(blood.x, blood.y);
  await expect(page.getByRole('heading', { name: 'One touch is enough.' })).toBeVisible({ timeout: 20_000 });
  await page.locator('canvas').first().evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'still');
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
  expect([...hosts].filter((h) => !['localhost:4180', 'localhost:5055'].includes(h))).toEqual([]);
  expect(errors).toEqual([]);
});

test('no page asks any other site for anything', async ({ page }) => {
  const hosts = new Set<string>(); page.on('request', (r) => { if (r.url().startsWith('http')) hosts.add(new URL(r.url()).host); });
  for (const path of ['./', 'login/', 'inventory/', 'map/?city=Pune', 'compatibility/', 'emergency/', 'chatbot/', 'widget/']) { await page.goto(path); await page.waitForLoadState('networkidle'); }
  expect([...hosts].sort()).toEqual(['localhost:4180', 'localhost:5055']);
});
