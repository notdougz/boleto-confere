# Boleto Confere?

Solte o boleto e veja se o código paga o mesmo que está escrito no papel.

**[boleto.techdoug.com](https://boleto.techdoug.com)**, grátis e sem cadastro. O boleto não sai do seu aparelho.

![Um boleto com o valor e o código marcados em rosa. Embaixo, a comparação: o papel diz R$ 312,40 e o código paga R$ 2.980,00](docs/tela.png)

## A dor

No golpe do boleto, o papel mostra a sua conta de sempre, com logotipo, seu nome e o valor certo. O código de barras, os números ou o Pix pagam outra pessoa. Quem olha para o papel não percebe, e o banco obedece ao código.

## O que ele confere

| No papel             | No código                                               |
| -------------------- | ------------------------------------------------------- |
| Valor                | O valor guardado nas barras, nos números e no Pix       |
| Vencimento           | A data guardada nas barras                              |
| Banco                | O número do banco, com a lista oficial do Banco Central |
| Quem recebe          | O nome dentro do Pix                                    |
| Os números impressos | As barras: os dois têm que ser o mesmo pagamento        |

Ele também avisa quando os números não fecham a conta de conferência, quando o banco não existe e quando o Pix de uma cobrança cai em CPF, celular ou e-mail.

Entende PDF (até com senha), foto, print, os números colados e o Pix copia e cola.

## O que ele não faz

**Não diz que um boleto é verdadeiro.** Se o golpista fez o boleto inteiro, papel e código combinam e aqui vai bater. O nome de quem recebe não está nas barras: quem mostra é o aplicativo do banco, antes de confirmar. Por isso, quando bate, a página diz qual nome tem que aparecer lá.

Em foto e print ele lê só os códigos, e pergunta se no papel está igual. Tentar adivinhar letra de foto daria alarme falso.

## Como a privacidade é garantida

- Não existe servidor. O site é um conjunto de arquivos prontos e quem lê o boleto é o navegador.
- A política de segurança da página (`connect-src 'self'`) faz o navegador recusar qualquer envio para outro endereço.
- [Um teste](testes/pagina.e2e.ts) desliga a internet, abre um boleto e confere que ele é lido do mesmo jeito, sem nenhum pedido de rede.

## Rodar no seu computador

```bash
npm install
npm run dev
```

`npm test` roda os testes do leitor e `npm run e2e` abre a página de verdade. Os boletos de exemplo nascem de `npm run exemplo`: a empresa e os bancos não existem, então ninguém consegue pagar. A lista de bancos é atualizada com `npm run bancos`.

## Por dentro

- [`src/leitura/boleto.ts`](src/leitura/boleto.ts) lê as barras e os números. O boleto guarda a data em um contador de quatro casas que chegou ao fim em 21/02/2025 e recomeçou, então o mesmo número vale por duas datas. Ele escolhe a mais próxima de hoje.
- [`src/leitura/pix.ts`](src/leitura/pix.ts) abre o Pix copia e cola e refaz a conta de conferência.
- [`src/leitura/papel.ts`](src/leitura/papel.ts) acha o que está escrito para gente ler, pela posição na página. O [PDF.js](https://mozilla.github.io/pdf.js/) entrega o texto.
- [`src/leitura/codigos.ts`](src/leitura/codigos.ts) procura barras e QR Code na imagem com o [ZXing](https://github.com/Sec-ant/zxing-wasm), em segundo plano.
- [`src/leitura/comparar.ts`](src/leitura/comparar.ts) põe os dois lado a lado. São funções puras, fáceis de testar e de melhorar.

Achou um boleto que ele lê errado? [Abra uma issue](https://github.com/notdougz/boleto-confere/issues) contando o que apareceu, sem mandar o boleto.

Licença MIT.
