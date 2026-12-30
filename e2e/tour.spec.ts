import { test, expect, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Replay product tour' }).click();
}
const bubble = (page: Page) => page.locator('[data-tour-message]').last();

async function finishWelcome(page: Page) {
  for (let i = 0; i < 4; i++) {
    const welcomeBubble = page.locator('[data-tour-message]').nth(i);
    await expect(welcomeBubble).toBeVisible();
    await welcomeBubble.getByRole('button').click();
  }
  await page.getByRole('button', { name: 'Yes, show me' }).click();
}

test('welcome messages type, expand, stay visible, and can be completed early', async ({ page }) => {
  await open(page);
  await expect(page.locator('.tour-welcome-screen')).toBeVisible();
  await expect(page.locator('.tour-shade')).toHaveCount(0);
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await expect(page.locator('.tour-typing-indicator')).toBeVisible();
  const initial = await bubble(page).boundingBox();
  await expect(page.locator('.tour-caret')).toBeVisible();
  await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
  const grown = await page.locator('[data-tour-message]').first().boundingBox();
  expect(grown!.width).toBeGreaterThan(initial!.width);
  for (let i = 1; i < 4; i++) {
    const item = page.locator('[data-tour-message]').nth(i);
    await expect(item).toBeVisible();
    await item.getByRole('button').click();
  }
  await expect(page.locator('[data-tour-message]')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'No thanks' })).toBeVisible();
  await page.getByRole('button', { name: 'No thanks' }).click();
  await expect(page.locator('[data-tour-active]')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
});

test('guide coordinates cursor, bubble, next, previous, actual theme toggle and replay', async ({ page }) => {
  await open(page);
  await finishWelcome(page);
  await expect(page.locator('[data-tour-cursor]')).toHaveAttribute('data-phase', 'explain');
  await expect(page.locator('[data-tour-spotlight]')).toBeVisible();
  const tile = await page.locator('[data-tour="overview-metrics"]').boundingBox();
  const spotlight = await page.locator('[data-tour-spotlight]').boundingBox();
  expect(spotlight!.width).toBeGreaterThanOrEqual(tile!.width);
  expect(spotlight!.height).toBeGreaterThanOrEqual(tile!.height);
  await expect(page.getByText('Tap anywhere to continue')).toBeVisible();
  await expect(bubble(page)).toHaveAttribute('data-phase', /indicator|typing/);
  await page.getByRole('button', { name: 'Continue tour' }).click();
  await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
  await expect(page.getByText('Step 1 of 5')).toBeAttached();
  const box = await bubble(page).boundingBox(), viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
  await page.locator('.tour-tap-surface').click({position:{x:5,y:5}});
  await expect(page.getByText('Step 2 of 5')).toBeAttached();
  await expect(bubble(page)).toBeVisible();
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByText('Step 1 of 5')).toBeAttached();
  await expect(bubble(page)).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await bubble(page).getByRole('button').click();
    await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
    await page.getByRole('button', { name: 'Continue tour' }).click();
    await expect(page.locator('[data-tour-cursor]')).toHaveAttribute('data-phase', 'explain');
  }
  await expect(page.locator('.dashboard-shell')).toHaveClass(/dark/);
  await bubble(page).getByRole('button').click();
  await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
  await page.getByRole('button', { name: 'Continue tour' }).click();
  await expect(page.locator('[data-tour-cursor]')).toHaveAttribute('data-phase', 'explain');
  await bubble(page).getByRole('button').click();
  await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
  const narrow = page.viewportSize()!.width <= 760;
  await expect(page.locator('.sidebar')).toHaveClass(narrow ? /mobile-open/ : /collapsed/);
  await page.getByRole('button', { name: 'Finish tour' }).click();
  await expect(page.locator('[data-tour-active]')).toHaveCount(0);
  await open(page);
  await expect(page.locator('[data-tour-welcome]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-tour-active]')).toHaveCount(0);
});

test('reduced motion reveals complete messages immediately and actual controls still work', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('[data-tour-message][data-phase="done"]')).toHaveCount(4);
  await expect(page.locator('.tour-typing-indicator')).toHaveCount(0);
  await page.getByRole('button', { name: 'Yes, show me' }).click();
  await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
});

test.describe('authenticated owner walkthrough', () => {
  const storageState = process.env.RENTPING_OWNER_STORAGE_STATE;
  test.use({ storageState });
  test.skip(!storageState, 'Set RENTPING_OWNER_STORAGE_STATE to an authenticated development-only Playwright storage state.');
  test('navigates through real owner pages without mutating rental records', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);
    if (!(await page.locator('[data-tour-welcome]').isVisible())) {
      await page.getByRole('button', { name: 'Replay product tour' }).click();
    }
    await finishWelcome(page);
    for (const [index, route] of ['/dashboard', '/dashboard/properties', '/dashboard/units', '/dashboard/tenants', '/dashboard/settings'].entries()) {
      await expect(page).toHaveURL(new RegExp(route + '$'));
      await expect(page.locator('[data-tour-cursor]')).toHaveAttribute('data-phase', 'explain', { timeout: 15000 });
      await expect(page.getByText(`Step ${index + 1} of 7`)).toBeAttached();
      const target = page.locator('[data-tour="' + ['overview-metrics','property-form-heading','unit-form-heading','invite-tenant-panel','settings-heading'][index] + '"]');
      const targetBox = await target.boundingBox();
      const highlightBox = await page.locator('[data-tour-spotlight]').boundingBox();
      expect(highlightBox!.width).toBeGreaterThanOrEqual(targetBox!.width);
      expect(highlightBox!.height).toBeGreaterThanOrEqual(targetBox!.height);
      if (page.viewportSize()!.height >= 800 && page.viewportSize()!.width <= 760 && (index === 1 || index === 2)) {
        const nav = await page.locator('[data-tour-controls]').boundingBox();
        expect(targetBox!.y + targetBox!.height).toBeLessThan(nav!.y);
      }
      await bubble(page).getByRole('button').click();
      await expect(bubble(page)).toHaveAttribute('data-phase', 'done');
      if (index < 4) await page.getByRole('button', { name: 'Continue tour' }).click();
    }
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.locator('[data-tour-active]')).toHaveCount(0);
  });
});
