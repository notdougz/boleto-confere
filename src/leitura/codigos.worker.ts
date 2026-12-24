/** Procura barras e QR Code em uma imagem, fora da linha principal para a tela não travar. */
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import enderecoDoLeitor from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({
  overrides: { locateFile: (nome: string, pasta: string) => (nome.endsWith('.wasm') ? enderecoDoLeitor : pasta + nome) },
  fireImmediately: true,
}).then(
  () => postMessage({ pronto: true }),
  () => postMessage({ pronto: false }),
);

addEventListener('message', async ({ data }: MessageEvent<{ id: number; imagem: ImageData }>) => {
  try {
    const lidos = await readBarcodes(data.imagem, {
      formats: ['ITF', 'QRCode'],
      tryHarder: true,
      tryRotate: true,
      tryInvert: false,
      maxNumberOfSymbols: 12,
    });
    postMessage({
      id: data.id,
      lidos: lidos.map((l) => ({
        texto: l.text,
        qr: l.symbology === 'QRCode',
        cantos: [l.position.topLeft, l.position.topRight, l.position.bottomRight, l.position.bottomLeft],
      })),
    });
  } catch {
    postMessage({ id: data.id, lidos: [] });
  }
});
