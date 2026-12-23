# Contribuindo com o Cabralflix

Projeto pessoal, feito para um servidor específico. Se a mudança serve para qualquer usuário de Jellyfin, proponha no
[Moonfin](https://github.com/Moonfin-Client/Smart-TV), de onde este fork vem.

## Fluxo

1. Crie uma branch a partir de `cabralflix`.
2. Faça a mudança e rode `npm run check`.
3. Abra o PR contra `cabralflix`. Depois do merge, leve para a `main` também ([branches](docs/arquitetura.md#branches)).

Um PR por assunto, com print quando a mudança é visual.

## Cuidados

- **TV e web têm telas separadas.** Mudança de tela vai em `src/` ou em `web/src/`; regra comum vai em `src/fork/`, sem
  tela, para os dois usarem.
- **O que é do fork fica em `src/fork/`.** No código do Moonfin, mude o mínimo.
- **A TV desenha em canvas:** não há CSS, e as cores vêm de `theme()` em `src/ui/theme.js`. Cada animação, sombra e desfoque
  custa quadros.
- **TVs antigas rodam um Chrome 38.** Depois de `npm run build:webos`, confira com
  `node scripts/check-legacy-js.mjs dist/webos-legacy`.
- **Textos novos** vão em `strings.fork.json`. Os `strings.json` são do Moonfin.
- **Teste onde a mudança aparece:** na TV de verdade para `src/`, no navegador e no celular para `web/`.
- **O repositório é público.** Nada de senha, token, IP de casa ou print com nome de usuário e histórico de quem assiste.
