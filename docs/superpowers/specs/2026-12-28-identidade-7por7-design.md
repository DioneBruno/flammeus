# Identidade visual 7por7 no app de serviços

Data: 2026-12-28 · Módulo: Serviços (`app-servicos/`) · Status: aprovado e aplicado em 2026-12-28

## Intenção

O app de cliente e prestador passa a se chamar **7por7** ("Todo dia tem quem faça."), com a identidade do kit
`7por7-identidade-visual.zip`.

**Decidido pelo dono:** o nome é 7por7; o app é só da 7por7 (a marca deixa de variar por empresa).

## Fora do escopo

- Telas, rotas ou funções novas. O painel de referência do kit é inspiração; nada nele que o app não tenha será criado.
- API, banco, autenticação, domínios e deploy.
- `umtrampo-site/` (etapa separada) e modo escuro (o app não tem).

## Abordagens

1. **Marca fixa no app (proposta).** Nome, cores, ícone e manifest ficam no próprio app, e ele ignora os que vêm do
   servidor. Não mexe na API. Custo: trocar a marca exige nova versão do app.
2. **Trocar só os padrões do servidor e do app.** Preserva a marca por empresa, que o dono dispensou, e um cadastro
   antigo continuaria se sobrepondo à 7por7.
3. **Cadastrar a 7por7 só pelo painel.** Sem código, mas só muda nome, uma cor e o ícone: sem lima, fonte ou logo.

## Desenho

**Marca (`stores/marca.ts`, `index.html`, `src-pwa/manifest.json`)**
- Nome, cor do tema e símbolo fixos. O `layout` do servidor continua sendo lido só para limites de mídia, Client ID do
  Google e chave do Maps.
- Manifest estático do app no lugar do manifest do servidor, mantendo `start_url: "/"`. Favicon, ícones comuns,
  maskable e Apple vindos do kit; título e metadados Open Graph da 7por7.

**Tema (`src/css/`)**
- `primary` = marinho #182438; `secondary` = lima #C5F65C; fundo #F8FAFC; borda #E2E8F0; cores de status do kit.
- Lima é sempre preenchimento com texto marinho, nunca texto ou ícone sobre fundo claro.
- Manrope embarcada no app via `@fontsource-variable/manrope` (funciona offline), no lugar da Roboto.
- Botões com raio 12px e altura 48px ou mais, cards com raio 16px e borda discreta, foco de teclado visível.

**Telas**
- Ação principal de cada tela em lima; secundárias em marinho ou contorno; links e ícones em marinho.
- Vitrine e início: topo marinho com a logo clara, "Do que você precisa?" e a busca que já existe.
- Entrar e cadastro: logo vertical e slogan.
- Barra inferior: aba ativa com fundo lima e texto marinho; rótulos e rotas iguais aos atuais.
- Conversas e atendimento: balões, bordas e avatar da equipe com a marca. Mapa: marcadores em marinho.

**Painel (`frontend/src/pages/servicos/aparencia.vue`)**
- Os campos de cor e ícone saem da tela, porque deixariam de ter efeito; os valores salvos são preservados.
- O nome continua: é ele que aparece nos SMS e e-mails.

**Documentação:** atualizar a parte de marca e manifest em `docs/frontend/modulos/servicos.md`.

## Riscos

- SMS e e-mails usam o nome salvo no painel. Em produção, o dono precisa salvar "7por7" em Aparência do app.
- Quem já instalou o app pode demorar a ver ícone e nome novos, ou precisar reinstalar: depende do aparelho.

## Verificação

Lint, checagem de tipos e build do app e do painel; telas em 360, 768 e 1440px; contraste, foco de teclado, estados
vazios e de carregamento; manifest e ícones servidos pela build.
