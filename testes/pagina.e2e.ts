import { expect, test, type Page } from '@playwright/test';

const semRolarParaOLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('o exemplo mostra o papel e o código em desacordo', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#carimbo')).toHaveText('Não bate');
  await expect(page.locator('#diz')).toContainText('R$ 312,40');
  await expect(page.locator('#paga')).toContainText('R$ 2.980,00');
  await page.click('#trocar-exemplo');
  await expect(page.locator('#carimbo')).toHaveText('Bate');
  expect(await semRolarParaOLado(page)).toBe(true);
});

test('o boleto não sai do aparelho, nem com a internet desligada', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#carimbo')).toHaveText('Não bate');
  await page.waitForLoadState('networkidle');

  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(`${r.method()} ${r.url()}`));
  await context.setOffline(true);
  await page.setInputFiles('#arquivo', 'public/exemplo.pdf');

  await expect(page.locator('#titulo')).toHaveText('Não bate. Não pague ainda.');
  expect(pedidos.filter((p) => !/ (blob|data):/.test(p))).toEqual([]);
});

test('números colados: a pessoa olha o papel e responde', async ({ page }) => {
  await page.goto('/');
  await page.click('#abrir-colar');
  await page.fill('#codigo', '123');
  await page.click('#colar button');
  await expect(page.locator('#erro')).toContainText('Aqui vieram 3');
  await page.fill('#codigo', '83640000001-1 33120138000-2 81288462711-6 08013618155-1');
  await page.click('#colar button');
  await expect(page.locator('#titulo')).toHaveText('Agora olhe o papel');
  await page.getByRole('button', { name: 'Igual' }).first().click();
  await page.getByRole('button', { name: 'Não', exact: true }).click();
  await expect(page.locator('#titulo')).toHaveText('Não bate. Não pague ainda.');
  expect(await semRolarParaOLado(page)).toBe(true);
});

test('arquivo sem boleto recebe uma saída clara', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#arquivo', { name: 'conta.docx', mimeType: 'application/msword', buffer: Buffer.from('oi') });
  await expect(page.locator('#erro')).toContainText('PDF, foto ou print');
  const umPonto = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await page.setInputFiles('#arquivo', { name: 'gato.png', mimeType: 'image/png', buffer: Buffer.from(umPonto, 'base64') });
  await expect(page.locator('#erro')).toContainText('Não achei o código nesta foto');
});
