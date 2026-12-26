# Atendimento da equipe no pedido: plano de implementação

> Execução: na própria sessão, tarefa por tarefa (superpowers:executing-plans). Sem commits até o usuário pedir.

**Objetivo:** a equipe conversa com cliente e prestador quando ninguém se interessou, vincula o prestador e lê as conversas do pedido.

**Arquitetura:** módulo novo `atendimentos` no backend, com tabelas próprias; o vínculo reaproveita a contratação de
`PedidosRepository`. No painel, três componentes usados por `pedidoDetalhe.vue`. No app, tela própria e lista unificada.

**Tecnologia:** NestJS, Postgres (SQL direto), Jest; Quasar/Vue 3.

**Desenho:** `docs/superpowers/specs/2026-12-26-pedido-atendimento-equipe-design.md`

## Restrições

- Iniciar atendimento: pedido `aberto` e sem linha em `servico_conversas`, ou pedido `aberto` que já tenha atendimento.
- Escrever: pedido `aberto` ou `contratado`. Texto obrigatório, até 2000 caracteres.
- Vincular: pedido `aberto`; prestador `aprovado`, com o serviço e a cidade, diferente do cliente; sem exigir plano.
- Tudo filtra `company_uuid` e `deleted_at`. E-mail no máximo a cada 15 minutos por conversa, só para quem está offline.
- Ler conversa pelo painel não altera `lida_em`.

## Pontos de atenção (cada um tem teste na tarefa indicada)

1. Cliente contrata enquanto a equipe vincula: só um passa, o outro recebe 409 (tarefa 2).
2. Interesse chega entre abrir a tela e enviar a primeira mensagem: 409 com explicação (tarefa 1).
3. `conversaUuid` ou `atendimentoUuid` de outro pedido ou empresa: 404 (tarefas 1 e 2).
4. Terceiro tenta ler ou responder atendimento pelo app: 404 (tarefa 1).
5. Busca com `%` ou `_`: tratada como texto (tarefa 2).

## Tarefa 1: atendimentos no backend

- Criar migration `1793000002900-create-servico_atendimentos` (as duas tabelas e `servico_pedidos.vinculado_por_uuid`).
- Criar `backend/src/@modules/servicos/atendimentos/`: `atendimentos.repository.ts`, `atendimentos.usecases.ts`,
  `notificarAtendimento.ts` e `__test__/atendimentos.test.ts`.
- Interfaces:
  - `PainelAtendimentosUsecase`: `listar(empresa, pedido)`, `iniciar(empresa, usuario, pedido, body)`,
    `mensagens(empresa, pedido, atendimento, antesDe?)`, `enviar(empresa, usuario, pedido, atendimento, body)`,
    `lidas(empresa, pedido, atendimento)`
  - `AppAtendimentosUsecase`: `listar(empresa, pessoa)`, `obter`, `mensagens`, `enviar`, `lidas`
  - evento de socket `atendimento:mensagem` com `{ atendimentoUuid }`
- [ ] Testes falhando, implementação, testes passando.

## Tarefa 2: vínculo e leitura de conversas

- Alterar `travarPedido.ts` (dono `{ equipe: true }`) e `pedidos.repository.ts` (`vincular`, `prestadoresDisponiveis`).
- Criar `pedidos/vincularPrestador.usecase.ts` e `conversas/painelConversas.usecase.ts`.
- Alterar `painelPedidos.repository.ts`: `semInteressados` na lista e no detalhe; `conversaUuid` em `interessados`.
- [ ] Testes falhando, implementação, testes passando, incluindo os de contratação já existentes.

## Tarefa 3: rotas

- Criar `painelAtendimentos.controller.ts` e `appAtendimentos.controller.ts`; registrar em `servicos.module.ts` com os
  mesmos middlewares dos demais controllers do painel e do app.
- [ ] Teste HTTP: usuário externo recebe 403 no painel; fluxo completo pela API.

## Tarefa 4: painel

- Criar `components/servicos/`: `BalaoMensagem.vue`, `AtendimentoPedido.vue`, `ConversasPedido.vue`,
  `VincularPrestadorDialog.vue`. Alterar `pedido.http.ts`, `servicos.service.ts`, `pedidoDetalhe.vue`, `pedidoListar.vue`.
- [ ] Lint, checagem de tipos, build e conferência no navegador.

## Tarefa 5: app

- Criar `atendimento.http.ts` e `pages/atendimento.vue`; alterar `conversas.vue`, `conversa.vue` (aviso) e `routes.ts`.
- [ ] Lint, checagem de tipos, build e conferência no navegador.

## Tarefa 6: documentos

- Atualizar `docs/backend/modulos/servicos.md` e `docs/frontend/modulos/servicos.md`.
- [ ] Suíte completa de serviços passando.
