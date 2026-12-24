import { modulo10, modulo11Boleto, modulo11Conta } from './digitos';
import type { Codigo, Origem } from './tipos';

const RAMOS: Record<string, string> = {
  '1': 'Prefeitura',
  '2': 'Água e esgoto',
  '3': 'Energia ou gás',
  '4': 'Telefone ou internet',
  '5': 'Órgão do governo',
  '6': 'Empresa ou carnê',
  '7': 'Multa de trânsito',
  '9': 'Uso do próprio banco',
};

const UM_DIA = 86_400_000;

/**
 * O boleto não guarda a data, guarda um contador de dias com quatro casas. Ele chegou em 9999 em 21/02/2025
 * e voltou para 1000 no dia seguinte, então cada número vale por duas datas. Fica a mais próxima de hoje.
 */
export function dataDoFator(fator: number, hoje = new Date()): string | undefined {
  if (fator < 1000) return undefined;
  const antiga = Date.UTC(1997, 9, 7) + fator * UM_DIA;
  const nova = antiga + 9000 * UM_DIA;
  const agora = hoje.getTime();
  const escolhida = Math.abs(nova - agora) < Math.abs(antiga - agora) ? nova : antiga;
  return new Date(escolhida).toISOString().slice(0, 10);
}

/** Lê os 44 números que as barras guardam. */
export function lerBarras(barras: string, origem: Origem = 'barras', hoje = new Date()): Codigo | undefined {
  if (!/^\d{44}$/.test(barras)) return undefined;

  if (barras[0] === '8') {
    const conta = '67'.includes(barras[2]!) ? modulo10 : modulo11Conta;
    const emReais = '68'.includes(barras[2]!);
    return {
      origem,
      tipo: 'conta',
      chave: barras,
      ramo: RAMOS[barras[1]!],
      ...(emReais && { valor: Number(barras.slice(4, 15)) }),
      ...(conta(barras.slice(0, 3) + barras.slice(4)) !== Number(barras[3]) && { defeito: 'o número de conferência' }),
    };
  }

  const vencimento = dataDoFator(Number(barras.slice(5, 9)), hoje);
  const valor = Number(barras.slice(9, 19));
  return {
    origem,
    tipo: 'boleto',
    chave: barras,
    banco: barras.slice(0, 3),
    ...(vencimento && { vencimento }),
    ...(valor > 0 && { valor }),
    ...(modulo11Boleto(barras.slice(0, 4) + barras.slice(5)) !== Number(barras[4]) && { defeito: 'o número de conferência' }),
  };
}

/** Lê a linha de números que a pessoa digita ou cola no banco: 47 casas no boleto, 48 na conta. */
export function lerNumeros(escrito: string, hoje = new Date()): Codigo | undefined {
  const n = escrito.replace(/\D/g, '');

  if (n.length === 48 && n[0] === '8') {
    const blocos = [0, 12, 24, 36].map((i) => n.slice(i, i + 12));
    const lido = lerBarras(blocos.map((b) => b.slice(0, 11)).join(''), 'numeros', hoje);
    if (!lido) return undefined;
    const conta = '67'.includes(n[2]!) ? modulo10 : modulo11Conta;
    const errado = blocos.findIndex((b) => conta(b.slice(0, 11)) !== Number(b[11]));
    return comBlocos(
      lido,
      blocos.map((b) => `${b.slice(0, 11)}-${b[11]}`),
      errado,
    );
  }

  if (n.length !== 47) return undefined;
  const campos = [n.slice(0, 10), n.slice(10, 21), n.slice(21, 32)];
  const livre = n.slice(4, 9) + n.slice(10, 20) + n.slice(21, 31);
  const lido = lerBarras(n.slice(0, 4) + n[32] + n.slice(33) + livre, 'numeros', hoje);
  if (!lido) return undefined;
  const errado = campos.findIndex((c) => modulo10(c.slice(0, -1)) !== Number(c.at(-1)));
  const escritos = [...campos.map((c) => `${c.slice(0, 5)}.${c.slice(5)}`), n[32]!, n.slice(33)];
  return comBlocos(lido, escritos, errado);
}

/** Guarda o que foi digitado e marca o bloco que não fecha. O valor e o vencimento não têm conta própria. */
function comBlocos(lido: Codigo, textos: string[], errado: number): Codigo {
  const defeito = errado < 0 ? lido.defeito : `o ${errado + 1}º bloco de números`;
  const suspeito = (i: number) =>
    errado < 0 ? Boolean(defeito) && lido.tipo === 'boleto' && i === textos.length - 1 : i === errado;
  return { ...lido, ...(defeito && { defeito }), blocos: textos.map((texto, i) => ({ texto, errado: suspeito(i) })) };
}

/** O caminho de volta, para mostrar em números o que as barras guardam. */
export function numerosDasBarras(barras: string): string {
  if (barras[0] === '8') {
    const conta = '67'.includes(barras[2]!) ? modulo10 : modulo11Conta;
    return [0, 11, 22, 33].map((i) => `${barras.slice(i, i + 11)}-${conta(barras.slice(i, i + 11))}`).join(' ');
  }
  const livre = barras.slice(19);
  const com = (campo: string) => campo + modulo10(campo);
  const ponto = (campo: string) => `${campo.slice(0, 5)}.${campo.slice(5)}`;
  return [
    ponto(com(barras.slice(0, 4) + livre.slice(0, 5))),
    ponto(com(livre.slice(5, 15))),
    ponto(com(livre.slice(15))),
    barras[4],
    barras.slice(5, 19),
  ].join(' ');
}
