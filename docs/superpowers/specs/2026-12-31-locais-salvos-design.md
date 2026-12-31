# Locais salvos do cliente

Situação: aprovado em 2026-12-31.

Itens marcados com **(proposta)** foram sugeridos no desenho, não pedidos pelo cliente do projeto.

## Por quê

Ao fazer um pedido, o cliente informa o local pelo endereço ou pelo mapa, e precisa repetir tudo no pedido seguinte.
Falta poder salvar locais e escolher da lista na hora de informar, nas etapas **Onde** e **Trajeto**.

## Objetivos

1. Salvar com um nome o local que acabou de ser informado.
2. Escolher um local salvo no serviço comum (Onde), na partida, na chegada e em cada destino (Trajeto).
3. Renomear e excluir locais salvos.

**Fora do escopo (proposta):** nome e telefone de quem recebe; tela própria no perfil; salvar locais de pedidos antigos;
locais compartilhados entre pessoas; ver os locais pelo painel da equipe.

**Não pode acontecer:** quem não usa locais salvos ganhar passos no pedido; um cliente ver ou mudar os locais de outro;
excluir ou mudar um local salvo alterar pedidos já feitos.

## Caminhos considerados

| Caminho | Prós e contras | Decisão |
|---|---|---|
| **Botão "Salvos" que abre a lista** | Igual nas duas etapas e aguenta lista grande; um toque a mais que os atalhos | **Escolhido** |
| Atalhos direto na tela | Um toque só, mas polui a tela e se repete em cada destino | Descartado |
| Lista dentro das janelas de endereço e mapa | Sem botão novo, mas fica escondida | Descartado |

## Regras (propostas)

- O local guarda nome (até 40), ponto do mapa (obrigatório) e endereço (opcional, para quem marcou no mapa e pulou).
- Nome único por cliente, sem diferenciar maiúsculas. Ao repetir um nome, o app pergunta se quer substituir: é assim que
  se corrige o endereço ou o ponto de um local salvo.
- Até 50 locais por cliente.
- Os locais ficam na conta, por empresa, e valem em qualquer aparelho.
- O pedido recebe uma cópia do local. Nada no pedido aponta para o local salvo.
- Excluir apaga o registro do banco, por ser endereço pessoal.
- Local fora da área atendida pode ser salvo, pois serve de destino. Na partida e no serviço comum, vale o aviso de hoje.

## Telas

```
Local de partida                     Locais salvos                    x
Rua A, 120 · Centro                  Casa                             ⋮
☆ Salvar este local                  Rua A, 120 · Centro · Cuiabá - MT
[ Endereço ] [ Ajustar ]             Loja                             ⋮
[ ★ Salvos ]                         Av. B, 900 · Jd. Itália · ...
```

- **Salvos** aparece sempre: acima das abas na etapa Onde; abaixo de "Endereço" e "No mapa" na partida, na chegada, em
  cada destino e em "Adicionar destino".
- **Lista:** em ordem de nome; campo de busca a partir de 8 locais; "⋮" com Renomear e Excluir (com confirmação). Vazia,
  explica como salvar. Se não carregar, mostra o erro com "Tentar de novo", e dá para informar o local do jeito normal.
- **Escolher** preenche ponto e endereço sem abrir o mapa. Na etapa Onde, muda para a aba "No mapa", que mostra o local.
  Num destino que já existe, mantém quem recebe e a observação.
- **Salvar este local** aparece quando há um ponto informado que ainda não está salvo, e pede só o nome.
- **Aba "Endereço" da etapa Onde:** ela não tem ponto. Ao tocar em "Salvar este local", o app acha o ponto e abre o mapa
  para confirmar, como já faz no trajeto. Depois de salvar, o pedido usa esse ponto.

## Como fica por dentro

- **Tabela** `servico_locais_salvos` (migration `1793000003200`): `uuid`, `company_uuid`, `pessoa_uuid`, `nome`, `cep`,
  `logradouro`, `numero`, `complemento`, `bairro`, `cidade_ibge`, `latitude`, `longitude` e datas. Limites iguais aos de
  `servico_pedido_paradas`; índice único em `(company_uuid, pessoa_uuid, lower(nome))`.
- **Backend:** módulo `servicos/locaisSalvos`, sempre filtrando pela pessoa do token. Local de outra pessoa responde 404.

| Rota (JWT) | Faz |
|---|---|
| `GET /servicos/app/locais` | lista |
| `POST /servicos/app/locais` | salva; nome repetido → 409, ou substitui com `substituir: true`; no limite → 409 |
| `PATCH /servicos/app/locais/:uuid` | renomeia; nome repetido → 409 |
| `DELETE /servicos/app/locais/:uuid` | exclui |

- **App:** um componente `LocaisSalvos.vue` (a lista, que devolve o local escolhido no mesmo formato do mapa) e uma store
  com os locais, usados por `PassoLocal`, `TrajetoNovoPedido` e `ListaParadas`. A criação do pedido não muda.

## Conferência

- Testes no backend: validação, nome repetido, substituir, limite e isolamento entre pessoas e empresas.
- O app não tem testes automáticos: lint, build e conferência no navegador das etapas Onde e Trajeto, com um e com
  vários destinos.
- Atualizar `docs/backend/modulos/servicos.md`.

## Fica para quem programar

Textos menores, ícones, espaçamentos e a divisão interna dos arquivos, seguindo os padrões atuais.

## Complemento: usados recentemente

Situação: aprovado em 2026-12-31.

A janela "Salvos" mostra também os **10 últimos locais usados** nos pedidos do cliente, para ele não precisar salvar antes.

- Saem dos pedidos já feitos (local do serviço, partida, chegada e destinos), do mais novo para o mais antigo. Descartado:
  salvar sozinho cada local usado, que misturaria locais sem nome com os escolhidos e encheria a lista.
- Local repetido aparece uma vez; o que já está salvo não aparece. Pedido cancelado conta; pedido sem ponto no mapa, não.
- Tocar no local preenche o pedido. Tocar na estrela salva com um nome.
- Não contam para o limite de 50 e não podem ser apagados. Dados de quem recebe não aparecem.
