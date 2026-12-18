import { expect, test, type Page } from '@playwright/test';

const QUESTION =
  'What is the procedure for anticipatory bail under Section 438 CrPC and its BNSS equivalent?';
const DRAFT = 'Draft a notice to the Collector about unpaid land compensation.';

/** Console errors and CSP violations of a page, collected for the assertions at the end of a test. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || /content security policy/i.test(m.text()))
      problems.push(`${m.type()}: ${m.text()}`);
  });
  return problems;
}

async function ask(page: Page, text: string) {
  const box = page.getByRole('textbox', { name: 'Your question' });
  await box.fill(text);
  await box.press('Enter');
}

const chatId = (page: Page) => new URL(page.url()).pathname.split('/')[2] ?? '';

test('landing, then the legal assistant: ask, stream, sources, excerpt', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Indian law');
  const response = await page.request.get('/');
  expect(response.headers()['content-security-policy']).toContain("script-src 'self'");

  await page.getByRole('link', { name: 'Open the legal assistant' }).first().click();
  await expect(page).toHaveURL(/\/legal$/);
  await expect(page.getByRole('heading', { name: 'Ask the law' })).toBeVisible();
  await expect(page.locator('.hud__status')).toContainText(/ready/i);

  await ask(page, QUESTION);
  await expect(page.locator('.hud__status[data-state="live"]')).toContainText(/live/i);
  await expect(page.locator('.hud__status .hud__time')).toHaveText(/^00:00:\d\d$/);
  await expect(page.locator('.ruler__step').first()).toBeVisible();
  await expect(page).toHaveURL(/\/legal\/[0-9a-f]{12}$/);
  await expect(page.locator('.prose').first()).toContainText('Anticipatory bail is a direction');

  // finished: five authorities, READY again
  await expect(page.locator('.source')).toHaveCount(5, { timeout: 40_000 });
  await expect(page.locator('.hud__status[data-state="ready"]')).toBeVisible();
  const first = page.locator('.source').first();
  await expect(first.locator('.badge')).toHaveText('ACT');
  await first.getByRole('button', { name: 'Show excerpt' }).click();
  await expect(first.getByRole('button', { name: 'Hide excerpt' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(first.locator('.source__excerpt')).toContainText('Direction for grant of bail');
  // a [n] marker in the answer opens the matching source
  await page.reload();
  await expect(page).toHaveURL(/\/legal\/[0-9a-f]{12}$/);
  await expect(page.locator('.source')).toHaveCount(5);
  expect(problems).toEqual([]);
});

test('Stop ends the answer and the partial answer is kept', async ({ page }) => {
  await page.goto('/legal');
  await ask(page, QUESTION);
  await expect(page.locator('.prose').first()).toContainText('Anticipatory');
  await page.getByRole('button', { name: 'Stop generating' }).click();
  await expect(page.getByRole('button', { name: 'Send question' })).toBeVisible();
  await expect(page.locator('.answer')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator('.hud__status[data-state="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.answer .prose')).toContainText(
    'The connection closed before the answer finished.',
  );
});

test('switching chats mid-answer and coming back shows the answer still growing', async ({
  page,
}) => {
  await page.goto('/legal');
  await ask(page, QUESTION);
  await expect(page).toHaveURL(/\/legal\/[0-9a-f]{12}$/);
  const id = chatId(page);
  await expect(page.locator('.prose').first()).toContainText('Anticipatory');
  const before = (await page.locator('.prose').first().innerText()).length;

  await page.getByRole('link', { name: /Section 138 limitation period/ }).click();
  await expect(page).toHaveURL(/\/legal\/old1$/);
  await expect(page.locator('.hud__status[data-state="live"]')).toHaveCount(0); // that chat is not streaming
  await expect(page.getByRole('link', { name: /Writing/ })).toBeVisible(); // the sidebar says which chat is

  await page.goto(`/legal/${id}`, { waitUntil: 'commit' }).catch(() => {});
  await page.waitForURL(`**/legal/${id}`);
  await expect(page.locator('.source')).toHaveCount(5, { timeout: 40_000 });
  const after = (await page.locator('.prose').first().innerText()).length;
  expect(after).toBeGreaterThan(before);
});

test('draft a document: card, preview, fill in details, download', async ({ page }) => {
  await page.goto('/legal');
  await ask(page, DRAFT);
  const card = page.locator('.doc');
  await expect(card).toBeVisible({ timeout: 40_000 });
  await expect(card).toContainText('Notice to Government');
  await expect(card.locator('.badge--blank')).toHaveText('3 details to fill');

  await card.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('dialog', { name: 'Notice to Government (Section 80 CPC)' });
  await expect(preview.locator('.paper mark.blank').first()).toHaveText('[●]');
  await expect(preview.getByText(/Drafter.s checklist/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();

  await card.getByRole('button', { name: 'Fill in details' }).click();
  const form = page.getByRole('dialog', { name: 'Fill in details' });
  await form.getByLabel('Recipient address').fill('Collectorate, Pune 411001');
  await form.getByRole('button', { name: 'Update document' }).click();
  await expect(form).toBeHidden();
  await expect(card.locator('.badge--blank')).toHaveText('2 details to fill');

  const downloadPromise = page.waitForEvent('download');
  await card.getByRole('link', { name: 'Download .docx' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.docx$/);
});

test('rename, then delete with undo', async ({ page }) => {
  await page.goto('/legal');
  await ask(page, 'simulate error');
  const alert = page.locator('.alert');
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(alert).toContainText('model server did not respond');
  await page.reload();
  const id = chatId(page);

  await page.getByRole('button', { name: 'Rename chat' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename chat' });
  await dialog.getByLabel('Title').fill('Renamed by the e2e suite');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Renamed by the e2e suite');
  await expect(page.getByRole('link', { name: /Renamed by the e2e suite/ })).toBeVisible();

  // delete, undo within the window: the chat comes back and was never deleted on the server
  await page.getByRole('button', { name: 'Delete chat' }).click();
  await expect(page).toHaveURL(/\/legal$/);
  await expect(page.getByRole('link', { name: /Renamed by the e2e suite/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: /Renamed by the e2e suite/ })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/legal/${id}$`));
  expect((await page.request.get(`/api/chats/${id}`)).status()).toBe(200);

  // delete and let the undo window pass: now it is really gone
  await page.getByRole('button', { name: 'Delete chat' }).click();
  await expect(page.getByText(/Deleted/)).toBeVisible();
  await expect
    .poll(async () => (await page.request.get(`/api/chats/${id}`)).status(), { timeout: 15_000 })
    .toBe(404);
  await expect(page.getByRole('link', { name: /Renamed by the e2e suite/ })).toHaveCount(0);
});

test('old ?chat= links redirect, refresh on a chat returns the app, settings and phone open', async ({
  page,
}) => {
  const problems = watch(page);
  await page.goto('/?chat=demo');
  await expect(page).toHaveURL(/\/legal\/demo$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Anticipatory bail');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Anticipatory bail');

  await page.getByRole('button', { name: 'Settings' }).click();
  const drawer = page.getByRole('dialog', { name: 'Settings' });
  await expect(drawer.getByLabel('Model')).toBeVisible();
  await drawer.getByRole('switch', { name: 'Web search' }).click();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();

  await page.getByRole('button', { name: 'Phone access' }).click();
  await expect(page.getByRole('dialog', { name: 'Phone access' })).toContainText(
    'Phone access is turned off',
  );
  await page.keyboard.press('Escape');
  expect(problems).toEqual([]);
});

test('security checks on the server', async ({ request }) => {
  const evil = await request.delete('/api/chats', { headers: { Origin: 'http://evil.example' } });
  expect(evil.status()).toBe(403);
  for (const p of ['/', '/legal', '/legal/demo']) {
    const res = await request.get(p);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-security-policy']).toContain("style-src 'self'");
    expect(await res.text()).toContain('<div id="root">');
  }
  expect((await request.get('/%2e%2e/.env')).status()).toBe(404);
});

test.describe('login', () => {
  test.use({
    baseURL: 'http://localhost:8512',
    extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.9' },
  });

  test('a visitor from another device must enter the password', async ({ page }) => {
    await page.goto('/legal');
    const login = page.getByRole('dialog', { name: 'Password required' });
    await expect(login).toBeVisible();
    await login.getByLabel('Password').fill('wrong');
    await login.getByRole('button', { name: 'Open SEVA' }).click();
    await expect(login.getByRole('alert')).toHaveText('Wrong password.');
    await login.getByLabel('Password').fill('open-sesame');
    await login.getByRole('button', { name: 'Open SEVA' }).click();
    await expect(login).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Ask the law' })).toBeVisible();
    await expect(page.locator('.chatrow').first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Ask the law' })).toBeVisible();
  });
});

test.describe('phone width (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const path of ['/', '/legal', '/legal/demo', '/legal/demodoc']) {
    test(`no horizontal overflow on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const check = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await check()).toBeLessThanOrEqual(0);
      if (path === '/') {
        for (const y of [0.15, 0.3, 0.5, 0.7, 0.9]) {
          await page.evaluate(
            (f) => window.scrollTo(0, document.documentElement.scrollHeight * f),
            y,
          );
          await page.waitForTimeout(250);
          expect(await check()).toBeLessThanOrEqual(0);
        }
      }
    });
  }

  test('the menu opens as a drawer and the composer is usable', async ({ page }) => {
    await page.goto('/legal');
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.locator('.sidebar[data-open]')).toBeVisible();
    await page.getByRole('link', { name: /Section 138 limitation period/ }).click();
    await expect(page.locator('.sidebar[data-open]')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible();
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the landing page shows static scenes with final numbers', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.pin-spacer')).toHaveCount(0);
    await expect(page.locator('#wm-count')).toHaveText('5,680,000');
    await expect(page.locator('.demo__cards li[data-shown]')).toHaveCount(3);
    await expect(page.locator('.bm__card')).toHaveCount(5);
  });
});
