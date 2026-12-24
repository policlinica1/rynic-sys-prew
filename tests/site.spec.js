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

test('мобильная ИИ-лаборатория располагает элементы вертикально', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();

  const controls = page.locator('#tab-ailab .controls-row').first();
  const children = controls.locator(':scope > *');
  const boxes = await children.evaluateAll(elements => elements.map(el => {
    const rect = el.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, width: rect.width };
  }));

  expect(boxes.length).toBeGreaterThanOrEqual(3);
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom - 1);
  }
  expect(boxes.every(box => box.width > 0 && box.width <= 390)).toBeTruthy();
});

test('на телефоне навигация закреплена снизу и все три раздела доступны', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.locator('.nav-links');
  const navBox = await nav.boundingBox();
  expect(navBox.y + navBox.height).toBeGreaterThanOrEqual(800);
  expect(navBox.width).toBeLessThanOrEqual(390);
  await expect(nav.locator('.nav-link')).toHaveCount(3);
  for (const tab of ['studio', 'ailab', 'hub']) {
    await nav.locator(`[data-tab="${tab}"]`).click();
    await expect(page.locator(`#tab-${tab}`)).toBeVisible();
  }
});

test('мобильное переключение вкладок не запускает тяжёлый canvas-переход', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="hub"]').click();
  await expect(page.locator('#tab-hub')).toBeVisible();
  await expect(page.locator('#tab-hub')).toHaveClass(/mobile-tab-enter/);
  await expect(page.locator('#tab-studio')).toBeHidden();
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


test('мобильная навигация остаётся внутри шапки и не перекрывает контент', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.locator('.nav-links');
  const header = page.locator('.navbar');
  const navBox = await nav.boundingBox();
  const headerBox = await header.boundingBox();
  const position = await nav.evaluate(el => getComputedStyle(el).position);
  expect(position).toBe('static');
  expect(navBox.y).toBeGreaterThanOrEqual(headerBox.y);
  expect(navBox.y + navBox.height).toBeLessThanOrEqual(headerBox.y + headerBox.height + 1);
  expect(navBox.width).toBeLessThanOrEqual(390);
});

test('мобильное переключение вкладок работает последовательно', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.nav-link[data-tab="ailab"]').click();
  await expect(page.locator('#tab-ailab')).toBeVisible();
  await expect(page.locator('#tab-studio')).toBeHidden();
  await page.locator('.nav-link[data-tab="hub"]').click();
  await expect(page.locator('#tab-hub')).toBeVisible();
  await expect(page.locator('#tab-ailab')).toBeHidden();
  await page.locator('.nav-link[data-tab="studio"]').click();
  await expect(page.locator('#tab-studio')).toBeVisible();
});
