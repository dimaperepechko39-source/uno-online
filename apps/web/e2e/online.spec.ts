import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { playStep, signInAdmin, signUp, uniqueUser, watchErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

test('admin makes games short (2 cards) for the test', async ({ browser }) => {
  // The first sign-up with this email becomes admin (ADMIN_EMAILS).
  const admin = await signInAdmin(browser, E2E_ADMIN);
  await admin.goto('/uk/admin/settings');
  await admin.fill('input[name=initialHandSize]', '2');
  await admin.fill('input[name=turnSeconds]', '60');
  await admin.click('.admin-form button.btn-primary');
  await expect(admin.locator('.notice')).toBeVisible();
});

test('two players play a full online game, with reload and OBS overlay', async ({ browser }) => {
  const a = uniqueUser('Ann');
  const b = uniqueUser('Bob');
  const A = await signUp(browser, a.email, a.nick);
  const B = await signUp(browser, b.email, b.nick);
  const errors = [...watchErrors(A), ...watchErrors(B)];

  // Ann creates a private room, Bob joins with the code.
  await A.goto('/uk');
  await A.fill('input[name=name]', 'E2E кімната');
  await A.click('.dash-grid form.panel button.btn-primary');
  await A.waitForURL(/\/room\//);
  const code = A.url().split('/room/')[1]!;
  await B.goto('/uk');
  await B.fill('.code-input', code);
  await B.click('.dash-col form button');
  await expect(B.locator('.lobby')).toBeVisible();

  // Start is only possible once Bob is ready.
  await expect(A.locator('.lobby .btn-primary')).toBeDisabled();
  await B.click('.lobby .btn-primary');
  await expect(A.locator('.lobby .btn-primary')).toBeEnabled();
  await A.click('.lobby .btn-primary');
  await expect(A.locator('.table')).toBeVisible();
  await expect(B.locator('.table')).toBeVisible();

  // The OBS overlay shows the table but none of Ann's card faces.
  await A.goto('/uk/profile');
  await A.click('.panel form.row button');
  const overlayUrl = await A.locator('input.wide-input').inputValue();
  const overlay = await (await browser.newContext()).newPage();
  await overlay.goto(overlayUrl);
  await A.goto(`/uk/room/${code}`);
  await expect(A.locator('.table')).toBeVisible();
  await expect(overlay.locator('.table')).toBeVisible();
  await expect(overlay.locator('.hand .face')).toHaveCount(0);

  // Play until someone wins; Bob reloads the page in the middle.
  let steps = 0;
  let reloaded = false;
  while ((await playStep(A)) && (await playStep(B))) {
    steps++;
    if (steps === 6 && !reloaded) {
      reloaded = true;
      await B.reload();
      await expect(B.locator('.table')).toBeVisible();
    }
    expect(steps).toBeLessThan(400);
    await A.waitForTimeout(150);
  }
  await expect(A.locator('.result')).toBeVisible();
  await expect(B.locator('.result')).toBeVisible();
  // The result window can be closed to see the table, and opened again.
  await A.getByRole('button', { name: 'Закрити' }).click();
  await expect(A.locator('.result')).toHaveCount(0);
  await A.locator('.result-bar').getByRole('button', { name: 'Результат' }).click();
  await expect(A.locator('.result')).toBeVisible();

  // The match is in the profile statistics.
  await B.goto('/uk/profile');
  await expect(B.locator('.stats')).toContainText('1');

  // Rating: the winner went up, the loser down, both are in the table.
  await B.goto('/uk/rating');
  const rowA = B.locator('.leader-table tr', { hasText: a.nick });
  const rowB = B.locator('.leader-table tr', { hasText: b.nick });
  await expect(rowA).toBeVisible();
  await expect(rowB).toBeVisible();
  const ra = Number(await rowA.locator('.leader-rating').innerText());
  const rb = Number(await rowB.locator('.leader-rating').innerText());
  expect(ra + rb).toBe(2000);
  expect(ra).not.toBe(1000);
  expect(errors).toEqual([]);
});
