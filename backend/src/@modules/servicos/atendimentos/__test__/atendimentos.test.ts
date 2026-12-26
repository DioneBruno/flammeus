import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConversasRepository } from "../../conversas/conversas.repository";
import { PainelConversasUsecase } from "../../conversas/painelConversas.usecase";
import { ContratarPrestadorUsecase } from "../../pedidos/acoesPedido.usecases";
import { CriarPedidoUsecase } from "../../pedidos/criarPedido.usecase";
import { PainelPedidosRepository } from "../../pedidos/painelPedidos.repository";
import { PedidosRepository } from "../../pedidos/pedidos.repository";
import { VincularPrestadorUsecase } from "../../pedidos/vincularPrestador.usecase";
import { AtendimentosRepository } from "../atendimentos.repository";
import { AppAtendimentosUsecase, PainelAtendimentosUsecase } from "../atendimentos.usecases";
import { NotificarAtendimento } from "../notificarAtendimento";

const id = (n: number) => `b0a70000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const EQUIPE = id(10);
const U = { cliente: id(11), ouro: id(12), semPlano: id(13), pendente: id(14), outraCidade: id(15), outraEmp: id(16) };
const P = { cliente: id(21), ouro: id(22), semPlano: id(23), pendente: id(24), outraCidade: id(25), outraEmp: id(26) };
const PR = { cliente: id(41), ouro: id(42), semPlano: id(43), pendente: id(44), outraCidade: id(45), outraEmp: id(46) };
const PLANO = id(61);
const CAT = id(71);
const CAT_B = id(72);
const SP = 3550308;
const TABELAS = ["servico_atendimento_mensagens", "servico_atendimentos", "servico_mensagens", "servico_arquivos", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"];

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
}

describe("atendimento da equipe", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const pedidos = new PedidosRepository(hub);
  const painelPedidos = new PainelPedidosRepository(hub);
  const conversas = new ConversasRepository(hub);
  let servico: Record<string, string>;
  let notificador: { emitirParaPessoa: jest.Mock; emitirParaEquipe: jest.Mock; estaOnline: jest.Mock };
  let email: { execute: jest.Mock };
  let avisos: { avisar: jest.Mock };
  let painel: PainelAtendimentosUsecase;
  let app: AppAtendimentosUsecase;
  let vincular: VincularPrestadorUsecase;
  let contratar: ContratarPrestadorUsecase;
  let leitura: PainelConversasUsecase;

  const novoPedido = async (titulo = "Pia entupida") =>
    (await new CriarPedidoUsecase(pedidos).execute(A, { uuid: P.cliente } as any, { servicoUuid: servico[CAT], titulo, descricao: "Ajuda", endereco: { bairro: "Centro", cidadeIbge: SP } })).uuid;
  const doCliente = (pedido: string, texto = "Olá, podemos ajudar?") => painel.iniciar(A, EQUIPE, pedido, { papel: "cliente", texto });
  const doPrestador = (pedido: string, prestadorUuid = PR.ouro, texto = "Pode atender?") => painel.iniciar(A, EQUIPE, pedido, { papel: "prestador", prestadorUuid, texto });
  const status = async (pedido: string) => (await dataSource.query(`SELECT status, prestador_contratado_uuid, vinculado_por_uuid FROM servico_pedidos WHERE uuid = $1`, [pedido]))[0];

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [u, t] of [[A, "test-serv-at-a"], [B, "test-serv-at-b"]])
      await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste AT', '00000000000000') ON CONFLICT DO NOTHING`, [u, t]);
    for (const u of [EQUIPE, ...Object.values(U)]) await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Ana da Equipe') ON CONFLICT DO NOTHING`, [u]);
  });

  beforeEach(async () => {
    await limpar();
    notificador = { emitirParaPessoa: jest.fn(), emitirParaEquipe: jest.fn(), estaOnline: jest.fn(() => false) };
    email = { execute: jest.fn(async () => undefined) };
    avisos = { avisar: jest.fn(async () => undefined) };
    const repo = new AtendimentosRepository(hub);
    const notificar = new NotificarAtendimento(hub, notificador, email, { layout: async () => ({ nomeApp: "App Teste" }) });
    painel = new PainelAtendimentosUsecase(repo, notificar);
    app = new AppAtendimentosUsecase(repo, notificar);
    vincular = new VincularPrestadorUsecase(pedidos, notificador, avisos);
    contratar = new ContratarPrestadorUsecase(pedidos, notificador, avisos);
    leitura = new PainelConversasUsecase(conversas);

    for (const [k, p] of Object.entries(P))
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, email) VALUES ($1, $2, $3, 'PF', $4, $5)`, [p, k === "outraEmp" ? B : A, (U as any)[k], `Pessoa ${k}`, `${k}@teste.com`]);
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $3, 'Cat AT', true), ($2, $4, 'Cat B', true)`, [CAT, CAT_B, A, B]);
    servico = await criarServicosNasCategorias([CAT, CAT_B]);
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $2, 'Ouro', 1, 0, true)`, [PLANO, A]);
    for (const [k, pr] of Object.entries(PR)) {
      const c = k === "outraEmp" ? B : A;
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, $4, $5)`, [pr, c, (P as any)[k], k === "pendente" ? "pendente" : "aprovado", k === "ouro" ? PLANO : null]);
      await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [c, pr, servico[c === B ? CAT_B : CAT]]);
      await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'Cidade', 'SP')`, [c, pr, k === "outraCidade" ? "3509502" : String(SP)]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[EQUIPE, ...Object.values(U)]]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("iniciar", () => {
    test("equipe fala com cliente e prestador em conversas separadas", async () => {
      const pedido = await novoPedido();
      const c = await doCliente(pedido);
      const p = await doPrestador(pedido);
      expect(c.atendimentoUuid).not.toBe(p.atendimentoUuid);

      const lista = await painel.listar(A, pedido);
      expect(lista).toMatchObject({ podeIniciar: true, podeEscrever: true });
      expect(lista.atendimentos.map((a) => [a.papel, a.nome])).toEqual([["cliente", "Pessoa cliente"], ["prestador", "Pessoa ouro"]]);

      const vistasPeloCliente = await app.mensagens(A, P.cliente, c.atendimentoUuid);
      expect(vistasPeloCliente.mensagens).toMatchObject([{ minha: false, texto: "Olá, podemos ajudar?" }]);
      expect(JSON.stringify(vistasPeloCliente)).not.toContain("Ana da Equipe");
      expect((await erro(() => app.mensagens(A, P.cliente, p.atendimentoUuid)))?.status).toBe(404);
      expect((await erro(() => app.enviar(A, P.ouro, c.atendimentoUuid, { texto: "oi" })))?.status).toBe(404);
    });

    test("com prestador interessado não inicia; se já começou, continua", async () => {
      const comInteresse = await novoPedido();
      await conversas.interesse(A, P.ouro, comInteresse, "Tenho interesse");
      expect(await erro(() => doCliente(comInteresse))).toEqual({ status: 409, message: "Já há prestador interessado neste pedido" });
      expect(await painel.listar(A, comInteresse)).toMatchObject({ podeIniciar: false, podeEscrever: true });

      const jaIniciado = await novoPedido("Outro");
      await doCliente(jaIniciado);
      await conversas.interesse(A, P.ouro, jaIniciado, "Tenho interesse");
      await doPrestador(jaIniciado, PR.semPlano);
      expect((await painel.listar(A, jaIniciado)).atendimentos).toHaveLength(2);
    });

    test("iniciar de novo com a mesma pessoa usa a mesma conversa", async () => {
      const pedido = await novoPedido();
      const [a, b] = await Promise.all([doCliente(pedido, "um"), doCliente(pedido, "dois")]);
      expect(a.atendimentoUuid).toBe(b.atendimentoUuid);
      expect((await painel.mensagens(A, pedido, a.atendimentoUuid)).mensagens).toHaveLength(2);
    });

    test("recusa texto vazio ou longo, papel inválido, prestador que não atende e pedido fechado", async () => {
      const pedido = await novoPedido();
      expect((await erro(() => doCliente(pedido, "  ")))?.status).toBe(400);
      expect((await erro(() => doCliente(pedido, "x".repeat(2001))))?.status).toBe(400);
      expect((await erro(() => painel.iniciar(A, EQUIPE, pedido, { papel: "outro", texto: "oi" })))?.status).toBe(400);
      for (const pr of [PR.cliente, PR.pendente, PR.outraCidade, PR.outraEmp]) expect((await erro(() => doPrestador(pedido, pr)))?.status).toBe(409);
      expect((await erro(() => painel.iniciar(B, EQUIPE, pedido, { papel: "cliente", texto: "oi" })))?.status).toBe(404);
      await dataSource.query(`UPDATE servico_pedidos SET status = 'cancelado' WHERE uuid = $1`, [pedido]);
      expect((await erro(() => doCliente(pedido)))?.status).toBe(409);
    });
  });

  describe("mensagens", () => {
    test("resposta, não lidas dos dois lados e nome de quem escreveu só no painel", async () => {
      const pedido = await novoPedido();
      const { atendimentoUuid: at } = await doCliente(pedido);
      expect(await app.listar(A, P.cliente)).toMatchObject([{ uuid: at, naoLidas: 1, papel: "cliente", status: "ativa", pedido: { titulo: "Pia entupida" }, bairro: "Centro" }]);
      expect(await app.lidas(A, P.cliente, at)).toEqual({ marcadas: 1 });
      await app.enviar(A, P.cliente, at, { texto: "Quero sim" });
      expect((await painel.listar(A, pedido)).atendimentos[0].naoLidas).toBe(1);
      expect((await painel.mensagens(A, pedido, at)).mensagens).toMatchObject([
        { daEquipe: true, autorNome: "Ana da Equipe" },
        { daEquipe: false, autorNome: "Pessoa cliente", texto: "Quero sim" },
      ]);
      expect(await painel.lidas(A, pedido, at)).toEqual({ marcadas: 1 });
      expect((await painel.listar(A, pedido)).atendimentos[0].naoLidas).toBe(0);
    });

    test("pagina de 50 em 50 com antesDe", async () => {
      const pedido = await novoPedido();
      const { atendimentoUuid: at } = await doCliente(pedido, "m0");
      for (let i = 1; i <= 54; i++) await painel.enviar(A, EQUIPE, pedido, at, { texto: `m${i}` });
      const ultima = await app.mensagens(A, P.cliente, at);
      expect([ultima.mensagens.length, ultima.temMais, ultima.mensagens[49].texto]).toEqual([50, true, "m54"]);
      const anterior = await app.mensagens(A, P.cliente, at, ultima.mensagens[0].uuid);
      expect([anterior.mensagens.length, anterior.temMais, anterior.mensagens[0].texto]).toEqual([5, false, "m0"]);
      expect((await erro(() => app.mensagens(A, P.cliente, at, "x")))?.status).toBe(400);
    });

    test("atendimento de outro pedido ou empresa: 404; pedido encerrado: só leitura", async () => {
      const pedido = await novoPedido();
      const outro = await novoPedido("Outro");
      const { atendimentoUuid: at } = await doCliente(pedido);
      expect((await erro(() => painel.mensagens(A, outro, at)))?.status).toBe(404);
      expect((await erro(() => painel.enviar(B, EQUIPE, pedido, at, { texto: "oi" })))?.status).toBe(404);
      await dataSource.query(`UPDATE servico_pedidos SET status = 'expirado' WHERE uuid = $1`, [pedido]);
      expect((await erro(() => painel.enviar(A, EQUIPE, pedido, at, { texto: "oi" })))?.status).toBe(409);
      expect((await erro(() => app.enviar(A, P.cliente, at, { texto: "oi" })))?.status).toBe(409);
      expect((await app.mensagens(A, P.cliente, at)).mensagens).toHaveLength(1);
      expect((await app.listar(A, P.cliente))[0].status).toBe("somente_leitura");
    });

    test("mensagem dos dois lados avisa a equipe; a resposta do cliente não manda e-mail para ele", async () => {
      const pedido = await novoPedido();
      const { atendimentoUuid: at } = await doCliente(pedido);
      notificador.emitirParaEquipe.mockClear();
      email.execute.mockClear();
      await app.enviar(A, P.cliente, at, { texto: "Quero sim" });
      expect(notificador.emitirParaEquipe.mock.calls).toEqual([[A, { pedidoUuid: pedido, atendimentoUuid: at }]]);
      expect(email.execute).not.toHaveBeenCalled();
      await painel.enviar(A, EQUIPE, pedido, at, { texto: "Certo" });
      expect(notificador.emitirParaEquipe).toHaveBeenCalledTimes(2);
    });

    test("falha ao avisar a equipe não derruba o envio", async () => {
      const pedido = await novoPedido();
      const { atendimentoUuid: at } = await doCliente(pedido);
      notificador.emitirParaEquipe.mockImplementation(() => {
        throw new Error("socket fora");
      });
      await expect(app.enviar(A, P.cliente, at, { texto: "Oi" })).resolves.toEqual({ uuid: expect.any(String) });
    });

    test("avisa pelo socket; offline recebe um e-mail a cada 15 minutos; online nenhum", async () => {
      const pedido = await novoPedido();
      const { atendimentoUuid: at } = await doCliente(pedido);
      await painel.enviar(A, EQUIPE, pedido, at, { texto: "de novo" });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.cliente, "atendimento:mensagem", { atendimentoUuid: at });
      expect(email.execute).toHaveBeenCalledTimes(1);
      expect(email.execute.mock.calls[0][0]).toMatchObject({ destinatario: "cliente@teste.com" });
      await dataSource.query(`UPDATE servico_atendimentos SET email_enviado_em = now() - interval '16 minutes' WHERE uuid = $1`, [at]);
      await painel.enviar(A, EQUIPE, pedido, at, { texto: "mais tarde" });
      expect(email.execute).toHaveBeenCalledTimes(2);
      notificador.estaOnline.mockReturnValue(true);
      await doPrestador(pedido);
      expect(email.execute).toHaveBeenCalledTimes(2);
    });
  });

  describe("vincular", () => {
    test("contrata sem plano nem conversa anterior, abre a conversa e avisa os dois", async () => {
      const pedido = await novoPedido();
      expect(await vincular.execute(A, EQUIPE, pedido, { prestadorUuid: PR.semPlano })).toEqual({ status: "contratado" });
      expect(await status(pedido)).toEqual({ status: "contratado", prestador_contratado_uuid: PR.semPlano, vinculado_por_uuid: EQUIPE });
      const [conversa] = await conversas.listar(A, P.semPlano);
      expect(conversa).toMatchObject({ status: "ativa", ultimaMensagem: { sistema: true } });
      expect(avisos.avisar.mock.calls.map((c) => c[1]).sort()).toEqual([P.cliente, P.semPlano].sort());
      for (const pessoa of [P.cliente, P.semPlano]) expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, pessoa, "pedido:atualizado", { pedidoUuid: pedido, status: "contratado" });
      expect(await pedidos.contato(A, P.semPlano, pedido)).toMatchObject({ nome: "Pessoa cliente" });
    });

    test("encerra as conversas dos outros interessados", async () => {
      const pedido = await novoPedido();
      await conversas.interesse(A, P.ouro, pedido, "Tenho interesse");
      await vincular.execute(A, EQUIPE, pedido, { prestadorUuid: PR.semPlano });
      expect((await conversas.listar(A, P.ouro))[0].status).toBe("somente_leitura");
    });

    test("cliente contrata ao mesmo tempo: só um passa", async () => {
      const pedido = await novoPedido();
      await conversas.interesse(A, P.ouro, pedido, "Tenho interesse");
      const r = await Promise.allSettled([contratar.execute(A, P.cliente, pedido, { prestadorUuid: PR.ouro }), vincular.execute(A, EQUIPE, pedido, { prestadorUuid: PR.semPlano })]);
      expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect((r.find((x) => x.status === "rejected") as any).reason.statusCode).toBe(409);
    });

    test("recusa prestador que não atende, uuid inválido, outra empresa e pedido já contratado", async () => {
      const pedido = await novoPedido();
      for (const pr of [PR.cliente, PR.pendente, PR.outraCidade, PR.outraEmp]) expect((await erro(() => vincular.execute(A, EQUIPE, pedido, { prestadorUuid: pr })))?.status).toBe(409);
      expect((await erro(() => vincular.execute(A, EQUIPE, pedido, { prestadorUuid: "x" })))?.status).toBe(400);
      expect((await erro(() => vincular.execute(B, EQUIPE, pedido, { prestadorUuid: PR.outraEmp })))?.status).toBe(404);
      expect((await status(pedido)).status).toBe("aberto");
      await vincular.execute(A, EQUIPE, pedido, { prestadorUuid: PR.ouro });
      expect((await erro(() => vincular.execute(A, EQUIPE, pedido, { prestadorUuid: PR.semPlano })))?.status).toBe(409);
    });

    test("lista só quem pode ser vinculado; % e _ na busca são texto", async () => {
      const pedido = await novoPedido();
      const nomes = async (busca?: unknown) => (await vincular.disponiveis(A, pedido, busca)).map((p) => p.nome);
      expect(await nomes()).toEqual(["Pessoa ouro", "Pessoa semPlano"]);
      expect(await nomes("OURO")).toEqual(["Pessoa ouro"]);
      expect(await nomes("%")).toEqual([]);
      expect(await nomes("_")).toEqual([]);
      expect((await erro(() => vincular.disponiveis(B, pedido)))?.status).toBe(404);
    });
  });

  describe("painel do pedido", () => {
    test("marca pedido aberto sem interessados e lê a conversa sem marcar como lida", async () => {
      const pedido = await novoPedido();
      expect((await painelPedidos.detalhe(A, pedido))?.semInteressados).toBe(true);
      const filtro = { pagina: 1, porPagina: 20 };
      expect((await painelPedidos.listar(A, filtro)).data[0].semInteressados).toBe(true);
      const { conversaUuid } = await conversas.interesse(A, P.ouro, pedido, "Tenho interesse");
      const detalhe = await painelPedidos.detalhe(A, pedido);
      expect(detalhe).toMatchObject({ semInteressados: false, interessados: [{ uuid: PR.ouro, conversaUuid }] });
      expect((await painelPedidos.listar(A, filtro)).data[0].semInteressados).toBe(false);

      expect((await leitura.mensagens(A, pedido, conversaUuid)).mensagens).toMatchObject([{ autor: "prestador", texto: "Tenho interesse", lidaEm: null }]);
      expect((await conversas.listar(A, P.cliente))[0].naoLidas).toBe(1);
      const outro = await novoPedido("Outro");
      expect((await erro(() => leitura.mensagens(A, outro, conversaUuid)))?.status).toBe(404);
      expect((await erro(() => leitura.mensagens(B, pedido, conversaUuid)))?.status).toBe(404);
    });
  });
});
