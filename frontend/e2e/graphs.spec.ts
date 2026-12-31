import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { API, demo } from './helpers';

const minus = (s: string) => s.replace('-', '\u2212');
const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const token = async (request: APIRequestContext, role: string) => (await (await request.post(`${API}/demo-login`, { data: { role } })).json()).token as string;
const get = async (request: APIRequestContext, path: string, role?: string) => (await request.get(`${API}${path}`, role ? { headers: { Authorization: `Bearer ${await token(request, role)}` } } : undefined)).json();

/** Turns a graph into its table, reads it, and turns it back. */
async function table(page: Page, name: string | RegExp) {
  const graph = page.getByRole('figure', { name });
  await graph.scrollIntoViewIfNeeded();
  await graph.getByRole('button', { name: 'Show as table' }).click();
  const rows = await graph.locator('tbody tr').evaluateAll((all) => all.map((r) => [...r.children].map((c) => c.textContent)));
  await graph.getByRole('button', { name: 'Show as graph' }).click();
  await expect(graph.getByRole('button', { name: 'Show as table' })).toBeVisible();
  return rows;
}
type Stock = { blood_group: string; units: number; target: number; requested: number };

test('the stock graphs hold what the server holds', async ({ page, request }) => {
  // Other tests move the stock, so both are read again until they agree
  await expect(async () => {
    await page.goto('inventory/');
    await expect(page.getByRole('figure', { name: /Units in stock/ })).toBeVisible();
    const { groups } = await get(request, '/public/overview') as { groups: Stock[] };
    const { groups: rules } = await get(request, '/summary') as { groups: { blood_group: string; can_give_to: string[] }[] };
    const bags = await table(page, /Units in stock/);
    expect(bags.map((r) => r.slice(0, 4)).sort()).toEqual(groups.map((g) => [minus(g.blood_group), String(g.units), String(g.target), `${Math.round((100 * g.units) / g.target)}%`]).sort());
    expect(await table(page, /asked for and units held/)).toEqual(groups.map((g) => [minus(g.blood_group), String(g.requested), String(g.units)]));
    const ribbons = await table(page, /Which stock could go/);
    for (const [group, units, to] of ribbons) {
      expect(units).toBe(String(groups.find((g) => minus(g.blood_group) === group)!.units));
      const rule = rules.find((g) => minus(g.blood_group) === group)!;
      if (rule.can_give_to) expect(to!.split(', ').sort()).toEqual(rule.can_give_to.map(minus).sort());
    }
  }).toPass({ timeout: 25_000 });
});

test('the analytics graphs hold what the server holds', async ({ browser, request }) => {
  const page = await demo(browser, 'Admin');
  await expect(async () => {
    await page.goto('analytics/');
    await expect(page.getByRole('figure', { name: /Weekly units/ })).toBeVisible();
    const a = await get(request, '/admin/analytics?days=30', 'admin');
    expect((await table(page, /received and issued/)).map((r) => r.slice(0, 3))).toEqual(a.groups.map((g: { blood_group: string; received: number; issued: number }) => [minus(g.blood_group), String(g.received), String(g.issued)]));
    expect((await table(page, /Weekly units/)).map((r) => r[1])).toEqual([...a.forecast.groups.all.actual.map(String), '–', '–']);
    expect((await table(page, /by urgency/)).map((r) => Number(r[1]))).toEqual([a.urgency.critical, a.urgency.urgent, a.urgency.routine]);
    expect((await table(page, /Registered donors/)).map((r) => Number(r[1]))).toEqual(a.donors.map((m: { donors: number }) => m.donors));
  }).toPass({ timeout: 30_000 });
});

test('each runway holds the history and the outlook the server sends', async ({ browser, request }) => {
  const page = await demo(browser, 'Admin');
  await expect(async () => {
    await page.goto('dashboard/admin/alerts/');
    const alerts = await get(request, '/admin/alerts', 'admin') as { blood_group: string; history: number[]; ahead: number[]; level: string; days_to_critical: number | null }[];
    await expect(page.locator('main').getByRole('article')).toHaveCount(alerts.length);
    for (const a of alerts) {
      const card = page.locator('main').getByRole('article').filter({ has: page.getByRole('figure', { name: `Stock of ${minus(a.blood_group)} and its critical line` }) });
      await expect(card).toContainText(a.level === 'critical' ? 'Below the line now' : a.days_to_critical === null ? 'More than two weeks left' : `${a.days_to_critical} day`);
      expect((await table(page, `Stock of ${minus(a.blood_group)} and its critical line`)).map((r) => Number(r[1]))).toEqual([...a.history, ...a.ahead]);
    }
  }).toPass({ timeout: 25_000 });
});

test('the rest clock holds the donations of the past year', async ({ browser, request }) => {
  const given = (await get(request, '/donations', 'donor') as { date: string; status: string }[]).filter((d) => d.status === 'completed' && Date.now() - new Date(d.date).getTime() < 364.5 * 86_400_000);
  const page = await demo(browser, 'Donor');
  for (const path of ['dashboard/donor/', 'dashboard/donor/impact/']) {
    await page.goto(path);
    expect((await table(page, /rest over the past year/)).map((r) => r[0])).toEqual(given.map((d) => d.date).sort().map(day));
  }
});

test('a graph can be read with the arrow keys', async ({ page }) => {
  await page.goto('inventory/');
  await page.waitForLoadState('networkidle');
  const graph = page.getByRole('figure', { name: /asked for and units held/ }), points = graph.getByRole('img');
  await expect(points).toHaveCount(8);
  await expect(graph.locator('[data-point][tabindex="0"]')).toHaveCount(1);
  await points.first().focus();
  await expect(graph).toContainText('asked for');
  await page.keyboard.press('ArrowDown');
  await expect(points.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(points.nth(7)).toBeFocused();
  await expect(graph.locator('[data-point][tabindex="0"]')).toHaveCount(1);
});
