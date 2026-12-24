export const dinheiro = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const dia = (data: string) => data.split('-').reverse().join('/');
