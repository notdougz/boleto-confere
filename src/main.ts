import '@fontsource-variable/archivo/standard.css';
import exemplos from './exemplos.json';
import type { Folha } from './leitura/arquivo';
import { bancos } from './leitura/bancos';
import { lerNumeros } from './leitura/boleto';
import { comparar } from './leitura/comparar';
import { lerPapel } from './leitura/papel';
import { lerPix } from './leitura/pix';
import type { Campo, Codigo, Conferencia, Papel } from './leitura/tipos';
import { mostrarAnatomia, mostrarColados } from './ui/anatomia';
import { montarFicha } from './ui/ficha';
import { marcasDe, montarPapel } from './ui/papel';

const achar = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const cena = achar('cena');
const titulo = achar('titulo');
const resumo = achar('resumo');
const conselho = achar('conselho');
const avisos = achar('avisos');
const erro = achar('erro');
const papelNaTela = achar('papel');
const legenda = achar('legenda');
const carimbo = achar('carimbo');
const entrada = achar<HTMLInputElement>('arquivo');
const formColar = achar<HTMLFormElement>('colar');
const formSenha = achar<HTMLFormElement>('senha');
const campoCodigo = achar<HTMLTextAreaElement>('codigo');
const campoSenha = achar<HTMLInputElement>('senha-do-pdf');
const soltar = achar('soltar');

const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const inicial = { titulo: titulo.textContent!, resumo: resumo.textContent!, legenda: legenda.textContent! };

/** Os dois bancos do exemplo não existem, para ninguém conseguir pagar o boleto da demonstração. */
const bancosDoExemplo = { ...bancos, '957': 'Banco Andorinha', '968': 'Banco Jatobá' };
const codigosDoExemplo = new Set(Object.values(exemplos).flatMap((folha) => folha.codigos.map((c) => c.codigo.chave)));
/** Vale também para quem testa com um print do exemplo ou com os números dele. */
const ehDoExemplo = (codigos: Codigo[], papel?: Papel) =>
  papel?.texto.includes('BOLETO INVENTADO PARA DEMONSTRACAO') || codigos.some((c) => codigosDoExemplo.has(c.chave));
const tabelaPara = (codigos: Codigo[], papel?: Papel) => (ehDoExemplo(codigos, papel) ? bancosDoExemplo : bancos);

interface Aberto {
  folhas: Folha[];
  codigos: Codigo[];
  papel?: Papel;
  respostas: Partial<Record<Campo['id'], boolean>>;
  deExemplo: boolean;
}

let aberto: Aberto | undefined;
let rodada = 0;

const carregarLeitor = () => import('./leitura/arquivo');

const paragrafo = (texto: string, forte?: string) => {
  const p = document.createElement('p');
  const [antes, depois] = texto.split('{}');
  p.append(antes!);
  if (forte && depois !== undefined) {
    const b = document.createElement('strong');
    b.textContent = forte;
    p.append(b, depois);
  }
  return p;
};

/** Só código com defeito, sem papel para comparar: o motivo basta, não tem o que perguntar. */
const soOMotivo = ({ veredito, campos }: Conferencia) =>
  veredito === 'nao-bate' && campos.some((c) => c.estado === 'pergunta') && !campos.some((c) => c.estado === 'difere');

function dizer(conferencia: Conferencia): { titulo: string; resumo: string; conselho: Node[] } {
  const { veredito, recebedor, codigos, campos } = conferencia;
  const soPix = codigos.every((c) => c.origem === 'pix');
  if (veredito === 'nao-bate') {
    return {
      titulo: soOMotivo(conferencia) ? 'Tem algo errado neste código. Não pague ainda.' : 'Não bate. Não pague ainda.',
      resumo: soOMotivo(conferencia) ? '' : 'O banco vai obedecer ao código, não ao papel.',
      conselho: [
        paragrafo(
          'Pegue a cobrança de novo no site ou no aplicativo oficial da empresa. Não use o telefone nem o link que vieram nesta.',
        ),
      ],
    };
  }
  if (veredito === 'olhe') {
    return {
      titulo: 'Agora olhe o papel',
      resumo: 'Isto é o que o código paga. Diga se no papel está igual.',
      conselho: [],
    };
  }
  const quem = campos.find((c) => c.id === 'quem');
  const nome = (recebedor ?? (quem?.estado === 'app' ? undefined : quem?.codigo))?.replace(/\.$/, '');
  return {
    titulo: soPix ? 'O papel e o Pix batem' : 'O papel e o código batem',
    resumo:
      quem?.estado !== 'bate'
        ? 'Falta só o nome, e quem mostra é o app do seu banco.'
        : soPix
          ? 'O nome também. Confira de novo no app antes de confirmar.'
          : 'No Pix, o nome também. Nas barras não vem nome: quem mostra é o app do seu banco.',
    conselho: [
      nome
        ? paragrafo('Antes de confirmar, tem que aparecer {}. Se aparecer outro nome, pare.', nome)
        : paragrafo('Antes de confirmar, tem que aparecer o nome da empresa que você conhece. Se aparecer outro, pare.'),
      paragrafo('Um boleto falso por inteiro também bate aqui. É o nome que desempata.'),
    ],
  };
}

const CARIMBOS: Record<Conferencia['veredito'], string> = {
  'nao-bate': 'Não bate',
  bate: 'Bate',
  olhe: '',
  'sem-codigo': '',
};

function mostrar(animar: boolean) {
  if (!aberto) return;
  const { codigos, papel, respostas, deExemplo, folhas } = aberto;
  const conferencia = comparar({ codigos, papel, respostas, tabela: tabelaPara(codigos, papel) });

  cena.dataset.estado = deExemplo ? 'exemplo' : 'resultado';
  cena.dataset.veredito = conferencia.veredito;
  const fala = dizer(conferencia);
  titulo.textContent = deExemplo ? inicial.titulo : fala.titulo;
  resumo.textContent = deExemplo ? inicial.resumo : fala.resumo;
  conselho.replaceChildren(...fala.conselho);
  conselho.hidden = deExemplo || fala.conselho.length === 0;
  avisos.replaceChildren(
    ...conferencia.avisos.map((aviso) => {
      const item = document.createElement('li');
      const nome = document.createElement('strong');
      nome.textContent = aviso.titulo;
      item.append(nome, ` ${aviso.detalhe}`);
      item.className = aviso.grave ? 'grave' : 'leve';
      return item;
    }),
  );
  achar('ficha').hidden = soOMotivo(conferencia);
  avisos.hidden = deExemplo || conferencia.avisos.length === 0;
  carimbo.textContent = CARIMBOS[conferencia.veredito];
  achar('escolher').textContent = deExemplo ? 'Conferir meu boleto' : 'Conferir outro';
  achar('voltar').hidden = deExemplo;
  achar('trocar-exemplo').hidden = !deExemplo;
  achar('trocar-exemplo').textContent = conferencia.veredito === 'bate' ? 'Ver um que não bate' : 'Ver um que bate';

  montarFicha(achar('diz'), achar('paga'), conferencia, (id, igual) => {
    respostas[id] = igual;
    mostrar(false);
    achar('diz').querySelector<HTMLButtonElement>('.respostas button')?.focus();
  });

  const boleto = codigos.find((c) => c.origem !== 'pix');
  // Conta de luz e imposto guardam o valor em outro lugar: ali esta dica não vale.
  achar('no-olho').hidden = !boleto?.banco || folhas.length === 0;
  achar('de-qual').textContent = deExemplo ? 'No exemplo lá de cima:' : 'No seu:';
  if (boleto) mostrarAnatomia(achar('anatomia'), boleto.chave);

  if (folhas.length > 0) {
    montarPapel(papelNaTela, folhas, marcasDe(folhas, conferencia, papel?.numeros?.trechos));
    legenda.textContent = deExemplo
      ? conferencia.veredito === 'bate'
        ? 'Neste, o papel e o código dizem o mesmo.'
        : inicial.legenda
      : conferencia.veredito === 'nao-bate'
        ? 'Em rosa, o que não bate.'
        : 'O seu boleto, aberto só aqui no seu aparelho.';
  } else {
    const numeros = document.createElement('p');
    numeros.className = 'anatomia solta';
    if (boleto) mostrarColados(numeros, boleto);
    else numeros.textContent = codigos[0]?.chave ?? '';
    papelNaTela.replaceChildren(numeros);
    legenda.textContent = boleto ? 'Os números que você colou.' : 'O Pix que você colou.';
  }
  if (!deExemplo && ehDoExemplo(codigos, papel)) legenda.textContent = 'Este é o nosso exemplo: empresa e bancos inventados.';

  cena.classList.remove('animar');
  if (animar && !semMovimento.matches) {
    void cena.offsetWidth;
    cena.classList.add('animar');
  }
}

function abrir(novo: Aberto) {
  aberto = novo;
  fecharFormularios();
  mostrar(true);
  if (novo.deExemplo) return;
  titulo.focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: semMovimento.matches ? 'auto' : 'smooth' });
}

function reclamar(texto: string) {
  erro.textContent = texto && cena.dataset.estado === 'resultado' ? `${texto} O resultado na tela é do anterior.` : texto;
  erro.hidden = !texto;
}

function fecharFormularios() {
  reclamar('');
  formColar.hidden = true;
  formSenha.hidden = true;
  achar('abrir-colar').setAttribute('aria-expanded', 'false');
}

/** Junta o que veio das imagens com o que está escrito. O mesmo código nunca entra duas vezes. */
function reunirCodigos(folhas: Folha[], papel: Papel): Codigo[] {
  const daImagem = folhas.flatMap((f) => f.codigos.map((c) => c.codigo));
  const codigos: Codigo[] = [];
  const barras = daImagem.filter((c) => c.origem === 'barras');
  const numeros = papel.numeros && lerNumeros(papel.numeros.valor);
  const escolhida = barras.find((b) => b.chave === numeros?.chave) ?? barras[0];
  if (escolhida) codigos.push(escolhida);
  if (numeros) codigos.push(numeros);
  const pix = daImagem.find((c) => c.origem === 'pix') ?? (papel.pixEscrito && lerPix(papel.pixEscrito.valor));
  if (pix) codigos.push(pix);
  return codigos;
}

function pedirSenha(errou: boolean): Promise<string | undefined> {
  achar('pergunta-da-senha').textContent = errou
    ? 'Não abriu. Tente os 3, 4, 5 ou 6 primeiros números do CPF de quem paga.'
    : 'Este PDF tem senha. Costuma ser o começo do CPF de quem paga.';
  campoSenha.value = '';
  formSenha.hidden = false;
  cena.classList.remove('abrindo');
  campoSenha.focus();
  return new Promise((pronto) => {
    const fim = new AbortController();
    const responder = (senha?: string) => {
      fim.abort();
      formSenha.hidden = true;
      if (senha !== undefined) cena.classList.add('abrindo');
      pronto(senha);
    };
    formSenha.addEventListener(
      'submit',
      (e) => {
        e.preventDefault();
        if (campoSenha.value) responder(campoSenha.value);
      },
      { signal: fim.signal },
    );
    achar('sem-senha').addEventListener('click', () => responder(), { signal: fim.signal });
    addEventListener('outro-boleto', () => responder(), { signal: fim.signal });
  });
}

async function lerArquivo(dados: Blob, ehPdf: boolean) {
  dispatchEvent(new Event('outro-boleto'));
  const minhaRodada = ++rodada;
  const { abrirPdf, abrirFoto, ErroDeLeitura } = await carregarLeitor();
  const folhas = ehPdf ? await abrirPdf(await dados.arrayBuffer(), pedirSenha) : await abrirFoto(dados);
  if (minhaRodada !== rodada) return;
  const trechos = folhas.flatMap((f) => f.trechos);
  const papel = lerPapel(trechos, tabelaPara([], lerPapel(trechos)));
  const codigos = reunirCodigos(folhas, papel);
  if (codigos.length === 0)
    throw new ErroDeLeitura(
      ehPdf
        ? 'Não achei código de barras nem Pix neste PDF. Se ele tiver os números, copie e use "Colar o código".'
        : 'Não achei o código nesta foto. Chegue mais perto, com luz e as barras inteiras, ou cole os números.',
    );
  abrir({ folhas, codigos, papel, respostas: {}, deExemplo: false });
}

async function receber(arquivo: File | undefined) {
  if (!arquivo) return;
  fecharFormularios();
  const ehPdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name);
  cena.classList.add('abrindo');
  try {
    const { LIMITE_MB } = await carregarLeitor();
    if (!ehPdf && !arquivo.type.startsWith('image/')) return reclamar('Mande o boleto em PDF, foto ou print.');
    if (arquivo.size > LIMITE_MB * 1024 * 1024)
      return reclamar(`Este arquivo passa de ${LIMITE_MB} MB. Tire um print do boleto e mande o print.`);
    await lerArquivo(arquivo, ehPdf);
  } catch (e) {
    const { ErroDeLeitura } = await carregarLeitor();
    reclamar(
      e instanceof ErroDeLeitura ? e.message : 'Algo falhou ao ler este arquivo. Tire um print do boleto e tente de novo.',
    );
  } finally {
    cena.classList.remove('abrindo');
    entrada.value = '';
  }
}

function receberTexto(texto: string): boolean {
  const codigo = lerPix(texto.replace(/[\r\n]+/g, '')) ?? lerNumeros(texto);
  if (!codigo) return false;
  rodada++;
  campoCodigo.value = '';
  abrir({ folhas: [], codigos: [codigo], respostas: {}, deExemplo: false });
  return true;
}

/** O exemplo já vem lido (scripts/gerar-pronto.mjs). Assim a primeira tela não espera os leitores. */
function abrirExemplo(nome: keyof typeof exemplos = 'exemplo') {
  dispatchEvent(new Event('outro-boleto'));
  rodada++;
  cena.classList.remove('abrindo');
  const { largura, altura, trechos, codigos: lidos } = exemplos[nome];
  const imagem = new Image(largura, altura);
  imagem.src = `${import.meta.env.BASE_URL}${nome}.webp`;
  imagem.alt = 'Boleto de luz inventado, no valor de R$ 312,40';
  const folhas = [{ imagem, largura, altura, trechos, codigos: lidos as Folha['codigos'] }];
  const papel = lerPapel(trechos, bancosDoExemplo);
  abrir({ folhas, codigos: reunirCodigos(folhas, papel), papel, respostas: {}, deExemplo: true });
}

/** Lê o PDF do exemplo sem mostrar nada: os leitores ficam carregados e a página funciona até sem internet. */
async function aquecer() {
  const { abrirPdf } = await carregarLeitor();
  const resposta = await fetch(`${import.meta.env.BASE_URL}exemplo.pdf`);
  await abrirPdf(await resposta.arrayBuffer(), () => Promise.resolve(undefined));
  document.documentElement.dataset.leitor = 'pronto';
}

entrada.addEventListener('change', () => void receber(entrada.files?.[0]));

achar('abrir-colar').addEventListener('click', (e) => {
  reclamar('');
  formColar.hidden = !formColar.hidden;
  (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!formColar.hidden));
  if (!formColar.hidden) campoCodigo.focus();
});
formColar.addEventListener('submit', (e) => {
  e.preventDefault();
  if (receberTexto(campoCodigo.value)) return;
  const quantos = campoCodigo.value.replace(/\D/g, '').length;
  reclamar(
    /^\s*0002/.test(campoCodigo.value)
      ? 'Este Pix veio pela metade. Copie de novo, do começo ao fim.'
      : `Boleto tem 47 números e conta tem 48. Aqui ${quantos === 1 ? 'veio 1' : `vieram ${quantos}`}.`,
  );
});
campoCodigo.addEventListener('input', () => {
  // Colou inteiro? Não precisa apertar mais nada.
  if (/^\s*000201[\s\S]*6304[0-9A-F]{4}\s*$/i.test(campoCodigo.value)) receberTexto(campoCodigo.value);
});
achar('voltar').addEventListener('click', () => abrirExemplo());
achar('trocar-exemplo').addEventListener('click', () =>
  abrirExemplo(cena.dataset.veredito === 'nao-bate' ? 'exemplo-certo' : 'exemplo'),
);

let dentro = 0;
const temArquivo = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
addEventListener('dragenter', (e) => {
  if (temArquivo(e)) soltar.hidden = ++dentro <= 0;
});
addEventListener('dragleave', (e) => {
  if (temArquivo(e)) soltar.hidden = --dentro <= 0;
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  dentro = 0;
  soltar.hidden = true;
  void receber(e.dataTransfer?.files[0]);
});
addEventListener('paste', (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  const arquivo = e.clipboardData?.files[0];
  if (arquivo) void receber(arquivo);
  else receberTexto(e.clipboardData?.getData('text') ?? '');
});

abrirExemplo();
const depoisDeAbrir = () => setTimeout(() => void aquecer().catch(() => undefined), 200);
if (document.readyState === 'complete') depoisDeAbrir();
else addEventListener('load', depoisDeAbrir, { once: true });
