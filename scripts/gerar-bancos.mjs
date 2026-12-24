/** Baixa a lista oficial de participantes do Banco Central e guarda só o número e o nome de cada banco. */
import { writeFile } from 'node:fs/promises';

const FONTE = 'https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv';

/** Os nomes que as pessoas reconhecem. Os outros ficam como o Banco Central escreve. */
const conhecidos = {
  '001': 'Banco do Brasil',
  '004': 'Banco do Nordeste',
  '021': 'Banestes',
  '033': 'Santander',
  '036': 'Bradesco BBI',
  '037': 'Banpará',
  '041': 'Banrisul',
  '047': 'Banese',
  '070': 'BRB',
  '077': 'Inter',
  '084': 'Sisprime',
  '085': 'Ailos',
  104: 'Caixa',
  133: 'Cresol',
  136: 'Unicred',
  197: 'Stone',
  208: 'BTG Pactual',
  212: 'Banco Original',
  218: 'Banco BS2',
  237: 'Bradesco',
  260: 'Nubank',
  274: 'BMP',
  290: 'PagBank',
  318: 'Banco BMG',
  323: 'Mercado Pago',
  332: 'Acesso',
  335: 'Banco Digio',
  336: 'C6 Bank',
  341: 'Itaú',
  348: 'Banco XP',
  364: 'Efí',
  380: 'PicPay',
  389: 'Mercantil do Brasil',
  403: 'Cora',
  422: 'Safra',
  461: 'Asaas',
  536: 'Neon',
  623: 'Banco Pan',
  633: 'Rendimento',
  637: 'Sofisa',
  655: 'BV',
  707: 'Daycoval',
  748: 'Sicredi',
  756: 'Sicoob',
};

const resposta = await fetch(FONTE);
if (!resposta.ok) throw new Error(`O Banco Central respondeu ${resposta.status}`);
const linhas = (await resposta.text())
  .replace(/^\uFEFF/, '')
  .split(/\r?\n/)
  .slice(1);

const emTitulo = (nome) =>
  nome
    .replace(/\bBCO\b/g, 'Banco')
    .replace(/\s+S\.?\s?\/?A\.?$/i, '')
    .toLowerCase()
    .replace(/(^|[\s(-])(\p{L})/gu, (_, antes, letra) => antes + letra.toUpperCase())
    .replace(/\b(De|Do|Da|Dos|Das|E)\b/g, (p) => p.toLowerCase());

const bancos = {};
for (const linha of linhas) {
  const [, curto, numero] = linha.split(',').map((c) => c?.replace(/"/g, '').trim());
  if (/^\d{3}$/.test(numero ?? '')) bancos[numero] = conhecidos[numero] ?? emTitulo(curto);
}
const sumiu = Object.keys(conhecidos).filter((n) => !bancos[n]);
if (sumiu.length) console.log('Fora da lista atual do Banco Central:', sumiu.join(', '));

const corpo = Object.keys(bancos)
  .sort()
  .map((n) => `  '${n}': ${JSON.stringify(bancos[n]).replace(/^"|"$/g, "'")},`)
  .join('\n');
await writeFile(
  'src/leitura/bancos.ts',
  `/** Gerado por scripts/gerar-bancos.mjs a partir da lista do Banco Central em ${new Date().toISOString().slice(0, 10)}. */\nexport const bancos: Record<string, string> = {\n${corpo}\n};\n`,
);
console.log(`${Object.keys(bancos).length} bancos em src/leitura/bancos.ts`);
