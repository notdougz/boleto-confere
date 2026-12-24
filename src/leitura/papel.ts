import { bancos } from './bancos';
import { digitoDoBanco } from './digitos';
import { linhasDaPagina } from './juntar';
import type { Achado, Papel, Trecho } from './tipos';

export const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();

const DINHEIRO = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?!\d)/g;
const DATA = /(?<!\d)(\d{2})\/(\d{2})\/(\d{4}|\d{2})(?!\d)/g;

const ROTULO_VALOR =
  /^\W*(VALOR (DO )?DOCUMENTO|VALOR (TOTAL )?(COBRADO|A PAGAR)|TOTAL A PAGAR|VALOR (TOTAL|DA FATURA|DO BOLETO))\b/;
const ROTULO_VENCIMENTO = /^\W*(DATA (DE|DO) )?VENCIMENTO\b/;
const ROTULO_RECEBEDOR =
  /^\W*(NOME DO )?(BENEFICIARIO|CEDENTE|FAVORECIDO|RECEBEDOR)( FINAL)?\b(?!.*(AGENCIA|CODIGO|CPF|CNPJ|ENDERECO))/;

function dinheiros(trecho: Trecho): number[] {
  return [...trecho.texto.matchAll(DINHEIRO)].map((m) => Number(m[1]!.replace(/\./g, '')) * 100 + Number(m[2]));
}

function datas(trecho: Trecho): string[] {
  return [...trecho.texto.matchAll(DATA)].flatMap(([, dia, mes, ano]) => {
    const texto = `${ano!.length === 2 ? `20${ano}` : ano}-${mes}-${dia}`;
    const data = new Date(`${texto}T00:00:00Z`);
    return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto) ? [texto] : [];
  });
}

/** Cada valor diferente uma vez, com todos os lugares em que ele aparece. */
function reunir<T>(trechos: Trecho[], ler: (t: Trecho) => T[]): Achado<T>[] {
  const achados = new Map<T, Trecho[]>();
  for (const trecho of trechos) for (const valor of ler(trecho)) achados.set(valor, [...(achados.get(valor) ?? []), trecho]);
  return [...achados].map(([valor, onde]) => ({ valor, trechos: onde }));
}

/**
 * No boleto, o conteúdo fica embaixo do rótulo, dentro da mesma casa. Em conta de luz costuma ficar ao lado.
 * Devolve os candidatos do mais provável para o menos.
 */
function pertoDe(rotulo: Trecho, trechos: Trecho[]): Trecho[] {
  const base = rotulo.y + rotulo.altura;
  const distancia = (t: Trecho) => {
    if (t === rotulo || t.pagina !== rotulo.pagina) return Infinity;
    const cruza = Math.min(t.x + t.largura, rotulo.x + Math.max(rotulo.largura, 90)) - Math.max(t.x, rotulo.x) > 0;
    const abaixo = t.y + t.altura - base;
    if (cruza && abaixo > 1 && t.y - base < Math.max(rotulo.altura, t.altura) * 1.6) return abaixo;
    const mesmaAltura = Math.abs(abaixo) < Math.max(rotulo.altura, t.altura) * 0.6;
    const vao = t.x - (rotulo.x + rotulo.largura);
    return mesmaAltura && vao >= 0 && vao < 220 ? vao + 6 : Infinity;
  };
  return trechos
    .map((t) => ({ t, d: distancia(t) }))
    .filter((c) => c.d < Infinity)
    .sort((a, b) => a.d - b.d)
    .map((c) => c.t);
}

function porRotulo<T>(trechos: Trecho[], rotulo: RegExp, ler: (t: Trecho) => T[]): Achado<T> | undefined {
  const achados: Achado<T>[] = [];
  for (const trecho of trechos) {
    if (!rotulo.test(semAcento(trecho.texto))) continue;
    for (const candidato of [trecho, ...pertoDe(trecho, trechos)]) {
      const [valor] = ler(candidato);
      if (valor === undefined) continue;
      const repetido = achados.find((a) => a.valor === valor);
      if (repetido) repetido.trechos.push(candidato);
      else achados.push({ valor, trechos: [candidato] });
      break;
    }
  }
  return achados.sort((a, b) => b.trechos.length - a.trechos.length)[0];
}

function nomeDoRecebedor(trecho: Trecho): string[] {
  const texto = trecho.texto
    .replace(/^\W*(nome do )?(benefici[aá]rio|cedente|favorecido|recebedor)( final)?\s*[:-]?\s*/i, '')
    .split(/\s*(?:[-–|(,]\s*)?(?:CNPJ|CPF|\d{2}\.\d{3}\.\d{3}\/)/i)[0]!
    .replace(/[\s\-–|:]+$/, '')
    .trim();
  return /\p{L}{3}/u.test(texto) && texto.length <= 80 ? [texto] : [];
}

const NUMEROS_BOLETO = /\d{5}[.\s]?\d{5}\s{0,3}\d{5}[.\s]?\d{6}\s{0,3}\d{5}[.\s]?\d{6}\s{0,3}\d\s{0,3}\d{14}(?!\d)/;
const NUMEROS_CONTA = /(?<!\d)8\d{10}[-.\s]{0,3}\d(?:\s{0,3}\d{11}[-.\s]{0,3}\d){3}(?!\d)/;

/** A linha de números às vezes está inteira em um trecho e às vezes picada em vários, na mesma altura. */
function acharNumeros(trechos: Trecho[]): Achado<string> | undefined {
  for (const linha of linhasDaPagina(trechos)) {
    const texto = linha.map((t) => t.texto).join(' ');
    const achado = NUMEROS_BOLETO.exec(texto)?.[0] ?? NUMEROS_CONTA.exec(texto)?.[0];
    if (!achado) continue;
    const digitos = achado.replace(/\D/g, '');
    const donos = linha.filter((t) => {
      const d = t.texto.replace(/\D/g, '');
      return d.length > 0 && (digitos.includes(d) || d.includes(digitos));
    });
    return { valor: digitos, trechos: donos };
  }
  return undefined;
}

/** O Pix copia e cola quebra em várias linhas. Junta a partir do "000201" até a conta de conferência fechar o texto. */
function acharPixEscrito(trechos: Trecho[]): Achado<string> | undefined {
  const inicio = trechos.findIndex((t) => /000201/.test(t.texto));
  if (inicio < 0) return undefined;
  let texto = trechos[inicio]!.texto.slice(trechos[inicio]!.texto.indexOf('000201'));
  const usados = [trechos[inicio]!];
  for (let i = inicio + 1; !/6304[0-9A-F]{4}$/i.test(texto) && i < Math.min(trechos.length, inicio + 8); i++) {
    texto += trechos[i]!.texto;
    usados.push(trechos[i]!);
  }
  const fim = /^.*?6304[0-9A-F]{4}/i.exec(texto);
  return fim ? { valor: fim[0], trechos: usados } : undefined;
}

export function lerPapel(trechos: Trecho[], tabela: Record<string, string> = bancos): Papel {
  const visiveis = trechos.filter((t) => t.altura >= 2);
  const valorPrincipal = porRotulo(visiveis, ROTULO_VALOR, (t) => dinheiros(t).filter((v) => v > 0));
  const vencimento = porRotulo(visiveis, ROTULO_VENCIMENTO, datas);
  const recebedor = porRotulo(visiveis, ROTULO_RECEBEDOR, nomeDoRecebedor);
  const numeros = acharNumeros(visiveis);
  const pixEscrito = acharPixEscrito(visiveis);
  return {
    temTexto: visiveis.reduce((soma, t) => soma + t.texto.length, 0) > 40,
    valores: reunir(visiveis, dinheiros),
    datas: reunir(visiveis, datas),
    bancos: reunir(visiveis, (t) =>
      [...t.texto.matchAll(/(?<![\d.-])(\d{3})\s?-\s?([\dX])(?![\d.-])/gi)]
        .filter(([, numero, digito]) => tabela[numero!] && digitoDoBanco(numero!).includes(digito!.toUpperCase()))
        .map(([, numero]) => numero!),
    ),
    texto: semAcento(visiveis.map((t) => t.texto).join(' ')),
    ...(valorPrincipal && { valorPrincipal }),
    ...(vencimento && { vencimento }),
    ...(recebedor && { recebedor }),
    ...(numeros && { numeros }),
    ...(pixEscrito && { pixEscrito }),
  };
}
