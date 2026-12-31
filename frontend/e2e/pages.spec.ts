import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { account, API, check, demo, PASSWORD } from './helpers';

const VISITOR = ['', 'login/', 'register/', 'inventory/', 'emergency/', 'map/', 'compatibility/', 'leaderboard/', 'rare-blood/', 'chatbot/', 'widget/', 'widget/embed/', 'offline/'];
const MEMBER = {
  Donor: ['dashboard/donor/', 'dashboard/donor/donate/', 'dashboard/donor/schedule/', 'dashboard/donor/history/', 'dashboard/donor/impact/', 'donor-card/', 'dashboard/settings/', 'emergency/', 'leaderboard/', 'rare-blood/', 'inventory/', 'map/', 'compatibility/', 'chatbot/'],
  Hospital: ['dashboard/hospital/', 'dashboard/hospital/submit-request/', 'dashboard/settings/', 'rare-blood/', 'inventory/', 'emergency/', 'map/'],
  Admin: ['dashboard/admin/', 'dashboard/admin/alerts/', 'analytics/', 'dashboard/settings/', 'inventory/', 'emergency/', 'map/', 'widget/'],
} as const;

async function visit(page: Page, path: string) {
  const errors: string[] = [];
  const log = (m: ConsoleMessage) => {
    // Chrome may ask the server's root for an icon before the page names its own. That address is outside the site.
    if (m.type() === 'error' && !m.location().url.endsWith('4180/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`);
  };
  const crash = (e: Error) => { errors.push(e.message); };
  page.on('console', log); page.on('pageerror', crash);
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto(path || './');
  if (path !== 'offline/') await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(/^(Waking the server|The blood bank is not answering)$/)).toHaveCount(0);
  if (path !== 'offline/') await check(page);
  expect(errors, path).toEqual([]);
  page.off('console', log); page.off('pageerror', crash);
  return page.locator('a[href^="/bloodbridge/"]').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).pathname));
}

for (const half of [VISITOR.slice(0, 7), VISITOR.slice(7)]) {
  test(`visitor pages work: ${half.map((p) => p || 'home').join(' ')}`, async ({ page, request }) => {
    test.setTimeout(240_000);
    const links = new Set<string>();
    for (const path of half) (await visit(page, path)).forEach((l) => links.add(l));
    for (const link of links) expect((await request.get(`http://localhost:4180${link}`)).status(), link).toBe(200);
  });
}
for (const role of ['Donor', 'Hospital', 'Admin'] as const) {
  test(`${role} pages work, and every link leads somewhere`, async ({ browser, request }) => {
    test.setTimeout(240_000);
    const page = await demo(browser, role);
    const links = new Set<string>();
    for (const path of MEMBER[role]) (await visit(page, path)).forEach((l) => links.add(l));
    for (const link of links) expect((await request.get(`http://localhost:4180${link}`)).status(), link).toBe(200);
  });
}

test('requests are visible, and filters narrow them', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.goto('emergency/');
  const cards = page.locator('main').getByRole('article');
  await expect(cards.first()).toBeVisible();
  await expect.poll(() => cards.first().evaluate((e) => Number(getComputedStyle(e.parentElement!).opacity))).toBe(1);
  const all = await cards.count();
  await page.getByRole('button', { name: 'critical' }).click();
  await expect.poll(() => cards.count()).toBeLessThan(all);
  await page.getByLabel('Blood group').selectOption('AB+');
  await page.getByRole('button', { name: 'Show all requests' }).click();
  await expect(cards).toHaveCount(all);
});

test('the map moves to a city, from the list, the map and the keyboard', async ({ page }) => {
  await page.goto('map/');
  await page.getByRole('button', { name: /Harbour Clinic/ }).click();
  await expect(page.getByRole('button', { name: /^Mumbai:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Whole country' }).click();
  await page.getByRole('button', { name: /^Delhi:/ }).press('Enter');
  await expect(page.getByRole('button', { name: /Northgate Hospital/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'O negative', exact: true }).click();
  await expect(page.getByRole('button', { name: /Lakeside Hospital/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Harbour Clinic/ })).toHaveCount(0);
});

test('the guide answers from current stock, and says what it does not know', async ({ page, request }) => {
  await page.goto('chatbot/');
  const units = (await (await request.get(`${API}/public/overview`)).json()).groups.find((g: { blood_group: string }) => g.blood_group === 'A+').units;
  const ask = async (q: string) => { await page.getByLabel('Your question').fill(q); await page.keyboard.press('Enter'); };
  await ask('How much A+ is there?');
  await expect(page.getByRole('log')).toContainText(`holds ${units} of the`);
  await ask('Tell me a joke');
  await expect(page.getByRole('log')).toContainText('I do not know that one');
  await expect(page.locator('body')).toContainText('not an AI');
});

test('a donor joins and leaves the leaderboard under a made-up name', async ({ browser, request }) => {
  const { page } = await account(browser, request, 'donor', { name: 'Secret Name' });
  await page.goto('leaderboard/');
  await page.getByRole('button', { name: 'Join the leaderboard' }).click();
  await expect(page.getByRole('heading', { name: /You appear as Donor [A-Z0-9]{5}/ })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Secret Name');
  await page.getByRole('button', { name: 'Leave the leaderboard' }).click();
  await expect(page.getByRole('button', { name: 'Join the leaderboard' })).toBeVisible();
});

test('a rare type is declared by the donor and confirmed by staff', async ({ browser, request }) => {
  const name = `Aa Uncommon ${Date.now()}`;
  const { page } = await account(browser, request, 'donor', { name });
  await page.goto('rare-blood/');
  await page.getByRole('button', { name: 'Register my type' }).click();
  await expect(page.getByText('will confirm it with a test')).toBeVisible();
  const admin = await demo(browser, 'Admin');
  await admin.getByRole('tab', { name: /People/ }).click();
  await admin.getByRole('button', { name: 'Name', exact: true }).click();
  const row = admin.getByRole('row').filter({ hasText: name });
  await expect(admin.getByText(/\(\d+ in all\)/)).toBeVisible(); // the list has arrived, and its first page is showing
  for (let i = 0; i < 12 && !(await row.count()); i++) await admin.getByRole('button', { name: 'Next' }).click();
  await row.getByRole('button', { name: 'Confirm Bombay' }).click();
  await row.getByRole('button', { name: 'Yes, confirm' }).click();
  await expect(row).toContainText('Bombay');
  await page.reload();
  await expect(page.getByText('staff have confirmed it')).toBeVisible();
});

test('a visit is booked, saved to a calendar and cancelled', async ({ browser, request }) => {
  const { page } = await account(browser, request, 'donor');
  await page.goto('dashboard/donor/donate/');
  await page.getByLabel('Donation centre').selectOption({ label: 'Seaview Donor Centre (demo), Mumbai' });
  await page.getByLabel('Time').selectOption('14:00');
  await page.getByRole('button', { name: 'Confirm visit' }).click();
  await expect(page.getByText('Your visit is booked')).toBeVisible();
  await page.getByRole('link', { name: 'Change or cancel' }).click();
  const visit = page.getByRole('region', { name: 'Your visit' });
  await expect(visit).toContainText('14:00 to 15:00');
  await expect(visit).toContainText('Seaview Donor Centre (demo), Mumbai');
  const file = page.waitForEvent('download');
  await visit.getByRole('button', { name: 'Add to calendar' }).click();
  expect((await file).suggestedFilename()).toMatch(/\.ics$/);
  await visit.getByRole('button', { name: 'Cancel visit' }).click();
  await visit.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(visit).toHaveCount(0);
});

test('history gives a certificate, and the card turns over', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.goto('dashboard/donor/history/');
  await page.getByRole('button', { name: 'Certificate' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('received one unit of O\u2212 blood');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as Picture' }).click();
  expect((await file).suggestedFilename()).toMatch(/certificate.*png$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('donor-card/');
  await page.getByRole('button', { name: /Turn it over to see the code/ }).click();
  await expect(page.getByRole('button', { name: /code side/ })).toBeVisible();
});

test('settings are kept, and a new password replaces the old one', async ({ browser, request }) => {
  const { page, email } = await account(browser, request, 'donor');
  await page.goto('dashboard/settings/');
  await page.getByLabel('Full name').fill('Changed Name');
  await page.getByRole('button', { name: 'B positive', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('✓ Saved')).toBeVisible();
  await page.getByLabel('How far you can travel').selectOption('250');
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await page.getByRole('switch', { name: 'Available to give' }).uncheck();
  await expect(page.getByRole('switch', { name: 'Available to give' })).toBeEnabled();
  await page.reload();
  await expect(page.getByLabel('Full name')).toHaveValue('Changed Name');
  await expect(page.getByRole('button', { name: 'B positive', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('How far you can travel')).toHaveValue('250');
  await expect(page.getByRole('switch', { name: 'Available to give' })).not.toBeChecked();
  await page.getByLabel('Current password').fill('wrong password');
  await page.getByLabel('New password').fill('a brand new password');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByText('This is not your current password.')).toBeVisible();
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByLabel('Current password')).toHaveValue('');
  await page.reload();
  await expect(page.getByLabel('Full name')).toHaveValue('Changed Name'); // still signed in here
  expect((await request.post(`${API}/login`, { data: { email, password: PASSWORD } })).status()).toBe(401);
  expect((await request.post(`${API}/login`, { data: { email, password: 'a brand new password' } })).status()).toBe(200);
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  expect((await file).suggestedFilename()).toBe('bloodbridge-my-data.json');
});

test('turning the banner off keeps it off', async ({ browser, request }) => {
  const { page } = await account(browser, request, 'donor');
  await page.goto('dashboard/settings/');
  await page.getByRole('switch', { name: 'Shortage banner' }).uncheck();
  await expect(page.getByRole('switch', { name: 'Shortage banner' })).toBeEnabled();
  await page.goto('dashboard/donor/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You can give now');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('region', { name: 'Blood shortage' })).toHaveCount(0);
});

test('a hospital sends a rare request with a preview, then cancels it', async ({ browser }) => {
  const page = await demo(browser, 'Hospital');
  await page.goto('dashboard/hospital/submit-request/?rare=bombay');
  await expect(page.getByLabel(/^Notes/)).toHaveValue(/Bombay \(Oh\)/);
  await page.getByRole('group', { name: "Patient's Blood group" }).getByRole('button', { name: 'AB positive' }).click();
  await page.getByRole('button', { name: 'One unit more' }).click();
  await expect(page.getByRole('region', { name: 'How donors will see it' })).toContainText('3 units');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
  await page.getByRole('link', { name: 'Follow it' }).click();
  const row = page.getByRole('row').filter({ hasText: 'AB positive' }).filter({ hasText: 'Waiting' });
  await row.getByRole('button', { name: 'Cancel' }).click();
  await row.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(row).toHaveCount(0);
});

test('administrators set targets, write appeals and share reminders', async ({ browser }) => {
  const page = await demo(browser, 'Admin');
  await page.getByRole('tab', { name: /Stock/ }).click();
  await page.getByRole('combobox', { name: 'Group' }).last().selectOption('AB+');
  await page.getByLabel('Units to hold').fill('0');
  await page.getByRole('button', { name: 'Save target' }).click();
  await expect(page.getByText('Target must be a whole number')).toBeVisible();
  await page.getByLabel('Units to hold').fill('20');
  await page.getByRole('button', { name: 'Save target' }).click();
  await expect(page.getByText('Target for AB+ is now 20.')).toBeVisible();
  await page.goto('dashboard/admin/alerts/');
  const card = page.getByRole('article').first();
  await card.getByRole('button', { name: 'Write an appeal' }).click();
  await expect(page.getByLabel('Appeal text')).toHaveValue(/blood is needed/);
  await page.keyboard.press('Escape');
  const done = page.getByRole('button', { name: /reminder as done/ });
  await expect(done.first()).toBeVisible();
  const count = await done.count();
  await card.getByRole('button', { name: 'Add reminder' }).click();
  await expect(done).toHaveCount(count + 1);
  await done.first().click();
  await expect(done).toHaveCount(count);
});

test('analytics change with the period, and only administrators see them', async ({ browser }) => {
  const admin = await demo(browser, 'Admin');
  await admin.goto('analytics/');
  await expect(admin.getByText('This is a simple average, not machine learning.')).toBeVisible();
  const urgency = admin.getByRole('img', { name: /^Critical: \d+/ });
  const month = await urgency.getAttribute('aria-label');
  await admin.getByLabel('Period').selectOption('180');
  await expect(urgency).not.toHaveAttribute('aria-label', month!);
  const donor = await demo(browser, 'Donor');
  await donor.goto('analytics/');
  await expect(donor).toHaveURL(/dashboard\/donor/);
});

test('the widget shows what was chosen, with nothing else from the site', async ({ page }) => {
  await page.goto('widget/');
  await page.getByRole('checkbox', { name: 'O positive' }).uncheck();
  await page.getByLabel('Theme').selectOption('light');
  const src = (await page.getByLabel('Embed code').inputValue()).match(/src="([^"]+)"/)![1];
  await page.goto(src);
  await expect(page.getByText('O negative')).toBeAttached();
  await expect(page.getByText('O positive')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Blood shortage' })).toHaveCount(0);
  await check(page);
});
