import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoasRepository } from "../../pessoas/pessoas.repository";
import { MeuPerfilUsecase } from "../../pessoas/pessoas.usecases";
import { PlanosClienteRepository } from "../../planosCliente/planosCliente.repository";
import { LocaisSalvosRepository } from "../locaisSalvos.repository";
import { LocaisSalvosUsecase } from "../locaisSalvos.usecases";

const id = (n: number) => `b0f50000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { ana: id(11), bia: id(12), outra: id(13) };
const P = { ana: id(21), bia: id(22), outra: id(23) };

const CUIABA = { ibge: 5103403, nome: "Cuiabá", uf: "MT" };
const ponto = { latitude: -15.601411, longitude: -56.097892 };
const endereco = { cep: "78005000", logradouro: "Rua A", numero: "120", complemento: "ap 3", bairro: "Centro" };
const casa = { nome: "Casa", ...ponto, ...endereco, cidadeIbge: CUIABA.ibge };

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  for (const t of ["servico_locais_salvos", "servico_pessoas"]) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
}

const MSG_LIMITE = "Você já tem 50 locais salvos. Exclua um para salvar outro.";
const DUPLICADO = { status: 409, message: "Já existe um local com este nome" };
const NAO_ENCONTRADO = { status: 404, message: "Local não encontrado" };

describe("locais salvos do cliente", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const perfil = new MeuPerfilUsecase(new PessoasRepository(hub), new PlanosClienteRepository(hub));
  const locais = new LocaisSalvosUsecase(new LocaisSalvosRepository(hub), perfil);

  const encher = (total: number) =>
    dataSource.query(
      `INSERT INTO servico_locais_salvos (uuid, company_uuid, pessoa_uuid, nome, latitude, longitude)
       SELECT gen_random_uuid(), $1, $2, 'Local ' || n, -15, -56 FROM generate_series(1, $3::int) n`,
      [A, P.ana, total],
    );

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [c, tenant] of [
      [A, "test-serv-locais-a"],
      [B, "test-serv-locais-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Locais', '00000000000000') ON CONFLICT DO NOTHING`,
        [c, tenant],
      );
    }
    for (const u of Object.values(U))
      await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Locais') ON CONFLICT DO NOTHING`, [u]);
  });

  beforeEach(async () => {
    await limpar();
    const pessoa = (uuid: string, company: string, user: string, telefone: string) =>
      dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulana', $4)`, [
        uuid,
        company,
        user,
        telefone,
      ]);
    await pessoa(P.ana, A, U.ana, "65999990001");
    await pessoa(P.bia, A, U.bia, "65999990002");
    await pessoa(P.outra, B, U.outra, "65999990001");
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = ANY($1)`, [[A, B]]);
    await dataSource.destroy();
  });

  test("salva com endereço e lista em ordem de nome", async () => {
    const salvo = await locais.salvar(A, U.ana, { ...casa, nome: "  trabalho " });
    expect(salvo).toEqual({ uuid: expect.any(String), nome: "trabalho", ...ponto, endereco: { ...endereco, cidade: CUIABA } });
    const academia = await locais.salvar(A, U.ana, { ...casa, nome: "Academia" });
    const zoo = await locais.salvar(A, U.ana, { ...casa, nome: "Zoo" });
    expect(await locais.listar(A, U.ana)).toEqual([academia, salvo, zoo]);
  });

  test("salva só com o ponto; campo de endereço não informado volta vazio", async () => {
    expect((await locais.salvar(A, U.ana, { nome: "Sítio", ...ponto })).endereco).toBeNull();
    const parcial = await locais.salvar(A, U.ana, { nome: "Loja", ...ponto, logradouro: "Av. B", cidadeIbge: CUIABA.ibge });
    expect(parcial.endereco).toEqual({ cep: "", logradouro: "Av. B", numero: "", complemento: "", bairro: "", cidade: CUIABA });
  });

  test.each([
    ["sem nome", { ...casa, nome: " " }, "Informe o nome do local"],
    ["nome com 41", { ...casa, nome: "a".repeat(41) }, "Nome do local muito longo"],
    ["sem ponto", { ...casa, latitude: undefined, longitude: undefined }, "Localização inválida"],
    ["latitude 91", { ...casa, latitude: 91 }, "Localização inválida"],
    ["CEP curto", { ...casa, cep: "7800500" }, "CEP inválido"],
    ["rua sem cidade", { ...casa, cidadeIbge: undefined }, "Cidade inválida"],
    ["cidade que não existe", { ...casa, cidadeIbge: 1 }, "Cidade inválida"],
    ["corpo vazio", undefined, "Informe o nome do local"],
  ])("recusa %s", async (_caso, body, message) => {
    expect(await erro(() => locais.salvar(A, U.ana, body))).toEqual({ status: 400, message });
    expect(await locais.listar(A, U.ana)).toEqual([]);
  });

  test("nome repetido é recusado; com substituir, troca o ponto e o endereço do mesmo local", async () => {
    const { uuid } = await locais.salvar(A, U.ana, casa);
    const novo = { nome: "casa", latitude: -15.5, longitude: -56.1 };
    expect(await erro(() => locais.salvar(A, U.ana, novo))).toEqual(DUPLICADO);
    const trocado = await locais.salvar(A, U.ana, { ...novo, substituir: true });
    expect(trocado).toEqual({ uuid, ...novo, endereco: null });
    expect(await locais.listar(A, U.ana)).toEqual([trocado]);
  });

  test("no limite de 50 recusa o próximo, mas ainda substitui", async () => {
    await encher(50);
    expect(await erro(() => locais.salvar(A, U.ana, casa))).toEqual({ status: 409, message: MSG_LIMITE });
    expect(await erro(() => locais.salvar(A, U.ana, { ...casa, nome: "Local 7", substituir: true }))).toBeNull();
    expect(await locais.listar(A, U.ana)).toHaveLength(50);
    expect(await erro(() => locais.salvar(A, U.bia, casa))).toBeNull();
  });

  test("dois salvamentos ao mesmo tempo não passam do limite", async () => {
    await encher(49);
    const r = await Promise.all(["Casa", "Loja"].map((nome) => erro(() => locais.salvar(A, U.ana, { ...casa, nome }))));
    expect(r.filter((x) => x === null)).toHaveLength(1);
    expect(r).toContainEqual({ status: 409, message: MSG_LIMITE });
    expect(await locais.listar(A, U.ana)).toHaveLength(50);
  });

  test("renomeia, inclusive só trocando maiúsculas; nome de outro local é recusado", async () => {
    const { uuid } = await locais.salvar(A, U.ana, { ...casa, nome: "casa" });
    await locais.salvar(A, U.ana, { ...casa, nome: "Loja" });
    expect(await locais.renomear(A, U.ana, uuid, "Casa")).toMatchObject({ uuid, nome: "Casa", ...ponto });
    expect(await erro(() => locais.renomear(A, U.ana, uuid, "LOJA"))).toEqual(DUPLICADO);
    expect(await erro(() => locais.renomear(A, U.ana, uuid, ""))).toEqual({ status: 400, message: "Informe o nome do local" });
  });

  /** Roda `sql` noutra conexão e só confirma depois que `fn` já começou (outro aparelho mexendo na lista). */
  async function durante<T>(sql: string, fn: () => Promise<T>): Promise<T> {
    const outra = dataSource.createQueryRunner();
    try {
      await outra.startTransaction();
      await outra.query(sql, [P.ana]);
      const resultado = fn();
      await new Promise((r) => setTimeout(r, 150));
      await outra.commitTransaction();
      return await resultado;
    } finally {
      await outra.release();
    }
  }

  test("outro aparelho dá o mesmo nome durante o salvamento: 409, não erro do banco", async () => {
    await locais.salvar(A, U.ana, { ...casa, nome: "Loja" });
    const renomear = `UPDATE servico_locais_salvos SET nome = 'Casa' WHERE pessoa_uuid = $1`;
    expect(await durante(renomear, () => erro(() => locais.salvar(A, U.ana, casa)))).toEqual(DUPLICADO);
  });

  test("outro aparelho exclui o local durante a substituição: salva como novo", async () => {
    await locais.salvar(A, U.ana, casa);
    const excluir = `DELETE FROM servico_locais_salvos WHERE pessoa_uuid = $1`;
    expect(await durante(excluir, () => erro(() => locais.salvar(A, U.ana, { ...casa, substituir: true })))).toBeNull();
    expect(await locais.listar(A, U.ana)).toHaveLength(1);
  });

  test("ninguém vê nem muda o local de outra pessoa ou empresa", async () => {
    const salvo = await locais.salvar(A, U.ana, casa);
    for (const [c, u] of [
      [A, U.bia],
      [B, U.outra],
    ]) {
      expect(await locais.listar(c, u)).toEqual([]);
      expect(await erro(() => locais.renomear(c, u, salvo.uuid, "X"))).toEqual(NAO_ENCONTRADO);
      expect(await erro(() => locais.excluir(c, u, salvo.uuid))).toEqual(NAO_ENCONTRADO);
    }
    expect(await locais.listar(A, U.ana)).toEqual([salvo]);
  });

  test("excluir apaga a linha; uuid malformado ou já excluído é 404", async () => {
    const { uuid } = await locais.salvar(A, U.ana, casa);
    await locais.excluir(A, U.ana, uuid);
    expect(await dataSource.query(`SELECT 1 FROM servico_locais_salvos WHERE uuid = $1`, [uuid])).toEqual([]);
    for (const x of [uuid, "abc"]) {
      expect(await erro(() => locais.excluir(A, U.ana, x))).toEqual(NAO_ENCONTRADO);
      expect(await erro(() => locais.renomear(A, U.ana, x, "X"))).toEqual(NAO_ENCONTRADO);
    }
  });
});
