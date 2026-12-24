import { bancos } from './bancos';
import { dia, dinheiro } from './dizer';
import { semAcento } from './papel';
import type { Aviso, Campo, Codigo, Conferencia, Papel } from './tipos';

export interface Entrada {
  codigos: Codigo[];
  papel?: Papel | undefined;
  /** O que a pessoa respondeu olhando para o papel: true é "igual". */
  respostas?: Partial<Record<Campo['id'], boolean>>;
  tabela?: Record<string, string>;
}

const PALAVRAS_DO_RAMO: Record<string, RegExp> = {
  Prefeitura: /PREFEITURA|IPTU|MUNICIP/,
  'Água e esgoto': /AGUA|ESGOTO|SANEAMENTO/,
  'Energia ou gás': /ENERGIA|ELETRIC|KWH|\bGAS\b/,
  'Telefone ou internet': /TELEFON|INTERNET|FIBRA|CELULAR|TELECOM/,
  'Órgão do governo': /GOVERNO|RECEITA|SIMPLES NACIONAL|DARF|FGTS|INSS|SECRETARIA|FAZENDA|DETRAN/,
  'Multa de trânsito': /MULTA|INFRACAO|TRANSITO/,
};

/** Palavras que aparecem em nome de qualquer empresa e não provam nada. */
const COMUNS =
  /^(LTDA|EIRELI|COMERCIO|SERVICOS?|INDUSTRIA|EMPRESA|BRASIL|COMPANHIA|PAGAMENTOS?|INSTITUICAO|SOCIEDADE|PARA|SILVA|SANTOS|SOUZA|OLIVEIRA|PEREIRA|LIMA)$/;

/** O nome do Pix cabe em 25 letras, então chega cortado e sem acento. Basta uma palavra forte em comum. */
export function nomeEstaNoPapel(nome: string, texto: string): boolean {
  const palavras = semAcento(nome)
    .split(/[^A-Z0-9]+/)
    .filter((p) => p.length >= 3);
  const fortes = palavras.filter((p) => !COMUNS.test(p));
  if (fortes.length === 0) return palavras.length > 0 && texto.includes(palavras.join(' '));
  return fortes.some((p) => new RegExp(`(?<![A-Z0-9])${p}`).test(texto));
}

const unicos = <T>(lista: T[]) => [...new Set(lista)];

export function comparar({ codigos, papel, respostas = {}, tabela = bancos }: Entrada): Conferencia {
  if (codigos.length === 0) return { veredito: 'sem-codigo', campos: [], avisos: [], codigos, culpados: [] };

  const lido = papel?.temTexto ? papel : undefined;
  const barras = codigos.find((c) => c.origem === 'barras');
  const numeros = codigos.find((c) => c.origem === 'numeros');
  const pix = codigos.find((c) => c.origem === 'pix');
  const boletos = [barras, numeros].filter((c) => c !== undefined);
  const campos: Campo[] = [];
  const avisos: Aviso[] = [];
  const culpados = new Set<Codigo>();
  const culpar = (lista: Codigo[]) => lista.forEach((c) => culpados.add(c));

  /** Sem texto para ler, quem olha o papel é a pessoa. */
  const perguntar = (id: Campo['id'], nome: string, codigo: string): Campo => {
    const resposta = respostas[id];
    if (resposta === undefined) return { id, nome, codigo, estado: 'pergunta', trechos: [] };
    return { id, nome, codigo, papel: resposta ? 'Igual' : 'Diferente', estado: resposta ? 'bate' : 'difere', trechos: [] };
  };

  // Valor
  const comValor = codigos.filter((c) => c.valor !== undefined);
  if (comValor.length === 0) {
    const principal = lido?.valorPrincipal;
    campos.push({
      id: 'valor',
      nome: 'Valor',
      codigo: 'Você digita na hora',
      estado: 'vazio',
      trechos: [],
      ...(principal && { papel: dinheiro(principal.valor) }),
    });
    avisos.push({
      id: 'sem-valor',
      titulo: 'O código não traz valor',
      detalhe: 'O banco vai pedir para você digitar. Use o valor que está no papel.',
      grave: false,
    });
  } else {
    const fora = lido ? comValor.filter((c) => !lido.valores.some((v) => v.valor === c.valor)) : [];
    const paga = unicos((fora.length ? fora : comValor).map((c) => c.valor!));
    const codigo = paga.map(dinheiro).join(' ou ');
    if (!lido || lido.valores.length === 0 || (fora.length > 0 && !lido.valorPrincipal)) {
      campos.push(perguntar('valor', 'Valor', codigo));
    } else {
      culpar(fora);
      const achado = fora.length ? lido.valorPrincipal! : lido.valores.find((v) => v.valor === paga[0])!;
      campos.push({
        id: 'valor',
        nome: 'Valor',
        papel: dinheiro(achado.valor),
        codigo,
        estado: fora.length ? 'difere' : 'bate',
        trechos: achado.trechos,
      });
    }
  }

  // Vencimento
  const comData = boletos.filter((c) => c.vencimento);
  if (comData.length > 0) {
    const fora = lido ? comData.filter((c) => !lido.datas.some((d) => d.valor === c.vencimento)) : [];
    const paga = unicos((fora.length ? fora : comData).map((c) => c.vencimento!));
    const codigo = paga.map(dia).join(' ou ');
    if (!lido || lido.datas.length === 0 || (fora.length > 0 && !lido.vencimento)) {
      campos.push(perguntar('vencimento', 'Vencimento', codigo));
    } else {
      culpar(fora);
      const achado = fora.length ? lido.vencimento! : lido.datas.find((d) => d.valor === paga[0])!;
      campos.push({
        id: 'vencimento',
        nome: 'Vencimento',
        papel: dia(achado.valor),
        codigo,
        estado: fora.length ? 'difere' : 'bate',
        trechos: achado.trechos,
      });
    }
  }

  // Banco, ou o ramo quando é conta de consumo
  const doBanco = boletos.find((c) => c.banco && !lido?.bancos.some((b) => b.valor === c.banco)) ?? boletos.find((c) => c.banco);
  const daConta = boletos.find((c) => c.ramo);
  if (doBanco?.banco) {
    const numero = doBanco.banco;
    const nome = tabela[numero] ?? `Banco ${numero}`;
    const escrito = lido?.bancos.find((b) => b.valor === numero);
    if (escrito || (lido && !lido.bancos.length && lido.texto.includes(semAcento(nome))))
      campos.push({ id: 'banco', nome: 'Banco', papel: nome, codigo: nome, estado: 'bate', trechos: escrito?.trechos ?? [] });
    else if (lido?.bancos[0]) {
      culpar(boletos.filter((c) => c.banco === numero));
      campos.push({
        id: 'banco',
        nome: 'Banco',
        papel: tabela[lido.bancos[0].valor] ?? lido.bancos[0].valor,
        codigo: nome,
        estado: 'difere',
        trechos: lido.bancos[0].trechos,
      });
    } else campos.push(perguntar('banco', 'Banco', nome));
    if (!tabela[numero]) {
      culpar(boletos.filter((c) => c.banco === numero));
      avisos.push({
        id: 'banco-fora',
        titulo: `O banco ${numero} não existe na lista do Banco Central`,
        detalhe: 'Todo boleto começa com o número do banco. Este começa com um número que não é de ninguém.',
        grave: true,
      });
    }
  } else if (daConta?.ramo && PALAVRAS_DO_RAMO[daConta.ramo]) {
    const confirma = lido && PALAVRAS_DO_RAMO[daConta.ramo]!.test(lido.texto);
    campos.push(
      confirma
        ? { id: 'banco', nome: 'Conta de', papel: daConta.ramo, codigo: daConta.ramo, estado: 'bate', trechos: [] }
        : perguntar('banco', 'Conta de', daConta.ramo),
    );
  }

  // Quem recebe
  const escrito = lido?.recebedor;
  const fixo = Boolean(pix?.pix?.chave);
  const quem = {
    id: 'quem',
    // O nome só vem no Pix. Com barras na mesma folha, o rótulo diz de qual dos dois ele é.
    nome: pix?.nome && boletos.length > 0 ? 'Quem recebe no Pix' : 'Quem recebe',
    trechos: escrito?.trechos ?? [],
    ...(escrito && { papel: escrito.valor }),
  } as const;
  if (!pix?.nome) {
    campos.push({ ...quem, ...(!lido && { papel: 'Veja no papel' }), codigo: 'Só o app do banco mostra', estado: 'app' });
  } else if (!lido) {
    campos.push(perguntar('quem', 'Quem recebe', pix.nome));
  } else if (nomeEstaNoPapel(pix.nome, lido.texto)) {
    campos.push({ ...quem, papel: escrito?.valor ?? pix.nome, codigo: pix.nome, estado: 'bate' });
  } else if (fixo) {
    culpar([pix]);
    campos.push({ ...quem, papel: escrito?.valor ?? 'Outro nome', codigo: pix.nome, estado: 'difere' });
  } else {
    campos.push({ ...quem, codigo: pix.nome, estado: 'app' });
    avisos.push({
      id: 'nome-no-pix',
      titulo: `O Pix está no nome de ${pix.nome}`,
      detalhe: 'Não achei esse nome no papel. Pode ser a empresa que cobra por ela. Confirme antes de pagar.',
      grave: false,
    });
  }

  // O que não cabe na comparação
  if (barras && numeros && barras.chave !== numeros.chave) {
    culpar([barras, numeros]);
    avisos.push({
      id: 'numeros-barras',
      titulo: 'As barras pagam uma coisa e os números pagam outra',
      detalhe: 'Os dois deveriam ser o mesmo pagamento, escrito de dois jeitos.',
      grave: true,
    });
  }
  const comDefeito = codigos.find((c) => c.defeito);
  if (comDefeito) {
    culpar([comDefeito]);
    avisos.push({
      id: 'defeito',
      titulo: comDefeito.origem === 'pix' ? 'Este Pix não fecha a conta' : 'Estes números não fecham a conta',
      detalhe:
        comDefeito.origem === 'pix'
          ? `Não confere ${comDefeito.defeito}. Ou falta um pedaço, ou alguém mexeu.`
          : `Não confere ${comDefeito.defeito}. Veja se está igual ao boleto. Se estiver, o defeito é do boleto.`,
      grave: true,
    });
  }
  if (pix?.pix?.tipoDaChave && ['cpf', 'celular', 'email'].includes(pix.pix.tipoDaChave) && boletos.length > 0) {
    culpar([pix]);
    avisos.push({
      id: 'chave-pessoal',
      titulo: `O Pix cai em ${{ cpf: 'um CPF', celular: 'um celular', email: 'um e-mail' }[pix.pix.tipoDaChave as 'cpf']}`,
      detalhe: 'Cobrança de empresa costuma cair em CNPJ ou em um código criado para aquela conta.',
      grave: true,
    });
  }
  if (lido && numeros && !barras)
    avisos.push({
      id: 'sem-barras',
      titulo: 'Não consegui ler as barras',
      detalhe: 'Tem golpe que estraga as barras para você digitar os números trocados. Aqui só os números foram conferidos.',
      grave: false,
    });

  const grave = avisos.some((a) => a.grave) || campos.some((c) => c.estado === 'difere');
  const recebedor = escrito?.valor;
  return {
    veredito: grave ? 'nao-bate' : campos.some((c) => c.estado === 'pergunta') ? 'olhe' : 'bate',
    campos,
    avisos: avisos.sort((a, b) => Number(b.grave) - Number(a.grave)),
    codigos,
    culpados: [...culpados],
    ...(recebedor && { recebedor }),
  };
}
