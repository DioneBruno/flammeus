# Locais salvos do cliente: plano de implementação

> **Para quem executa:** usar superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa.
> Sem commits até o usuário pedir: cada tarefa termina com os testes passando e o diff conferido.

**Objetivo:** o cliente salva com um nome o local que informou e, nos próximos pedidos, escolhe da lista nas etapas Onde
e Trajeto.

**Arquitetura:** tabela própria por pessoa, com quatro rotas no backend. No app, uma store com a lista e um diálogo que
devolve `LocalEscolhido`, o mesmo formato do mapa. O pedido copia o local; a criação do pedido não muda.

**Tecnologia:** NestJS, Postgres (SQL direto), Jest com banco; Quasar/Vue 3 e Pinia no app.

**Desenho:** `docs/superpowers/specs/2026-12-31-locais-salvos-design.md`

## Restrições

- Nome de 1 a 40 caracteres, sem espaços nas pontas, único por pessoa sem diferenciar maiúsculas. Até 50 locais por pessoa.
- Ponto obrigatório; endereço opcional. Com qualquer campo de endereço preenchido, a cidade é obrigatória.
- Limites: cep 8 dígitos, logradouro 150, número 20, complemento 80, bairro 80.
- Todo SQL filtra `company_uuid` e `pessoa_uuid`. Local de outra pessoa → 404. Excluir é `DELETE` de verdade.
- Erros são `ApiError` em português: "Informe o nome do local", "Nome do local muito longo", "Já existe um local com este
  nome", "Você já tem 50 locais salvos. Exclua um para salvar outro.", "Local não encontrado", "Cidade inválida".
- Quem não usa locais salvos não ganha nenhum passo ou toque no pedido.

## Pontos de atenção

1. Sair e entrar com outra conta no mesmo aparelho: a lista da conta anterior não aparece (tarefa 2).
2. Dois salvamentos ao mesmo tempo com 49 locais: nunca passa de 50 (tarefa 1).
3. Substituir com 50 locais salvos: funciona, porque não cria outro (tarefa 1).
4. Renomear só trocando maiúsculas ("casa" → "Casa"): funciona, não conflita consigo mesmo (tarefa 1).
5. Lista sem conexão: mostra o erro com "Tentar de novo", e endereço e mapa continuam funcionando (tarefas 2 e 3).

## Preparação

- A worktree não tem `node_modules` nem `backend/.env`. Rodar `npm ci` em `backend` e `app-servicos` da worktree. Para o
  `.env`, usar o do checkout principal, sem exibir o conteúdo.
- Os testes usam o banco do `.env`. Antes de migrar, confirmar que o host é local; se não for, parar e perguntar.
- Rodar `npx jest src/@modules/servicos` antes de mudar algo e anotar o que já falha.

---

### Tarefa 1: tabela, regras e rotas no backend

**Arquivos:**
- Criar: `backend/src/@infra/database/migrations/servicos/1793000003200-create-servico_locais_salvos.migration.ts`
- Criar: `backend/src/@modules/servicos/locaisSalvos/locaisSalvos.repository.ts` e `locaisSalvos.usecases.ts`
- Criar: `backend/src/http/servicos/appLocaisSalvos.controller.ts`
- Alterar: `backend/src/http/servicos/servicos.module.ts` (providers, controller e a lista `forRoutes` do `JwtAuthMiddleware`)
- Alterar: `docs/backend/modulos/servicos.md` (migration, tabela, rotas)
- Teste: `backend/src/@modules/servicos/locaisSalvos/__test__/locaisSalvos.test.ts`

**Interfaces (produz):**

```ts
export type LocalSalvo = {
  uuid: string; nome: string; latitude: number; longitude: number;
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: Cidade } | null;
};
export const MAX_LOCAIS_SALVOS = 50;
class LocaisSalvosUsecase {
  constructor(repository: LocaisSalvosRepository, perfil: Pick<MeuPerfilUsecase, "pessoa">)
  listar(companyUuid: string, userUuid: string): Promise<LocalSalvo[]>              // por lower(nome)
  salvar(companyUuid: string, userUuid: string, body: any): Promise<LocalSalvo>
  renomear(companyUuid: string, userUuid: string, uuid: string, nome: unknown): Promise<LocalSalvo>
  excluir(companyUuid: string, userUuid: string, uuid: string): Promise<void>
}
```

| Rota | Corpo | Resposta |
|---|---|---|
| `GET /servicos/app/locais` | | 200 `{ locais: LocalSalvo[] }` |
| `POST /servicos/app/locais` | `{ nome, latitude, longitude, cep?, logradouro?, numero?, complemento?, bairro?, cidadeIbge?, substituir? }` | 201 `{ local }` |
| `PATCH /servicos/app/locais/:uuid` | `{ nome }` | 200 `{ local }` |
| `DELETE /servicos/app/locais/:uuid` | | 204 |

Campo de endereço vazio volta como `""`, para casar com `EnderecoDigitado` do app.

- [ ] **1. Migration.** Colunas do desenho, `cidade_ibge integer NULL`, `latitude`/`longitude numeric(9,6) NOT NULL` com o
  CHECK de limites de `servico_pedido_paradas`, FKs com `ON DELETE CASCADE` para empresa e pessoa, sem `deleted_at`. Índice
  único `UQ_servico_locais_salvos_nome` em `(company_uuid, pessoa_uuid, lower(nome))`. `down` remove a tabela.
  Rodar `npm run migration:run-dev`.
- [ ] **2. Testes que falham**, com a preparação de `planosCliente.test.ts` (empresas A e B; duas pessoas em A, uma em B):
  - salva com endereço e devolve o mesmo na lista; salva só com ponto → `endereco: null`;
  - nome vazio, com 41 caracteres, sem ponto, latitude 91, CEP de 7 dígitos, rua sem cidade, `cidadeIbge` 1 → 400;
  - `"casa"` com `"Casa"` salvo → 409 "Já existe um local com este nome"; com `substituir: true` → mesmo `uuid`, ponto e
    endereço novos, lista com 1;
  - com 50: o 51º → 409; substituir um deles → funciona;
  - com 49: `Promise.allSettled` de dois salvamentos → um aceito, um 409, total 50;
  - renomear `"casa"` → `"Casa"` funciona; para nome de outro local → 409;
  - outra pessoa da empresa e pessoa da empresa B: lista vazia, renomear e excluir → 404; o local continua lá;
  - `uuid` malformado → 404, não erro do banco;
  - excluir remove a linha da tabela.
- [ ] **3. Rodar** `npx jest src/@modules/servicos/locaisSalvos`. Esperado: falha por módulo inexistente.
- [ ] **4. Implementar.** Validar com `opcional`, `texto` e `coordenadasValidas` de `pedidos/validacao.ts` e com
  `cidadePorIbge`. `salvar` roda numa transação que trava a linha de `servico_pessoas` (`FOR UPDATE`) antes de procurar o
  nome e contar. Código `23505` vira o 409 do nome. Comparar `uuid::text` nas buscas por `uuid`.
- [ ] **5. Rodar** o teste (passa), depois `npx jest src/@modules/servicos` (sem falha nova) e `npm run build`.
- [ ] **6. Documentação** do módulo e conferência do diff.

### Tarefa 2: lista de locais no app

**Arquivos:**
- Criar: `app-servicos/src/@modules/servicos/localSalvo.http.ts`
- Criar: `app-servicos/src/stores/locaisSalvos.ts`
- Criar: `app-servicos/src/components/LocaisSalvos.vue`
- Alterar: `app-servicos/src/stores/sessao.ts` (`limpar` também esvazia a store de locais)

**Interfaces:**
- Consome: rotas da tarefa 1; `LocalEscolhido`, `EnderecoDigitado` e `textoEndereco` de `geocodificar.ts`; `confirmar`.
- Produz:

```ts
// localSalvo.http.ts
export interface LocalSalvo { uuid: string; nome: string; latitude: number; longitude: number; endereco: EnderecoDigitado | null }
// store useLocaisSalvosStore
locais: LocalSalvo[] | null                      // null = ainda não carregou
carregar(): Promise<void>                        // rejeita em erro; quem chama mostra
jaSalvo(local: LocalEscolhido): boolean          // mesmo ponto e mesmo endereço
limpar(): void
// LocaisSalvos.vue (defineExpose)
escolher(): Promise<LocalEscolhido | null>       // null = fechou sem escolher
salvar(local: LocalEscolhido): Promise<boolean>  // false = desistiu ou falhou
```

- [ ] **1. HTTP e store.** Chamadas sem notificação automática (`semNotificacao`): o diálogo mostra o erro. Uma resposta que
  chega depois de `limpar()` é descartada, para a lista de uma conta não aparecer em outra. Como o `delete` do
  `AxiosAdapter` não aceita configuração, acrescentar o parâmetro opcional `config`, como nos outros métodos.
- [ ] **2. Diálogo da lista.** Título "Locais salvos"; cada item com nome e `textoEndereco`, ou "Ponto marcado no mapa".
  Recarrega ao abrir, mostrando o que já tem. Busca a partir de 8 locais, por nome e endereço, sem diferenciar acento. "⋮"
  com Renomear e Excluir ("Excluir este local? Seus pedidos não mudam."). Vazia: "Você ainda não salvou nenhum local.
  Informe um local e toque em Salvar este local." Erro: mensagem e "Tentar de novo".
- [ ] **3. Salvar.** Pede o nome (máximo 40, sugestão "Casa, Trabalho, Loja..."). Nome que já existe, na lista ou no 409:
  "Você já tem um local chamado X. Substituir?" e envia `substituir: true`. No fim, avisa "Local salvo".
- [ ] **4. Conferir:** `npm run lint` e `npm run build` sem erro.

### Tarefa 3: etapas Onde e Trajeto

**Arquivos:**
- Alterar: `app-servicos/src/pages/cliente/novoPedido.vue` (um `<locais-salvos ref>` ao lado do mapa, passado aos passos)
- Alterar: `app-servicos/src/pages/cliente/novoPedido/PassoLocal.vue`, `TrajetoNovoPedido.vue`
- Alterar: `app-servicos/src/components/ListaParadas.vue` (com o próprio `<locais-salvos ref>`, como já faz com o mapa)

**Interfaces:** consome `escolher`, `salvar` e `jaSalvo` da tarefa 2, e `aplicarPartida`, `aplicarChegada`, `novaParada`.

- [ ] **1. Onde.** Botão "Salvos" (ícone `star`) acima das abas. Escolher chama `aplicarPartida` e muda `abaLocal` para
  `"mapa"`. "Salvar este local" (ícone `star_border`) na aba do mapa quando há ponto e `!jaSalvo`.
- [ ] **2. Aba Endereço.** "Salvar este local" aparece com cidade, rua e bairro preenchidos. Usa `localizarEndereco`, abre o
  mapa no ponto achado com o endereço e, confirmado, chama `salvar`. Se salvou, `aplicarPartida` e aba do mapa. Se desistir
  em qualquer ponto, a aba Endereço fica como estava. Endereço não encontrado ou busca sem resposta: os mesmos avisos de
  `EnderecoTrajeto.vue`.
- [ ] **3. Trajeto.** "Salvos" abaixo de "Endereço" e "No mapa" na partida e na chegada; "Salvar este local" nos dois quando
  há ponto e `!jaSalvo`.
- [ ] **4. Destinos.** "Salvos" em cada destino (`mudar(chave, local)`, que mantém quem recebe e a observação) e em
  "Adicionar destino" (`adicionar`). "Salvar este local" em cada destino.
- [ ] **5. Conferir** `npm run lint` e `npm run build`; depois, no navegador em tamanho de celular, com backend local:
  - salvar pelo mapa e pela aba Endereço; escolher nos dois; publicar o pedido e ver o endereço nele;
  - partida, chegada e vários destinos; trocar um destino que tem recebedor e conferir que ele fica;
  - escolher na partida um local fora da área: aparece o aviso de hoje;
  - renomear, excluir e substituir; pedido já feito não muda;
  - backend desligado: a lista mostra o erro e "Tentar de novo";
  - sair e entrar com outra conta: lista vazia;
  - fazer um pedido sem usar locais salvos: mesmos passos de antes.
