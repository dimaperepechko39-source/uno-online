import { readFileSync } from 'node:fs';
import { expect, type Browser, type Page } from '@playwright/test';
import { E2E_SERVER_LOG } from '../playwright.config';

export const PASSWORD = 'secret-pass-123';

let counter = 0;
/** A nickname and email that are unique within this test run. */
export function uniqueUser(prefix: string) {
  counter++;
  const nick = `${prefix}${Date.now().toString(36).slice(-4)}${counter}`;
  return { nick, email: `${nick.toLowerCase()}@example.com` };
}

/** The last verification link the server "sent" to this address (printed in its log). */
export async function verificationLink(email: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const log = readFileSync(E2E_SERVER_LOG, 'utf8');
    const block = log.split('===== EMAIL').filter((b) => b.includes(`To: ${email}`)).at(-1);
    const link = block?.match(/https?:\/\/\S+\/api\/auth\/verify-email\S+/)?.[0];
    if (link) return link;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No verification email for ${email}`);
}

/** Collects page errors so a test can assert there were none. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // Resources blocked in sandboxes (e.g. analytics) are not app errors.
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
  });
  return errors;
}

/** Registers, confirms the email and leaves the user signed in, in a fresh browser context. */
export async function signUp(browser: Browser, email: string, nick: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/uk/register');
  await page.fill('input[name=nickname]', nick);
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', PASSWORD);
  await page.fill('input[name=password2]', PASSWORD);
  await page.click('button.btn-primary');
  await expect(page.locator('.notice')).toBeVisible();
  await page.goto(await verificationLink(email));
  await expect(page).toHaveURL(/\/uk\/profile/);
  return page;
}

/** Signs in the admin (from ADMIN_EMAILS), creating the account the first time. */
export async function signInAdmin(browser: Browser, email: string): Promise<Page> {
  const page = await signIn(browser, email);
  if (!page.url().includes('/login')) return page;
  await page.context().close();
  return signUp(browser, email, 'AdminE2E');
}

export async function signIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/uk/login');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', PASSWORD);
  await page.click('button.btn-primary');
  await Promise.race([page.waitForURL((u) => !u.pathname.endsWith('/login')), page.locator('.form-error').waitFor()]);
  return page;
}

/** Plays one step for this player if it is their turn (or a choice is waiting). Returns false when the game is over. */
export async function playStep(page: Page): Promise<boolean> {
  if (await page.locator('.result').count()) return false;
  const color = page.locator('.color-choice').first();
  if (await color.count()) return void (await color.click()), true;
  // Never the result window's buttons (they leave the game).
  const modal = page.locator('.modal:not(:has(.result)) .btn-primary').first();
  if (await modal.count()) return void (await modal.click()), true;
  if (!(await page.locator('.hand.my-turn').count())) return true;
  const uno = page.locator('.btn-uno:not(:disabled)');
  if (await uno.count()) await uno.click();
  const card = page.locator('.hand-card.playable').first();
  if (await card.count()) return void (await card.click()), true;
  const deck = page.locator('.deck:not(:disabled)');
  if (await deck.count()) return void (await deck.click()), true;
  const keep = page.locator('.actions .btn', { hasText: /Залишити карту|Keep/ });
  if (await keep.count()) await keep.first().click();
  return true;
}
