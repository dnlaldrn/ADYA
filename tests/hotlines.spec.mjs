import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

async function openSupport(page) {
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Details: Flood' }).click();
}

test('local contacts, referrals, search, provenance, dial links and keyboard categories', async ({ page }) => {
  await page.route('https://photon.komoot.io/reverse?**', route => route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state: 'Batangas', city: 'Lian', district: 'San Juan' } }] } }));
  await openSupport(page);
  const directory = page.locator('.hotline-directory');
  await expect(directory.getByText('Lian, Batangas', { exact: true })).toBeVisible();
  await expect(directory.locator('.hotline-category')).toHaveCount(4);
  const emergency = directory.locator('.hotline-category').first();
  await emergency.locator(':scope > summary').focus();
  await page.keyboard.press('Enter');
  await expect(emergency).toHaveAttribute('open', '');
  await expect(emergency.getByText(/Poster-listed referral · Nasugbu/)).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Search hotlines' });
  await search.fill('0965 210 5769');
  await expect(directory.getByText('1 matching contacts')).toBeVisible();
  await expect(directory.locator('a[href="tel:+639652105769"]').first()).toBeVisible();
  await directory.getByText('Contact details & sources').first().click();
  await expect(directory.getByText(/Supplied contact/).first()).toBeVisible();
  await search.fill('San Juan');
  await expect(directory.getByText('0 matching contacts')).toBeVisible();
  await directory.locator('.hotline-category > summary').first().click();
  await expect(directory.getByText('No matches in this category.').first()).toBeVisible();
  await search.fill('');
  await directory.locator('.hotline-category > summary').nth(1).click();
  await expect(directory.locator('a[href^="sms:"]')).toBeVisible();
});

test('failed lookup retries and outside Batangas excludes provincial and local contacts', async ({ page }) => {
  let calls = 0;
  await page.route('https://photon.komoot.io/reverse?**', route => {
    calls++;
    return calls === 1 ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state: 'Laguna', city: 'San Juan' } }] } });
  });
  await openSupport(page);
  await page.getByRole('button', { name: 'Retry location lookup' }).click();
  await expect(page.getByText('Outside Batangas · National hotlines only.')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search hotlines' }).fill('Batangas');
  await expect(page.getByText('0 matching contacts')).toBeVisible();
});

test('mobile directory keeps phone links readable and translates controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://photon.komoot.io/reverse?**', route => route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state: 'Batangas', city: 'San Jose' } }] } }));
  await openSupport(page);
  await expect(page.getByText('San Jose, Batangas', { exact: true })).toBeVisible();
  for (const summary of await page.locator('.hotline-category > summary').all()) await summary.click();
  const phone = page.locator('a[href="tel:+639171735818"]').first();
  await expect(phone).toBeVisible();
  const box = await phone.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await selectHeaderLanguage(page, 'Filipino');
  await expect(page.getByRole('combobox', { name: 'Lungsod / bayan', exact: true })).toBeVisible();
  await expect(page.getByText('Tulong sa paglikas', { exact: true })).toBeVisible();
});

test('San Pascual town feature without a city field shows its local hotlines', async ({ page }) => {
  await page.route('https://photon.komoot.io/reverse?**', route => route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state: 'Batangas', type: 'city', osm_key: 'place', osm_value: 'town', name: 'San Pascual' } }] } }));
  await openSupport(page);
  await expect(page.getByText('San Pascual, Batangas', { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search hotlines' }).fill('0928 521 5113');
  await expect(page.getByText('1 matching contacts')).toBeVisible();
  await expect(page.locator('a[href="tel:+639285215113"]').first()).toBeVisible();
});
