import { expect, test } from '@playwright/test';
import { account, demo } from './helpers';

test('the sidebar stays, and stays the same one, on every page a member opens', async ({ browser }) => {
  test.setTimeout(80_000);
  const page = await demo(browser, 'Donor');
  await page.setViewportSize({ width: 1440, height: 900 });
  const side = page.getByRole('complementary', { name: 'Dashboard' });
  await expect(side).toBeVisible();
  await side.evaluate((e) => { e.dataset.mark = 'first'; });
  for (const name of ['Inventory', 'Requests', 'Map', 'Compatibility', 'Leaderboard', 'Rare blood', 'Guide', 'Donate now', 'Schedule', 'My donor card', 'My history', 'Impact tracker', 'Settings']) {
    await side.getByRole('link', { name, exact: true }).click();
    await expect(side.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(side).toHaveAttribute('data-mark', 'first');
  }
  // One way round only, and nothing sits under it
  await expect(page.getByRole('banner')).toBeHidden();
  const [bar, content] = [(await side.boundingBox())!, (await page.locator('main').boundingBox())!];
  expect(content.x).toBeGreaterThanOrEqual(bar.x + bar.width);
  await page.goto('./');
  await expect(page.getByRole('link', { name: /^Settings for/ })).toBeVisible();
  await expect(side).toHaveCount(0);
});

test('the sidebar finds a page by name', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.setViewportSize({ width: 1440, height: 900 });
  const side = page.getByRole('complementary', { name: 'Dashboard' }), field = side.getByRole('searchbox', { name: 'Find a page' });
  await page.waitForLoadState('networkidle');
  await expect(field).toBeVisible();
  await page.keyboard.press('/');
  await expect(field).toBeFocused();
  await field.fill('compat');
  await expect(side.getByRole('navigation').getByRole('link')).toHaveText(['Compatibility']);
  await field.press('Enter');
  await expect(page).toHaveURL(/compatibility/);
  await expect(field).toHaveValue('');
  await field.fill('nothing like it');
  await expect(side).toContainText('No page has that name.');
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
    await expect(bar.getByRole('link', { name: /^(Sign in|Register)$/ })).toHaveCount(0);
    await page.waitForTimeout(50);
  }
  answer();
  await expect(page.getByRole('complementary', { name: 'Dashboard' })).toBeVisible();
  // The room was already there, so the page does not jump when the name arrives
  expect((await page.locator('main').boundingBox())!.x).toBe(before.x);
});

test('the closed menu casts no shadow and can not be reached, and an open one can be pulled away', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('inventory/');
    await expect(page.locator('#menu')).toHaveCSS('box-shadow', 'none');
    await expect(page.locator('#menu')).toHaveCSS('visibility', 'hidden');
  }
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Home' })).toBeFocused();
  const box = (await menu.boundingBox())!, x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 14); await page.mouse.down(); await page.mouse.move(x, box.y + 60, { steps: 3 }); await page.waitForTimeout(120); await page.mouse.up();
  await expect(menu).toBeVisible(); // too short a pull
  await page.mouse.move(x, box.y + 14); await page.mouse.down(); await page.mouse.move(x, box.y + 240, { steps: 6 }); await page.mouse.up();
  await expect(menu).toBeHidden();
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
  await expect.poll(wide).toBe(240);
  await side.getByRole('link', { name: 'Map', exact: true }).click();
  await expect.poll(wide).toBe(64);
  await side.getByRole('link', { name: 'Inventory', exact: true }).click();
  await expect.poll(wide).toBe(240);
  await side.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect.poll(wide).toBe(64);
  await page.reload();
  await expect.poll(wide).toBe(64);
  await side.getByRole('link', { name: 'Shortage alerts' }).focus();
  await expect(page.locator('[data-side-tip]')).toHaveText('Shortage alerts');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-side-tip]')).toHaveCount(0);
  await side.getByRole('link', { name: 'Settings', exact: true }).hover();
  await expect(page.locator('[data-side-tip]')).toHaveText('Settings');
});

test('the capsule draws itself together while reading on, and opens when someone turns back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto('rare-blood/');
  const capsule = page.getByRole('banner').locator('> div'), height = async () => Math.round((await capsule.boundingBox())!.height);
  await page.waitForLoadState('networkidle');
  await expect.poll(height).toBe(58);
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 500);
  await expect.poll(height).toBe(48);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Inventory' })).toBeInViewport();
  await page.mouse.wheel(0, -160);
  await expect.poll(height).toBe(58);
});
