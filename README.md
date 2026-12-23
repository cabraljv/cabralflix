<h1 align="center">Cabralflix</h1>
<h3 align="center">O streaming de casa, na TV LG e no navegador, em cima do Jellyfin e do Seerr</h3>

<p align="center">
  <img src="images/web-inicio.webp" width="100%" alt="Início do Cabralflix no navegador, com um título em destaque" />
</p>

O Cabralflix junta num lugar só o que já está no servidor (Jellyfin) e o que dá para pedir (Seerr). Você
navega por um catálogo, aperta **Assistir** ou **Pedir** e acompanha o pedido até poder dar play, sem saber que
existem Radarr, Sonarr ou torrent por trás.

É um fork do [Moonfin para Smart TVs](https://github.com/Moonfin-Client/Smart-TV), feito para uma casa e um
servidor específicos: várias telas dependem de APIs próprias do homelab ([docs/arquitetura.md](docs/arquitetura.md)).
Se você procura um cliente de Jellyfin para uso geral, o Moonfin é o lugar certo.

## Dois apps, um repositório

| App | Pasta | O que é | Como chega em quem usa |
|---|---|---|---|
| **TV** (LG webOS) | `src/` | Interface para controle remoto, desenhada em WebGL com SolidTV | pacote `.ipk` instalado na TV ([docs/tv.md](docs/tv.md)) |
| **Web** | `web/` | Interface em HTML para mouse, teclado e celular, em SolidJS | imagem Docker com nginx ([docs/web.md](docs/web.md)) |

As telas são separadas, mas a lógica é a mesma: o app web usa os clientes do Jellyfin e do Seerr, as regras das
fileiras e o acompanhamento dos pedidos que estão em `src/`. Uma tela nova em `web/` não aparece na TV, e
vice-versa.

## O que tem

**Nos dois**

- **Catálogo na página inicial**, não só a biblioteca: em alta, populares, lançamentos, gêneros, estúdios e páginas de
  Netflix e Prime Video.
- **Top 10 de hoje no Brasil** por serviço e **recomendações** pelo que cada pessoa assistiu.
- **Pedido em um clique**, filme ou temporada, com etapa, porcentagem e tempo estimado ao vivo. Se empacar, o app diz
  por quê e deixa tentar de novo.
- **Troca de versão** de um filme que já está no servidor.
- **Downloads**: o que ocupa o disco do servidor e, para o administrador, apagar.
- **Notas do Rotten Tomatoes** ao lado do título.
- **Legendas em português** escolhidas sozinhas quando o áudio está em outro idioma.
- **Pular abertura** e passar para o próximo episódio.

**Só na web**

- **Dublado ou idioma original**, escolhido na hora de pedir.
- **Prévia** que cresce sobre a fileira ao parar o mouse, e detalhes que abrem sobre a página.
- **Busca de legenda pelo Bazarr** quando o arquivo não tem português.
- **Minha lista**, somando favoritos da biblioteca e títulos do catálogo.
- **Celular**: funciona no iPhone e no Android e pode ser instalado na tela inicial (PWA).

## Screenshots

### TV

<p align="center">
  <img src="images/tv-top10.webp" width="100%" alt="Página da Netflix na TV, com o Top 10 de filmes do dia" />
</p>
<p align="center">
  <img src="images/tv-detalhes.webp" width="49%" alt="Detalhes de uma série na TV, com as temporadas e o botão de pedir" />
  <img src="images/tv-generos.webp" width="49%" alt="Página de gêneros na TV" />
</p>

### Web

<p align="center">
  <img src="images/web-top10.webp" width="49%" alt="Página da Netflix com o Top 10 de séries e de filmes do dia" />
  <img src="images/web-detalhes.webp" width="49%" alt="Detalhes de uma série, com o botão de pedir cada temporada" />
</p>
<p align="center">
  <img src="images/web-previa.webp" width="49%" alt="Prévia de um filme aberta sobre a fileira" />
  <img src="images/web-generos.webp" width="49%" alt="Página de gêneros" />
</p>

Pôsteres, fotos e logotipos pertencem aos seus donos e aparecem só para mostrar a
interface; nenhum deles tem ligação com este projeto.

## Começando

Precisa do Node.js 20.19 ou mais novo.

```bash
npm ci
npm run web:dev          # app web em http://localhost:5180
npm run dev              # app da TV no navegador, só uma aproximação
npm run package:webos    # .ipk da TV em out/ (precisa da CLI do webOS)
npm run check            # testes
```

## Documentação

| Página | Assunto |
|---|---|
| [docs/tv.md](docs/tv.md) | Gerar, instalar e depurar o app na TV LG |
| [docs/web.md](docs/web.md) | Desenvolver e publicar o app web |
| [docs/arquitetura.md](docs/arquitetura.md) | Como o fork é organizado, as APIs que ele usa e como trazer novidades do Moonfin |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Branches, testes e cuidados ao mudar o código |

## Créditos e licença

O Cabralflix existe por causa do [Moonfin](https://github.com/Moonfin-Client/Smart-TV) e de quem contribui com ele. Também
se apoia em [Jellyfin](https://jellyfin.org), [Seerr](https://github.com/seerr-team/seerr),
[SolidTV](https://github.com/solid-tv/solid), [SolidJS](https://www.solidjs.com) e
[LightningJS](https://lightningjs.io).

Licença MPL 2.0, a mesma do Moonfin, com partes sob Apache 2.0. Veja [LICENSE](LICENSE). Projeto independente, sem
ligação com Moonfin, Jellyfin, Netflix, Amazon ou qualquer outro serviço citado.
