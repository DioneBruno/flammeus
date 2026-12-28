# UmTrampo · site

One-pager público do UmTrampo, a primeira empresa do **módulo Serviços** do Flammeus. Explica como pedir um
serviço e como trabalhar como prestador; os botões levam para o app (`app-servicos/`).

HTML + CSS puros com Vite (sem framework). Fontes self-hosted via Fontsource (Bricolage Grotesque e
Atkinson Hyperlegible).

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:9200
```

Os botões levam para `URL_APP`. Em dev, preencha `public/env-config.js`
(ex.: `http://umtrampo.localhost:9100`); vazio, cai em `https://sistema.umtrampo.app/`.

## Imagem

```bash
docker build -t registry.owlcode.com.br/umtrampo-site:latest .
docker push registry.owlcode.com.br/umtrampo-site:latest
```

- `URL_APP` é lida quando o container inicia (`docker-entrypoint.sh` gera `env-config.js`): trocar não exige
  nova imagem.
- `docker-compose.yml` segue o padrão Traefik dos outros sites; confirme registry e domínio antes do deploy.

## Botões

Entrar e Quero trabalhar levam para `/entrar` dentro de `URL_APP`. Pedir um serviço e Ver todos os serviços levam para `URL_APP`
(padrão `https://sistema.umtrampo.app/`).
