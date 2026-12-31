import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

export const API = 'http://localhost:5055/api';
export const PASSWORD = 'made up password';

/** No accessibility faults, and nothing wider than the screen, on a phone, a tablet and a desktop. */
export async function check(page: Page) {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`), `faults at ${width}`).toEqual([]);
    const wide = await page.evaluate(() => (document.documentElement.scrollWidth <= innerWidth ? [] : [location.pathname, ...[...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right + scrollX > innerWidth + 1).slice(-3).map((e) => `${e.tagName}.${e.getAttribute('class')} in ${e.parentElement?.className} at ${Math.round(e.getBoundingClientRect().right)}`)]));
    expect(wide, `wider than ${width}`).toEqual([]);
  }
}

export async function demo(browser: Browser, role: 'Donor' | 'Hospital' | 'Admin') {
  const page = await (await browser.newContext()).newPage();
  await page.goto('login/');
  await page.getByRole('button', { name: role, exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  return page;
}

/** A fresh account made through the API, already signed in. */
export async function account(browser: Browser, request: APIRequestContext, role: 'donor' | 'hospital', over = {}) {
  const email = `${role}${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;
  const body = { role, name: role === 'donor' ? 'Test Person' : 'Test Hospital', email, phone: '9876501234', city: 'Nagpur', password: PASSWORD, ...(role === 'donor' ? { blood_group: 'O-', sex: 'female', birth_date: '1995-03-04', consent: true } : {}), ...over };
  const { token } = await (await request.post(`${API}/register`, { data: body })).json();
  const storageState = { cookies: [], origins: [{ origin: 'http://localhost:4180', localStorage: [{ name: 'bloodbridge.token', value: token as string }] }] };
  const page = await (await browser.newContext({ storageState })).newPage();
  return { page, email, token };
}
