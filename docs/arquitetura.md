# Arquitetura do fork

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `src/fork/` | O que é do Cabralflix: chaves do fork, páginas de fileiras, progresso de pedido, Downloads |
| `src/fork/cabralflix.js` | As chaves que ligam e desligam partes do Moonfin (menu de texto, sem calendário, detalhes, legendas) |
| `src/` (resto) | O Moonfin, com o mínimo de mudanças, sem o que o Cabralflix não usa |
| `web/` | O app web: telas próprias, lógica de `src/` |
| `public/resources/<idioma>/strings.fork.json` | Textos do fork, separados dos do Moonfin |
| `packaging/webos/` | Ícones, `appinfo.json` e o serviço Luna do pacote da TV |

Código do Moonfin deve só *ler* as chaves de `src/fork/cabralflix.js`. Quanto menos ele muda, mais fácil é trazer novidades.

## Do que ele depende

- **Jellyfin**: login, biblioteca e reprodução.
- **Seerr**, pelo plugin do Moonfin no Jellyfin: catálogo e pedidos.
- **APIs do homelab**, no mesmo endereço do Jellyfin. Recebem o token do usuário em `X-Jellyfin-Token`:

| Caminho em `/Moonfin/Web/` | Para quê |
|---|---|
| `cabralflix-api/progress` | Etapa, porcentagem e tempo de um pedido |
| `cabralflix-api/request` | O que aconteceu com o pedido e tentar de novo |
| `cabralflix-api/language` | Dublado ou idioma original |
| `cabralflix-api/releases` e `swap` | Outras versões de um filme e a troca |
| `cabralflix-api/recs` | Recomendações e Top 10 |
| `cabralflix-api/subtitles` | Legendas pelo Bazarr |
| `cabralflix-storage/library` e `delete` | Disco do servidor e apagar títulos |

Essas APIs não estão neste repositório. O cliente delas é `src/fork/cabralflixApi.js`.

## Branches

- **`main`**: o Cabralflix, para quem chega pelo GitHub.
- **`cabralflix`**: de onde o homelab compila o app web. As duas devem andar juntas; não apague esta sem antes mudar o
  endereço da build no homelab.

## Trazer novidades do Moonfin

A `main` já foi um espelho do Moonfin, e não é mais. Não use o botão **Sync fork** do GitHub: ele oferece descartar os
commits do Cabralflix. Faça o merge à mão, numa branch:

```bash
git remote add upstream https://github.com/Moonfin-Client/Smart-TV.git   # uma vez
git fetch upstream
git switch -c upstream/atualiza cabralflix
git merge upstream/main
npm ci && npm run check && npm run package:webos && npm run web:build
```

Conflitos do tipo "apagado por nós" em telas ou plataformas que saíram do fork se resolvem mantendo apagado.
