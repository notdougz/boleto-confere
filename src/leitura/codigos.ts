import { lerBarras } from './boleto';
import { lerPix } from './pix';
import type { Codigo } from './tipos';

interface Lido {
  texto: string;
  qr: boolean;
  cantos: { x: number; y: number }[];
}

/** Onde o código está, de 0 a 1 em relação à página. */
export interface Lugar {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface CodigoNaImagem {
  codigo: Codigo;
  lugar: Lugar;
}

const trabalhador = new Worker(new URL('./codigos.worker.ts', import.meta.url), { type: 'module' });
const esperando = new Map<number, (lidos: Lido[]) => void>();
let proximo = 0;

trabalhador.addEventListener('message', ({ data }: MessageEvent<{ id?: number; lidos?: Lido[] }>) => {
  if (data.id === undefined) return;
  esperando.get(data.id)?.(data.lidos ?? []);
  esperando.delete(data.id);
});

const procurar = (imagem: ImageData) =>
  new Promise<Lido[]>((pronto) => {
    const id = proximo++;
    esperando.set(id, pronto);
    trabalhador.postMessage({ id, imagem }, [imagem.data.buffer]);
  });

function lugarDe(cantos: Lido['cantos'], canvas: HTMLCanvasElement): Lugar {
  const xs = cantos.map((c) => c.x / canvas.width);
  const ys = cantos.map((c) => c.y / canvas.height);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, largura: Math.max(...xs) - x, altura: Math.max(...ys) - y };
}

function entender(lidos: Lido[], canvas: HTMLCanvasElement): CodigoNaImagem[] {
  const achados = new Map<string, CodigoNaImagem>();
  for (const { texto, qr, cantos } of lidos) {
    const codigo = qr ? lerPix(texto) : lerBarras(texto);
    // Barras lidas pela metade somem aqui: sem 44 números e a conta fechando, não é boleto.
    if (!codigo || (!qr && codigo.defeito) || achados.has(codigo.chave)) continue;
    achados.set(codigo.chave, { codigo, lugar: lugarDe(cantos, canvas) });
  }
  return [...achados.values()];
}

const LARGURA_AMPLIADA = 3200;

/** Print de celular tem barras finas demais e foto tem sombra: amplia e puxa o contraste. */
function realcar(original: HTMLCanvasElement): HTMLCanvasElement {
  const vezes = Math.max(1, Math.min(2.5, LARGURA_AMPLIADA / Math.max(original.width, original.height)));
  const copia = document.createElement('canvas');
  copia.width = Math.round(original.width * vezes);
  copia.height = Math.round(original.height * vezes);
  const pincel = copia.getContext('2d', { willReadFrequently: true })!;
  pincel.imageSmoothingQuality = 'high';
  pincel.drawImage(original, 0, 0, copia.width, copia.height);
  const imagem = pincel.getImageData(0, 0, copia.width, copia.height);
  const { data } = imagem;
  for (let i = 0; i < data.length; i += 4) {
    const luz = data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11;
    data[i] = data[i + 1] = data[i + 2] = (luz - 128) * 1.6 + 128;
  }
  pincel.putImageData(imagem, 0, 0);
  return copia;
}

const lerCanvas = async (canvas: HTMLCanvasElement) => {
  const pincel = canvas.getContext('2d', { willReadFrequently: true })!;
  return entender(await procurar(pincel.getImageData(0, 0, canvas.width, canvas.height)), canvas);
};

/** Tenta a imagem como veio. Se as barras não apareceram, tenta de novo com ela realçada. */
export async function acharCodigos(canvas: HTMLCanvasElement): Promise<CodigoNaImagem[]> {
  const achados = await lerCanvas(canvas);
  if (achados.some((a) => a.codigo.origem === 'barras')) return achados;
  const outros = await lerCanvas(realcar(canvas));
  return [...achados, ...outros.filter((o) => !achados.some((a) => a.codigo.chave === o.codigo.chave))];
}
