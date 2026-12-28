# Busca de serviços na API, com descrição e flags

Situação: aprovado em 2026-12-28.

## Por quê

A busca do app só olha o nome do serviço, do grupo e da categoria. Quem descreve o problema ("chuveiro queimado")
não acha o serviço.

## O que muda

- Banco: `servico_servicos` ganha `descricao` (texto opcional) e `flags` (lista de palavras-chave).
- API: `GET /servicos/publico/busca?termo=` procura em nome, flags, descrição, grupo e categoria, sem diferenciar
  acento e maiúscula. Ordem: nome, flags, descrição, grupo/categoria. Só serviços visíveis; mínimo de 2 letras.
- App: a request sai 0,5 s depois da última tecla, ou na hora com Enter. Mostra que está buscando, trata erro e
  descarta resposta atrasada. Vale nas três telas que usam `BuscaServicos.vue`.
- Painel: descrição e flags editáveis na coluna de serviços.

## Abordagens

1. **Busca na API (escolhida):** o app pede só os resultados; a árvore pública não cresce.
2. Mandar os campos na árvore e filtrar no app: sem espera, mas árvore mais pesada e sem a request pedida.
