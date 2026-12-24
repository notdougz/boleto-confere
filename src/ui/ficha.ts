import type { Campo, Conferencia, Estado } from '../leitura/tipos';

const SINAIS: Record<Estado, { sinal: string; fala: string }> = {
  bate: { sinal: '=', fala: 'igual' },
  difere: { sinal: '≠', fala: 'diferente' },
  pergunta: { sinal: '?', fala: 'falta você olhar' },
  app: { sinal: '?', fala: 'o app do banco mostra' },
  vazio: { sinal: '?', fala: 'o código não diz' },
};

const criar = <K extends keyof HTMLElementTagNameMap>(nome: K, classe = '', texto = '') => {
  const elemento = document.createElement(nome);
  if (classe) elemento.className = classe;
  if (texto) elemento.textContent = texto;
  return elemento;
};

function casa(campo: Campo, texto: string | undefined, lado: 'papel' | 'código') {
  const caixa = criar('div', `casa ${campo.estado}`);
  caixa.append(criar('span', 'rotulo', campo.nome));
  const valor = criar('span', 'valor', texto ?? 'Não achei');
  if (!texto) valor.classList.add('sem');
  valor.setAttribute('aria-label', `${campo.nome} no ${lado}: ${texto ?? 'não achei'}`);
  caixa.append(valor);
  return caixa;
}

/**
 * A ficha picotada: em cima o que o papel diz, embaixo o que o código paga.
 * Quando não bate, a parte de baixo se solta e entorta.
 */
export function montarFicha(
  diz: HTMLElement,
  paga: HTMLElement,
  conferencia: Conferencia,
  responder: (id: Campo['id'], igual: boolean) => void,
) {
  diz.replaceChildren(criar('p', 'de-quem', 'O papel diz'));
  paga.replaceChildren(criar('p', 'de-quem', 'O código paga'));

  for (const campo of conferencia.campos) {
    if (campo.estado === 'pergunta') {
      const caixa = criar('div', 'casa pergunta');
      const grupo = criar('div', 'respostas');
      grupo.setAttribute('role', 'group');
      grupo.setAttribute('aria-label', `${campo.nome} no papel está igual?`);
      for (const [texto, igual] of [
        ['Igual', true],
        ['Não', false],
      ] as const) {
        const botao = criar('button', '', texto);
        botao.type = 'button';
        botao.addEventListener('click', () => responder(campo.id, igual));
        grupo.append(botao);
      }
      caixa.append(criar('span', 'rotulo', campo.nome), grupo);
      diz.append(caixa);
    } else {
      diz.append(casa(campo, campo.papel, 'papel'));
    }

    const embaixo = casa(campo, campo.codigo, 'código');
    const { sinal, fala } = SINAIS[campo.estado];
    const selo = criar('span', 'sinal', sinal);
    selo.setAttribute('role', 'img');
    selo.setAttribute('aria-label', fala);
    embaixo.prepend(selo);
    paga.append(embaixo);
  }
}
