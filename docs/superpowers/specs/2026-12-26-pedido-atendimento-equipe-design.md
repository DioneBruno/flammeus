# Atendimento da equipe no detalhe do pedido

Situação: aprovado em 2026-12-26.

Itens marcados com **(proposta)** foram sugeridos no desenho e aprovados junto com ele.

## Por quê

Há pedidos em que nenhum prestador mostra interesse, e o cliente fica sem resposta. Nesses casos a equipe entra em
contato com o cliente e, em paralelo, com um prestador, e vincula o prestador ao serviço.

## O que muda

Em `frontend/src/pages/servicos/pedidoDetalhe.vue`, a equipe passa a poder:

1. vincular um prestador ao serviço;
2. ver as conversas de cada prestador com o cliente;
3. conversar com o cliente e, em conversa paralela, com prestadores.

Fora do escopo: anexos no chat da equipe, vincular outro prestador depois de contratado, distribuir atendimentos entre
pessoas da equipe.

## Regras

### Quando a equipe pode chamar
- Só se inicia atendimento em pedido `aberto` e **sem nenhum interessado** (nenhuma linha em `servico_conversas`).
  O backend valida; a tela desabilita o botão e explica o motivo.
- A primeira mensagem, ao cliente ou a um prestador, abre o atendimento do pedido. Se depois surgir um interessado, o
  atendimento continua, inclusive com novos prestadores. **(proposta)**
- Dá para escrever enquanto o pedido está `aberto` ou `contratado`; nos demais status, só leitura. **(proposta)**
- O detalhe e a lista de pedidos mostram "Nenhum interessado" nos pedidos abertos sem conversa. **(proposta)**

### Conversa da equipe
- Uma conversa por pedido e pessoa. Cliente e prestador não veem a conversa um do outro com a equipe.
- Só texto, até 2000 caracteres, como no chat atual. **(proposta)**
- No app aparece em "Conversas" com o nome do app da empresa. Quem da equipe escreveu fica gravado e aparece só no
  painel. **(proposta)**
- O prestador vê título, serviço, bairro e cidade; endereço completo e contato só depois do vínculo, como hoje.
- Quem recebe é avisado pelo socket; se estiver offline, por e-mail, no máximo um a cada 15 minutos por conversa.
- Só a equipe inicia; cliente e prestador respondem.

### Vincular
- Só pedido `aberto`. Prestador `aprovado`, que atende o serviço e a cidade do pedido e não é o próprio cliente. Não
  exige plano ativo nem conversa anterior, porque a equipe pode ter combinado por telefone. **(proposta)**
- O pedido vira `contratado`. A conversa entre cliente e prestador é criada (ou reaproveitada) com uma mensagem de
  sistema; as demais viram somente leitura; os contatos são liberados; os dois são avisados. **(proposta)**
- Se já houver interessados, a confirmação avisa que a escolha do cliente será substituída. **(proposta)**
- Fica gravado qual usuário da equipe vinculou. **(proposta)**
- Usa a mesma trava do pedido (`FOR UPDATE`): se cliente e equipe agirem juntos, só um consegue.

### Ver conversas entre cliente e prestadores
- Só leitura, com fotos e áudios. Abrir no painel não marca mensagens como lidas nem avisa ninguém.
- Muda a regra atual de chat privado. O app passa a avisar na conversa: "A equipe pode ver esta conversa para ajudar no
  atendimento." **(proposta)** A frase sobre conversa privada sai do painel, e os documentos são corrigidos.

## Formas consideradas

- **Conversa separada (escolhida):** tabelas próprias. Mais código, mas não altera contratar, cancelar e ocorrências.
- **Usar o chat atual:** reaproveita telas, mas toda conversa hoje pressupõe cliente e prestador; risco de regressão.
- **WhatsApp pelo painel:** mais rápido, sem histórico, e o celular é opcional no cadastro.

## Como será feito

**Banco**
- `servico_atendimentos`: empresa, pedido, pessoa, papel (`cliente`/`prestador`), última mensagem, último e-mail. Único
  por pedido e pessoa.
- `servico_atendimento_mensagens`: atendimento, autor (usuário da equipe ou pessoa), texto, lida em.
- `servico_pedidos.vinculado_por_uuid`: usuário da equipe, nulo quando o cliente contratou.

O horário do último e-mail fica no atendimento porque `servico_email_envios` só aceita `servico_conversas`.

**API do painel** (`/servicos/painel/pedidos/:uuid`)
- `GET /prestadores-disponiveis?busca=`, `POST /vincular`
- `GET /conversas/:conversaUuid/mensagens`
- `GET /atendimentos`, `POST /atendimentos` (pessoa e primeira mensagem)
- `GET` e `POST /atendimentos/:atendimentoUuid/mensagens`, `POST .../lidas`

**API do app** (`/servicos/app/atendimentos`): listar, ler, responder e marcar como lidas; só o próprio participante.

**Painel:** componentes próprios para chat, conversas e vínculo, para o `pedidoDetalhe.vue` não crescer demais. O painel
recebe as mensagens por socket (incluído depois); sem conexão, atualiza a cada 10 segundos, como o app já faz.

**App:** "Conversas" junta os atendimentos às conversas atuais; a tela do atendimento tem rota própria.

**Testes:** regra de sem interessados, isolamento por empresa e por participante, vínculo simultâneo ao do cliente,
leitura sem marcar como lida e limite de e-mail.

**Base do código:** esta branch está 4 commits atrás de `fix/captura-video-camera`, sem divergência. Antes de programar,
avançar até ela.
