import { expect, test, type Browser } from '@playwright/test';
import { API, check, demo } from './helpers';

async function register(browser: Browser, kind: 'donor' | 'hospital', name: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto('register/');
  if (kind === 'hospital') await page.getByRole('button', { name: 'Hospital', exact: true }).click();
  await page.getByLabel(kind === 'donor' ? 'Full name' : 'Hospital name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase().replace(/\W/g, '')}${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('made up password');
  await page.getByLabel('Mobile number').fill('98765 01234');
  await page.getByLabel('City').selectOption('Nagpur');
  if (kind === 'donor') {
    await page.getByRole('button', { name: 'O negative' }).click();
    await page.getByLabel('Sex').selectOption('female');
    await page.getByLabel('Date of birth').fill('1995-03-04');
    await page.getByLabel(/may keep these details/).check();
  }
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('complementary', { name: 'Dashboard' })).toContainText(name);
  return page;
}

test('a new hospital and a new donor meet, and the blood is issued', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const units = async (group: string) => (await (await request.get(`${API}/public/overview`)).json()).groups.find((g: { blood_group: string }) => g.blood_group === group).units as number;
  // Its own two units, so the result does not depend on what earlier runs used
  const { token } = await (await request.post(`${API}/demo-login`, { data: { role: 'admin' } })).json();
  await request.post(`${API}/stock`, { headers: { Authorization: `Bearer ${token}` }, data: { blood_group: 'A-', change: 2, reason: 'Browser test' } });
  const before = { 'A-': await units('A-'), 'O-': await units('O-') };

  // The hospital waits for an administrator
  const hospital = await register(browser, 'hospital', 'Orchard Hospital');
  await expect(hospital.getByText('An administrator is checking your hospital')).toBeVisible();
  await expect(hospital.getByRole('button', { name: 'Send request' })).toBeDisabled();
  const admin = await demo(browser, 'Admin');
  await admin.getByRole('tab', { name: /Hospitals/ }).click();
  const waiting = admin.getByRole('row').filter({ hasText: 'Orchard Hospital' }).filter({ has: admin.getByRole('button') });
  await waiting.getByRole('button', { name: 'Confirm' }).click();
  await waiting.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(waiting).toHaveCount(0);

  // It asks for blood
  await hospital.reload();
  await hospital.getByRole('group', { name: "Patient's Blood group" }).getByRole('button', { name: 'A negative' }).click();
  await expect(hospital.getByRole('group', { name: 'Units' })).toContainText('2');
  await hospital.getByRole('button', { name: 'critical' }).click();
  await hospital.getByRole('button', { name: 'Send request' }).click();
  await expect(hospital.getByText('Request sent for 2 units of A\u2212.')).toBeVisible();

  // A donor offers, and only then does the hospital see who it is
  const donor = await register(browser, 'donor', 'Willing Person');
  await hospital.reload();
  const donors = hospital.getByRole('region', { name: 'Donors for open requests' });
  await expect(donors).toContainText('Names and numbers appear here when they do');
  await expect(donors).toContainText('in Nagpur');
  await expect(hospital.locator('body')).not.toContainText('Willing Person');
  await donor.goto('emergency/');
  const need = donor.getByRole('article').filter({ hasText: 'Orchard Hospital' });
  await expect(need).toContainText('Nagpur, your city');
  await need.getByRole('button', { name: 'Offer help' }).click();
  await need.getByRole('button', { name: 'Yes, share' }).click();
  await expect(need).toContainText('can now see your name and number');
  await donor.reload();
  await expect(need).toContainText('can now see your name and number');
  await hospital.reload();
  await expect(donors).toContainText('Willing Person');
  await expect(donors.getByRole('link', { name: '+919876501234' })).toBeVisible();

  // The donor books, and staff record the donation
  await donor.goto('dashboard/donor/schedule/');
  const today = donor.getByRole('group', { name: 'Next four weeks' }).getByRole('button').first();
  await today.click();
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await donor.getByRole('button', { name: 'Book appointment' }).click();
  await expect(donor.getByRole('region', { name: 'Your visit' })).toBeVisible();
  await admin.reload();
  await admin.getByRole('tab', { name: /Visits/ }).click();
  const visit = admin.getByRole('row').filter({ hasText: 'Willing Person' });
  await visit.getByRole('button', { name: 'Received' }).click();
  await visit.getByRole('button', { name: 'Yes, received' }).click();
  await expect(visit).toHaveCount(0);
  await admin.getByRole('tab', { name: /Stock/ }).click();
  await expect(admin.getByRole('row').filter({ hasText: 'Donation received' }).first()).toContainText('+1');
  expect(await units('O-')).toBe(before['O-'] + 1);
  await donor.goto('dashboard/donor/');
  await expect(donor.getByText('You have given blood once')).toBeVisible();
  await expect(donor.getByText('You can give again from')).toBeVisible();
  await expect(donor.locator('main')).toContainText('Confirmed by staff');

  // Staff issue the units, and the stock changes everywhere
  await admin.getByRole('tab', { name: /Requests/ }).click();
  const card = admin.getByRole('article').filter({ hasText: 'for Orchard Hospital' });
  await expect(card).toContainText('Willing Person');
  await card.getByRole('button', { name: 'Issue 2 Units' }).click();
  await expect(card).toHaveCount(0);
  await hospital.reload();
  await expect(hospital.getByRole('row').filter({ hasText: 'Issued' }).first()).toContainText('Issued just now');
  expect(await units('A-')).toBe(before['A-'] - 2);
  await donor.goto('inventory/');
  await expect(donor.getByRole('region', { name: 'Shortages' })).toContainText(`${before['A-'] - 2} units in stock`);
  await check(hospital), await check(admin);

  // The donor leaves, and the stock stays
  await donor.goto('dashboard/settings/');
  await check(donor);
  await donor.getByRole('button', { name: 'Delete account' }).click();
  await donor.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(donor).toHaveURL(/bloodbridge\/(login\/)?$/);
  expect(await units('O-')).toBe(before['O-'] + 1);
});

test('the matrix shows live figures and compatibility', async ({ page, request }) => {
  await page.goto('compatibility/');
  const mine = page.getByRole('group', { name: 'I am blood type' });
  await mine.getByRole('button', { name: 'O negative' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'red cells suit' })).toContainText('AB+AB positive');
  await page.getByRole('button', { name: 'Who can give to me' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'patient can receive' }).locator('[class*=badge]')).toHaveCount(1);
  // Every square agrees with the server's own rules
  const { groups } = await (await request.get(`${API}/summary`)).json();
  for (const g of groups) {
    const cells = await page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: g.blood_group.replace('-', ' negative').replace('+', ' positive'), exact: false }) }).filter({ has: page.locator('td') }).evaluateAll((rows, i) => [...rows].map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent!.includes('Yes'))), 0);
    expect(cells.map((c) => c.filter(Boolean).length)).toContain(g.can_receive_from.length);
  }
  await check(page);
});

test('forms say what is wrong and move to the first problem', async ({ page }) => {
  await page.goto('register/');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('Enter a name.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();
  await check(page);
  await page.goto('login/');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').first()).toHaveText('The email or password is not right.');
  await check(page);
});

test('routes survive a refresh, and signing out ends the session', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.reload();
  await expect(page.getByRole('heading', { name: /Emergency requests matching/ })).toBeVisible();
  await page.getByRole('complementary', { name: 'Dashboard' }).getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/login/);
  await page.goto('dashboard/donor/');
  await expect(page).toHaveURL(/login/);
  await page.goto('nowhere');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('a server that is down is explained, and trying again works', async ({ page }) => {
  await page.route('**/api/public/overview', (r) => r.abort());
  await page.goto('inventory/');
  await expect(page.getByRole('alert').first()).toContainText('cannot reach its server');
  await page.unroute('**/api/public/overview');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: 'Summary' })).toContainText('units');
});
