import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

const SEND = 'https://api.emailjs.com/api/v1.0/email/send';
const EMAIL = 'Your email (optional, so we can reply)';
const QUESTION = 'May baha ba sa Lipa?';
test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

async function openContact(page, button = 'Contact') {
  await page.goto('/?demo');
  await page.getByRole('button', { name: button, exact: true }).click();
  return page.getByRole('dialog', { name: button });
}

async function countSends(page, reply = route => route.fulfill({ status: 200, body: 'OK' })) {
  const sent = [];
  await page.route(SEND, route => { sent.push(route.request().postDataJSON()); return reply(route); });
  return sent;
}

test('sends the inquiry to EmailJS', async ({ page }) => {
  const sent = await countSends(page);
  const dialog = await openContact(page);
  await dialog.getByLabel(EMAIL).fill('juan@example.com');
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText('Sent. Thank you!')).toBeVisible();
  expect(sent).toEqual([{
    service_id: 'service_test',
    template_id: 'template_test',
    user_id: 'public_test',
    template_params: { message: QUESTION, reply_to: 'juan@example.com', language: 'en' },
  }]);
  await expect(dialog.getByLabel(EMAIL)).toHaveValue('');
  await expect(dialog.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('');
});

test('no email sends an empty reply_to', async ({ page }) => {
  const sent = await countSends(page);
  const dialog = await openContact(page);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText('Sent. Thank you!')).toBeVisible();
  expect(sent[0].template_params.reply_to).toBe('');
});

test('EmailJS refusal keeps the text', async ({ page }) => {
  await countSends(page, route => route.fulfill({ status: 400, body: 'The template ID is invalid' }));
  const dialog = await openContact(page);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText("Couldn't send. Try again later.")).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(QUESTION);
});

test('network failure keeps the text', async ({ page }) => {
  await countSends(page, route => route.abort());
  const dialog = await openContact(page);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText("Couldn't send. Try again later.")).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(QUESTION);
});

test('offline sends nothing', async ({ page }) => {
  const sent = await countSends(page);
  const dialog = await openContact(page);
  await page.context().setOffline(true);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText("You're offline. Connect to send your message.")).toBeVisible();
  expect(sent).toHaveLength(0);
  await expect(dialog.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(QUESTION);
});

test('blank message sends nothing', async ({ page }) => {
  const sent = await countSends(page);
  const dialog = await openContact(page);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill('   ');
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText('Write your message first.')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('one request while sending', async ({ page }) => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const sent = await countSends(page, async route => { await held; return route.fulfill({ status: 200, body: 'OK' }); });
  const dialog = await openContact(page);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill(QUESTION);
  const send = dialog.getByRole('button', { name: 'Send message' });
  await send.click();
  await expect(send).toBeDisabled();
  await dialog.getByLabel(EMAIL).press('Enter');
  release();
  await expect(dialog.getByText('Sent. Thank you!')).toBeVisible();
  expect(sent).toHaveLength(1);
});

test('fields are locked while sending, so text typed then is not wiped by the success clear', async ({ page }) => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await countSends(page, async route => { await held; return route.fulfill({ status: 200, body: 'OK' }); });
  const dialog = await openContact(page);
  const message = dialog.getByRole('textbox', { name: 'Message', exact: true });
  await message.fill(QUESTION);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(message).not.toBeEditable();
  await expect(dialog.getByLabel(EMAIL)).not.toBeEditable();
  release();
  await expect(dialog.getByText('Sent. Thank you!')).toBeVisible();
  await expect(message).toBeEditable();
});

test('Filipino', async ({ page }) => {
  const sent = await countSends(page);
  await page.goto('/?demo');
  await selectHeaderLanguage(page, 'Filipino');
  await page.getByRole('button', { name: 'Kontak', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Kontak' });
  await dialog.getByLabel('Mensahe', { exact: true }).fill(QUESTION);
  await dialog.getByRole('button', { name: 'Ipadala ang mensahe' }).click();
  await expect(dialog.getByText('Naipadala na. Salamat!')).toBeVisible();
  expect(sent[0].template_params.language).toBe('fil');
});
