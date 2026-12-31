import { expect, test } from '@playwright/test';
import { account, demo } from './helpers';

test('the sidebar stays, and stays the same one, on every page a member opens', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.setViewportSize({ width: 1440, height: 900 });
  const side = page.getByRole('complementary', { name: 'Dashboard' });
  await expect(side).toBeVisible();
  await side.evaluate((e) => { e.dataset.mark = 'first'; });
  const main = page.getByRole('navigation', { name: 'Main' });
  for (const name of ['Inventory', 'Requests', 'Map', 'Compatibility']) {
    await main.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(main.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(side).toBeVisible();
    await expect(side).toHaveAttribute('data-mark', 'first');
  }
  for (const name of ['Leaderboard', 'Rare Blood', 'Guide']) {
    await main.getByRole('button', { name: 'More' }).focus();
    await page.keyboard.press('ArrowDown');
    await main.getByRole('link', { name }).click();
    await expect(page).toHaveURL(new RegExp({ Leaderboard: 'leaderboard', 'Rare Blood': 'rare-blood', Guide: 'chatbot' }[name]!));
    await expect(side).toHaveAttribute('data-mark', 'first');
  }
  for (const name of ['Donate Now', 'Schedule', 'My Donor Card', 'My History', 'Impact Tracker', 'Settings']) {
    await side.getByRole('link', { name }).click();
    await expect(side.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    await expect(side).toHaveAttribute('data-mark', 'first');
  }
  // Nothing sits under it
  const [bar, content] = [(await side.boundingBox())!, (await page.locator('main').boundingBox())!];
  expect(content.x).toBeGreaterThanOrEqual(bar.x + bar.width - 1);
  await page.goto('widget/');
  await expect(side).toBeVisible();
  await page.goto('./');
  await expect(page.getByRole('link', { name: /^Settings for/ })).toBeVisible();
  await expect(side).toHaveCount(0);
});

test('a member never sees the links meant for visitors, however slow the server is', async ({ browser, request }) => {
  const { page } = await account(browser, request, 'donor');
  await page.setViewportSize({ width: 1440, height: 900 });
  let answer = () => {};
  const held = new Promise<void>((done) => { answer = done; });
  await page.route('**/api/me', async (r) => { await held; await r.continue(); });
  await page.goto('inventory/');
  const bar = page.getByRole('banner');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const before = (await page.locator('main').boundingBox())!;
  for (let i = 0; i < 10; i++) {
    await expect(bar.getByRole('link', { name: /^(Sign In|Register)$/ })).toHaveCount(0);
    await page.waitForTimeout(50);
  }
  await expect(bar.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  answer();
  await expect(page.getByRole('complementary', { name: 'Dashboard' })).toBeVisible();
  // The room was already there, so the page does not jump when the name arrives
  expect((await page.locator('main').boundingBox())!.x).toBe(before.x);
});

test('the closed menu casts no shadow and can not be reached', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('inventory/');
    const drawer = page.locator('#menu');
    await expect(drawer).toHaveCSS('box-shadow', 'none');
    await expect(drawer).toHaveCSS('visibility', 'hidden');
  }
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.locator('#menu')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('#menu')).not.toHaveCSS('box-shadow', 'none');
});

test('the More menu works from the keyboard and with the mouse', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('inventory/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Register' })).toBeVisible();
  await page.waitForLoadState('networkidle'); // the page is awake
  const button = page.getByRole('button', { name: 'More' }), link = (name: string) => page.locator('#more').getByRole('link', { name });
  await expect(link('Guide')).toBeHidden();
  await button.focus();
  await page.keyboard.press('ArrowDown');
  await expect(link('Leaderboard')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(link('Guide')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(link('Leaderboard')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(link('Guide')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.mouse.click(700, 700);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.hover();
  await expect(link('Guide')).toBeVisible();
  await button.click(); // the first press keeps open what pointing opened
  await expect(link('Guide')).toBeVisible();
  await page.mouse.move(300, 600);
  await expect(link('Guide')).toBeVisible();
  await button.click();
  await expect(link('Guide')).toBeHidden();
  await button.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/rare-blood/);
  await expect(link('Guide')).toBeHidden();
});

test('the sidebar folds, remembers it, names its icons, and steps back beside the map', async ({ browser }) => {
  const page = await demo(browser, 'Admin');
  await page.setViewportSize({ width: 1440, height: 900 });
  const side = page.getByRole('complementary', { name: 'Dashboard' });
  const wide = () => side.evaluate((e) => (e as HTMLElement).offsetWidth);
  expect(await wide()).toBe(240);
  // One inset for the avatar, the links, the activity and the way out
  const lefts = await side.evaluate((e) => ['[class*=avatar]', 'nav svg', '[class*=event]', '[class*=leave] svg'].map((s) => { const el = e.querySelector(s)!; return Math.round(el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft)); }));
  expect(new Set(lefts).size, `left edges ${lefts}`).toBe(1);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' }).click();
  await expect.poll(wide).toBe(64);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Inventory' }).click();
  await expect.poll(wide).toBe(240);
  await side.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect.poll(wide).toBe(64);
  await page.reload();
  await expect.poll(wide).toBe(64);
  await side.getByRole('link', { name: 'Shortage Alerts' }).focus();
  await expect(page.locator('[data-side-tip]')).toHaveText('Shortage Alerts');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-side-tip]')).toHaveCount(0);
  await side.getByRole('link', { name: 'Settings' }).hover();
  await expect(page.locator('[data-side-tip]')).toHaveText('Settings');
});

test('the top bar leaves while reading on, and not while the keyboard is in it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto('rare-blood/');
  const bar = page.getByRole('banner'), top = async () => Math.round((await bar.boundingBox())!.y);
  const banner = page.getByRole('button', { name: 'Dismiss alert' });
  await page.waitForLoadState('networkidle');
  if (await banner.count()) await banner.click();
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 500);
  await expect.poll(top).toBe(-60);
  await page.mouse.wheel(0, -120);
  await expect.poll(top).toBe(0);
  await bar.getByRole('link', { name: 'Inventory' }).focus();
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(400);
  expect(await top()).toBe(0);
});
