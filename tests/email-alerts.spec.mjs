import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

const err = (status, code) => route => route.fulfill({ status, json: { error: { code } } });

async function openAlerts(page) {
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'LPA alerts', exact: true }).click();
  return page.getByRole('dialog', { name: 'LPA email alerts' });
}

test('subscribe flow', async ({ page }) => {
  let body;
  await page.route('**/api/alerts/subscribe', route => { body = route.request().postDataJSON(); return route.fulfill({ json: { ok: true } }); });
  await page.route('**/api/alerts/verify', route => route.fulfill({ json: { ok: true } }));
  const dialog = await openAlerts(page);
  await expect(dialog.getByRole('heading', { name: 'LPA email alerts' })).toBeVisible();
  await dialog.getByLabel('Email address').fill('juan@example.com');
  await dialog.getByLabel('Filipino').check();
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect.poll(() => body).toEqual({ email: 'juan@example.com', language: 'fil' });
  await dialog.getByLabel('6-digit code').fill('123456');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog.getByText("You're subscribed.")).toBeVisible();
});

test('errors inline', async ({ page }) => {
  let handler = err(400, 'invalid_params');
  await page.route('**/api/alerts/subscribe', route => handler(route));
  await page.route('**/api/alerts/verify', err(400, 'invalid_code'));
  const dialog = await openAlerts(page);
  await dialog.getByLabel('Email address').fill('juan@example');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByText('Enter an email address like juan@gmail.com.')).toBeVisible();
  handler = err(429, 'rate_limited');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByText('Too many codes requested. Try again later.')).toBeVisible();
  handler = err(503, 'alerts_unavailable');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByText("Email alerts aren't available right now. Try again later.")).toBeVisible();
  handler = err(409, 'alerts_full');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByText('Email alerts are full for now. Follow PAGASA for LPA updates.')).toBeVisible();
  handler = route => route.fulfill({ json: { ok: true } });
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await dialog.getByLabel('6-digit code').fill('000000');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog.getByText("That code didn't match.")).toBeVisible();
});

test('Filipino UI', async ({ page }) => {
  await page.goto('/?demo');
  await selectHeaderLanguage(page, 'Filipino');
  await expect(page.getByRole('button', { name: 'Mga LPA alert', exact: true })).toBeVisible();
});

test('reachable from the mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('#header-menu').getByRole('button', { name: 'LPA alerts' }).click();
  await expect(page.getByRole('heading', { name: 'LPA email alerts' })).toBeVisible();
});

test('verify uses the subscribed address, focuses code, announces status, and Change email resets', async ({ page }) => {
  let verifyBody;
  await page.route('**/api/alerts/subscribe', route => route.fulfill({ json: { ok: true } }));
  await page.route('**/api/alerts/verify', route => { verifyBody = route.request().postDataJSON(); return route.fulfill({ json: { ok: true } }); });
  const dialog = await openAlerts(page);
  const emailField = dialog.getByLabel('Email address');
  await emailField.fill('juan@example.com');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByLabel('6-digit code')).toBeFocused();
  await expect(dialog.locator('[aria-live="polite"]').getByText("We sent a 6-digit code to your email. Check spam if you don't see it.")).toBeVisible();
  await expect(emailField).not.toBeEditable();
  await dialog.getByLabel('6-digit code').fill('123456');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog.locator('[aria-live="polite"]').getByText("You're subscribed.")).toBeVisible();
  expect(verifyBody).toEqual({ email: 'juan@example.com', code: '123456' });
});

test('Change email returns to an editable email field', async ({ page }) => {
  await page.route('**/api/alerts/subscribe', route => route.fulfill({ json: { ok: true } }));
  const dialog = await openAlerts(page);
  await dialog.getByLabel('Email address').fill('juan@example.com');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog.getByLabel('Email address')).toBeEditable();
  await expect(dialog.getByLabel('Email address')).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Send code' })).toBeVisible();
  await expect(dialog.getByLabel('6-digit code')).toHaveCount(0);
});

test('Enter in the locked email field does not resubscribe', async ({ page }) => {
  let subscribes = 0, verifies = 0;
  await page.route('**/api/alerts/subscribe', route => { subscribes++; return route.fulfill({ json: { ok: true } }); });
  await page.route('**/api/alerts/verify', route => { verifies++; return route.fulfill({ json: { ok: true } }); });
  const dialog = await openAlerts(page);
  const emailField = dialog.getByLabel('Email address');
  await emailField.fill('juan@example.com');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(dialog.getByLabel('6-digit code')).toBeFocused();
  await emailField.focus();
  await page.keyboard.press('Enter');
  // A resubscribe would be requested before this later verify, so once verify is routed the count is final.
  await dialog.getByLabel('6-digit code').fill('123456');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect.poll(() => verifies).toBe(1);
  await expect(dialog.getByText("You're subscribed.")).toBeVisible();
  expect(subscribes).toBe(1);
  await emailField.focus();
  await page.keyboard.press('Enter');
  await page.evaluate(() => fetch('/api/alerts/verify', { method: 'POST', body: '{}' })); // same ordering barrier
  await expect.poll(() => verifies).toBe(2);
  expect(subscribes).toBe(1);
});

test('status messages are not styled as errors', async ({ page }) => {
  await page.route('**/api/alerts/subscribe', route => route.fulfill({ json: { ok: true } }));
  await page.route('**/api/alerts/verify', err(400, 'invalid_code'));
  const dialog = await openAlerts(page);
  const status = dialog.locator('[role="status"]');
  await dialog.getByLabel('Email address').fill('juan@example.com');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(status).toHaveText("We sent a 6-digit code to your email. Check spam if you don't see it.");
  await expect(status).not.toHaveClass(/is-error/);
  await dialog.getByLabel('6-digit code').fill('000000');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(status).toHaveText("That code didn't match.");
  await expect(status).toHaveClass(/is-error/);
});
