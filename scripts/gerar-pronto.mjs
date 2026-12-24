/**
 * Lê os dois boletos de exemplo com o mesmo leitor da página e guarda o resultado, para a primeira tela
 * não esperar os leitores de PDF e de barras, que são grandes. A comparação continua sendo feita na hora.
 * O teste "o exemplo guardado é a leitura de verdade" compara os dois.
 */
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const servidor = await createServer({ server: { port: 4190, strictPort: true }, logLevel: 'error' });
await servidor.listen();
const navegador = await chromium.launch();
const exemplos = {};
try {
  const pagina = await navegador.newPage();
  // Uma página vazia do mesmo endereço, para o leitor ter onde carregar as letras.
  await pagina.route('**/vazia', (rota) =>
    rota.fulfill({ contentType: 'text/html', body: '<!doctype html><title>vazia</title>' }),
  );
  await pagina.goto('http://localhost:4190/vazia');
  for (const nome of ['exemplo', 'exemplo-certo']) {
    const arquivo = (await readFile(`public/${nome}.pdf`)).toString('base64');
    const { folha, imagem } = await pagina.evaluate(async (base64) => {
      const { abrirPdf } = await import('/src/leitura/arquivo.ts');
      const [lida] = await abrirPdf(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer, async () => undefined);
      const menor = document.createElement('canvas');
      menor.width = 1500;
      menor.height = Math.round((1500 * lida.imagem.height) / lida.imagem.width);
      const pincel = menor.getContext('2d');
      pincel.imageSmoothingQuality = 'high';
      pincel.drawImage(lida.imagem, 0, 0, menor.width, menor.height);
      const { largura, altura, trechos, codigos } = lida;
      return { folha: { largura, altura, trechos, codigos }, imagem: menor.toDataURL('image/webp', 0.84).split(',')[1] };
    }, arquivo);
    exemplos[nome] = folha;
    await writeFile(`public/${nome}.webp`, Buffer.from(imagem, 'base64'));
  }
  const curto = (chave, valor) => (typeof valor === 'number' ? Math.round(valor * 10000) / 10000 : valor);
  await writeFile('src/exemplos.json', `${JSON.stringify(exemplos, curto, 2)}\n`);
  console.log('src/exemplos.json, public/exemplo.webp e public/exemplo-certo.webp prontos');
} finally {
  await navegador.close();
  await servidor.close();
}
