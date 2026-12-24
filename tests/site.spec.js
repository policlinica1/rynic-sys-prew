const { test, expect } = require('@playwright/test');

test('страница запускается и имеет русскую локализацию', async ({ page }) => {
  const pageErrors = [];
  const failedLocalResponses = [];

  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith('http://127.0.0.1:4173/') && response.status() >= 400) {
      failedLocalResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/RUNIC\.SYS/i);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#tab-studio')).toBeVisible();
  await expect(page.locator('#versionSelect')).toBeVisible();
  await expect(page.locator('#loaderSelect')).toBeVisible();
  await expect(page.locator('#modsList')).toBeVisible();

  expect(failedLocalResponses, 'Локальные файлы не должны отвечать ошибкой').toEqual([]);
  expect(pageErrors, 'Не должно быть необработанных ошибок JavaScript').toEqual([]);
});

test('основная компоновка не создаёт горизонтальную прокрутку', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth
  }));

  expect(
    dimensions.document,
    `Горизонтальное переполнение: viewport=${dimensions.viewport}px, document=${dimensions.document}px`
  ).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('навигация и основные элементы доступны для нажатия', async ({ page }) => {
  await page.goto('/');
  const nav = page.locator('.nav-links .nav-link');
  await expect(nav).toHaveCount(3);
  await expect(page.getByRole('button', { name: /Студия сборки/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /ИИ-Лаборатория/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Хаб лаунчеров/ })).toBeVisible();
});

test('мобильная ИИ-лаборатория складывает поля в одну колонку', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();

  const gridColumns = await page.locator('#tab-ailab .controls-row').first().evaluate(
    element => getComputedStyle(element).gridTemplateColumns
  );
  expect(gridColumns.split(' ').length).toBe(1);

  const bounds = await page.locator('#tab-ailab .controls-row').first().boundingBox();
  expect(bounds.width).toBeLessThanOrEqual(390);
});

test('основные мобильные кнопки имеют удобную высоту для касания', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const buttons = page.locator('#tab-studio .btn, #projectTypeTabs .tab-btn, .nav-links .nav-link');
  const count = await buttons.count();

  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (await button.isVisible()) {
      const box = await button.boundingBox();
      expect(box.height, `Кнопка ${i} ниже 40px`).toBeGreaterThanOrEqual(40);
    }
  }
});
