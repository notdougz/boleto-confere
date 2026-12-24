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
  await expect(page.locator('html')).toHaveAttribute('data-leitor', 'pronto');

  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(`${r.method()} ${r.url()}`));
  await context.setOffline(true);
  await page.setInputFiles('#arquivo', 'public/exemplo.pdf');

  await expect(page.locator('#titulo')).toHaveText('Não bate. Não pague ainda.');
  expect(pedidos.filter((p) => !/ (blob|data):/.test(p))).toEqual([]);
});

for (const [nome, carimbo] of [
  ['exemplo', 'Não bate'],
  ['exemplo-certo', 'Bate'],
] as const) {
  test(`o exemplo guardado é a leitura de verdade: ${nome}`, async ({ page }) => {
    await page.goto('/');
    if (nome === 'exemplo-certo') await page.click('#trocar-exemplo');
    await expect(page.locator('#carimbo')).toHaveText(carimbo);
    const guardado = await page.locator('#ficha').textContent();
    const marcas = await page.locator('.marca').count();
    await page.setInputFiles('#arquivo', `public/${nome}.pdf`);
    await expect(page.locator('#legenda')).toHaveText('Este é o nosso exemplo: empresa e bancos inventados.');
    expect(await page.locator('#ficha').textContent()).toBe(guardado);
    expect(await page.locator('.marca').count()).toBe(marcas);
  });
}

test('número digitado errado: mostra o que foi colado e o bloco que não fecha', async ({ page }) => {
  await page.goto('/');
  await page.click('#abrir-colar');
  await page.fill('#codigo', '00199.04275 00290.000810 55123.400172 3 16970000031240');
  await page.click('#colar button');
  await expect(page.locator('.anatomia.solta')).toContainText('00290.000810');
  await expect(page.locator('.anatomia.solta b')).toHaveText('00290.000810confira aqui');
  await expect(page.locator('#avisos')).toContainText('Veja se está igual ao boleto');
  await page.click('#abrir-colar');
  await page.fill('#codigo', 'oi');
  await page.click('#colar button');
  await expect(page.locator('#erro')).toContainText('O resultado na tela é do anterior.');
});

test('os números do nosso exemplo não são tratados como golpe', async ({ page }) => {
  await page.goto('/');
  await page.click('#abrir-colar');
  await page.fill('#codigo', '95790.04277 00190.000810 55123.400172 2 16970000031240');
  await page.click('#colar button');
  await expect(page.locator('#titulo')).toHaveText('Agora olhe o papel');
  await expect(page.locator('#paga')).toContainText('Banco Andorinha');
  await expect(page.locator('#legenda')).toContainText('nosso exemplo');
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

test('banco que não existe: mostra o motivo, sem perguntar mais nada', async ({ page }) => {
  await page.goto('/');
  await page.click('#abrir-colar');
  await page.fill('#codigo', '96990.04272 00190.000810 55123.400172 9 16970000298000');
  await page.click('#colar button');
  await expect(page.locator('#titulo')).toHaveText('Tem algo errado neste código. Não pague ainda.');
  await expect(page.locator('#avisos')).toContainText('O banco 969 não existe');
  await expect(page.locator('#ficha')).toBeHidden();
});

test('quando bate, diz de onde veio o nome', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#arquivo', 'public/exemplo-certo.pdf');
  await expect(page.locator('#titulo')).toHaveText('O papel e o código batem');
  await expect(page.locator('#paga')).toContainText('Quem recebe no Pix');
  await expect(page.locator('#de-qual')).toHaveText('No seu:');
  await expect(page.locator('#resumo')).toContainText('Nas barras não vem nome');
  await expect(page.locator('#conselho')).toContainText('Luz do Vale Energia S.A. Se');
});
