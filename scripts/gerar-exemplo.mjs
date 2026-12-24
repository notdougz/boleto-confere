/**
 * Gera os boletos inventados: public/exemplo.pdf, em que o código paga outra coisa, e public/exemplo-certo.pdf,
 * em que tudo bate. A empresa não existe, os bancos 957 e 968 não existem e a chave Pix é de zeros:
 * nenhum banco aceita pagar nenhum dos dois.
 */
import { writeFile } from 'node:fs/promises';
import bwipjs from 'bwip-js/node';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';

const L = 640;
const A = 392;
const tinta = rgb(0.1, 0.11, 0.13);
const cinza = rgb(0.42, 0.44, 0.48);
const azul = rgb(0.05, 0.36, 0.6);
const sol = rgb(0.98, 0.68, 0.1);

const modulo10 = (n) => {
  let soma = 0;
  [...n].reverse().forEach((c, i) => {
    const p = Number(c) * (i % 2 ? 1 : 2);
    soma += p > 9 ? p - 9 : p;
  });
  return (10 - (soma % 10)) % 10;
};
const modulo11 = (n) => {
  let soma = 0;
  [...n].reverse().forEach((c, i) => (soma += Number(c) * (2 + (i % 8))));
  const d = 11 - (soma % 11);
  return d === 0 || d >= 10 ? 1 : d;
};
const crc16 = (texto) => {
  let r = 0xffff;
  for (const b of Buffer.from(texto)) {
    r ^= b << 8;
    for (let i = 0; i < 8; i++) r = r & 0x8000 ? ((r << 1) ^ 0x1021) & 0xffff : (r << 1) & 0xffff;
  }
  return r.toString(16).toUpperCase().padStart(4, '0');
};

function codigos({ banco, centavos, nome }) {
  const fator = (Date.UTC(2027, 0, 20) - Date.UTC(2025, 1, 22)) / 86_400_000 + 1000;
  const livre = '0042700190000815512340017';
  const resto = `${fator}${String(centavos).padStart(10, '0')}${livre}`;
  const barras = `${banco}9${modulo11(`${banco}9${resto}`)}${resto}`;
  const campo = (c) => `${(c + modulo10(c)).slice(0, 5)}.${(c + modulo10(c)).slice(5)}`;
  const numeros = [
    campo(barras.slice(0, 4) + livre.slice(0, 5)),
    campo(livre.slice(5, 15)),
    campo(livre.slice(15)),
    barras[4],
    barras.slice(5, 19),
  ].join(' ');
  const e = (id, t) => id + String(t.length).padStart(2, '0') + t;
  const pix =
    e('00', '01') +
    e('26', e('00', 'br.gov.bcb.pix') + e('01', '00000000-0000-4000-8000-000000000000')) +
    e('52', '0000') +
    e('53', '986') +
    e('54', (centavos / 100).toFixed(2)) +
    e('58', 'BR') +
    e('59', nome) +
    e('60', 'CAMPINAS') +
    e('62', e('05', 'EXEMPLO')) +
    '6304';
  return { barras, numeros, pix: pix + crc16(pix) };
}

async function desenhar(codigo) {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([L, A]);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const forte = await doc.embedFont(StandardFonts.HelveticaBold);
  const escrever = (texto, x, y, tamanho = 9, fonte = normal, cor = tinta) =>
    pagina.drawText(texto, { x, y: A - y, size: tamanho, font: fonte, color: cor });
  const fio = (x1, y1, x2, y2, grossura = 0.6, cor = tinta, tracejado) =>
    pagina.drawLine({
      start: { x: x1, y: A - y1 },
      end: { x: x2, y: A - y2 },
      thickness: grossura,
      color: cor,
      ...(tracejado && { dashArray: tracejado }),
    });
  const caixa = (x, y, largura, altura, cor) =>
    pagina.drawRectangle({ x, y: A - y - altura, width: largura, height: altura, color: cor });

  escrever('EXEMPLO', 236, 330, 74, forte, rgb(0.945, 0.95, 0.955));

  // A conta
  pagina.drawCircle({ x: 40, y: A - 34, size: 11, color: sol });
  pagina.drawSvgPath('M0 14 L14 0 L22 8 L32 -4 L48 14 Z', { x: 18, y: A - 36, color: azul, borderWidth: 0 });
  escrever('Luz do Vale', 74, 38, 19, forte, azul);
  escrever('Energia que chega em casa', 75, 51, 8, normal, cinza);

  escrever('Cliente', 24, 80, 7.5, normal, cinza);
  escrever('Helena Prado', 24, 92, 10.5, forte);
  escrever('Rua das Mangueiras, 120, Vale Alto', 24, 105, 8.5);

  escrever('Consumo dos últimos meses, em kWh', 24, 131, 7.5, normal, cinza);
  const meses = [
    ['ago', 214],
    ['set', 228],
    ['out', 251],
    ['nov', 266],
    ['dez', 281],
    ['jan', 294],
  ];
  for (const [i, [mes, kwh]] of meses.entries()) {
    const altura = (kwh - 150) * 0.24;
    caixa(26 + i * 34, 178 - altura, 20, altura, i === 5 ? azul : rgb(0.72, 0.82, 0.9));
    escrever(mes, 28 + i * 34, 188, 7, normal, cinza);
  }

  escrever('Vencimento', 262, 80, 7.5, normal, cinza);
  escrever('20/01/2027', 262, 97, 15, forte);
  escrever('Total a pagar', 262, 126, 7.5, normal, cinza);
  escrever('R$ 312,40', 262, 150, 24, forte);

  const [qr] = bwipjs.raw({ bcid: 'qrcode', text: codigo.pix, eclevel: 'L' });
  const casa = 128 / qr.pixx;
  for (let y = 0; y < qr.pixy; y++)
    for (let x = 0; x < qr.pixx; x++)
      if (qr.pixs[y * qr.pixx + x]) caixa(480 + x * casa, 38 + y * casa, casa + 0.05, casa + 0.05, tinta);
  escrever('Pague com Pix', 480, 30, 8.5, forte);

  fio(16, 206, L - 16, 206, 0.7, cinza, [4, 3]);

  // A ficha que o banco lê
  escrever('Banco Andorinha', 24, 234, 13, forte);
  fio(142, 218, 142, 240, 1.2);
  escrever('957-1', 150, 235, 15, forte);
  fio(196, 218, 196, 240, 1.2);
  escrever(codigo.numeros, 204, 234, 12.2, forte);
  fio(24, 240, L - 24, 240, 1.2);

  const casas = [
    [24, 240, 396, 'Beneficiário', 'Luz do Vale Energia S.A.'],
    [420, 240, 196, 'Vencimento', '20/01/2027'],
    [24, 266, 396, 'Pagador', 'Helena Prado'],
    [420, 266, 196, '(=) Valor do documento', 'R$ 312,40'],
    [24, 292, 132, 'Nosso número', '4270019-0'],
    [156, 292, 132, 'Data do documento', '04/01/2027'],
    [288, 292, 132, 'Espécie', 'R$'],
    [420, 292, 196, '(=) Valor cobrado', ''],
  ];
  for (const [x, y, largura, rotulo, texto] of casas) {
    escrever(rotulo, x + 4, y + 9, 6.5, normal, cinza);
    escrever(texto, x + 4, y + 21, 10, x === 420 ? forte : normal);
    fio(x, y + 26, x + largura, y + 26, 0.5);
    if (x > 24) fio(x, y, x, y + 26, 0.5);
  }

  const [linear] = bwipjs.raw({ bcid: 'interleaved2of5', text: codigo.barras });
  const fino = 382 / linear.sbs.reduce((soma, n) => soma + n, 0);
  let cursor = 24;
  linear.sbs.forEach((largura, i) => {
    if (i % 2 === 0) caixa(cursor, 328, largura * fino, 48, tinta);
    cursor += largura * fino;
  });
  escrever('Boleto inventado para demonstração.', 436, 350, 8.5, forte);
  escrever('A empresa e os bancos não existem.', 436, 363, 8.5, normal, cinza);

  doc.setTitle('Boleto de exemplo (tudo inventado)');
  doc.setProducer('gerar-exemplo.mjs');
  doc.setCreationDate(new Date('2026-12-24T12:00:00Z'));
  doc.setModificationDate(new Date('2026-12-24T12:00:00Z'));
  return doc.save();
}

await writeFile('public/exemplo.pdf', await desenhar(codigos({ banco: '968', centavos: 298000, nome: 'FULANO DE TAL ME' })));
await writeFile(
  'public/exemplo-certo.pdf',
  await desenhar(codigos({ banco: '957', centavos: 31240, nome: 'LUZ DO VALE ENERGIA SA' })),
);
console.log('public/exemplo.pdf e public/exemplo-certo.pdf prontos');
