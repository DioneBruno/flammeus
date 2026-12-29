# Entregas com vários destinos: plano de implementação

> **Para quem executa:** usar superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa.
> Sem commits até o usuário pedir: cada tarefa termina com os testes passando e o diff conferido.

**Objetivo:** empresa com plano publica um pedido com uma partida e vários destinos; um prestador marca cada entrega e o
cliente acompanha.

**Arquitetura:** os destinos saem de `servico_pedidos.destino_*` e viram linhas de `servico_pedido_paradas`, para todo
pedido com trajeto. O plano do cliente é um cadastro próprio, ligado a `servico_pessoas`. As respostas mantêm
`trajeto.destino` para o app antigo em cache.

**Tecnologia:** NestJS, Postgres (SQL direto), Jest com banco; Quasar/Vue 3 no app e no painel.

**Desenho:** `docs/superpowers/specs/2026-12-29-entregas-varios-destinos-design.md`

## Restrições

- Destinos por pedido: 1; ou até `max_destinos` (2 a 50) quando o serviço tem `varios_destinos` **e** o cliente tem plano ativo.
- Situação da parada: `pendente`, `entregue`, `nao_entregue`. Motivo obrigatório só em `nao_entregue`, até 200 caracteres.
- Recebedor: nome até 150, observação até 300, telefone por `normalizarTelefone`. Só em serviço com `varios_destinos`.
- Mensagens fixas: "Seu plano permite até N destinos por pedido"; "Este pedido aceita só um destino"; "Informe o local de
  chegada"; "Marque todas as entregas antes de finalizar"; "Plano em uso".
- Todo SQL filtra `company_uuid` e `deleted_at IS NULL`. Erros são `ApiError` em português.
- Sem SMS ou e-mail por parada. As colunas `destino_*` não são lidas nem gravadas, e não são removidas nesta versão.
- Pedido de um destino em serviço sem `varios_destinos`: nenhuma etapa ou toque a mais para cliente e prestador.

## Pontos de atenção (cada um tem teste na tarefa indicada)

1. Marcar a entrega e finalizar ao mesmo tempo: nunca fica pedido finalizado com parada pendente (tarefa 5).
2. Corpo malformado em `paradas` (não é lista, item nulo, lista de 1000 itens): 400, sem consultar cidade por item (tarefa 4).
3. Dois destinos no mesmo ponto (duas entregas no mesmo prédio): aceitos, distância 0 entre eles (tarefa 4).
4. Plano reduzido, desativado ou retirado com a tela do pedido aberta: o backend usa o plano do momento do envio; pedido
   já criado continua inteiro (tarefa 4).
5. Busca de cliente com `%` ou `_`: tratada como texto (tarefa 3).

## Preparação

- A worktree não tem `node_modules` nem `backend/.env`. Rodar `npm ci` em `backend`, `frontend` e `app-servicos` da
  worktree. Para o `.env`, usar o do checkout principal (`/home/dione/Projetos/flammeus/backend/.env`), sem exibir o conteúdo.
- Conferir que `DB_DEFAULT_HOST` aponta para o banco **local** (container `kehila-database`) antes de qualquer migration.
  Se não apontar, parar e perguntar.
- Linha de base: em `backend`, `npx jest -i --forceExit src/@modules/servicos src/http/servicos`. Anotar o que já falhava.

## Tarefa 1: banco e conversão

**Arquivos**
- Criar `backend/src/@infra/database/migrations/servicos/1793000003100-servico-paradas-planos-cliente.migration.ts`
- Criar `backend/src/@infra/database/scripts/converterDestinos.ts` e os scripts npm `servicos:converter-destinos` e
  `servicos:converter-destinos:prod`, no formato de `admin:criar` e `admin:criar:prod`
- Testar em `backend/src/@modules/servicos/__test__/schema.db.test.ts` e, novo, `pedidos/__test__/converterDestinos.test.ts`

**Produz**
- `servico_pedido_paradas`: colunas padrão; `pedido_uuid` (FK `servico_pedidos`, `ON DELETE CASCADE`); `ordem smallint`
  a partir de 1; `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `uf` com os tamanhos de
  `servico_pessoas`; `latitude` e `longitude numeric(9,6) NOT NULL`; `recebedor_nome varchar(150)`, `recebedor_telefone
  varchar(11)`, `observacao varchar(300)`; `status varchar(12) DEFAULT 'pendente'`; `motivo varchar(200)`; `marcada_em timestamp`.
  CHECK do status, das coordenadas (±90/±180) e de motivo presente só em `nao_entregue`. Índice único parcial `(pedido_uuid, ordem)`.
- `servico_planos_cliente`: colunas padrão; `nome varchar(60)`; `valor_mensal decimal(12,2) DEFAULT 0`; `max_destinos
  smallint` com CHECK 2..50; `ativo DEFAULT true`. Índice único parcial `(company_uuid, lower(nome))`.
- `servico_pessoas.plano_cliente_uuid` (FK, nulo) e `servico_servicos.varios_destinos boolean NOT NULL DEFAULT false`.
- `CK_servico_pedidos_destino` trocado por `CK_servico_pedidos_distancia`: `distancia_km IS NULL OR distancia_km >= 0`.
- `CONVERTER_DESTINOS_SQL: string`, exportada pela migration e usada também pelo script.

**Passos**
- [ ] Testes que falham:
  - `CK das paradas`: status `x`, latitude 91, `nao_entregue` sem motivo e `entregue` com motivo → código `23514`; mesma `ordem` no pedido → `23505`
  - `CK do plano`: `max_destinos` 1 e 51 → `23514`; "Loja" e "loja" na mesma empresa → `23505`, em empresas diferentes → aceito
  - `converte uma vez`: pedidos `aberto`, `finalizado` e `avaliado` com `destino_*`, e um sem trajeto; rodar o SQL **duas
    vezes** → uma parada por pedido com trajeto e nenhuma no outro; coordenadas e cidade iguais às de `destino_*`; `aberto` → `pendente` com
    `marcada_em` nulo; os outros → `entregue` com `marcada_em = finalizado_em`
- [ ] Rodar os dois arquivos com `npx jest -i --forceExit <arquivos>`: falham por tabela inexistente.
- [ ] Escrever a migration. O `INSERT` da conversão filtra `distancia_km IS NOT NULL AND destino_latitude IS NOT NULL` e
  `NOT EXISTS` parada do pedido. O `down` remove só o que o `up` criou; não recria o CHECK antigo, que pedidos novos violariam.
- [ ] `npm run migration:run-dev`; rodar os testes: passam.

## Tarefa 2: parâmetro "Vários destinos" no serviço

**Arquivos:** `arvore/arvore.repository.ts`, `arvore/arvore.usecases.ts`, `http/servicos/painelCadastros.controller.ts`
(`camposServico`); testes em `arvore/__test__/arvore.test.ts`, `categorias/__test__/categorias.test.ts`,
`http/servicos/__test__/publico.controller.test.ts`.

**Produz:** `ParametrosServico = { pedeTrajeto: boolean; aceitaMidia: boolean; variosDestinos: boolean }`, também em
`ServicoVisivel`, na árvore pública e na do painel.

**Passos**
- [ ] Testes que falham: ligar com trajeto → `variosDestinos: true` nas duas árvores e em `servicoVisivel`; ligar sem
  trajeto → 400 "Ligue o trajeto para aceitar vários destinos"; desligar `pedeTrajeto` num serviço que tinha os dois → os
  dois ficam `false`; valor `"sim"` → 400. Acrescentar `variosDestinos: false` às respostas exatas que os testes atuais comparam.
- [ ] Implementar em `parametros()` e nos SELECT, INSERT e UPDATE. Os três arquivos de teste passam.

## Tarefa 3: planos de cliente e clientes no painel

**Arquivos**
- Criar `planosCliente/planosCliente.repository.ts`, `planosCliente/planosCliente.usecases.ts`,
  `planosCliente/__test__/planosCliente.test.ts` em `backend/src/@modules/servicos/`
- Criar `backend/src/http/servicos/painelClientes.controller.ts`
- Alterar `pessoas/pessoas.usecases.ts` (`MeuPerfilUsecase`), `http/servicos/servicos.module.ts` (providers e lista de
  middlewares do painel), `http/servicos/__test__/painel.http.test.ts`

**Produz**
```ts
type PlanoCliente = { uuid: string; nome: string; valorMensal: number; maxDestinos: number; ativo: boolean };
type ClientePainel = { uuid: string; nome: string; tipo: "PF" | "PJ"; telefone: string | null; email: string | null;
  plano: { uuid: string; nome: string; ativo: boolean } | null };
class PlanosClienteRepository {
  /** Plano ativo da pessoa, ou null. */
  planoDaPessoa(companyUuid: string, pessoaUuid: string): Promise<{ nome: string; maxDestinos: number } | null>;
  // listar, buscar, incluir, alterar, deletar: como em PlanosRepository
}
class ClientesPainelUsecase {
  listar(companyUuid: string, q: { busca?: string; planoUuid?: string; pagina?: string; porPagina?: string }): Promise<{ data: ClientePainel[]; meta: { total: number } }>;
  alterarPlano(companyUuid: string, pessoaUuid: string, planoUuid: unknown): Promise<void>;
}
```
- `MeuPerfilUsecase.obter` passa a incluir `planoCliente: { nome, maxDestinos } | null`.
- Rotas `/servicos/painel`: `GET/POST planos-cliente`, `PATCH/DELETE planos-cliente/:uuid` (DELETE com `exigirAdmin`),
  `GET clientes`, `PATCH clientes/:uuid/plano`.

**Passos**
- [ ] Testes que falham:
  - CRUD com `maxDestinos` 5; 1, 51, 2.5 e `"5"` → 400 "Máximo de destinos deve ser entre 2 e 50"; nome repetido → 409
    "Já existe um plano com este nome"; plano de outra empresa → 404
  - excluir plano atribuído → 409 "Plano em uso"; depois de retirar do cliente, exclui
  - `alterarPlano`: atribui; `null` retira; plano inativo, inexistente ou de outra empresa → 400 "Plano inválido"; pessoa de
    outra empresa → 404 "Cliente não encontrado"
  - `planoDaPessoa`: `null` sem plano e com plano desativado; volta a valer ao reativar
  - `listar`: só `eh_cliente`; busca por nome, telefone com máscara e e-mail; busca `%` não traz todos; filtro por plano;
    `porPagina` limitado a 100; total correto
  - `obter`: `planoCliente` com o plano ativo e `null` com ele desativado
  - HTTP: usuário externo → 403 em `clientes` e `planos-cliente`
- [ ] Implementar seguindo `planos/` e `PrestadoresRepository.listar`. `deletar` e `alterarPlano` travam a linha do plano
  (`FOR UPDATE` e `FOR SHARE`), para não excluir um plano que está sendo atribuído. Os testes passam.

## Tarefa 4: criar e consultar pedidos com paradas

**Arquivos**
- Criar `pedidos/paradas.ts` (tipos, validação, montagem do trajeto) e `pedidos/paradas.repository.ts` (inserir e buscar)
- Alterar `pedidos/criarPedido.usecase.ts`, `pedidos/pedidos.repository.ts`, `pedidos/painelPedidos.repository.ts`,
  `http/servicos/servicos.module.ts`
- Testes: `pedidos/__test__/paradas.test.ts` (novo), `pedidos.test.ts`, `pedidosPrestador.test.ts`, `contratacao.test.ts`

**Produz**
```ts
type StatusParada = "pendente" | "entregue" | "nao_entregue";
type Parada = { uuid: string; ordem: number; cep: string | null; logradouro: string | null; numero: string | null;
  complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null; latitude: number; longitude: number;
  recebedorNome: string | null; recebedorTelefone: string | null; observacao: string | null;
  status: StatusParada; motivo: string | null; marcadaEm: Date | null };
type VisaoTrajeto = "resumo" | "completa" | "encerrada";
type TrajetoResposta = { distanciaKm: number; paradasQtd: number; variosDestinos: boolean;
  cidades: string[];               // "Cuiabá - MT", sem repetir, na ordem das paradas
  destino: { cidade: string | null; uf: string | null; latitude?: number; longitude?: number }; // última parada; app antigo
  paradas?: Parada[] };            // ausente em "resumo"
function montarTrajeto(linha: any, paradas: Parada[], visao: VisaoTrajeto): TrajetoResposta | null;
function paradasDosPedidos(db: Sql, companyUuid: string, pedidos: string[]): Promise<Map<string, Parada[]>>;
```
- `CriarPedidoUsecase` ganha o 3º parâmetro opcional `planos?: Pick<PlanosClienteRepository, "planoDaPessoa">`; sem ele, um destino.
- Visões: `resumo` em `meus`, `disponiveis` e `detalheDisponivel`; `completa` no detalhe do cliente, no painel e em
  `trabalhos`/`contato` com pedido `contratado`; `encerrada` em `trabalhos`/`contato` nos demais status, com
  `recebedorNome`, `recebedorTelefone` e `observacao` nulos.
- `variosDestinos` vem de `servico_servicos`. Pedido com `distancia_km` nula → trajeto `null`.

**Passos**
- [ ] Testes que falham (mesma área e pontos de `pedidos.test.ts`: partida `-15.6,-56.1`):
  - plano de 3 e serviço ligado, 3 paradas → `ordem` 1, 2 e 3 e `distancia_km` igual à soma dos trechos na ordem enviada;
    invertendo a ordem, a distância acompanha
  - 4 paradas com plano de 3 → 400 "Seu plano permite até 3 destinos por pedido"; 2 paradas sem plano, com plano
    desativado ou em serviço desligado → 400 "Este pedido aceita só um destino"; nenhum pedido gravado
  - reduzir o plano para 2 depois de criar com 3 → o detalhe continua com 3 paradas
  - `paradas: []`, ou sem `paradas` e sem `destino` → "Informe o local de chegada"; `paradas: "x"` ou `[null]` → 400;
    1000 itens → 400 sem nenhuma chamada ao localizador da chegada
  - duas paradas no mesmo ponto → aceitas, trecho 0
  - `destino` sozinho → uma parada; com os dois, vale `paradas`
  - cidade: ponto na área → a do perímetro, mesmo com outro `cidadeIbge`; fora com `cidadeIbge` → a digitada; fora sem → nula
  - telefone `(65) 99999-0000` → `65999990000`; `123` → 400 "Telefone de quem recebe inválido"; nome com 151 e observação
    com 301 → 400; em serviço desligado, os três campos são ignorados
  - privacidade: serializar `disponiveis` e `detalheDisponivel` e conferir que não contêm rua, coordenadas, nome, telefone
    nem observação; `trabalhos` traz tudo em `contratado` e esconde os três campos depois de finalizar
  - empresa B não vê paradas da empresa A
- [ ] Atualizar os testes atuais que leem `destino_*` ou comparam o `trajeto` antigo: passam a conferir
  `servico_pedido_paradas` e `TrajetoResposta`. A cobertura do `destino` enviado pelo app antigo fica.
- [ ] Implementar. A quantidade é validada **antes** de localizar cidades. As paradas entram na mesma transação do pedido.
  As listagens buscam paradas numa consulta só, por `paradasDosPedidos`.
- [ ] Remover `COLUNAS_TRAJETO`, `trajetoDaLinha` e `TrajetoPedido`; `grep -rn "destino_" backend/src --include=*.ts` só
  encontra migrations e o teste da conversão. A pasta `pedidos/__test__` passa.

## Tarefa 5: marcar entregas e finalizar

**Arquivos:** criar `pedidos/marcarParada.usecase.ts` e `pedidos/__test__/marcarParada.test.ts`; alterar
`pedidos/pedidos.repository.ts` (`finalizar`), `pedidos/paradas.repository.ts`, `http/servicos/appPrestador.controller.ts`,
`http/servicos/servicos.module.ts`.

**Produz**
- `MarcarParadaUsecase.execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string, paradaUuid: string, body: { status?: unknown; motivo?: unknown }): Promise<Parada>`
- `POST /servicos/app/prestador/trabalhos/:uuid/paradas/:paradaUuid` → 200 com a parada

**Passos**
- [ ] Testes que falham:
  - `entregue` grava `marcada_em`; `nao_entregue` com motivo grava; sem motivo → 400 "Informe o motivo"; 201 caracteres →
    400; status inválido → 400; voltar a `pendente` limpa motivo e horário; motivo enviado com `entregue` é ignorado
  - cada marcação emite `pedido:atualizado` ao cliente com `{ pedidoUuid, status: "contratado" }` e não chama `avisos.avisar`
  - outro prestador, parada de outro pedido e outra empresa → 404; pedido `aberto` ou `finalizado` → 404 ou 409 "Só é possível
    marcar entregas de um pedido em andamento" (404 quando não há contratado)
  - finalizar com várias e uma pendente → 409 "Marque todas as entregas antes de finalizar"; com uma `nao_entregue` e o
    resto `entregue` → finaliza
  - finalizar com uma parada pendente → ela vira `entregue`; se estava `nao_entregue`, continua; pedido sem trajeto finaliza como hoje
  - simultâneo, com a técnica de trava de `contratacao.test.ts`: voltar para `pendente` e finalizar ao mesmo tempo → nunca
    `finalizado` com parada `pendente`
- [ ] Implementar com `travarPedido` nos dois caminhos. Os testes passam.
- [ ] Rodar o conjunto da preparação, `npx tsc --noEmit --incremental false` e o eslint **sem** `--fix` nos arquivos
  alterados: sem falhas novas.

## Tarefa 6: painel

**Arquivos (em `frontend/src`)**
- Criar `@modules/servicos/planoCliente.http.ts`, `@modules/servicos/cliente.http.ts`, `pages/servicos/clienteListar.vue`,
  `components/servicos/PlanosCliente.vue`, `components/servicos/ParadasPedido.vue`
- Alterar `pages/servicos/planoListar.vue`, `pages/servicos/pedidoDetalhe.vue`, `pages/servicos/categoriaListar.vue`,
  `pages/servicos/servicos.service.ts`, `components/servicos/ColunaCatalogo.vue`, `@modules/servicos/categoria.http.ts`,
  `@modules/servicos/pedido.http.ts`, `boot/servicos.boot.ts`, `router/routes.ts`, `layouts/menu.ts`

**Passos**
- [ ] Clientes HTTP com os tipos da tarefa 3, registrados no boot como `servicoPlanoClienteHttp` e `servicoClienteHttp`.
- [ ] Planos: abas "Prestadores" (conteúdo atual, sem mudança) e "Clientes" (`PlanosCliente.vue`: nome, valor mensal,
  máximo de destinos, ativo; excluir só para admin).
- [ ] Clientes: rota `servicos/clientes` (`servicos.clientes`) e item de menu depois de "Prestadores", ícone `groups`.
  Lista no padrão de `prestadorListar.vue`; "Alterar plano" abre um diálogo com os planos ativos e "Sem plano". Plano
  desativado aparece como "Nome (inativo)".
- [ ] Catálogo: opção `variosDestinos` (ícone `alt_route`, dica "Clientes com plano informam vários destinos no mesmo
  pedido."), desabilitada sem trajeto; desligar o trajeto desliga as duas na tela.
- [ ] Detalhe do pedido: `ParadasPedido.vue` com ordem, recebedor, endereço, mapa, situação, horário e motivo; contador
  "2 de 4 entregues" quando houver mais de uma.
- [ ] `npm run lint` e `npx vue-tsc --noEmit`: sem erros novos.

## Tarefa 7: app, novo pedido

**Arquivos (em `app-servicos/src`)**
- Criar `components/ListaParadas.vue` e `@modules/servicos/paradas.ts`
- Alterar `pages/cliente/novoPedido.vue`, `@modules/servicos/pedido.http.ts`, `@modules/servicos/categoria.http.ts`,
  `@modules/http/servicos.http.ts` (`Eu`), `stores/sessao.ts` (`planoCliente`)

**Produz**
```ts
interface ParadaForm { chave: string; ponto: Coordenadas; endereco: EnderecoDigitado | null;
  recebedorNome: string; recebedorTelefone: string; observacao: string }
interface ParadaInput { latitude: number; longitude: number; cep?: string; logradouro?: string; numero?: string;
  complemento?: string; bairro?: string; cidadeIbge?: number; recebedorNome?: string; recebedorTelefone?: string; observacao?: string }
function paraEnvio(p: ParadaForm): ParadaInput;                     // campo vazio não vai
function distanciaTotal(partida: Coordenadas, pontos: Coordenadas[]): number;
// ListaParadas.vue: v-model ParadaForm[]; props partida: Coordenadas | null, maximo: number, nomePlano: string | null
```

**Passos**
- [ ] Serviço **sem** `variosDestinos`: o cartão "Local de chegada" fica como está, sem diálogo novo ao marcar no mapa. O
  envio passa a ser `paradas: [uma]`, com o endereço digitado, quando houver.
- [ ] Serviço **com** `variosDestinos`: `ListaParadas` no lugar do cartão, com `maximo = planoCliente?.maxDestinos ?? 1`.
  Adicionar e editar usam `EnderecoTrajeto` e `MapaLocal`; ao marcar direto no mapa, abre `completar`, que pode ser pulado.
  Cada parada tem nome, telefone e observação opcionais.
- [ ] Com `maximo` 1: sem ordem, contador ou "Adicionar destino". Acima de 1: botões para cima, para baixo e remover (com
  `aria-label`), "2 de 5 do plano Loja" e distância total; no limite, "Seu plano permite até 5 destinos por pedido".
- [ ] Ao abrir a página, chamar `sessao.carregarEu()` para ler o plano atual. Trocar para um serviço sem `variosDestinos`
  mantém só a primeira parada; se o plano diminuiu, avisar e bloquear o envio, sem apagar paradas.
- [ ] `conferirLocal` exige ao menos uma parada. `npm run lint` e `npx vue-tsc --noEmit`: sem erros novos.

## Tarefa 8: app, acompanhamento e entrega

**Arquivos (em `app-servicos/src`)**
- Criar `components/ParadasPedido.vue` (props `paradas: Parada[]`, `marcavel: boolean`; evento `marcar(uuid, status, motivo?)`)
- Alterar `components/TrajetoPedido.vue`, `pages/cliente/pedido.vue`, `pages/cliente/meusPedidos.vue`,
  `pages/prestador/trabalhos.vue`, `pages/prestador/pedidoDisponivel.vue`, `pages/prestador/pedidosParaMim.vue`,
  `@modules/servicos/prestador.http.ts` (`marcarParada`)

**Passos**
- [ ] Mostrar `ParadasPedido` quando `variosDestinos || paradasQtd > 1`. Nos demais, "Chegada" como hoje, agora com o
  endereço digitado, se houver.
- [ ] Cliente: "2 de 4 entregues", situação, horário e motivo; atualiza pelo `pedido:atualizado` já escutado na página.
- [ ] Prestador: por parada, "Abrir rota" (sem origem fixa, para o mapa sair da posição atual), "Ligar" se houver
  telefone, "Entregue", "Não entregue" (diálogo com motivo obrigatório) e "Corrigir" numa já marcada. "Finalizei o serviço"
  desabilitado enquanto houver pendente em pedido com mais de uma, com o motivo escrito abaixo.
- [ ] Antes de contratar: "4 entregas · 8,4 km · Cuiabá - MT, Várzea Grande - MT"; com uma parada, o texto atual. Lista de
  cidades vazia → "fora das cidades atendidas".
- [ ] `npm run lint` e `npx vue-tsc --noEmit`: sem erros novos.

## Tarefa 9: conferência no navegador e documentação

- [ ] Com backend, painel e app da worktree no ar e dados de teste locais: criar o plano "Loja" com 3 destinos, atribuir ao
  cliente, ligar "Vários destinos" no Motoboy, pedir com 3 destinos, contratar, marcar 2 entregues e 1 não entregue,
  finalizar e avaliar. O cliente vê cada marcação sem recarregar.
- [ ] Repetir com um destino num serviço de trajeto comum: mesmos passos de antes, e "Finalizei o serviço" conclui num toque.
- [ ] Conferir em 375 px de largura o novo pedido, os trabalhos e o detalhe.
- [ ] Atualizar `docs/backend/modulos/servicos.md` (tabelas, migration, regras, rotas, privacidade),
  `docs/frontend/modulos/servicos.md` e `docs/pendencias.md` (remover `destino_*` e a compatibilidade com `destino`).
- [ ] Documentar o deploy nesta ordem: `migration:run`, subir o backend, `servicos:converter-destinos:prod`, subir painel e app.
- [ ] Rodar de novo o conjunto do backend e registrar o resultado.
