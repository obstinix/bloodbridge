import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';


async function check(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  for (const width of [375, 820, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `overflow at ${width}`).toBeLessThanOrEqual(0);
  }
}

async function demo(browser: Browser, role: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto('sign-in');
  await page.getByRole('button', { name: role }).click();
  await expect(page).toHaveURL(/dashboard/);
  return page;
}

async function register(browser: Browser, kind: 'donor' | 'hospital', name: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(kind === 'hospital' ? 'register?as=hospital' : 'register');
  await page.getByLabel(kind === 'donor' ? 'Full name' : 'Hospital name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase().replace(/\W/g, '')}@example.com`);
  await page.getByLabel('Password').fill('made up password');
  await page.getByLabel('Mobile number').fill('98765 01234');
  await page.getByLabel('City').selectOption('Nagpur');
  if (kind === 'donor') {
    await page.getByLabel('Blood group').selectOption('O-');
    await page.getByLabel('Sex').selectOption('female');
    await page.getByLabel('Date of birth').fill('1995-03-04');
    await page.getByLabel(/may keep these details/).check();
  }
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  return page;
}

test('a new hospital and a new donor meet, and the blood is issued', async ({ browser }) => {
  const hospital = await register(browser, 'hospital', 'Orchard Hospital');
  await expect(hospital.getByText('An administrator is checking your hospital')).toBeVisible();
  const admin = await demo(browser, 'Administrator');
  const waiting = admin.getByRole('listitem').filter({ hasText: 'Orchard Hospital' });
  await waiting.getByRole('button', { name: 'Confirm' }).click();
  await waiting.getByRole('button', { name: 'Confirm' }).click();
  await expect(waiting).toHaveCount(0);

  await hospital.reload();
  await hospital.getByLabel("Patient's group").selectOption('A-');
  await hospital.getByLabel('Units').fill('2');
  await hospital.getByLabel('How urgent').selectOption('critical');
  await hospital.getByRole('button', { name: 'Send request' }).click();
  await expect(hospital.getByText('A negative 2 units by')).toBeVisible();

  const donor = await register(browser, 'donor', 'Test Person');
  await hospital.getByRole('button', { name: 'Find donors' }).click();
  await expect(hospital.getByText('stay private until they offer')).toBeVisible();
  const need = donor.getByRole('listitem').filter({ hasText: 'Orchard Hospital' });
  await expect(need).toContainText('In Nagpur, your city');
  await need.getByRole('button', { name: 'Offer to help' }).click();
  await need.getByRole('button', { name: 'Offer to help' }).click();
  await expect(need).toContainText('can now see your name and number');
  await donor.reload();
  await expect(need).toContainText('can now see your name and number');
  await hospital.reload();
  await expect(hospital.getByRole('link', { name: '+919876501234' })).toBeVisible();

  await donor.getByRole('button', { name: 'Book' }).click();
  await expect(donor.getByText('Booked for')).toBeVisible();
  await admin.reload();
  await admin.getByRole('listitem').filter({ hasText: 'Test Person' }).getByRole('button', { name: 'Received' }).click();
  await expect(admin.getByRole('listitem').filter({ hasText: 'Donation received' }).first()).toContainText('+1');
  await donor.reload();
  await expect(donor.getByText('You have given blood once')).toBeVisible();
  await expect(donor.getByText('You can give again from')).toBeVisible();

  const card = admin.getByRole('listitem').filter({ hasText: 'for Orchard Hospital' });
  await card.getByRole('button', { name: 'Issue 2 units' }).click();
  await expect(card).toHaveCount(0);
  await hospital.reload();
  await hospital.getByText('1 closed request').click();
  await expect(hospital.getByText('Issued', { exact: true })).toBeVisible();
  await check(donor), await check(hospital), await check(admin);

  await donor.getByRole('button', { name: 'Delete account' }).click();
  await donor.getByRole('button', { name: 'Delete account' }).click();
  await expect(donor).toHaveURL(/sign-in/);
});

test('the stock board shows live figures and compatibility', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^O negative/ }).click();
  await expect(page.getByText('O\u2212 red cells can go to everyone.')).toBeVisible();
  await page.getByRole('button', { name: 'Can receive from' }).click();
  await expect(page.getByText('O\u2212 patients can receive red cells from O\u2212.')).toBeVisible();
  await check(page);
});

test('forms say what is wrong and move to the first problem', async ({ page }) => {
  await page.goto('register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter a name.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();
  await check(page);
  await page.goto('sign-in');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('The email or password is not right.');
  await check(page);
});

test('routes survive a refresh, and signing out ends the session', async ({ browser }) => {
  const page = await demo(browser, 'Donor');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Requests you can help with' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/sign-in/);
  await page.goto('nowhere');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('a server that is down is explained, and trying again works', async ({ page }) => {
  await page.route('**/api/summary', (r) => r.abort());
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('cannot reach its server');
  await page.unroute('**/api/summary');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: /^A positive/ })).toBeVisible();
});
