/** Um pedaço de texto como o PDF guarda: o que está escrito e onde. Medidas em pontos, com o zero no alto da página. */
export interface Trecho {
  texto: string;
  pagina: number;
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface Pagina {
  largura: number;
  altura: number;
}

export type Origem = 'barras' | 'numeros' | 'pix';

/** O que um código manda pagar. Dinheiro sempre em centavos, data sempre como AAAA-MM-DD. */
export interface Codigo {
  origem: Origem;
  tipo: 'boleto' | 'conta' | 'pix';
  /** Os 44 números das barras ou o texto inteiro do Pix. Serve para saber se dois códigos são o mesmo. */
  chave: string;
  valor?: number;
  vencimento?: string;
  /** Número do banco, só em boleto. */
  banco?: string;
  /** Ramo da conta, só em conta de consumo e imposto: "energia ou gás", "água", "prefeitura". */
  ramo?: string;
  /** Nome que veio escrito no Pix. Quem cria o código escreve o que quiser aqui. */
  nome?: string;
  pix?: { chave?: string; tipoDaChave?: 'cpf' | 'cnpj' | 'celular' | 'email' | 'aleatoria'; endereco?: string };
  /** As contas de conferência não fecham: número digitado errado ou código adulterado. */
  defeito?: string;
  /** Os blocos do jeito que a pessoa digitou ou colou, para apontar qual não fecha. */
  blocos?: { texto: string; errado: boolean }[];
}

export interface Achado<T> {
  valor: T;
  trechos: Trecho[];
}

/** O que está escrito para gente ler. */
export interface Papel {
  temTexto: boolean;
  valores: Achado<number>[];
  /** Os valores que estão ao lado de "valor do documento", "total a pagar" e parecidos. */
  valorPrincipal?: Achado<number>;
  datas: Achado<string>[];
  vencimento?: Achado<string>;
  bancos: Achado<string>[];
  recebedor?: Achado<string>;
  numeros?: Achado<string>;
  pixEscrito?: Achado<string>;
  /** Tudo que está escrito, sem acento e em maiúsculas, para procurar nomes. */
  texto: string;
}

/** bate: papel e código dizem o mesmo. difere: não dizem. pergunta: só a pessoa consegue olhar no papel. app: só o app do banco mostra. */
export type Estado = 'bate' | 'difere' | 'pergunta' | 'app' | 'vazio';

export interface Campo {
  id: 'valor' | 'vencimento' | 'banco' | 'quem';
  nome: string;
  papel?: string;
  codigo?: string;
  estado: Estado;
  /** Onde está no papel, para passar o marca-texto. */
  trechos: Trecho[];
}

/** O que a comparação sozinha não mostra. */
export interface Aviso {
  id: 'numeros-barras' | 'defeito' | 'banco-fora' | 'chave-pessoal' | 'sem-barras' | 'sem-valor' | 'nome-no-pix';
  titulo: string;
  detalhe: string;
  grave: boolean;
}

export interface Conferencia {
  veredito: 'nao-bate' | 'bate' | 'olhe' | 'sem-codigo';
  campos: Campo[];
  avisos: Aviso[];
  codigos: Codigo[];
  /** Os códigos que não combinam com o papel ou têm defeito, para marcar no boleto. */
  culpados: Codigo[];
  /** O nome que tem que aparecer no app do banco antes de confirmar. */
  recebedor?: string;
}
