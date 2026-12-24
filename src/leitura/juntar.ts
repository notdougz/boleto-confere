import type { Trecho } from './tipos';

const mesmaLinha = (a: Trecho, b: Trecho) =>
  a.pagina === b.pagina && Math.abs(a.y + a.altura - (b.y + b.altura)) < Math.min(a.altura, b.altura) * 0.4;

/**
 * O PDF guarda texto picado: às vezes uma palavra, às vezes uma letra por vez.
 * Aqui os pedaços vizinhos viram trechos de leitura, sem mudar a ordem do arquivo.
 */
export function juntarPedacos(pedacos: Trecho[]): Trecho[] {
  const trechos: Trecho[] = [];
  let espacoPendente = false;

  for (const pedaco of pedacos) {
    if (!pedaco.texto.trim()) {
      espacoPendente = true;
      continue;
    }
    const anterior = trechos.at(-1);
    const corpo = pedaco.altura || 10;
    const vao = anterior ? pedaco.x - (anterior.x + anterior.largura) : Infinity;

    if (anterior && mesmaLinha(anterior, pedaco) && vao > -corpo * 0.5 && vao < corpo * 1.1) {
      const precisaEspaco =
        (espacoPendente || vao > corpo * 0.18) && !anterior.texto.endsWith(' ') && !pedaco.texto.startsWith(' ');
      anterior.texto += (precisaEspaco ? ' ' : '') + pedaco.texto;
      anterior.largura = Math.max(anterior.largura, pedaco.x + pedaco.largura - anterior.x);
      const topo = Math.min(anterior.y, pedaco.y);
      anterior.altura = Math.max(anterior.y + anterior.altura, pedaco.y + pedaco.altura) - topo;
      anterior.y = topo;
    } else {
      trechos.push({ ...pedaco });
    }
    espacoPendente = false;
  }

  for (const trecho of trechos) trecho.texto = trecho.texto.replace(/\s+/g, ' ').trim();
  return trechos;
}

/** Agrupa os trechos que estão na mesma altura da página, da esquerda para a direita. */
export function linhasDaPagina(trechos: Trecho[]): Trecho[][] {
  const ordenados = [...trechos].sort((a, b) => a.pagina - b.pagina || a.y + a.altura - (b.y + b.altura) || a.x - b.x);
  const linhas: Trecho[][] = [];
  for (const trecho of ordenados) {
    const linha = linhas.at(-1);
    if (linha?.[0] && mesmaLinha(linha[0], trecho)) linha.push(trecho);
    else linhas.push([trecho]);
  }
  for (const linha of linhas) linha.sort((a, b) => a.x - b.x);
  return linhas;
}
