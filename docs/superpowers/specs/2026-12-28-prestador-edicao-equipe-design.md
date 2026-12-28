# Edição do prestador pela equipe

Situação: aprovado em 2026-12-28.

## O que muda

No detalhe do prestador do painel, as abas Cadastro, Serviços e Cidades atendidas ganham um botão **Editar**, que abre um
formulário só daquela parte. Antes, só o próprio prestador editava esses dados, pelo app.

- Cadastro: tipo (PF/PJ), documento, nome, nome fantasia e descrição.
- Serviços: marcar por categoria, grupo ou serviço, com busca.
- Cidades: buscar para adicionar e remover.

Fora do escopo: telefone e e-mail (ligados ao acesso ao app), foto e portfólio.

## Regras

- O status não muda: quem edita é a própria equipe. No app, trocar documento ou nome continua voltando para análise.
- Valem as mesmas validações e limites do app.
- Vale em qualquer status, e o prestador não é avisado.

## Abordagens

- **Escolhida:** três rotas `PATCH` no painel, uma por aba.
- Reaproveitar a gravação do app: salva o perfil inteiro, e editar uma parte poderia sobrescrever o que o prestador acabou
  de mudar nas outras.
