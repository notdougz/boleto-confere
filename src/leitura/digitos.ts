/** As contas que todo boleto carrega para o banco perceber número digitado errado. */

export function modulo10(numeros: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numeros.length - 1; i >= 0; i--) {
    const parcela = Number(numeros[i]) * peso;
    soma += parcela > 9 ? parcela - 9 : parcela;
    peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}

function resto11(numeros: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numeros.length - 1; i >= 0; i--) {
    soma += Number(numeros[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  return soma % 11;
}

/** Boleto de banco: 0, 10 e 11 viram 1. */
export function modulo11Boleto(numeros: string): number {
  const digito = 11 - resto11(numeros);
  return digito === 0 || digito >= 10 ? 1 : digito;
}

/** Conta de consumo e imposto: resto 0 ou 1 vira 0, resto 10 vira 1. */
export function modulo11Conta(numeros: string): number {
  const resto = resto11(numeros);
  if (resto <= 1) return 0;
  return resto === 10 ? 1 : 11 - resto;
}

/** O "-7" de "341-7", impresso ao lado da marca do banco. */
export function digitoDoBanco(banco: string): string[] {
  const digito = 11 - resto11(banco);
  if (digito === 11) return ['0'];
  return digito === 10 ? ['X', '0'] : [String(digito)];
}
