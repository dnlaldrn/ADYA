export async function selectHeaderLanguage(page, language) {
  await page.locator('.resident-header').waitFor();
  const button = page.getByRole('button', { name: language, exact: true });
  if (!(await button.isVisible())) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await button.click();
}
