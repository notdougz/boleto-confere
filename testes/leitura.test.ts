import { describe, expect, it } from 'vitest';
import { dataDoFator, lerBarras, lerNumeros, numerosDasBarras } from '../src/leitura/boleto';
import { comparar, nomeEstaNoPapel } from '../src/leitura/comparar';
import { digitoDoBanco, modulo11Boleto } from '../src/leitura/digitos';
import { lerPapel } from '../src/leitura/papel';
import { crc16, lerPix } from '../src/leitura/pix';
import type { Trecho } from '../src/leitura/tipos';

const hoje = new Date('2026-12-24T12:00:00Z');

/** Monta as barras de um boleto inventado, com o número de conferência certo. */
function barras({ banco = '001', data = '2027-01-20', centavos = 31240, livre = '1234567890123456789012345' } = {}) {
  const fator = Math.round((Date.parse(data) - Date.UTC(2025, 1, 22)) / 86_400_000) + 1000;
  const resto = `${fator}${String(centavos).padStart(10, '0')}${livre}`;
  return `${banco}9${modulo11Boleto(`${banco}9${resto}`)}${resto}`;
}

const etiqueta = (id: string, texto: string) => id + String(texto.length).padStart(2, '0') + texto;
function pix({ chave = '', endereco = '', nome = 'LUZ DO VALE ENERGIA SA', valor = '312.40' } = {}) {
  const conta =
    etiqueta('00', 'br.gov.bcb.pix') + (chave ? etiqueta('01', chave) : '') + (endereco ? etiqueta('25', endereco) : '');
  const texto =
    etiqueta('00', '01') +
    etiqueta('26', conta) +
    etiqueta('52', '0000') +
    etiqueta('53', '986') +
    (valor ? etiqueta('54', valor) : '') +
    etiqueta('58', 'BR') +
    etiqueta('59', nome) +
    etiqueta('60', 'CAMPINAS') +
    etiqueta('62', etiqueta('05', '***')) +
    '6304';
  return texto + crc16(texto);
}

/** Papel de mentira: cada linha vira um trecho, com o rótulo em cima e o conteúdo embaixo. */
const trecho = (texto: string, x: number, y: number, altura = 9): Trecho => ({
  texto,
  pagina: 0,
  x,
  y,
  largura: texto.length * altura * 0.5,
  altura,
});
const papelDe = (linha: string, extras: Trecho[] = []) => [
  trecho('001-9', 120, 20, 14),
  trecho(linha, 200, 20, 11),
  trecho('Beneficiário', 20, 50, 7),
  trecho('Luz do Vale Energia S.A. - CNPJ 00.000.000/0001-91', 20, 60),
  trecho('Vencimento', 420, 50, 7),
  trecho('20/01/2027', 420, 60),
  trecho('(=) Valor do documento', 420, 80, 7),
  trecho('R$ 312,40', 420, 90),
  ...extras,
];

describe('boleto', () => {
  it('lê valor, vencimento e banco das barras', () => {
    expect(lerBarras(barras(), 'barras', hoje)).toMatchObject({
      banco: '001',
      valor: 31240,
      vencimento: '2027-01-20',
      tipo: 'boleto',
    });
  });

  it('os números digitados e as barras são o mesmo pagamento', () => {
    const escrito = numerosDasBarras(barras());
    expect(escrito).toMatch(/^\d{5}\.\d{5} \d{5}\.\d{6} \d{5}\.\d{6} \d \d{14}$/);
    const { blocos, ...codigo } = lerNumeros(escrito, hoje)!;
    expect(codigo).toEqual({ ...lerBarras(barras(), 'barras', hoje), origem: 'numeros' });
    expect(blocos!.map((b) => b.texto).join(' ')).toBe(escrito);
    expect(blocos!.some((b) => b.errado)).toBe(false);
  });

  it('percebe um número trocado', () => {
    const escrito = numerosDasBarras(barras());
    const trocado = escrito.replace(/^(\d{4})(\d)/, (_, a, b) => a + ((Number(b) + 1) % 10));
    expect(lerNumeros(trocado, hoje)?.defeito).toBe('o 1º bloco de números');
  });

  it('entende o contador de dias que voltou para 1000 em 2025', () => {
    expect(dataDoFator(9999, hoje)).toBe('2025-02-21');
    expect(dataDoFator(1000, hoje)).toBe('2025-02-22');
    expect(dataDoFator(1697, hoje)).toBe('2027-01-20');
    expect(dataDoFator(0, hoje)).toBeUndefined();
  });

  it('lê conta de consumo, que tem quatro blocos e nenhuma data', () => {
    const conta = lerNumeros('83640000001 1 33120138000 2 81288462711 6 08013618155 1', hoje);
    expect(conta).toMatchObject({ tipo: 'conta', ramo: 'Energia ou gás', valor: 13312 });
    expect(conta?.defeito).toBeUndefined();
    expect(conta?.vencimento).toBeUndefined();
  });

  it('sabe o dígito de cada banco', () => {
    const certos = { '001': '9', '033': '7', '104': '0', '237': '2', '260': '7', '341': '7', '748': 'X', '756': '0', '077': '9' };
    for (const [banco, digito] of Object.entries(certos)) expect(digitoDoBanco(banco)).toContain(digito);
  });
});

describe('Pix', () => {
  it('confere a conta com o exemplo do manual do Banco Central', () => {
    const manual =
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    expect(crc16(manual)).toBe('1D3D');
    expect(lerPix(`${manual}1D3D`)).toMatchObject({ nome: 'Fulano de Tal', pix: { tipoDaChave: 'aleatoria' } });
  });

  it('lê valor, nome e tipo da chave', () => {
    expect(lerPix(pix({ chave: '+5511900001234' }))).toMatchObject({ valor: 31240, pix: { tipoDaChave: 'celular' } });
    expect(lerPix(pix({ endereco: 'pix.exemplo.com.br/v2/1' }))?.pix).toEqual({ endereco: 'pix.exemplo.com.br/v2/1' });
  });

  it('avisa quando o código está cortado ou mexido', () => {
    expect(lerPix(pix().slice(0, -9))?.defeito).toContain('cortado');
    expect(lerPix(pix().replace('312.40', '912.40'))?.defeito).toBeTruthy();
    expect(lerPix('https://exemplo.com.br')).toBeUndefined();
  });
});

describe('papel', () => {
  it('acha o valor, o vencimento, o banco e quem recebe', () => {
    const papel = lerPapel(papelDe(numerosDasBarras(barras())));
    expect(papel.valorPrincipal?.valor).toBe(31240);
    expect(papel.vencimento?.valor).toBe('2027-01-20');
    expect(papel.bancos.map((b) => b.valor)).toEqual(['001']);
    expect(papel.recebedor?.valor).toBe('Luz do Vale Energia S.A.');
    expect(papel.numeros?.valor).toHaveLength(47);
  });

  it('junta a linha de números picada em pedaços', () => {
    const pedacos = numerosDasBarras(barras())
      .split(' ')
      .map((p, i) => trecho(p, 200 + i * 70, 20, 11));
    expect(lerPapel(pedacos).numeros?.valor).toBe(numerosDasBarras(barras()).replace(/\D/g, ''));
  });
});

describe('comparar', () => {
  const conferir = (codigoDasBarras: string, extras: Trecho[] = [], outro?: string) => {
    const linha = numerosDasBarras(outro ?? codigoDasBarras);
    const papel = lerPapel(papelDe(linha, extras));
    return comparar({ papel, codigos: [lerBarras(codigoDasBarras, 'barras', hoje)!, lerNumeros(linha, hoje)!] });
  };

  it('bate quando o papel e o código dizem o mesmo', () => {
    const resultado = conferir(barras());
    expect(resultado.veredito).toBe('bate');
    expect(resultado.recebedor).toBe('Luz do Vale Energia S.A.');
    expect(resultado.campos.at(-1)).toMatchObject({ id: 'quem', estado: 'app' });
  });

  it('não bate quando o código paga outro valor, outra data ou outro banco', () => {
    const difere = (codigo: string) =>
      conferir(codigo)
        .campos.filter((c) => c.estado === 'difere')
        .map((c) => c.id);
    expect(difere(barras({ centavos: 298000 }))).toEqual(['valor']);
    expect(difere(barras({ data: '2027-02-20' }))).toEqual(['vencimento']);
    expect(difere(barras({ banco: '237' }))).toEqual(['banco']);
  });

  it('não bate quando as barras são de um boleto e os números são de outro', () => {
    const resultado = conferir(barras(), [], barras({ livre: '9999999999999999999999999' }));
    expect(resultado.veredito).toBe('nao-bate');
    expect(resultado.avisos.map((a) => a.id)).toContain('numeros-barras');
  });

  it('percebe o Pix de outra pessoa colado em um boleto verdadeiro', () => {
    const papel = lerPapel(papelDe(numerosDasBarras(barras())));
    const codigos = [lerBarras(barras(), 'barras', hoje)!, lerPix(pix({ chave: '00000000191', nome: 'JOAO DA SILVA' }))!];
    const resultado = comparar({ papel, codigos });
    expect(resultado.campos.find((c) => c.id === 'quem')?.estado).toBe('difere');
    expect(resultado.avisos.map((a) => a.id)).toContain('chave-pessoal');
    expect(resultado.culpados.map((c) => c.origem)).toEqual(['pix']);
  });

  it('sem texto no papel, pergunta em vez de adivinhar', () => {
    const codigos = [lerBarras(barras(), 'barras', hoje)!];
    expect(comparar({ codigos }).veredito).toBe('olhe');
    expect(comparar({ codigos, respostas: { valor: true, vencimento: true, banco: true } }).veredito).toBe('bate');
    expect(comparar({ codigos, respostas: { valor: false } }).veredito).toBe('nao-bate');
  });

  it('aceita o nome cortado que cabe no Pix', () => {
    const texto = 'BENEFICIARIO LUZ DO VALE ENERGIA S.A.';
    expect(nomeEstaNoPapel('LUZ DO VALE ENERGIA SA', texto)).toBe(true);
    expect(nomeEstaNoPapel('MARCOS V PEREIRA', texto)).toBe(false);
  });
});
