/** O leitor de PDF busca fontes padrão e tabelas de letra só quando o arquivo precisa. Elas saem do nosso próprio site. */
import { cp, rm } from 'node:fs/promises';

await rm('public/pdfjs', { recursive: true, force: true });
for (const pasta of ['standard_fonts', 'cmaps', 'wasm']) {
  await cp(`node_modules/pdfjs-dist/${pasta}`, `public/pdfjs/${pasta}`, { recursive: true });
}
