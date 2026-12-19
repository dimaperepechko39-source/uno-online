import { expect, test } from '@playwright/test';
import { signUp, uniqueUser, watchErrors } from './helpers';

test('profile points to the shared web.if.ua account and explains link errors', async ({ browser }) => {
  const u = uniqueUser('Lin');
  const page = await signUp(browser, u.email, u.nick);
  const errors = watchErrors(page);
  await page.goto('/uk/profile');
  await expect(page.getByRole('heading', { name: 'Акаунт WEB GAME online' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Керувати акаунтом на WEB GAME online' })).toHaveAttribute('href', /\/account$/);
  // The nickname is changed on web.if.ua, not here.
  await expect(page.locator('form.form input[disabled]').first()).toHaveValue(u.nick);

  // An OAuth link that failed comes back with ?error=...
  await page.goto('/uk/profile?error=account_already_linked_to_different_user');
  await expect(page.locator('.form-error')).toContainText('прив’язаний до іншого гравця');
  expect(errors).toEqual([]);
});

test('OBS overlay shows a splash, then the demo game without cards', async ({ browser }) => {
  const u = uniqueUser('Obs');
  const page = await signUp(browser, u.email, u.nick);
  await page.goto('/uk/profile');
  await page.click('.panel form.row button');
  const overlayUrl = await page.locator('input.wide-input').inputValue();
  const overlay = await (await browser.newContext()).newPage();
  const errors = watchErrors(overlay);
  await overlay.goto(overlayUrl);
  await expect(overlay.locator('.overlay-splash')).toContainText('Чекаємо на гру');

  await page.goto('/uk/demo');
  await expect(overlay.locator('.table')).toBeVisible();
  await expect(overlay.locator('.hand .face')).toHaveCount(0);
  await expect(overlay.locator('.opponent').first()).toBeVisible();
  await expect(overlay.getByText(u.nick).first()).toBeVisible();

  // Leaving the demo brings the splash back.
  await page.goto('/uk/profile');
  await expect(overlay.locator('.overlay-splash')).toBeVisible();
  expect(errors).toEqual([]);
});

test('OBS overlay shows the lobby with the room code', async ({ browser }) => {
  const u = uniqueUser('Lob');
  const page = await signUp(browser, u.email, u.nick);
  await page.goto('/uk/profile');
  await page.click('.panel form.row button');
  const overlayUrl = await page.locator('input.wide-input').inputValue();
  const overlay = await (await browser.newContext()).newPage();
  const errors = watchErrors(overlay);
  await overlay.goto(overlayUrl);
  await expect(overlay.locator('.overlay-splash')).toContainText('Чекаємо на гру');

  await page.goto('/uk');
  await page.fill('input[name=name]', 'Стрім-кімната');
  await page.click('.dash-grid form.panel button.btn-primary');
  await page.waitForURL(/\/room\//);
  const code = page.url().split('/room/')[1]!;
  await expect(overlay.locator('.overlay-room-code')).toHaveText(code);
  await expect(overlay.locator('.overlay-lobby')).toContainText('Стрім-кімната');
  await expect(overlay.locator('.overlay-room-players li')).toHaveCount(1);

  // A reloaded overlay still knows the room.
  await overlay.reload();
  await expect(overlay.locator('.overlay-room-code')).toHaveText(code);

  await page.getByRole('button', { name: 'Покинути кімнату' }).click();
  await expect(overlay.locator('.overlay-room-code')).toHaveCount(0);
  await expect(overlay.locator('.overlay-splash')).toContainText('Чекаємо на гру');
  expect(errors).toEqual([]);
});
