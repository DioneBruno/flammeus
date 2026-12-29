# Entregas com vários destinos

Situação: aprovado em 2026-12-29.

Itens marcados com **(proposta)** foram sugeridos no desenho e aprovados junto com ele.

## Por quê

Empresas que entregam produtos (loja de confecções, farmácia e outras) precisam pedir um motoboy para várias entregas de
uma vez. Hoje o pedido aceita uma partida e uma chegada, então três entregas exigem três pedidos.

## Objetivos

1. Cliente com plano que permite publica **um pedido com uma partida e vários destinos**.
2. **Um só prestador** faz todas as entregas do pedido.
3. O prestador marca **cada entrega**, e o cliente acompanha na hora.
4. A equipe cria os planos de cliente e os atribui pelo painel.

**Fora do escopo:** dividir o pedido entre prestadores; cobrança do plano; mudar os destinos depois de publicar; otimizar
a rota; comprovante por foto ou assinatura; importar planilha; agenda de endereços salvos; link de acompanhamento para
quem recebe.

**Não pode acontecer:** o pedido de um destino só ficar mais trabalhoso do que hoje; nome, telefone ou endereço de quem
recebe aparecer para prestador não contratado.

## Caminhos considerados

| Caminho | Prós e contras | Decisão |
|---|---|---|
| **Lista de paradas para todo pedido com trajeto** | Um só jeito de criar, mostrar e entregar; a chegada ganha endereço completo. Exige converter pedidos e retestar o fluxo atual | **Escolhido** |
| Lista só para pedidos com vários destinos | Menos risco agora, mas dois tipos de trajeto em todas as telas | Descartado |
| Paradas em JSON dentro do pedido | Sem tabela nova, mas frágil para marcar cada entrega com horário e motivo | Descartado |

## Regras

### Quem pode informar vários destinos
- São necessárias duas coisas: o **serviço** aceita vários destinos e o **cliente** tem plano. Fora disso, um destino.
- Novo parâmetro do serviço, "Vários destinos", desligado por padrão e só disponível com "Trajeto" ligado. A equipe liga
  no Motoboy; transporte de passageiro e mudança continuam com um destino. **(proposta)**
- O plano define o **máximo de destinos por pedido**, de 2 a 50. **(proposta)**
- O plano não exige cadastro PJ: quem decide é a equipe, ao atribuir. **(proposta)**
- O limite é conferido no backend ao criar o pedido. Mudar ou retirar o plano não afeta pedidos já criados.
- Plano desativado deixa de valer: quem o tem volta a um destino por pedido, e ele não pode ser atribuído. É como já
  funciona o plano do prestador. Plano em uso não pode ser excluído (409 "Plano em uso"). **(proposta)**

### Paradas
- Cada parada tem ponto no mapa (obrigatório) e endereço: CEP, rua, número, complemento, bairro e cidade. Quem marca
  direto no mapa pode pular o endereço, como já acontece na partida.
- Em serviço com "Vários destinos", a parada também aceita nome (150) e telefone de quem recebe e observação (300), todos
  opcionais.
- A partida continua obrigatória e dentro da área atendida. A parada pode ficar fora da área, como hoje.
- Cidade da parada: a do perímetro atendido que contém o ponto; sem ela, a cidade do endereço digitado; sem as duas, nula.
- O cliente define a ordem. O prestador pode entregar em outra.
- Distância do pedido: soma em linha reta de partida → 1ª → 2ª → … → última, na ordem do cliente, sem a volta.

### Entrega
- Situação da parada: `pendente`, `entregue` ou `nao_entregue`. Esta última exige motivo (até 200 caracteres).
- Só o prestador contratado marca, e só com o pedido `contratado`. Até finalizar, ele pode corrigir uma marcação,
  inclusive voltar para `pendente`. **(proposta)**
- **Finalizar com várias paradas:** todas precisam estar marcadas; senão, 409 "Marque todas as entregas antes de
  finalizar". Entrega com `nao_entregue` não impede finalizar.
- **Finalizar com uma parada:** se ela estiver pendente, é marcada como entregue junto. Um toque, como hoje.
- Cada marcação atualiza a tela do cliente pelo socket (`pedido:atualizado`). Não envia SMS nem e-mail por parada, para
  não gerar custo e excesso de avisos; o aviso de serviço finalizado continua. **(proposta)**
- Estados do pedido, contratação, cancelamento, avaliação e "não realizado" não mudam.

### Quem vê o quê

| Quem | Vê |
|---|---|
| Prestador antes de contratar | quantidade de paradas, cidades (sem repetir) e distância total |
| Prestador contratado, pedido `contratado` | tudo de cada parada |
| Prestador contratado, pedido encerrado | paradas e situação, **sem** nome, telefone e observação **(proposta)** |
| Cliente dono e equipe no painel | tudo, sempre |

## Telas

### App: novo pedido, etapa "Trajeto"
```
(A) Partida     Rua da Loja, 10 - Centro              [Endereço] [Ajustar]
      ↓
(1) Maria       Rua A, 120                            [↑] [↓] [editar] [x]
(2) João        Av. B, 45 ap 302                      [↑] [↓] [editar] [x]
[+ Adicionar destino]    2 de 5 do plano Loja    ·    cerca de 8,4 km
```
- Com um destino permitido, a tela fica como hoje: partida, chegada e distância, sem ordem nem contador.
- No limite do plano, o botão some e aparece "Seu plano permite até 5 destinos por pedido".

### App: acompanhamento (cliente) e trabalho (prestador)
```
2 de 4 entregues
 ✓ 1. Maria · Rua A, 120          entregue 14:10
 ✗ 2. Ana · Rua C, 9              não entregue: ninguém atendeu
 ○ 3. Paulo · Rua D, 300          pendente
```
- O prestador tem, por parada: abrir rota, ligar, "Entregue" e "Não entregue". A rota abre uma parada por vez, porque o
  link do Google Maps limita a quantidade de paradas. **(proposta)**
- Pedido de uma parada em serviço sem "Vários destinos" mostra "Chegada", sem os botões de marcação.
- Na lista de disponíveis: "4 entregas · 8,4 km · Cuiabá, Várzea Grande".

### Painel
- **Planos:** abas "Prestadores" (a atual) e "Clientes" (nome, valor mensal, máximo de destinos, ativo).
- **Clientes (tela nova):** hoje o painel não lista clientes. Lista paginada das pessoas com `eh_cliente`, com nome, contato e plano; busca por nome,
  telefone ou e-mail; filtro por plano; ação para atribuir ou retirar o plano.
- **Catálogo:** opção "Vários destinos" no serviço.
- **Detalhe do pedido:** lista de paradas com situação, horário e motivo.

## Dados

- **`servico_pedido_paradas`** (nova): colunas padrão do módulo, `pedido_uuid`, `ordem`, endereço, `latitude` e
  `longitude` obrigatórias, `recebedor_nome`, `recebedor_telefone`, `observacao`, `status`, `motivo`, `marcada_em`. Única
  por `(pedido_uuid, ordem)` entre as ativas.
- **`servico_planos_cliente`** (nova): colunas padrão, `nome` (60, único por empresa entre os ativos na tabela),
  `valor_mensal` (guardado, sem uso até haver cobrança), `max_destinos`, `ativo`. Separada de `servico_planos`, cuja
  prioridade e atraso de aviso só servem ao prestador.
- **`servico_pessoas.plano_cliente_uuid`**, opcional.
- **`servico_servicos.varios_destinos`**, padrão `false`.
- **`servico_pedidos.distancia_km`** continua, agora com o total. As colunas `destino_*` deixam de ser usadas, mas só são
  removidas numa versão seguinte, para a migration poder rodar com o código antigo no ar.

**Conversão:** cada pedido com trajeto ganha uma parada com as coordenadas e a cidade do destino atual. Em pedido
`finalizado` ou `avaliado` ela nasce `entregue`, com o horário da finalização; nos demais, `pendente`. O CHECK
`CK_servico_pedidos_destino` é trocado por um que só exige `distancia_km >= 0`. O comando de conversão pode ser repetido
sem duplicar e deve rodar de novo depois do deploy, para pegar pedidos criados pelo código antigo nesse intervalo.

## API

| Rota | Mudança |
|---|---|
| `POST /servicos/app/pedidos` | recebe `paradas: [{ latitude, longitude, cep?, logradouro?, numero?, complemento?, bairro?, cidadeIbge?, recebedorNome?, recebedorTelefone?, observacao? }]` |
| `POST /servicos/app/prestador/trabalhos/:uuid/paradas/:paradaUuid` | nova: `{ status, motivo? }` |
| `POST /servicos/app/prestador/trabalhos/:uuid/finalizar` | regra das paradas |
| `GET /servicos/app/eu` | inclui `planoCliente: { nome, maxDestinos }` ou `null` (sem plano ou plano desativado) |
| `GET/POST /servicos/painel/planos-cliente`, `PATCH/DELETE …/:uuid` | novas; excluir só com `exigirAdmin` |
| `GET /servicos/painel/clientes`, `PATCH …/:uuid/plano` | novas; `{ planoUuid }`, com `null` para retirar |

O `trajeto` das respostas passa a ter `distanciaKm`, `paradasQtd`, `cidades` e, para quem pode ver, `paradas`.

**App antigo em cache (PWA):** `POST /pedidos` continua aceitando `destino` como uma parada, e as respostas mantêm
`trajeto.destino` com a última parada. Os dois saem junto com as colunas `destino_*`.

**Erros:** acima do limite, 400 "Seu plano permite até N destinos por pedido"; sem plano ou em serviço que não aceita, 400
"Este pedido aceita só um destino"; nenhuma parada, 400 "Informe o local de chegada"; parada de outro pedido, 404.

## Como conferir

Testes de backend (Jest com banco, como no módulo):
- limite por plano, sem plano e por serviço; `destino` do app antigo;
- distância somada na ordem do cliente;
- marcar, corrigir e finalizar, inclusive marcação e finalização ao mesmo tempo (o pedido é travado com `FOR UPDATE`);
- privacidade em cada linha da tabela "Quem vê o quê";
- isolamento por empresa em planos, clientes e paradas; plano em uso;
- conversão dos pedidos existentes, rodada duas vezes.

O app e o painel não têm testes automáticos: conferir no navegador o pedido com um destino (sem mudança para o cliente) e
o fluxo completo com vários, do pedido à avaliação. Atualizar `docs/backend/modulos/servicos.md` e
`docs/frontend/modulos/servicos.md`.

## Fica com quem constrói

Divisão em componentes, nomes internos, textos menores e aparência dentro do padrão atual do app e do painel.
