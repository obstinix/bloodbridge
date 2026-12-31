import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { API, check } from './helpers';

const demo = async (page: Page, role: string) => { await page.goto('login/'); await page.getByRole('button', { name: role, exact: true }).click(); };
const overview = async (request: APIRequestContext) => (await request.get(`${API}/public/overview`)).json();

test('the landing page shows the figures the database holds', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  // Another test moves the stock for a moment, so both sides are read again until they agree
  await expect(async () => {
    await page.goto('./');
    const { groups, totals } = await overview(request);
    await expect(page.locator('#stock')).toContainText(`${groups.find((g: { blood_group: string }) => g.blood_group === 'O+').units} unit`, { timeout: 2000 });
    await expect(page.locator('[data-words="7"]')).toContainText(`${totals.donors} donor`, { timeout: 2000 });
    await expect(page.locator('[data-words="7"]')).toContainText(`${totals.hospitals} hospital`, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
  await expect(page.getByText('This is a demonstration, not a blood bank.')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText(/99\.2|12,847|38,421|Apollo|Fortis|AIIMS|Dr\. R\. Mehta/);
  await check(page);
  expect(errors).toEqual([]);
});

test('no section is ever blank, with or without motion', async ({ browser }) => {
  for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    const page = await (await browser.newContext({ reducedMotion })).newPage();
    await page.goto('./?scene=still');
    await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
    // Straight to the end, then back up a screen at a time: what is in the middle of the window must be readable
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    for (let up = true; up;) {
      await expect.poll(() => page.evaluate(() => {
        const seen = (e: Element | null): number => (e ? Number(getComputedStyle(e).opacity) * seen(e.parentElement) : 1);
        return [...document.querySelectorAll('main :is(h1, h2, h3, blockquote, article)')].filter((e) => { const b = e.getBoundingClientRect(), y = (b.top + b.bottom) / 2; return y > innerHeight * 0.2 && y < innerHeight * 0.8 && seen(e) < 0.9; }).map((e) => e.textContent);
      })).toEqual([]);
      up = await page.evaluate(() => { const was = scrollY; scrollBy({ top: -innerHeight, behavior: 'instant' }); return scrollY < was; });
    }
    await page.close();
  }
});

test('the shortage notice is true, covers no title, moves nothing and folds into a dot', async ({ page, request }) => {
  const critical = (await overview(request)).groups.filter((g: { level: string }) => g.level === 'critical');
  await demo(page, 'Donor');
  const banner = page.getByRole('region', { name: 'Blood shortage' });
  if (!critical.length) return expect(banner).toHaveCount(0);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(async () => {
      const b = (await banner.boundingBox())!, h = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
      expect(h.y >= b.y + b.height || b.y >= h.y + h.height || b.x >= h.x + h.width, `at ${width}`).toBe(true);
      await expect(page.locator('html')).toHaveCSS('--banner-height', '0px');
    }).toPass();
  }
  await expect.poll(async () => (await page.getByRole('heading', { level: 1 }).boundingBox())!.x).toBeGreaterThan(260); // beside the sidebar
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  await banner.getByRole('button', { name: 'Dismiss alert' }).click();
  await expect(banner).toHaveCount(0);
  expect((await page.getByRole('heading', { level: 1 }).boundingBox())!).toEqual(title);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(banner).toHaveCount(0);
  // It is folded, not lost
  await page.getByRole('button', { name: /Show the shortage/ }).click();
  await expect(banner).toContainText('critically low');
});

test('the folded shortage notice rests on no button, link or field', async ({ page, request }) => {
  if (!(await overview(request)).groups.some((g: { level: string }) => g.level === 'critical')) return;
  await demo(page, 'Donor');
  await page.getByRole('button', { name: 'Dismiss alert' }).click();
  for (const [width, height] of [[1440, 900], [1024, 768]]) for (const path of ['dashboard/donor/', 'inventory/', 'map/?city=Pune']) {
    await page.setViewportSize({ width, height }); await page.goto(path); await page.waitForLoadState('networkidle');
    if (path.startsWith('map')) await expect(page.getByRole('region', { name: 'Pune' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Show the shortage/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const dot = document.querySelector('[data-banner-dot]')!, d = dot.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('main a, main button, main input')].filter((e) => { const b = e.getBoundingClientRect(); return e.checkVisibility() && b.width > 2 && b.right > d.left && b.left < d.right && b.bottom > d.top && b.top < d.bottom; }).map((e) => e.innerText || e.ariaLabel);
    }), `${path} at ${width}`).toEqual([]);
  }
});

test('on the landing page the banner covers nothing and moves nothing', async ({ page, request }) => {
  const critical = (await overview(request)).groups.some((g: { level: string }) => g.level === 'critical');
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('./');
    await page.evaluate(() => sessionStorage.clear());
    await page.addInitScript(() => { const w = window as unknown as { moved: number }; w.moved = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { w.moved += (e as unknown as { value: number }).value; })).observe({ type: 'layout-shift', buffered: true }); });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);
    const banner = page.getByRole('region', { name: 'Blood shortage' });
    if (critical && (await banner.count())) {
      const b = (await banner.boundingBox())!, h = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
      expect(h.y >= b.y + b.height || b.x >= h.x + h.width, `at ${width}`).toBe(true);
    }
    expect(await page.evaluate(() => (window as unknown as { moved: number }).moved), `layout shift at ${width}`).toBeLessThan(0.05);
  }
});

test('sign-in checks the account', async ({ page }) => {
  await page.goto('login/');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toHaveText('The email or password is not right.');
  await check(page);
  await page.goto('dashboard/donor/');
  await expect(page).toHaveURL(/login/);
});

test('each demo card opens its own dashboard, and no other', async ({ browser }) => {
  for (const [name, role] of [['Donor', 'donor'], ['Hospital', 'hospital'], ['Admin', 'admin']]) {
    const page = await (await browser.newContext()).newPage();
    await demo(page, name);
    await expect(page).toHaveURL(new RegExp(`dashboard/${role}`));
    await page.goto(`dashboard/${role === 'donor' ? 'admin' : 'donor'}/`);
    await expect(page).toHaveURL(new RegExp(`dashboard/${role}`));
    await page.close();
  }
});

test('a new donor registers, offers, and can take it back', async ({ page }) => {
  await page.goto('register/');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('Enter a name.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();
  await check(page);
  await page.getByLabel('Full name').fill('Test Person');
  await page.getByLabel('Email').fill(`person${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('made up password');
  await page.getByLabel('Mobile number').fill('98765 01234');
  await page.getByLabel('City').selectOption('Nagpur');
  await page.getByRole('button', { name: 'O negative' }).click();
  await page.getByLabel('Date of birth').fill('1995-03-04');
  await page.getByLabel('Sex').selectOption('female');
  await page.getByLabel(/may keep these details/).check();
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You can give now');
  await expect(page.locator('main')).toContainText('Hello, Test.');
  await expect(page.getByText('No donations yet')).toBeVisible();
  await expect(page.locator('main')).toContainText('Registered donor');
  await expect(page.locator('main')).not.toContainText('Confirmed by staff');

  const need = page.locator('#requests').getByRole('article').first();
  await need.getByRole('button', { name: 'Offer help' }).click();
  await need.getByRole('button', { name: 'Yes, share' }).click();
  await expect(need).toContainText('can now see your name and number');
  await page.reload();
  await expect(need).toContainText('can now see your name and number');
  await need.getByRole('button', { name: 'Withdraw' }).click();
  await expect(need.getByRole('button', { name: 'Offer help' })).toBeVisible();
  await check(page);
});

test('the card can be saved, and its code confirms it without naming anyone', async ({ page, request }) => {
  const { token, user } = await (await request.post(`${API}/demo-login`, { data: { role: 'donor' } })).json();
  const { code } = await (await request.get(`${API}/me/card`, { headers: { Authorization: `Bearer ${token}` } })).json();
  await demo(page, 'Donor');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download card' }).click();
  expect((await saved).suggestedFilename()).toBe('bloodbridge-donor-card.png');
  await page.goto(`verify/?card=${code}`);
  await expect(page.getByRole('heading', { name: 'This card is valid' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(user.name);
  await check(page);
  await page.goto('verify/?card=made-up');
  await expect(page.getByRole('heading', { name: 'Not a current card' })).toBeVisible();
});

test('the server being down is explained, and trying again works', async ({ page }) => {
  await page.route('**/api/public/overview', (r) => r.abort());
  await page.goto('./');
  await expect(page.locator('#stock').getByRole('alert')).toContainText('cannot reach its server');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#stock')).toContainText('not available right now');
  await page.unroute('**/api/public/overview');
  await page.locator('#stock').getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#requests').getByRole('article')).toHaveCount(3);
});

test('stock moves on the page when it moves in the database', async ({ page, request }) => {
  await page.goto('./');
  const { token } = await (await request.post(`${API}/demo-login`, { data: { role: 'admin' } })).json();
  const move = (change: number) => request.post(`${API}/stock`, { headers: { Authorization: `Bearer ${token}` }, data: { blood_group: 'AB+', change, reason: 'Browser test' } });
  const units = (await overview(request)).groups.find((g: { blood_group: string }) => g.blood_group === 'AB+').units;
  const lane = page.getByRole('group', { name: 'Blood stock' }).getByRole('listitem').last();
  await expect(lane).toContainText(`${units} units`);
  await move(7);
  await expect(lane).toContainText(`${units + 7} units`, { timeout: 25_000 });
  await move(-7);
});

test('the phone menu works from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await demo(page, 'Donor');
  await expect(page.getByRole('navigation', { name: 'Dashboard tabs' })).toBeVisible();
  const more = page.getByRole('navigation', { name: 'Dashboard tabs' }).getByRole('button', { name: 'More' }), sheet = page.getByRole('dialog', { name: 'All pages' });
  await more.press('Enter');
  await expect(sheet.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('rare');
  await expect(sheet.getByRole('link')).toHaveText(['Rare blood']);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(more).toBeFocused();
  await more.click();
  await sheet.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/login/);
});

test('refresh, old addresses and unknown addresses work', async ({ page }) => {
  await page.goto('sign-in/');
  await expect(page).toHaveURL(/login/);
  await page.goto('nowhere');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await check(page);
});

test('the landing page shows every group with its real stock, standing still', async ({ page, request }) => {
  await expect(async () => {
    await page.goto('./');
    const shelf = page.getByRole('group', { name: 'Blood stock' });
    const { groups } = await overview(request);
    await expect(shelf.getByRole('listitem')).toHaveCount(groups.length);
    for (const [i, g] of groups.entries()) await expect(shelf.getByRole('listitem').nth(i)).toContainText(`${g.units} unit`, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
});

test('every animation named in the styles exists', async ({ browser }) => {
  // Component styles rename what they mention, so a shared animation can silently stop running and leave things hidden.
  const page = await (await browser.newContext({ reducedMotion: 'no-preference' })).newPage();
  for (const path of ['./', 'login/', 'emergency/', 'inventory/', 'map/', 'rare-blood/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => {
      const known = new Set([...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSKeyframesRule).map((r) => (r as CSSKeyframesRule).name));
      return [...new Set([...document.querySelectorAll('*')].flatMap((e) => getComputedStyle(e).animationName.split(', ')))].filter((n) => n !== 'none' && !known.has(n));
    }), path).toEqual([]);
  }
});

test('a request finds its match, and the figures are the real ones', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const page = await (await browser.newContext({ reducedMotion: 'no-preference' })).newPage();
  // What the server last told this page. Other tests register donors meanwhile, so asking again would give another number.
  let told: { requests: { id: number; donors_ready: number | null }[] } | undefined;
  page.on('response', async (res) => { if (res.url().endsWith('/public/overview')) told = await res.json().catch(() => told); });
  await page.goto('./?scene=still');
  const trace = page.locator('[data-words="6"]');
  await trace.scrollIntoViewIfNeeded();
  const data = await overview(request);
  const pick = data.requests.length - 1, r = data.requests[pick];
  await trace.getByRole('group', { name: 'Choose a request' }).getByRole('button').nth(pick).click();
  await expect(trace).toContainText(r.hospital);
  // The suitable groups are the ones the server's own rules name
  const { groups } = await (await request.get(`${API}/summary`)).json();
  const suits: string[] = groups.find((g: { blood_group: string }) => g.blood_group === r.blood_group).can_receive_from;
  // It names who can cross, and never that a group can which can not
  const chosen = 'O+', said = await trace.locator('p').filter({ hasText: /can cross/ }).innerText();
  if (suits.includes(chosen)) expect(said).toBe('Your O+ can cross.'); else { expect(said).toMatch(/^Only /); for (const g of ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']) expect(said.split(' can cross')[0].replace(/^Only |,| and/g, ' ').split(/\s+/).includes(g.replace('-', '−')), g).toBe(suits.includes(g)); }
  await expect(async () => {
    const now = told!.requests.find((q) => q.id === r.id)!.donors_ready;
    await expect(trace).toContainText(now === null ? 'Fewer than 3 donors' : now === 0 ? 'No donor' : `${now} donor`, { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
});

test('pointing at a blood group shows who it can help', async ({ page }) => {
  await page.goto('./');
  const lanes = page.getByRole('group', { name: 'Blood stock' });
  await lanes.getByRole('button', { name: /A negative/ }).hover();
  await expect(page.locator('[data-helped=true]')).toHaveCount(4);
  await expect(page.locator('#stock')).toContainText('Can go to A−, A+, AB− and AB+.');
  await lanes.getByRole('button', { name: /O negative/ }).focus();
  await expect(page.locator('[data-helped=true]')).toHaveCount(8);
});

test('the large buttons lean towards the mouse, but not on touch or with reduced motion', async ({ browser }) => {
  const errors: string[] = [];
  for (const [options, leans] of [[{ reducedMotion: 'no-preference' }, true], [{ reducedMotion: 'reduce' }, false], [{ reducedMotion: 'no-preference', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }, false]] as const) {
    const page = await (await browser.newContext(options)).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./');
    await page.waitForLoadState('networkidle');
    const button = page.locator('main').getByRole('link', { name: 'Hospital portal' }), lean = () => button.evaluate((e) => (e as HTMLElement).style.translate);
    const b = (await button.boundingBox())!, x = b.x + b.width * 0.9, y = b.y + b.height / 2;
    if ('hasTouch' in options) await page.touchscreen.tap(b.x + b.width + 10, y); else await page.mouse.move(x, y, { steps: 3 });
    if (leans) {
      await expect.poll(async () => parseFloat(await lean())).toBeGreaterThan(3);
      expect(parseFloat(await lean())).toBeLessThanOrEqual(6);
      await page.mouse.move(5, 300);
      await expect.poll(lean).toBe('');
    } else expect(await lean()).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.close();
  }
  expect(errors).toEqual([]);
});
