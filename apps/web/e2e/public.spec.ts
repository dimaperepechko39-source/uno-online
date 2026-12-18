import { expect, test } from '@playwright/test';
import { playStep, watchErrors } from './helpers';

const PAGES = ['/uk', '/en', '/uk/about', '/uk/how-to-play', '/uk/rules', '/uk/faq', '/uk/cards', '/uk/contacts', '/uk/privacy', '/uk/terms', '/en/faq'];

test('public pages open with SEO tags and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  for (const path of PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator('h1').first(), path).toBeVisible();
    await expect(page.locator('link[rel=canonical]'), path).toHaveAttribute('href', new RegExp(`${path}$`));
    await expect(page.locator('meta[property="og:image"]'), path).toHaveCount(1);
    await expect(page.locator('link[hreflang="en"]'), path).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

test('sitemap, robots and 404', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/uk/about</loc>');
  expect(sitemap).not.toContain('/admin');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /uk/admin');
  expect(robots).toContain('Sitemap:');
  const res = await page.goto('/uk/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page.locator('.not-found h1')).toBeVisible();
});

test('private pages are closed', async ({ page }) => {
  // Signed out: the admin sends you to sign in first.
  await page.goto('/uk/admin');
  await expect(page).toHaveURL(/\/uk\/login/);
  await page.goto('/uk/profile');
  await expect(page).toHaveURL(/\/uk\/login/);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
});

test('demo game against bots can be played', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/uk/demo');
  await expect(page.locator('.hand')).toBeVisible();
  // Wait for our turn and make a move.
  await expect(page.locator('.hand.my-turn')).toBeVisible({ timeout: 30_000 });
  // Make moves until the turn passes to the bots.
  await expect
    .poll(async () => {
      await playStep(page);
      return page.locator('.hand.my-turn').count();
    }, { timeout: 30_000 })
    .toBe(0);
  expect(errors).toEqual([]);
});
