import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';
import worker from '../dist/server/index.js';
import { localDatabase } from './local-db.mjs';

const origin = 'https://calendar.test';
const DB = localDatabase();
const env = {
  DB,
  AUTH_SECRET: 'browser-test-password-secret',
  AUTH_OWNER_CODE: 'browser-test-owner-code',
  AUTH_FRIEND_CODE: 'browser-test-friend-code',
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--disable-dev-shm-usage'],
});

async function client(id, options, invite) {
  const context = await browser.newContext({...options, serviceWorkers: 'block'});
  await context.route(origin + '/**', async (route) => {
    const incoming = route.request();
    const headers = await incoming.allHeaders();
    const response = await worker.fetch(new Request(incoming.url(), {
      method: incoming.method(), body: incoming.postData() ?? undefined, headers,
    }), env);
    await route.fulfill({
      status: response.status, headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
  await page.goto(origin);
  await page.getByRole('button', {name: 'Войти', exact: true}).waitFor();
  if (invite) {
    await page.getByRole('button', {name: 'Первый вход'}).click();
    await page.getByLabel('Код активации').fill(invite);
  }
  await page.getByLabel('Почта').fill(id + '@calendar.test');
  await page.getByLabel('Пароль').fill(id + '-private-test-password');
  await page.getByRole('button', {name: invite ? 'Активировать профиль' : 'Войти', exact: true}).click();
  await page.getByRole('heading', {name: 'Календарь', exact: true}).waitFor();
  assert.equal(await page.locator('.week-grid .day-cell').count(), 7);
  assert.equal(await page.getByLabel('Подробности дня').getByRole('heading', {name: '4 декабря', exact: true}).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  return page;
}

const visibleNav = (page) => page.locator('nav:visible');
const afterSave = (page, action) => Promise.all([
  page.waitForResponse((response) => response.url().includes('/api/days/') && response.request().method() === 'PATCH' && response.ok()),
  action(),
]);
try {
  const desktop = await client('alpha', {viewport: {width: 1440, height: 900}}, env.AUTH_OWNER_CODE);
  await desktop.getByRole('button', {name: 'Месяц', exact: true}).click();
  assert.equal(await desktop.locator('.month-grid .day-cell').count(), 35);
  await desktop.getByRole('button', {name: 'Следующий период'}).click();
  assert.match(await desktop.locator('.period-toolbar h2').innerText(), /Январь 2027/);
  await desktop.getByRole('button', {name: 'Сегодня', exact: true}).click();
  await desktop.getByRole('button', {name: 'Неделя', exact: true}).click();

  await afterSave(desktop, () => desktop.getByLabel('Тренировка выполнена').check());
  await afterSave(desktop, () => desktop.getByRole('button', {name: 'Усталость 3 из 5'}).click());
  await afterSave(desktop, () => desktop.getByLabel(/Перекус 2/).check());
  assert.equal(await desktop.getByLabel('Отмечено 1 из 6').count(), 1);
  await afterSave(desktop, () => desktop.getByLabel(/Перекус 2/).uncheck());
  await desktop.getByLabel('Часы').fill('8');
  await desktop.getByLabel('Минуты').fill('10');
  await afterSave(desktop, () => desktop.locator('[data-form=sleep]').getByRole('button', {name: 'Сохранить'}).click());
  await desktop.getByLabel('Вес, кг').fill('63,4');
  await afterSave(desktop, () => desktop.locator('[data-form=weight]').getByRole('button', {name: 'Сохранить'}).click());
  await visibleNav(desktop).getByRole('button', {name: 'Статистика'}).click();
  await desktop.getByRole('heading', {name: 'Моя статистика'}).waitFor();
  assert.equal(await desktop.locator('#weight-chart').count(), 1);
  assert.match(await desktop.locator('.weight-values').innerText(), /63,4 кг/);

  const iphone = await client('alpha', devices['iPhone 13']);
  assert.equal(await iphone.getByLabel('Тренировка выполнена').isChecked(), true);
  assert.equal(await iphone.getByLabel(/Перекус 2/).isChecked(), false);
  assert.equal(await iphone.getByText('Цель достигнута').count(), 1);
  await visibleNav(iphone).getByRole('button', {name: 'Напоминания'}).click();
  assert.match(await iphone.locator('.install-note').innerText(), /На экран Домой/);
  assert.equal(await iphone.locator('.time-chips span').count(), 5);
  assert.equal(await iphone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  const android = await client('beta', devices['Pixel 7'], env.AUTH_FRIEND_CODE);
  assert.equal(await android.getByLabel('Тренировка выполнена').isChecked(), false);
  assert.equal(await android.getByLabel('Вес, кг').inputValue(), '');
  await afterSave(android, () => android.getByLabel('Завтрак').check());
  await iphone.goto(origin);
  await iphone.getByRole('heading', {name: 'Календарь', exact: true}).waitFor();
  assert.equal(await iphone.getByLabel('Завтрак').isChecked(), false);
  await android.getByRole('button', {name: 'Следующий период'}).click();
  assert.match(await android.locator('.period-toolbar h2').innerText(), /7–13 декабря/);
  await android.getByRole('button', {name: '7 декабря, Отдых', exact: true}).click();
  assert.equal(await android.getByRole('heading', {name: 'День отдыха'}).count(), 1);
  assert.equal(await android.locator('.meal-grid input').count(), 6);

  await android.getByRole('button', {name: 'Выйти', exact: true}).click();
  await android.getByRole('button', {name: 'Войти', exact: true}).waitFor();
  assert.equal(await android.getByRole('heading', {name: 'Календарь', exact: true}).count(), 0);

  console.log('Пройдены проверки Chromium на ПК, в размере iPhone и в размере Android. Два профиля изолированы.');
} finally {
  await browser.close();
  DB.close();
}
