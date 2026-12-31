import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { check, demo } from './helpers';

const PLACES = ['dashboard/donor/', 'donor-card/'];

async function moving(browser: Browser, path: string) {
  const first = await demo(browser, 'Donor');
  const page = await (await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 1000 }, storageState: await first.context().storageState() })).newPage();
  await page.goto(path);
  await expect(page.locator('[data-donor-card]')).toBeVisible();
  return page;
}
const card = (page: Page) => page.locator('[data-donor-card]');
const side = (page: Page, name: 'front' | 'back') => expect(card(page)).toHaveAttribute('data-side', name);
const button = (page: Page) => card(page).getByRole('button');

/** What a phone's camera would read from the picture on screen. */
async function scan(page: Page, area: Locator) {
  const picture = (await area.screenshot()).toString('base64');
  const { data, width, height } = await page.evaluate(async (b64) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
    const ctx = c.getContext('2d')!; ctx.drawImage(image, 0, 0);
    return { data: [...ctx.getImageData(0, 0, c.width, c.height).data], width: c.width, height: c.height };
  }, picture);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

for (const path of PLACES) {
  test(`the card turns by press, by key and by drag: ${path}`, async ({ browser }) => {
    const page = await moving(browser, path);
    await side(page, 'front');
    await button(page).click();
    await side(page, 'back');
    await expect(button(page)).toHaveAccessibleName(/code side/);
    await button(page).press('Enter');
    await side(page, 'front');
    await expect(button(page)).toHaveAccessibleName(/Turn it over to see the code/);
    await button(page).press('Space');
    await side(page, 'back');
    await button(page).press('Space');
    await side(page, 'front');
    await page.waitForTimeout(900);

    await card(page).scrollIntoViewIfNeeded();
    const box = (await card(page).boundingBox())!, y = box.y + box.height / 2, drag = async (from: number, to: number) => {
      await page.mouse.move(box.x + box.width * from, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * to, y, { steps: 12 });
      await page.waitForTimeout(80); // held still, so only the distance counts
      await page.mouse.up();
    };
    await drag(0.1, 0.95);
    await side(page, 'back');
    await page.waitForTimeout(900);
    await side(page, 'back'); // the drag did not also count as a press
    await drag(0.5, 0.62); // too short: it springs back
    await page.waitForTimeout(900);
    await side(page, 'back');
    await drag(0.95, 0.1);
    await side(page, 'front');
  });
}

test('only the side that is up can be read or reached, and the code scans at the smallest size', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('donor-card/');
  await expect(card(page).getByText('Donor since')).toBeVisible();
  const [front, back] = [card(page).locator('[class*=front]'), card(page).locator('[class*=back]')];
  await expect(back).toHaveAttribute('aria-hidden', 'true');
  await button(page).click();
  await expect(front).toHaveAttribute('aria-hidden', 'true');
  await expect(back).toHaveAttribute('aria-hidden', 'false');
  await expect(back).toHaveCSS('opacity', '1');
  await expect(front).toHaveCSS('opacity', '0');
  const box = (await card(page).boundingBox())!;
  expect(box.width).toBeLessThan(300);
  expect(box.width / box.height).toBeCloseTo(1.586, 1);
  expect(await scan(page, card(page))).toMatch(/\/verify\/\?card=/);
  await check(page);
});
