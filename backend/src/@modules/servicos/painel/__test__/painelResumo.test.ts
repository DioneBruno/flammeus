import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { criarArvore } from "../../__test__/arvore.fixture";
import { PainelResumoRepository } from "../painelResumo.repository";

const id = (n: number) => `b0e50000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const NOME_USER = "Usuário Servicos Resumo";
const TABELAS = [
  "servico_atendimento_mensagens",
  "servico_atendimentos",
  "servico_conversas",
  "servico_avaliacoes",
  "servico_ocorrencias",
  "servico_pedidos",
  "servico_prestadores",
  "servico_pessoas",
  "servico_servicos",
  "servico_grupos",
  "servico_categorias",
];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
}

describe("painel da empresa: resumo", () => {
  const painel = new PainelResumoRepository(new ConnectionHub({ database: dataSource }));
  let n = 0;

  async function pessoa(company: string, nome: string) {
    const user = randomUUID();
    const uuid = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente, eh_prestador) VALUES ($1, $2, $3, 'PF', $4, $5, true, true)`,
      [uuid, company, user, nome, `1196600${String(++n).padStart(4, "0")}`],
    );
    return { uuid, user };
  }
  async function prestador(company: string, nome: string, status: string, diasAtras = 0) {
    const p = await pessoa(company, nome);
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, created_at) VALUES ($1, $2, $3, $4, now() - make_interval(days => $5))`,
      [uuid, company, p.uuid, status, diasAtras],
    );
    return { uuid, pessoa: p.uuid };
  }
  type Arvore = { categoriaUuid: string; servicosUuids: string[] };
  async function pedido(
    company: string,
    cliente: string,
    arvore: Arvore,
    titulo: string,
    o: { status?: string; diasAtras?: number; contratadoHa?: number; finalizadoHa?: number } = {},
  ) {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, cidade, uf, cidade_ibge, status, created_at, contratado_em, finalizado_em)
       VALUES ($1, $2, $3, $4, $5, $6, 'São Paulo', 'SP', '3550308', $7, now() - make_interval(days => $8), now() - make_interval(days => $9), now() - make_interval(days => $10))`,
      [
        uuid,
        company,
        cliente,
        arvore.categoriaUuid,
        arvore.servicosUuids[0],
        titulo,
        o.status ?? "aberto",
        o.diasAtras ?? 0,
        o.contratadoHa ?? null,
        o.finalizadoHa ?? null,
      ],
    );
    return uuid;
  }
  async function mensagem(company: string, atendimento: string, autor: { pessoa: string } | { usuario: string }, lida = false) {
    await dataSource.query(
      `INSERT INTO servico_atendimento_mensagens (uuid, company_uuid, atendimento_uuid, autor_pessoa_uuid, autor_usuario_uuid, texto, lida_em) VALUES ($1, $2, $3, $4, $5, 'Oi', $6)`,
      [
        randomUUID(),
        company,
        atendimento,
        "pessoa" in autor ? autor.pessoa : null,
        "usuario" in autor ? autor.usuario : null,
        lida ? new Date() : null,
      ],
    );
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [uuid, tenant] of [
      [A, "test-serv-resumo-a"],
      [B, "test-serv-resumo-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Resumo', '00000000000000') ON CONFLICT DO NOTHING`,
        [uuid, tenant],
      );
    }
  });
  afterEach(limpar);
  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("empresa sem dados: zeros, listas vazias e nota nula", async () => {
    const vazio = { total: 0, itens: [] };
    expect(await painel.obter(A)).toEqual({
      prestadoresPendentes: vazio,
      pedidosSemInteressados: vazio,
      ocorrenciasAbertas: vazio,
      mensagensNaoLidas: vazio,
      ultimos30Dias: { pedidos: 0, contratados: 0, concluidos: 0, notaMedia: null },
      pedidosRecentes: [],
    });
  });

  test("prestadores: só pendentes da empresa; total real, 10 mais antigos na lista", async () => {
    for (let i = 1; i <= 12; i++) await prestador(A, `Prest ${i}`, "pendente", i);
    await prestador(A, "Aprovado", "aprovado", 50);
    await prestador(B, "De outra", "pendente", 60);
    const { prestadoresPendentes: r } = await painel.obter(A);
    expect(r.total).toBe(12);
    expect(r.itens).toHaveLength(10);
    expect(r.itens[0]).toMatchObject({ nome: "Prest 12" });
    expect(r.itens[9]).toMatchObject({ nome: "Prest 3" });
  });

  test("pedidos sem interessado: abertos sem conversa, mais antigos primeiro", async () => {
    const arvore = await criarArvore(A);
    const cliente = await pessoa(A, "Cliente Maria");
    const prest = await prestador(A, "Prest", "aprovado");
    const novo = await pedido(A, cliente.uuid, arvore, "Novo", { diasAtras: 1 });
    const antigo = await pedido(A, cliente.uuid, arvore, "Antigo", { diasAtras: 5 });
    await pedido(A, cliente.uuid, arvore, "Expirado", { status: "expirado" });
    const comConversa = await pedido(A, cliente.uuid, arvore, "Com conversa");
    await dataSource.query(
      `INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')`,
      [randomUUID(), A, comConversa, prest.uuid],
    );
    const { pedidosSemInteressados: r } = await painel.obter(A);
    expect(r.total).toBe(2);
    expect(r.itens.map((i) => i.uuid)).toEqual([antigo, novo]);
    expect(r.itens[0]).toMatchObject({ titulo: "Antigo", clienteNome: "Cliente Maria", cidade: "São Paulo", uf: "SP" });
  });

  test("ocorrências: só as abertas", async () => {
    const arvore = await criarArvore(A);
    const cliente = await pessoa(A, "Cliente");
    const prest = await prestador(A, "Prest Um", "aprovado");
    const abrir = async (titulo: string, status: string) => {
      const ped = await pedido(A, cliente.uuid, arvore, titulo, { status: "nao_realizado" });
      const uuid = randomUUID();
      await dataSource.query(
        `INSERT INTO servico_ocorrencias (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, status) VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid, A, ped, prest.uuid, cliente.uuid, status],
      );
      return uuid;
    };
    const aberta = await abrir("Pia", "aberta");
    await abrir("Chuveiro", "resolvida");
    const { ocorrenciasAbertas: r } = await painel.obter(A);
    expect(r.total).toBe(1);
    expect(r.itens).toEqual([expect.objectContaining({ uuid: aberta, pedidoTitulo: "Pia", clienteNome: "Cliente", prestadorNome: "Prest Um" })]);
  });

  test("mensagens: conta as não lidas de fora da equipe, uma linha por atendimento", async () => {
    const arvore = await criarArvore(A);
    const cliente = await pessoa(A, "Cliente");
    const equipe = await pessoa(A, "Equipe");
    const ped = await pedido(A, cliente.uuid, arvore, "Pintura");
    const at = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_atendimentos (uuid, company_uuid, pedido_uuid, pessoa_uuid, papel) VALUES ($1, $2, $3, $4, 'cliente')`,
      [at, A, ped, cliente.uuid],
    );
    await mensagem(A, at, { pessoa: cliente.uuid });
    await mensagem(A, at, { pessoa: cliente.uuid });
    await mensagem(A, at, { pessoa: cliente.uuid }, true);
    await mensagem(A, at, { usuario: equipe.user });
    const { mensagensNaoLidas: r } = await painel.obter(A);
    expect(r.total).toBe(2);
    expect(r.itens).toEqual([
      expect.objectContaining({ uuid: at, pedidoUuid: ped, pedidoTitulo: "Pintura", nome: "Cliente", papel: "cliente", naoLidas: 2 }),
    ]);
    expect((await painel.obter(B)).mensagensNaoLidas.total).toBe(0);
  });

  test("últimos 30 dias: cada número pela sua data; recentes traz os 5 últimos", async () => {
    const arvore = await criarArvore(A);
    const cliente = await pessoa(A, "Cliente");
    const prest = await prestador(A, "Prest", "aprovado");
    // Criado há 40 dias, contratado há 20 e concluído há 10: só não entra em "pedidos".
    const velho = await pedido(A, cliente.uuid, arvore, "Velho", { status: "avaliado", diasAtras: 40, contratadoHa: 20, finalizadoHa: 10 });
    const muitoVelho = await pedido(A, cliente.uuid, arvore, "Muito velho", {
      status: "avaliado",
      diasAtras: 90,
      contratadoHa: 80,
      finalizadoHa: 70,
    });
    for (let i = 1; i <= 6; i++) await pedido(A, cliente.uuid, arvore, `P${i}`, { diasAtras: i });
    const outro = await pedido(A, cliente.uuid, arvore, "Outro", { status: "avaliado", diasAtras: 29, contratadoHa: 28, finalizadoHa: 27 });
    for (const [ped, nota, dias] of [
      [velho, 5, 9],
      [outro, 4, 26],
      [muitoVelho, 1, 60],
    ] as const) {
      await dataSource.query(
        `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota, created_at) VALUES ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7))`,
        [randomUUID(), A, ped, prest.uuid, cliente.uuid, nota, dias],
      );
    }
    const r = await painel.obter(A);
    expect(r.ultimos30Dias).toEqual({ pedidos: 7, contratados: 2, concluidos: 2, notaMedia: 4.5 });
    expect(r.pedidosRecentes.map((p) => p.titulo)).toEqual(["P1", "P2", "P3", "P4", "P5"]);
    expect(r.pedidosRecentes[0]).toMatchObject({ status: "aberto", clienteNome: "Cliente" });
  });
});
