import type { Codigo } from './tipos';

/** A conta de conferência do Pix copia e cola: CRC-16 com início FFFF. */
export function crc16(texto: string): string {
  let resto = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    resto ^= byte << 8;
    for (let i = 0; i < 8; i++) resto = resto & 0x8000 ? ((resto << 1) ^ 0x1021) & 0xffff : (resto << 1) & 0xffff;
  }
  return resto.toString(16).toUpperCase().padStart(4, '0');
}

/** O código é uma fila de etiquetas: duas casas para o nome, duas para o tamanho, e o conteúdo. */
function etiquetas(texto: string): Map<string, string> | undefined {
  const lidas = new Map<string, string>();
  let i = 0;
  while (i < texto.length) {
    const cabeca = /^(\d{2})(\d{2})/.exec(texto.slice(i, i + 4));
    if (!cabeca) return undefined;
    const tamanho = Number(cabeca[2]);
    const conteudo = texto.slice(i + 4, i + 4 + tamanho);
    if (conteudo.length !== tamanho) return undefined;
    lidas.set(cabeca[1]!, conteudo);
    i += 4 + tamanho;
  }
  return lidas;
}

function tipoDaChave(chave: string): NonNullable<Codigo['pix']>['tipoDaChave'] {
  if (chave.includes('@')) return 'email';
  if (/^\+\d+$/.test(chave)) return 'celular';
  if (/^\d{11}$/.test(chave)) return 'cpf';
  if (/^[\dA-Z]{12}\d{2}$/i.test(chave)) return 'cnpj';
  return 'aleatoria';
}

export function lerPix(escrito: string): Codigo | undefined {
  const texto = escrito.trim();
  if (!/^000201/.test(texto) || !/br\.gov\.bcb\.pix/i.test(texto)) return undefined;
  const codigo: Codigo = { origem: 'pix', tipo: 'pix', chave: texto };

  const campos = etiquetas(texto);
  if (!campos) return { ...codigo, defeito: 'o código, que está cortado ou incompleto' };
  if (campos.get('63')?.toUpperCase() !== crc16(texto.slice(0, -4))) codigo.defeito = 'o número de conferência';

  for (const [nome, conteudo] of campos) {
    const n = Number(nome);
    const cobranca = (n >= 26 && n <= 51) || n === 80;
    if (!cobranca) continue;
    const dentro = etiquetas(conteudo);
    if (dentro?.get('00')?.toLowerCase() !== 'br.gov.bcb.pix') continue;
    const chave = dentro.get('01');
    const endereco = dentro.get('25');
    codigo.pix = {
      ...codigo.pix,
      ...(chave && { chave, tipoDaChave: tipoDaChave(chave) }),
      ...(endereco && !codigo.pix?.endereco && { endereco }),
    };
  }

  const valor = campos.get('54');
  if (valor && /^\d+(\.\d{1,2})?$/.test(valor) && Number(valor) > 0) codigo.valor = Math.round(Number(valor) * 100);
  const nome = campos.get('59')?.trim();
  if (nome) codigo.nome = nome;
  return codigo;
}
