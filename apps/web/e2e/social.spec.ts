import { expect, test } from '@playwright/test';
import { PASSWORD, signUp, uniqueUser, watchErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

test('friends: request by nickname, accept, see each other', async ({ browser }) => {
  const a = uniqueUser('Fia');
  const b = uniqueUser('Fib');
  const A = await signUp(browser, a.email, a.nick);
  const B = await signUp(browser, b.email, b.nick);
  const errors = [...watchErrors(A), ...watchErrors(B)];

  await A.goto('/uk/profile');
  await A.fill('.friend-add input[name=nickname]', 'no-such-player-xyz');
  await A.click('.friend-add button');
  await expect(A.locator('.friend-add .form-error')).toContainText('немає');
  await A.fill('.friend-add input[name=nickname]', b.nick.toLowerCase());
  await A.click('.friend-add button');
  await expect(A.locator('.friends')).toContainText('Надіслані запити');

  await B.goto('/uk/profile');
  await expect(B.locator('.friends')).toContainText('Запити в друзі');
  await B.locator('.friends').getByRole('button', { name: 'Прийняти' }).click();
  await expect(B.locator('.friend-list li', { hasText: a.nick })).toBeVisible();
  await expect(B.locator('.friends')).not.toContainText('Запити в друзі');

  await A.goto(`/uk/player/${encodeURIComponent(b.nick)}`);
  await expect(A.locator('h1')).toHaveText(b.nick);
  await expect(A.getByText('Ви друзі')).toBeVisible();

  // Removing works for either side.
  await A.goto('/uk/profile');
  await A.locator('.friend-list li', { hasText: b.nick }).getByRole('button', { name: 'Видалити' }).click();
  await expect(A.locator('.friend-list li', { hasText: b.nick })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('home chat: messages reach other players; flood limit', async ({ browser }) => {
  const a = uniqueUser('Cha');
  const b = uniqueUser('Chb');
  const A = await signUp(browser, a.email, a.nick);
  const B = await signUp(browser, b.email, b.nick);
  const errors = [...watchErrors(A), ...watchErrors(B)];
  await A.goto('/uk');
  await B.goto('/uk');
  await expect(B.locator('.chat')).toBeVisible();
  await expect(B.locator('.chat-online')).toContainText('2');
  const text = `Привіт від ${a.nick} <b>x</b>`;
  await A.fill('.chat-form input', text);
  await A.click('.chat-send');
  await expect(B.locator('.chat-msg', { hasText: text })).toBeVisible();
  await expect(B.locator('.chat-list b')).toHaveCount(0);
  await A.fill('.chat-form input', 'ще одне');
  await A.click('.chat-send');
  await expect(A.locator('.chat .form-error')).toContainText('3 секунди');
  // History survives a reload.
  await B.reload();
  await expect(B.locator('.chat-msg', { hasText: text })).toBeVisible();
  // Emoji picker inserts into the message.
  await A.fill('.chat-form input', 'ок ');
  await A.click('.chat-emoji .chat-icon-btn');
  await A.locator('.chat-emoji-grid button', { hasText: '🔥' }).click();
  await expect(A.locator('.chat-form input')).toHaveValue('ок 🔥');
  await A.fill('.chat-form input', '');
  // Bad words from the default list are masked; ordinary words that contain a root stay.
  await A.waitForTimeout(3100);
  await A.fill('.chat-form input', 'ти дебіл, а підручник ок');
  await A.click('.chat-send');
  await expect(B.locator('.chat-msg', { hasText: 'підручник' })).toContainText('ти *****, а підручник ок');
  expect(errors).toEqual([]);
});

test('card back choice is saved and used in the game', async ({ browser }) => {
  const u = uniqueUser('Bac');
  const page = await signUp(browser, u.email, u.nick);
  await page.goto('/uk/profile');
  await page.locator('.card-back-option', { hasText: 'Віяло' }).click();
  await page.getByRole('button', { name: 'Зберегти', exact: true }).click();
  await expect(page.getByText('Збережено.')).toBeVisible();
  await page.reload();
  await expect(page.locator('.card-back-option', { hasText: 'Віяло' }).locator('input')).toBeChecked();
  await page.goto('/uk/demo');
  // The draw pile shows the "fan" back (navy background).
  await expect(page.locator('.table svg rect[fill="#1b2142"]').first()).toBeVisible();
});

test('banned words are refused in nicknames', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const errors = watchErrors(page);
  await page.goto('/uk/register');
  await page.fill('input[name=nickname]', 'super_debil');
  await page.fill('input[name=email]', uniqueUser('Bad').email);
  await page.fill('input[name=password]', PASSWORD);
  await page.fill('input[name=password2]', PASSWORD);
  await page.click('button.btn-primary');
  await expect(page.locator('.form-error')).toContainText('заборонене слово');

  const u = uniqueUser('Gud');
  const P = await signUp(browser, u.email, u.nick);
  const settings = P.locator('form.form', { has: P.locator('input[name=soundEnabled]') });
  await settings.locator('input[name=nickname]').fill('ти_дебіл');
  await settings.locator('button.btn-primary').click();
  await expect(P.locator('.form-error').first()).toContainText('заборонене слово');
  expect([...errors, ...watchErrors(P)]).toEqual([]);
});
