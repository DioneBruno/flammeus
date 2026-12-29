import dataSource from "src/@infra/database/datasource";
import { FinalizarServicoUsecase } from "../acoesPedido.usecases";
import { MarcarParadaUsecase } from "../marcarParada.usecase";
import { cenarioParadas, D1, D2, erro, FORA } from "./paradas.fixture";

const c = cenarioParadas("b0f60000");
const NAO_ENCONTRADO = { status: 404 };

describe("marcar entregas e finalizar", () => {
  const notificador = { emitirParaPessoa: jest.fn(), emitirParaEquipe: jest.fn(), estaOnline: jest.fn(() => false) };
  const avisos = { avisar: jest.fn(async () => {}) };
  const marcar = new MarcarParadaUsecase(c.repo, notificador);
  const finalizar = new FinalizarServicoUsecase(c.repo, notificador, avisos);

  /** Pedido contratado com o motoboy; devolve o pedido e as paradas em ordem. */
  async function corrida(paradas: object[] = [D1, D2]) {
    const { uuid } = await c.pedir(paradas);
    await c.contratarMoto(uuid);
    return { uuid, paradas: (await c.linhas(uuid)).map((l: any) => l.uuid as string) };
  }
  const status = async (uuid: string) => (await dataSource.query(`SELECT status FROM servico_pedidos WHERE uuid = $1`, [uuid]))[0].status;
  const situacoes = async (uuid: string) => (await c.linhas(uuid)).map((l: any) => l.status);
  const comoMoto = (pedido: string, parada: string, body: any) => marcar.execute(c.A, c.P.moto, pedido, parada, body);

  beforeAll(c.iniciar);
  beforeEach(c.montar);
  afterAll(c.encerrar);

  describe("marcar", () => {
    test("entregue, não entregue com motivo e correção para pendente", async () => {
      const p = await corrida();
      const entregue = await comoMoto(p.uuid, p.paradas[0], { status: "entregue", motivo: "ignorado" });
      expect(entregue).toMatchObject({ uuid: p.paradas[0], ordem: 1, status: "entregue", motivo: null, marcadaEm: expect.any(Date) });
      expect(await comoMoto(p.uuid, p.paradas[1], { status: "nao_entregue", motivo: " Ninguém atendeu " })).toMatchObject({ status: "nao_entregue", motivo: "Ninguém atendeu" });
      expect(await comoMoto(p.uuid, p.paradas[1], { status: "pendente" })).toMatchObject({ status: "pendente", motivo: null, marcadaEm: null });
      expect(await situacoes(p.uuid)).toEqual(["entregue", "pendente"]);
    });

    test("avisa o cliente só na tela, sem SMS nem e-mail", async () => {
      const p = await corrida();
      await comoMoto(p.uuid, p.paradas[0], { status: "entregue" });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(c.A, c.P.cliente, "pedido:atualizado", { pedidoUuid: p.uuid, status: "contratado" });
      expect(avisos.avisar).not.toHaveBeenCalled();
    });

    test("confere situação e motivo", async () => {
      const p = await corrida();
      for (const body of [undefined, {}, { status: "x" }, { status: 1 }]) {
        expect(await erro(() => comoMoto(p.uuid, p.paradas[0], body))).toEqual({ status: 400, message: "Situação da entrega inválida" });
      }
      for (const motivo of [undefined, "  ", 5]) {
        expect(await erro(() => comoMoto(p.uuid, p.paradas[0], { status: "nao_entregue", motivo }))).toEqual({ status: 400, message: "Informe o motivo" });
      }
      expect(await erro(() => comoMoto(p.uuid, p.paradas[0], { status: "nao_entregue", motivo: "x".repeat(201) }))).toMatchObject({ status: 400 });
      expect(await situacoes(p.uuid)).toEqual(["pendente", "pendente"]);
    });

    test("só o contratado, só parada do próprio pedido, só em andamento", async () => {
      const p = await corrida();
      const outro = await corrida([D1]);
      const ok = { status: "entregue" };
      for (const pessoa of [c.P.outro, c.P.cliente]) expect(await erro(() => marcar.execute(c.A, pessoa, p.uuid, p.paradas[0], ok))).toMatchObject(NAO_ENCONTRADO);
      expect(await erro(() => marcar.execute(c.B, c.P.moto, p.uuid, p.paradas[0], ok))).toMatchObject(NAO_ENCONTRADO);
      expect(await erro(() => comoMoto(p.uuid, outro.paradas[0], ok))).toEqual({ status: 404, message: "Entrega não encontrada" });
      const aberto = await c.pedir([D1]);
      expect(await erro(async () => comoMoto(aberto.uuid, (await c.linhas(aberto.uuid))[0].uuid, ok))).toMatchObject(NAO_ENCONTRADO);
      await finalizar.execute(c.A, c.P.moto, outro.uuid);
      expect(await erro(() => comoMoto(outro.uuid, outro.paradas[0], { status: "pendente" }))).toEqual({
        status: 409,
        message: "Só é possível marcar entregas de um pedido em andamento",
      });
    });
  });

  describe("finalizar", () => {
    test("com várias, exige todas marcadas; não entregue conta como marcada", async () => {
      const p = await corrida([D1, D2, FORA]);
      await comoMoto(p.uuid, p.paradas[0], { status: "entregue" });
      await comoMoto(p.uuid, p.paradas[1], { status: "nao_entregue", motivo: "Mudou" });
      expect(await erro(() => finalizar.execute(c.A, c.P.moto, p.uuid))).toEqual({ status: 409, message: "Marque todas as entregas antes de finalizar" });
      expect(await status(p.uuid)).toBe("contratado");
      expect(avisos.avisar).not.toHaveBeenCalled();
      await comoMoto(p.uuid, p.paradas[2], { status: "entregue" });
      expect(await finalizar.execute(c.A, c.P.moto, p.uuid)).toEqual({ status: "finalizado" });
      expect(await situacoes(p.uuid)).toEqual(["entregue", "nao_entregue", "entregue"]);
    });

    test("com uma só, finaliza num toque e a marca como entregue; se já estava não entregue, continua", async () => {
      const uma = await corrida([D1]);
      await finalizar.execute(c.A, c.P.moto, uma.uuid);
      expect((await c.linhas(uma.uuid))[0]).toMatchObject({ status: "entregue", marcada_em: expect.any(Date) });
      const falhou = await corrida([D1]);
      await comoMoto(falhou.uuid, falhou.paradas[0], { status: "nao_entregue", motivo: "Recusou" });
      await finalizar.execute(c.A, c.P.moto, falhou.uuid);
      expect(await situacoes(falhou.uuid)).toEqual(["nao_entregue"]);
    });

    test("desmarcar e finalizar ao mesmo tempo nunca deixa pedido finalizado com entrega pendente", async () => {
      const p = await corrida();
      for (const parada of p.paradas) await comoMoto(p.uuid, parada, { status: "entregue" });
      // Uma conexão segura o pedido enquanto as duas ações chegam: sem a trava, as duas passariam.
      const trava = dataSource.createQueryRunner();
      await trava.connect();
      await trava.startTransaction();
      await trava.query(`SELECT 1 FROM servico_pedidos WHERE uuid = $1 FOR UPDATE`, [p.uuid]);
      const juntas = Promise.all([erro(() => comoMoto(p.uuid, p.paradas[1], { status: "pendente" })), erro(() => finalizar.execute(c.A, c.P.moto, p.uuid))]);
      await new Promise((r) => setTimeout(r, 300));
      await trava.commitTransaction();
      await trava.release();
      const resultados = await juntas;
      expect(resultados.filter((r) => r?.status === 409)).toHaveLength(1);
      expect((await status(p.uuid)) === "finalizado" && (await situacoes(p.uuid)).includes("pendente")).toBe(false);
    });
  });
});
