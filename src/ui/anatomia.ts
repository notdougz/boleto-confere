import { numerosDasBarras } from '../leitura/boleto';
import type { Codigo } from '../leitura/tipos';

const pedaco = (texto: string, nome: string) => {
  const dono = document.createElement('b');
  dono.textContent = texto;
  const legenda = document.createElement('small');
  legenda.textContent = nome;
  dono.append(legenda);
  return dono;
};

/** Mostra em que pedaço da linha de números ficam o banco e o valor. */
export function mostrarAnatomia(onde: HTMLElement, barras: string) {
  const numeros = numerosDasBarras(barras);
  if (barras[0] === '8') {
    onde.textContent = numeros;
    return;
  }
  onde.replaceChildren(
    pedaco(numeros.slice(0, 3), 'banco'),
    numeros.slice(3, -14),
    numeros.slice(-14, -10),
    pedaco(numeros.slice(-10), 'valor'),
  );
}

/** Os números que a pessoa colou, do jeito que vieram. Com defeito, aponta o bloco que não fecha. */
export function mostrarColados(onde: HTMLElement, codigo: Codigo) {
  if (!codigo.blocos || !codigo.defeito) return mostrarAnatomia(onde, codigo.chave);
  onde.replaceChildren(
    ...codigo.blocos.flatMap(({ texto, errado }, i) => [i ? ' ' : '', errado ? pedaco(texto, 'confira aqui') : texto]),
  );
}
