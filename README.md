# Minha Estante

Biblioteca pessoal que roda no navegador. Aponte a câmera para o código de barras do livro: o app lê o ISBN, busca os dados na internet e guarda o livro na sua estante.

## Como funciona

- **Leitura do ISBN**: câmera ao vivo, foto ou digitação.
- **Busca dos dados**: [BrasilAPI](https://brasilapi.com.br) (inclui bases brasileiras), Google Books e Open Library, consultados ao mesmo tempo.
- **Organização**: categorias suas (sugeridas a partir dos gêneros que vêm da internet), situação (para ler, lendo, lido, emprestado), nota, local na estante, para quem emprestou e anotações.
- **Filtros**: categoria, autor, editora, local, idioma, década, nota, empréstimo e desapego, combináveis entre si.
- **Desapego**: separe livros para venda, troca ou doação, com preço, estado e situação (disponível, reservado, concluído), acompanhe o valor anunciado e recebido e copie a lista pronta para divulgar.
- **Empréstimos**: para quem e desde quando, prazo opcional de devolução, aviso dos livros fora há muito tempo e histórico.
- **Escanear vários**: a câmera fica aberta, cada livro lido entra numa fila e no fim você revisa e salva tudo de uma vez.
- **Diário de leitura e resumo do ano**: datas de início e fim (preenchidas ao mudar a situação), releituras, livros por mês e destaques do ano.
- **Privacidade**: os livros ficam salvos no navegador do aparelho (IndexedDB). Nada é enviado a servidor algum além da busca pelo ISBN, a não ser que você ative a nuvem.
- **Nuvem (opcional)**: sincroniza os livros entre aparelhos usando um repositório **privado** seu no GitHub (arquivo `estante.json` e pasta `capas/`). A chave de acesso fica só no navegador de cada aparelho. Nunca use este repositório público para os dados.
- **Backup**: exporte um arquivo `.json` (para restaurar ou levar a outro aparelho) ou uma planilha `.csv`.
- **App no celular**: no navegador, use "Adicionar à tela inicial" para abrir como um app, inclusive sem internet.

## Arquivos

- `index.html`, `style.css`, `app.js`: o app.
- `sw.js`, `manifest.webmanifest`, `icons/`: instalação como app e uso offline.
- `vendor/zxing-0.21.3.min.js`: leitor de código de barras [ZXing](https://github.com/zxing-js/library) (licença Apache 2.0, em `vendor/zxing-LICENSE`).
