import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import enderecoDoWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { acharCodigos, type CodigoNaImagem } from './codigos';
import { juntarPedacos } from './juntar';
import type { Trecho } from './tipos';

pdfjs.GlobalWorkerOptions.workerSrc = enderecoDoWorker;

/** Um leitor só para todos os arquivos: depois de carregado, a página funciona até sem internet. */
const leitor = new pdfjs.PDFWorker();

export const LIMITE_MB = 20;
const LIMITE_PAGINAS = 4;
/** Largura em que as barras de um boleto A4 ficam com pelo menos três pontos por traço. */
const LARGURA_DE_LEITURA = 2200;
const MAIOR_LADO_DA_FOTO = 3000;

export class ErroDeLeitura extends Error {}

export interface Folha {
  imagem: HTMLCanvasElement | HTMLImageElement;
  /** Tamanho da página nas medidas dos trechos. */
  largura: number;
  altura: number;
  trechos: Trecho[];
  codigos: CodigoNaImagem[];
}

/** Pede a senha do PDF. Devolver undefined é desistir. */
export type PedirSenha = (errou: boolean) => Promise<string | undefined>;

const pasta = (nome: string) => new URL(`${import.meta.env.BASE_URL}pdfjs/${nome}/`, document.baseURI).href;

async function lerTexto(pagina: PDFPageProxy, indice: number): Promise<Trecho[]> {
  const visao = pagina.getViewport({ scale: 1 });
  const conteudo = await pagina.getTextContent();
  const pedacos: Trecho[] = [];
  for (const item of conteudo.items) {
    if (!('str' in item)) continue;
    const [a, b, c, d, e, f] = pdfjs.Util.transform(visao.transform, item.transform) as number[];
    const altura = Math.hypot(c!, d!) || Math.hypot(a!, b!);
    pedacos.push({ texto: item.str, pagina: indice, x: e!, y: f! - altura * 0.82, largura: item.width, altura });
  }
  return juntarPedacos(pedacos);
}

export async function abrirPdf(dados: ArrayBuffer, pedirSenha: PedirSenha): Promise<Folha[]> {
  const tarefa = pdfjs.getDocument({
    data: new Uint8Array(dados),
    worker: leitor,
    standardFontDataUrl: pasta('standard_fonts'),
    cMapUrl: pasta('cmaps'),
    wasmUrl: pasta('wasm'),
    cMapPacked: true,
    enableXfa: false,
    verbosity: 0,
  });
  let desistiu = false;
  tarefa.onPassword = (enviar: (senha: string) => void, motivo: number) => {
    void pedirSenha(motivo === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((senha) => {
      if (senha !== undefined) return enviar(senha);
      desistiu = true;
      void tarefa.destroy();
    });
  };

  let documento: PDFDocumentProxy;
  try {
    documento = await tarefa.promise;
  } catch {
    if (!desistiu) void tarefa.destroy();
    throw new ErroDeLeitura(
      desistiu
        ? 'Sem a senha não dá para abrir. Se preferir, tire um print do boleto e solte aqui.'
        : 'Não consegui abrir este PDF. Baixe o boleto de novo ou tire um print dele e solte aqui.',
    );
  }

  try {
    const folhas: Folha[] = [];
    for (let i = 0; i < Math.min(documento.numPages, LIMITE_PAGINAS); i++) {
      const pagina = await documento.getPage(i + 1);
      const { width, height } = pagina.getViewport({ scale: 1 });
      const viewport = pagina.getViewport({ scale: LARGURA_DE_LEITURA / width });
      const imagem = document.createElement('canvas');
      imagem.width = Math.round(viewport.width);
      imagem.height = Math.round(viewport.height);
      const [trechos] = await Promise.all([lerTexto(pagina, i), pagina.render({ canvas: imagem, viewport }).promise]);
      folhas.push({ imagem, largura: width, altura: height, trechos, codigos: await acharCodigos(imagem) });
    }
    return folhas;
  } finally {
    void tarefa.destroy();
  }
}

export async function abrirFoto(arquivo: Blob): Promise<Folha[]> {
  let foto: ImageBitmap;
  try {
    foto = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new ErroDeLeitura('Não consegui abrir esta imagem. Mande em JPG, PNG ou PDF.');
  }
  const imagem = document.createElement('canvas');
  const escala = Math.min(1, MAIOR_LADO_DA_FOTO / Math.max(foto.width, foto.height));
  imagem.width = Math.round(foto.width * escala);
  imagem.height = Math.round(foto.height * escala);
  imagem.getContext('2d', { willReadFrequently: true })!.drawImage(foto, 0, 0, imagem.width, imagem.height);
  foto.close();
  return [{ imagem, largura: imagem.width, altura: imagem.height, trechos: [], codigos: await acharCodigos(imagem) }];
}
