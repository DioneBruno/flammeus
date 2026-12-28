# Painel de Serviços: plano de implementação

> Execução: na própria sessão, tarefa por tarefa. Sem commits até o usuário pedir.

**Objetivo:** dar ao módulo de Serviços um Painel próprio e abri-lo no Início de quem só tem esse módulo.

**Arquitetura:** `PainelResumoRepository` (SQL direto) exposto em `PainelOperacaoController`; página Quasar que consome a rota.

**Desenho:** `docs/superpowers/specs/2026-12-28-servicos-painel-design.md`

## Restrições

- Tudo filtra `company_uuid` e `deleted_at`. Listas com até 10 itens (mais antigos primeiro); recentes, 5; período, 30 dias.

## Pontos de atenção

1. Dados de outra empresa não aparecem (tarefa 1).
2. Empresa sem dados: zeros, listas vazias e nota `null`, exibida como "—" (tarefa 1).
3. Mais de 10 pendências: o total é o real, a lista é cortada e a tela avisa (tarefas 1 e 2).
4. Mensagem da própria equipe ou já lida não conta (tarefa 1).
5. Empresa com Imóveis e Serviços: o Início e a barra continuam os de Imóveis (tarefa 3).

## Tarefa 1: rota de resumo

- Criar `backend/src/@modules/servicos/painel/painelResumo.repository.ts`: `obter(companyUuid): Promise<ResumoPainel>`,
  e `__test__/painelResumo.test.ts`. Alterar `painelOperacao.controller.ts` (`GET resumo`) e `servicos.module.ts`.
- [ ] Teste falhando, implementação, teste passando.

## Tarefa 2: página

- Criar `frontend/src/@modules/servicos/painel.http.ts` e `pages/servicos/painel.vue`; alterar `servicos.boot.ts`,
  `servicos.service.ts` (`buscarPainel`) e `routes.ts`.

## Tarefa 3: navegação

- Alterar `layouts/menu.ts`, `layouts/MainLayout.vue` e `pages/home.vue`.
- [ ] Lint, tipos, build e conferência no navegador.

## Tarefa 4: documentos

- Atualizar `servicos.md` do backend e do frontend.
