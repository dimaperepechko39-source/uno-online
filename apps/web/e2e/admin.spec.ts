import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { PASSWORD, signInAdmin, signUp, uniqueUser, watchErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

async function admin(browser: import('@playwright/test').Browser) {
  return signInAdmin(browser, E2E_ADMIN);
}

test('players cannot open the admin panel; admins can', async ({ browser }) => {
  const u = uniqueUser('Pat');
  const player = await signUp(browser, u.email, u.nick);
  await player.goto('/uk/admin');
  await expect(player).toHaveURL(/\/uk$/);
  await expect(player.locator('a[href="/uk/admin"]')).toHaveCount(0);

  const A = await admin(browser);
  const errors = watchErrors(A);
  await A.goto('/uk/admin');
  await expect(A.locator('.admin-tiles')).toBeVisible();
  for (const path of ['users', 'games', 'settings', 'system', 'seo', 'translations', 'logs']) {
    const res = await A.goto(`/uk/admin/${path}`);
    expect(res?.status(), path).toBe(200);
  }
  expect(errors).toEqual([]);
});

test('ban signs the player out and blocks sign-in', async ({ browser }) => {
  const u = uniqueUser('Ban');
  const player = await signUp(browser, u.email, u.nick);
  const A = await admin(browser);
  A.on('dialog', (d) => d.accept());
  await A.goto(`/uk/admin/users?q=${u.nick}`);
  await A.locator('.admin-table tbody a').first().click();
  await A.locator('.admin-actions .btn-danger').first().click();
  await expect(A.locator('.admin-user')).toContainText(/Заблоковано/);

  await player.goto('/uk/profile');
  await expect(player).toHaveURL(/\/uk\/login/);
  await player.fill('input[name=email]', u.email);
  await player.fill('input[name=password]', PASSWORD);
  await player.click('button.btn-primary');
  await expect(player.locator('.form-error')).toBeVisible();
});

test('SEO settings and translations change the site', async ({ browser, request }) => {
  const A = await admin(browser);
  await A.goto('/uk/admin/seo?page=faq&lang=uk');
  await A.fill('input[name=title]', 'E2E FAQ title');
  await A.fill('input[name=h1]', 'E2E FAQ heading');
  await A.locator('form.admin-form').first().locator('button.btn-primary').click();
  await expect(A.locator('.notice').first()).toBeVisible();
  const html = await (await request.get('/uk/faq')).text();
  expect(html).toContain('<title>E2E FAQ title</title>');
  expect(html).toContain('E2E FAQ heading');

  await A.goto('/uk/admin/translations?section=home');
  await A.fill('textarea[name="uk:home.tagline"]', 'E2E слоган');
  await A.click('.sticky-save button');
  await expect(A.locator('.sticky-save .notice')).toBeVisible();
  const anon = await (await browser.newContext()).newPage();
  await anon.goto('/uk');
  await expect(anon.locator('.tagline')).toHaveText('E2E слоган');

  // Clearing the field restores the built-in text.
  await A.fill('textarea[name="uk:home.tagline"]', '');
  await A.click('.sticky-save button');
  await expect
    .poll(async () => {
      await anon.reload();
      return anon.locator('.tagline').textContent();
    })
    .not.toBe('E2E слоган');
});
