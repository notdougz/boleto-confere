import type { Folha } from '../leitura/arquivo';
import type { Conferencia, Origem, Trecho } from '../leitura/tipos';

/** Onde passar o marca-texto, de 0 a 1 em relação à página. */
interface Marca {
  pagina: number;
  x: number;
  y: number;
  largura: number;
  altura: number;
  tipo: 'difere' | 'codigo' | 'codigo culpado';
}

function marcaDoTrecho(trecho: Trecho, folha: Folha, tipo: Marca['tipo']): Marca {
  const folga = trecho.altura * 0.16;
  return {
    pagina: trecho.pagina,
    x: (trecho.x - folga) / folha.largura,
    y: (trecho.y - folga * 0.4) / folha.altura,
    largura: (trecho.largura + folga * 2) / folha.largura,
    altura: (trecho.altura + folga * 1.6) / folha.altura,
    tipo,
  };
}

export function marcasDe(folhas: Folha[], conferencia: Conferencia, numeros: Trecho[] = []): Marca[] {
  const marcas: Marca[] = [];
  const noTrecho = (trecho: Trecho, tipo: Marca['tipo']) => {
    const folha = folhas[trecho.pagina];
    if (folha) marcas.push(marcaDoTrecho(trecho, folha, tipo));
  };
  for (const campo of conferencia.campos) if (campo.estado === 'difere') campo.trechos.forEach((t) => noTrecho(t, 'difere'));
  const culpado = (origem: Origem) => conferencia.culpados.some((c) => c.origem === origem);
  if (culpado('numeros')) numeros.forEach((t) => noTrecho(t, 'difere'));
  folhas.forEach((folha, pagina) => {
    for (const { lugar, codigo } of folha.codigos)
      marcas.push({ pagina, ...lugar, tipo: culpado(codigo.origem) ? 'codigo culpado' : 'codigo' });
  });
  return marcas;
}

export function montarPapel(onde: HTMLElement, folhas: Folha[], marcas: Marca[]) {
  const elementos = folhas.map((folha, i) => {
    const pagina = document.createElement('div');
    pagina.className = 'pagina';
    pagina.append(folha.imagem);
    for (const marca of marcas.filter((m) => m.pagina === i)) {
      const risco = document.createElement('i');
      risco.className = `marca ${marca.tipo}`;
      Object.assign(risco.style, {
        left: `${marca.x * 100}%`,
        top: `${marca.y * 100}%`,
        width: `${marca.largura * 100}%`,
        height: `${marca.altura * 100}%`,
      });
      pagina.append(risco);
    }
    return pagina;
  });
  onde.replaceChildren(...elementos);

  // Página comprida: já abre na parte do boleto, não no logotipo.
  const alvo = onde.querySelector<HTMLElement>('.marca.codigo') ?? onde.querySelector<HTMLElement>('.marca');
  const dona = alvo?.parentElement;
  onde.scrollTop = 0;
  if (alvo && dona && onde.scrollHeight > onde.clientHeight + 4)
    onde.scrollTop = dona.offsetTop + alvo.offsetTop + alvo.offsetHeight + 24 - onde.clientHeight;
}
