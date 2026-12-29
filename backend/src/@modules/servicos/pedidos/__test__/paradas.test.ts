import dataSource from "src/@infra/database/datasource";
import { PainelPedidosRepository } from "../painelPedidos.repository";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { cenarioParadas, D1, D2, erro, FORA, PARTIDA } from "./paradas.fixture";

const c = cenarioParadas("b0f50000");
const UM_SO = { status: 400, message: "Este pedido aceita só um destino" };

describe("pedido com várias paradas", () => {
  const painel = new PainelPedidosRepository(new ConnectionHub({ database: dataSource }));
  const detalhe = async (uuid: string) => (await c.repo.detalhe(c.A, c.P.cliente, uuid))!.pedido.trajeto!;
  const total = async () => (await dataSource.query(`SELECT count(*)::int AS n FROM servico_pedidos WHERE company_uuid = $1`, [c.A]))[0].n;

  beforeAll(c.iniciar);
  beforeEach(c.montar);
  afterAll(c.encerrar);

  describe("ordem e distância", () => {
    test("guarda na ordem enviada e soma os trechos nessa ordem", async () => {
      const a = await detalhe((await c.pedir([D1, D2, FORA])).uuid);
      expect(a.paradas!.map((p) => [p.ordem, p.latitude, p.longitude, p.status])).toEqual([
        [1, D1.latitude, D1.longitude, "pendente"],
        [2, D2.latitude, D2.longitude, "pendente"],
        [3, FORA.latitude, FORA.longitude, "pendente"],
      ]);
      expect(a.paradasQtd).toBe(3);
      // 7,7 (partida → D1) + 15,4 (D1 → D2) + 27,3 (D2 → fora)
      expect(a.distanciaKm).toBeCloseTo(50.4, 0);
      const b = await detalhe((await c.pedir([FORA, D2, D1])).uuid);
      expect(b.distanciaKm).toBeGreaterThan(a.distanciaKm + 10);
    });

    test("duas entregas no mesmo ponto são aceitas e não somam distância", async () => {
      const uma = await detalhe((await c.pedir([D1])).uuid);
      const duas = await detalhe((await c.pedir([D1, D1])).uuid);
      expect(duas.paradasQtd).toBe(2);
      expect(duas.distanciaKm).toBe(uma.distanciaKm);
    });

    test("trechos curtos somam antes de arredondar", async () => {
      const perto = (n: number) => ({ latitude: PARTIDA.latitude + n * 0.0004, longitude: PARTIDA.longitude });
      // Três trechos de ~44 m: cada um arredondaria para 0.
      expect((await detalhe((await c.pedir([perto(1), perto(2), perto(3)])).uuid)).distanciaKm).toBe(0.1);
    });
  });

  describe("limite", () => {
    test("acima do plano é recusado", async () => {
      expect(await erro(() => c.pedir([D1, D2, D1, D2]))).toEqual({ status: 400, message: "Seu plano permite até 3 destinos por pedido" });
      expect(await total()).toBe(0);
    });

    test("sem plano, com plano desativado ou em serviço de um destino só: um", async () => {
      await dataSource.query(`UPDATE servico_planos_cliente SET ativo = false WHERE uuid = $1`, [c.PLANO_CLIENTE]);
      expect(await erro(() => c.pedir([D1, D2]))).toEqual(UM_SO);
      await dataSource.query(`UPDATE servico_planos_cliente SET ativo = true WHERE uuid = $1`, [c.PLANO_CLIENTE]);
      await dataSource.query(`UPDATE servico_servicos SET varios_destinos = false WHERE uuid = $1`, [c.servico.uuid]);
      expect(await erro(() => c.pedir([D1, D2]))).toEqual(UM_SO);
      await dataSource.query(`UPDATE servico_servicos SET varios_destinos = true WHERE uuid = $1`, [c.servico.uuid]);
      await dataSource.query(`UPDATE servico_pessoas SET plano_cliente_uuid = NULL WHERE uuid = $1`, [c.P.cliente]);
      expect(await erro(() => c.pedir([D1, D2]))).toEqual(UM_SO);
      expect(await total()).toBe(0);
      expect((await detalhe((await c.pedir([D1])).uuid)).paradasQtd).toBe(1);
    });

    test("reduzir o plano não mexe em pedido já criado", async () => {
      const { uuid } = await c.pedir([D1, D2, FORA]);
      await dataSource.query(`UPDATE servico_planos_cliente SET max_destinos = 2 WHERE uuid = $1`, [c.PLANO_CLIENTE]);
      expect((await detalhe(uuid)).paradasQtd).toBe(3);
      expect(await erro(() => c.pedir([D1, D2, FORA]))).toMatchObject({ message: "Seu plano permite até 2 destinos por pedido" });
    });
  });

  describe("entrada", () => {
    test("sem nenhum destino", async () => {
      for (const paradas of [[], undefined, null]) {
        expect(await erro(() => c.pedir(paradas))).toEqual({ status: 400, message: "Informe o local de chegada" });
      }
    });

    test("malformado é recusado, e lista enorme para antes de localizar os itens", async () => {
      for (const paradas of ["x", 1, {}, [null], ["x"]]) {
        expect(await erro(() => c.pedir(paradas))).toEqual({ status: 400, message: "Destinos inválidos" });
      }
      expect(await erro(() => c.pedir([{}]))).toEqual({ status: 400, message: "Marque o local de chegada no mapa" });
      expect(await erro(() => c.pedir([{ latitude: 91, longitude: 0 }]))).toEqual({ status: 400, message: "Localização inválida" });
      c.listarCidades.mockClear();
      expect(await erro(() => c.pedir(Array.from({ length: 1000 }, () => D1)))).toMatchObject({ status: 400 });
      expect(c.listarCidades.mock.calls.length).toBeLessThanOrEqual(1);
      expect(await total()).toBe(0);
    });

    test("`destino` do app antigo vira uma parada; com os dois, vale `paradas`", async () => {
      const antigo = await detalhe((await c.pedir(undefined, { destino: D1 })).uuid);
      expect(antigo.paradas).toHaveLength(1);
      expect(antigo.destino).toEqual({ cidade: "Cuiabá", uf: "MT", ...D1 });
      const dois = await detalhe((await c.pedir([D2, D1], { destino: FORA })).uuid);
      expect(dois.paradasQtd).toBe(2);
      expect(dois.destino).toMatchObject(D1);
    });

    test("cidade: a do perímetro; fora da área, a digitada; sem as duas, nenhuma", async () => {
      const SP = 3550308;
      const t = await detalhe((await c.pedir([{ ...D1, cidadeIbge: SP }, { ...FORA, cidadeIbge: SP }, FORA])).uuid);
      expect(t.paradas!.map((p) => p.cidade)).toEqual(["Cuiabá", "São Paulo", null]);
      expect(t.cidades).toEqual(["Cuiabá - MT", "São Paulo - SP"]);
    });

    test("vários destinos consultam as cidades atendidas uma vez só", async () => {
      c.listarCidades.mockClear();
      await c.pedir([D1, D2, FORA]);
      expect(c.listarCidades).toHaveBeenCalledTimes(1);
    });

    test("endereço e recebedor: guarda limpo e confere os limites", async () => {
      const completa = { ...D1, cep: "78000-000", logradouro: " Rua A ", numero: "120", complemento: "ap 302", bairro: "Centro", recebedorNome: " Maria ", recebedorTelefone: "(65) 99999-0000", observacao: "Portão azul" };
      const [p] = (await detalhe((await c.pedir([completa])).uuid)).paradas!;
      expect(p).toMatchObject({ cep: "78000000", logradouro: "Rua A", numero: "120", complemento: "ap 302", bairro: "Centro", recebedorNome: "Maria", recebedorTelefone: "65999990000", observacao: "Portão azul", motivo: null, marcadaEm: null });
      expect(await erro(() => c.pedir([{ ...D1, recebedorTelefone: "123" }]))).toEqual({ status: 400, message: "Telefone de quem recebe inválido" });
      for (const ruim of [{ recebedorNome: "x".repeat(151) }, { observacao: "x".repeat(301) }, { cep: "123" }, { logradouro: "x".repeat(151) }]) {
        expect(await erro(() => c.pedir([{ ...D1, ...ruim }]))).toMatchObject({ status: 400 });
      }
    });

    test("serviço de um destino só ignora os dados de quem recebe, mas guarda o endereço", async () => {
      await dataSource.query(`UPDATE servico_servicos SET varios_destinos = false WHERE uuid = $1`, [c.servico.uuid]);
      const t = await detalhe((await c.pedir([{ ...D1, logradouro: "Rua A", recebedorNome: "Maria", recebedorTelefone: "1", observacao: "x" }])).uuid);
      expect(t.variosDestinos).toBe(false);
      expect(t.paradas![0]).toMatchObject({ logradouro: "Rua A", recebedorNome: null, recebedorTelefone: null, observacao: null });
    });
  });

  describe("quem vê o quê", () => {
    const secreta = { ...D1, logradouro: "Rua Secreta", numero: "987", recebedorNome: "Maria Sigilosa", recebedorTelefone: "65999991234", observacao: "Senha do portão" };
    const SEGREDOS = ["Rua Secreta", "987", "Sigilosa", "65999991234", "Senha do portão", "-15.65", "-56.05"];

    test("antes de contratar: só quantidade, cidades e distância", async () => {
      const { uuid } = await c.pedir([secreta, { ...FORA, cidadeIbge: 3550308 }]);
      const lista = await c.repo.disponiveis(c.A, c.P.moto);
      const d = await c.repo.detalheDisponivel(c.A, c.P.moto, uuid);
      const esperado = { distanciaKm: expect.any(Number), paradasQtd: 2, variosDestinos: true, cidades: ["Cuiabá - MT", "São Paulo - SP"], destino: { cidade: "São Paulo", uf: "SP" } };
      expect(lista[0].trajeto).toEqual(esperado);
      expect(d!.trajeto).toEqual(esperado);
      for (const s of SEGREDOS) expect(JSON.stringify([lista, d])).not.toContain(s);
    });

    test("contratado vê tudo; depois de encerrar, sem os dados de quem recebe", async () => {
      const { uuid } = await c.pedir([secreta, D2]);
      await c.contratarMoto(uuid);
      const dados = { recebedorNome: "Maria Sigilosa", recebedorTelefone: "65999991234", observacao: "Senha do portão" };
      const doTrabalho = async () => (await c.repo.trabalhos(c.A, c.P.moto))[0].trajeto!.paradas![0];
      const doContato = async () => (await c.repo.contato(c.A, c.P.moto, uuid))!.trajeto!.paradas![0];
      expect(await doTrabalho()).toMatchObject({ logradouro: "Rua Secreta", ...dados });
      expect(await doContato()).toMatchObject(dados);
      expect(await c.repo.trabalhos(c.A, c.P.outro)).toEqual([]);

      for (const status of ["finalizado", "avaliado", "nao_realizado"]) {
        await dataSource.query(`UPDATE servico_pedidos SET status = $2 WHERE uuid = $1`, [uuid, status]);
        const vazio = { logradouro: "Rua Secreta", recebedorNome: null, recebedorTelefone: null, observacao: null };
        expect(await doTrabalho()).toMatchObject(vazio);
        expect(await doContato()).toMatchObject(vazio);
      }
      expect((await detalhe(uuid)).paradas![0]).toMatchObject(dados);
      expect((await painel.detalhe(c.A, uuid))!.trajeto!.paradas![0]).toMatchObject(dados);
    });

    test("a lista do cliente traz só o resumo, e outra empresa não vê nada", async () => {
      const { uuid } = await c.pedir([secreta]);
      expect((await c.repo.meus(c.A, c.P.cliente))[0].trajeto).not.toHaveProperty("paradas");
      expect(await c.repo.detalhe(c.B, c.P.cliente, uuid)).toBeNull();
      expect(await painel.detalhe(c.B, uuid)).toBeNull();
    });
  });

  test("pedido do código antigo ainda não convertido não quebra as consultas", async () => {
    const { uuid } = await c.pedir([D1]);
    await dataSource.query(`DELETE FROM servico_pedido_paradas WHERE pedido_uuid = $1`, [uuid]);
    expect(await detalhe(uuid)).toMatchObject({ paradasQtd: 0, cidades: [], paradas: [], destino: { cidade: null, uf: null } });
  });
});
