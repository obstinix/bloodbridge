import { expect, test, type Page } from '@playwright/test';
import { API, check, demo } from './helpers';

const map = (page: Page) => page.getByRole('group', { name: /^Map of India/ });
const zoom = async (page: Page) => Number(await map(page).getAttribute('data-zoom'));
const at = async (page: Page, city: string) => { const b = (await page.locator(`[data-spot="${city}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** Every marker and every name on the map, as boxes. */
const boxes = (page: Page) => map(page).evaluate((m) => [...m.querySelectorAll('[data-spot]')].flatMap((s) => {
  const label = s.querySelector('[data-label]')!, r = (e: Element, what: string) => { const b = e.getBoundingClientRect(); return { what: `${(s as HTMLElement).dataset.spot} ${what}`, l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  // The target is round, so its box is taken a little inside
  const mark = r(s, 'marker'); const round = { ...mark, l: mark.l + 6, r: mark.r - 6, t: mark.t + 6, b: mark.b - 6 };
  return label.getAttribute('data-label') === 'none' ? [round] : [round, r(label, 'name')];
}));

test('the map zooms, moves, and can not be lost', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('map/');
  await expect(page.locator('[data-spot="Delhi"]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  const box = (await map(page).boundingBox())!, [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  // The point under the wheel stays under the wheel
  const before = await at(page, 'Delhi');
  await page.mouse.move(before.x, before.y);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => zoom(page)).toBeGreaterThan(1.2);
  const after = await at(page, 'Delhi');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(6);
  // Dragging moves it with the pointer
  await page.mouse.move(cx, cy + 60);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy + 100, { steps: 6 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  const dragged = await at(page, 'Delhi');
  expect(dragged.x - after.x).toBeGreaterThan(60);
  // Far too far: some of the country is still there
  for (let i = 0; i < 6; i++) { await page.mouse.move(cx, cy + 40); await page.mouse.down(); await page.mouse.move(box.x + box.width - 5, cy + 40, { steps: 3 }); await page.mouse.up(); }
  const land = await map(page).locator('g').first().evaluate((g) => { const b = g.getBoundingClientRect(); return { l: b.left, r: b.right }; });
  expect(land.l).toBeLessThan(box.x + box.width - 60);
  // Buttons and limits
  for (let i = 0; i < 8 && (await page.getByRole('button', { name: 'Zoom in' }).isEnabled()); i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => zoom(page)).toBe(8);
  await page.getByRole('button', { name: 'Whole country' }).click();
  await expect.poll(() => zoom(page)).toBe(1);
  await page.mouse.dblclick(cx, cy);
  await expect.poll(() => zoom(page)).toBe(2);
});

test('the map answers to the keyboard, and says which state is in the middle', async ({ page }) => {
  await page.goto('map/');
  await expect(page.locator('[data-spot="Delhi"]')).toBeVisible();
  await page.waitForLoadState('networkidle'); // the page takes a moment to wake up
  await map(page).focus();
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await expect.poll(() => zoom(page)).toBeCloseTo(2.25, 1);
  await expect(map(page).getByRole('status')).toHaveText('Chhattisgarh');
  const before = await at(page, 'Delhi');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await at(page, 'Delhi')).x - before.x).toBeLessThan(-40);
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect.poll(() => zoom(page)).toBe(1);
});

test('no name or marker covers another, at any zoom', async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('map/');
    await expect(page.locator('[data-spot="Pune"]')).toBeVisible();
    for (let step = 0; step < 6; step++) {
      const all = await boxes(page);
      expect(all.map((b) => b.what)).toEqual(expect.arrayContaining(['Mumbai marker', 'Pune marker', ...(step === 0 ? ['Mumbai name', 'Pune name'] : [])]));
      for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(a.r <= b.l + 0.5 || a.l >= b.r - 0.5 || a.b <= b.t + 0.5 || a.t >= b.b - 0.5, `${a.what} and ${b.what} at ${width}, step ${step}`).toBe(true);
      const more = page.getByRole('button', { name: 'Zoom in' });
      if (await more.isDisabled()) break;
      await more.click();
    }
  }
});

test('a city opens its details, and the address keeps the view', async ({ page, browser, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const cities = await (await request.get(`${API}/public/map`)).json();
  const pune = cities.find((c: { city: string }) => c.city === 'Pune');
  await page.goto('map/');
  await page.getByRole('button', { name: /^Pune:/ }).click();
  const detail = page.getByRole('region', { name: 'Pune' });
  for (const h of pune.hospitals) {
    await expect(detail).toContainText(h.name.replace(' (demo)', ''));
    for (const r of h.requests) await expect(detail).toContainText(`${r.units} unit`);
  }
  await expect(detail.getByRole('link', { name: 'Become a donor' })).toBeVisible();
  await expect(page).toHaveURL(/\?city=Pune$/);
  await expect.poll(() => zoom(page)).toBeGreaterThan(2);

  await detail.getByRole('switch', { name: /Distance/ }).check();
  await expect(map(page)).toContainText('Mumbai, 120 km');
  await expect(map(page)).toContainText('Delhi, 1,173 km');
  await check(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'O negative', exact: true }).click();
  await page.getByRole('button', { name: 'A positive', exact: true }).click();
  await expect(page).toHaveURL(/\?city=Pune&group=O-,A%2B$/);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Pune' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'O negative', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'A positive', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Close details' }).click();
  await expect(page).toHaveURL(/\?group=O-,A%2B$/);

  const hospital = await demo(browser, 'Hospital');
  await hospital.goto('map/?city=Pune&group=O-');
  await expect(hospital.getByRole('region', { name: 'Pune' }).getByRole('link', { name: 'Ask for blood' })).toBeVisible();
});

test('the list and the map point at each other, and the switches work', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('map/');
  const row = page.getByRole('button', { name: /Northgate Hospital/ }), spot = page.locator('[data-spot="Delhi"]');
  await page.waitForLoadState('networkidle');
  await row.hover();
  await expect(spot).toHaveAttribute('data-over', 'true');
  await expect(page.getByRole('tooltip')).toContainText('Delhi');
  await spot.hover();
  await expect(row).toHaveAttribute('data-over', 'true');
  await page.getByRole('switch', { name: 'Hospitals' }).uncheck();
  await expect(row).toHaveCount(0);
  await expect(spot).toHaveAccessibleName('Delhi: 1 donation centre');
  await page.getByRole('switch', { name: 'Donation centres' }).uncheck();
  await expect(page.locator('[data-spot]')).toHaveCount(0);
  await expect(page).toHaveURL(/\?hide=hospitals,centres$/);
});

test('one finger scrolls the page past the map until it is zoomed', async ({ browser }) => {
  const page = await (await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('map/');
  await expect(page.locator('[data-spot="Delhi"]')).toBeVisible();
  await expect(map(page)).toHaveCSS('touch-action', 'pan-y');
  await page.getByRole('button', { name: 'Zoom in' }).tap();
  await expect(map(page)).toHaveCSS('touch-action', 'none');
  // Two fingers moving apart
  const before = await zoom(page);
  await map(page).evaluate((m) => {
    const b = m.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const send = (type: string, id: number, dx: number) => m.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x + dx, clientY: y, button: type === 'pointermove' ? -1 : 0 }));
    m.setPointerCapture = () => {};
    send('pointerdown', 1, -40); send('pointerdown', 2, 40);
    for (let i = 1; i <= 5; i++) { send('pointermove', 1, -40 - i * 10); send('pointermove', 2, 40 + i * 10); }
    send('pointerup', 1, -90); send('pointerup', 2, 90);
  });
  await expect.poll(() => zoom(page)).toBeGreaterThan(before * 1.8);
});
