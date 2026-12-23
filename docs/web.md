# App web

Página em SolidJS para navegador e celular, em `web/`. Reaproveita a lógica de `src/` pelo atalho `@shared/`; só arquivos
`.js`, nunca as telas da TV.

## Desenvolver

```bash
npm ci
npm run web:dev      # http://localhost:5180
npm run web:build    # gera web/dist
```

Em desenvolvimento a página fala direto com o endereço do Jellyfin informado no login, então o servidor precisa aceitar
CORS dessa origem.

## Publicar

```bash
docker build -f web/docker/Dockerfile -t cabralflix-web .
```

O nginx da imagem serve o app e repassa as APIs, para tudo ficar na mesma origem:

| Caminho | Vai para | Variável (padrão) |
|---|---|---|
| `/` | os arquivos do app | |
| `/jf/` | Jellyfin | `JELLYFIN_UPSTREAM` (`http://jellyfin:8096`) |
| `/jf/Moonfin/Web/cabralflix-api/` | API de pedidos, recomendações e legendas | `STATUS_UPSTREAM` (`http://watcher:8000`) |
| `/jf/Moonfin/Web/cabralflix-storage/` | API do disco do servidor | `STORAGE_UPSTREAM` (`http://limpeza:8000`) |
| `/healthz` | verificação de saúde | |

Ele resolve esses nomes pelo DNS do Docker (`127.0.0.11`), então o container precisa estar numa rede Docker criada por
você, junto dos outros.

No homelab, a imagem é compilada direto da branch **`cabralflix`** deste repositório a cada release do homelab. Um merge
sozinho não muda o que está no ar.

## Instalar no celular

É uma PWA: no iPhone, *Compartilhar → Adicionar à Tela de Início*; no Android, *Instalar app*. A instalação exige HTTPS no
Android.
